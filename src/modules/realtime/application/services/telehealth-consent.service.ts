import { BadRequestException, ConflictException, ForbiddenException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { PatientAccessService, type RequestUser } from '../../../reception/infrastructure/services/patient-access.service';
import { AUTH_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import {
  TELEHEALTH_CONSENT_ERROR_CODE,
  TELEHEALTH_CONSENT_MESSAGES,
  TELEHEALTH_CONSENT_TERMS,
  TELEHEALTH_CONSENT_VALID_HOURS,
  TELEHEALTH_CONSENT_VERSION,
} from '../../domain/telehealth-consent.constants';
import { TelehealthConditionOrmEntity, TelehealthConsentOrmEntity } from '../../infrastructure/database/telehealth-consent.entities';
import type {
  CreateTelehealthConsentDto,
  TelehealthConditionDto,
  TelehealthConsentDto,
  TelehealthConsentStatusDto,
  TelehealthTermsDto,
  UpsertTelehealthConditionDto,
} from '../dtos/telehealth-consent.dto';

const toConditionDto = (c: TelehealthConditionOrmEntity): TelehealthConditionDto => ({
  id: c.id,
  code: c.code,
  name: c.name,
  groupName: c.groupName,
  note: c.note,
  isActive: c.isActive,
  sortOrder: c.sortOrder,
});

const toConsentDto = (c: TelehealthConsentOrmEntity): TelehealthConsentDto => ({
  id: c.id,
  patientId: c.patientId,
  conditionCode: c.conditionCode,
  conditionName: c.conditionName,
  symptomNote: c.symptomNote,
  termsVersion: c.termsVersion,
  createdAt: c.createdAt,
});

@Injectable()
export class TelehealthConsentService {
  constructor(
    @InjectRepository(TelehealthConditionOrmEntity) private readonly conditions: Repository<TelehealthConditionOrmEntity>,
    @InjectRepository(TelehealthConsentOrmEntity) private readonly consents: Repository<TelehealthConsentOrmEntity>,
    private readonly patientAccess: PatientAccessService,
  ) {}

  /** Điều khoản + danh mục bệnh đang mở (người bệnh xem trước khi gọi) */
  async getTerms(): Promise<TelehealthTermsDto> {
    const list = await this.conditions.find({ where: { isActive: true }, order: { sortOrder: 'ASC', name: 'ASC' } });
    return { version: TELEHEALTH_CONSENT_VERSION, terms: [...TELEHEALTH_CONSENT_TERMS], conditions: list.map(toConditionDto) };
  }

  /** Toàn bộ danh mục (gồm mục đã tắt) cho trang quản trị */
  async listAll(): Promise<TelehealthConditionDto[]> {
    const list = await this.conditions.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
    return list.map(toConditionDto);
  }

  async createCondition(user: RequestUser, dto: UpsertTelehealthConditionDto): Promise<TelehealthConditionDto> {
    this.assertAdmin(user);
    if (await this.conditions.findOneBy({ code: dto.code })) throw new ConflictException(TELEHEALTH_CONSENT_MESSAGES.CODE_EXISTS);
    const saved = await this.conditions.save(
      this.conditions.create({
        code: dto.code,
        name: dto.name.trim(),
        groupName: dto.groupName?.trim() || null,
        note: dto.note?.trim() || null,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      }),
    );
    return toConditionDto(saved);
  }

  async updateCondition(user: RequestUser, id: string, dto: UpsertTelehealthConditionDto): Promise<TelehealthConditionDto> {
    this.assertAdmin(user);
    const row = await this.conditions.findOneBy({ id });
    if (!row) throw new NotFoundException(TELEHEALTH_CONSENT_MESSAGES.CONDITION_NOT_FOUND);
    if (dto.code !== row.code && (await this.conditions.findOneBy({ code: dto.code }))) {
      throw new ConflictException(TELEHEALTH_CONSENT_MESSAGES.CODE_EXISTS);
    }
    Object.assign(row, {
      code: dto.code,
      name: dto.name.trim(),
      groupName: dto.groupName?.trim() || null,
      note: dto.note?.trim() || null,
      isActive: dto.isActive ?? row.isActive,
      sortOrder: dto.sortOrder ?? row.sortOrder,
    });
    return toConditionDto(await this.conditions.save(row));
  }

  async createConsent(user: RequestUser, dto: CreateTelehealthConsentDto): Promise<TelehealthConsentDto> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    if (dto.agreed !== true) throw new BadRequestException(TELEHEALTH_CONSENT_MESSAGES.NOT_AGREED);
    const condition = await this.conditions.findOneBy({ code: dto.conditionCode, isActive: true });
    if (!condition) throw new BadRequestException(TELEHEALTH_CONSENT_MESSAGES.CONDITION_NOT_ALLOWED);
    const saved = await this.consents.save(
      this.consents.create({
        patientId: dto.patientId,
        conditionCode: condition.code,
        conditionName: condition.name,
        symptomNote: dto.symptomNote?.trim() || null,
        termsVersion: TELEHEALTH_CONSENT_VERSION,
        consentedBy: user.sub,
      }),
    );
    return toConsentDto(saved);
  }

  async getStatus(user: RequestUser, patientId: string, now = new Date()): Promise<TelehealthConsentStatusDto> {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    const consent = await this.findValidConsent(patientId, now);
    return { valid: !!consent, consent: consent ? toConsentDto(consent) : null };
  }

  /** Đồng ý gần nhất còn hiệu lực: trong 24 giờ và đúng phiên bản điều khoản hiện hành */
  async findValidConsent(patientId: string, now = new Date()): Promise<TelehealthConsentOrmEntity | null> {
    const since = new Date(now.getTime() - TELEHEALTH_CONSENT_VALID_HOURS * 3_600_000);
    return this.consents.findOne({
      where: { patientId, termsVersion: TELEHEALTH_CONSENT_VERSION, createdAt: MoreThanOrEqual(since) },
      order: { createdAt: 'DESC' },
    });
  }

  /** Người bệnh tự mở phòng gọi: bắt buộc có đồng ý còn hiệu lực. Nhân viên mở phòng thì không chặn. */
  async requireConsentForPatient(user: RequestUser, patientId: string): Promise<TelehealthConsentOrmEntity | null> {
    const consent = await this.findValidConsent(patientId);
    if (!consent && this.patientAccess.isPatient(user)) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        error: 'Forbidden',
        code: TELEHEALTH_CONSENT_ERROR_CODE,
        message: TELEHEALTH_CONSENT_MESSAGES.REQUIRED,
      });
    }
    return consent;
  }

  private assertAdmin(user: RequestUser) {
    if (user.roleName !== AUTH_ROLE_NAME.ADMIN) throw new ForbiddenException(TELEHEALTH_CONSENT_MESSAGES.ADMIN_ONLY);
  }
}
