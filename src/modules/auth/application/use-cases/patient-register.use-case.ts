import { ConflictException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { RoleOrmEntity } from '../../infrastructure/database/role.entity';
import { BranchScopeMode, EMAIL_PATIENT_PHONE_PREFIX, PASSWORD_HASH_ROUNDS, PATIENT_ROLE_NAME } from '../../domain/constants/auth.constants';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import {
  normalizePersonName,
  patientCodePrefix,
} from '../../../reception/application/use-cases/patient.use-cases';
import { PATIENT_GENDER } from '../../../../common/constants/workflow.constants';
import { acquireTransactionLock, nextSequenceCode } from '../../../../common/database/sequence.helpers';
import { PatientRegisterDto } from '../dtos/patient-register.dto';
import { checkPhoneClaim, PHONE_CLAIM_MESSAGES } from '../services/patient-phone-claim.policy';
import { EMAIL_CODE_MESSAGES, EMAIL_CODE_PURPOSE } from '../../domain/constants/auth.constants';
import { consumeEmailCode, findUserByAccountEmail, normalizeEmail } from './email-code.use-cases';

export const PATIENT_ACCOUNT_EMAIL_DOMAIN = '@hisdaocare.com';

export const PATIENT_REGISTER_MESSAGES = {
  ACCOUNT_EXISTS:
    'Số điện thoại này đã có tài khoản. Vui lòng đăng nhập; nếu quên mật khẩu hãy dùng “Quên mật khẩu”.',
  ROLE_MISSING: 'Hệ thống chưa cấu hình vai trò bệnh nhân',
} as const;

export interface PatientRegisterResult {
  userId: string;
  patientId: string;
  linkedExistingProfile: boolean;
}

@Injectable()
export class PatientRegisterUseCase {
  constructor(private readonly dataSource: DataSource) {}

  async execute(dto: PatientRegisterDto): Promise<PatientRegisterResult> {
    const phone = dto.phone?.trim() || null;
    const accountEmail = normalizeEmail(dto.email);
    const legacyEmail = phone ? `${phone}${PATIENT_ACCOUNT_EMAIL_DOMAIN}` : null;

    // Kiểm mã ngoài giao dịch để số lần nhập sai được ghi lại (chống dò mã)
    if (phone && legacyEmail) {
      const preExisting = await this.dataSource.manager.findOne(UserOrmEntity, {
        where: [{ username: phone }, { email: legacyEmail }],
      });
      if (preExisting) throw new ConflictException(PATIENT_REGISTER_MESSAGES.ACCOUNT_EXISTS);
    }
    if (await findUserByAccountEmail(this.dataSource.manager, accountEmail)) {
      throw new ConflictException(EMAIL_CODE_MESSAGES.EMAIL_TAKEN);
    }
    await consumeEmailCode(this.dataSource.manager, accountEmail, EMAIL_CODE_PURPOSE.REGISTER, dto.emailCode);

    return this.dataSource.transaction(async (manager) => {
      // Tuần tự hóa đăng ký cùng 1 SĐT hoặc email để không tạo 2 tài khoản song song
      await acquireTransactionLock(manager, `patient-register:${phone || accountEmail}`);

      if (phone && legacyEmail) {
        const existingUser = await manager.findOne(UserOrmEntity, {
          where: [{ username: phone }, { email: legacyEmail }],
        });
        if (existingUser) {
          throw new ConflictException(PATIENT_REGISTER_MESSAGES.ACCOUNT_EXISTS);
        }
      }

      if (await findUserByAccountEmail(manager, accountEmail)) {
        throw new ConflictException(EMAIL_CODE_MESSAGES.EMAIL_TAKEN);
      }

      const claim = phone ? await checkPhoneClaim(manager, phone) : null;
      if (claim?.hasClinicalHistory) {
        throw new ConflictException(PHONE_CLAIM_MESSAGES.HAS_CLINICAL_HISTORY);
      }

      const role = await manager.findOneBy(RoleOrmEntity, { name: PATIENT_ROLE_NAME });
      if (!role) {
        throw new InternalServerErrorException(PATIENT_REGISTER_MESSAGES.ROLE_MISSING);
      }

      const user = await manager.save(
        manager.create(UserOrmEntity, {
          id: randomUUID(),
          email: accountEmail,
          username: phone,
          passwordHash: await bcrypt.hash(dto.password, PASSWORD_HASH_ROUNDS),
          roleId: role.id,
          isActive: true,
          branchScopeMode: BranchScopeMode.SPECIFIC,
          bypassIpRestriction: true,
        }),
      );

      // Hồ sơ đặt lịch nhanh trùng tên (chưa khám) => nhận lại, bổ sung thông tin; ngược lại tạo mới
      const wanted = normalizePersonName(dto.fullName);
      const match = claim?.profiles.find((p) => normalizePersonName(p.fullName) === wanted);
      let patient: PatientOrmEntity;
      if (match) {
        match.fullName = dto.fullName.trim();
        if (!match.dob && dto.dob) match.dob = dto.dob;
        if (!match.email) match.email = accountEmail;
        if (dto.gender && match.gender === PATIENT_GENDER.OTHER) match.gender = dto.gender;
        patient = await manager.save(match);
      } else {
        const fallbackPhone = `${EMAIL_PATIENT_PHONE_PREFIX}${randomUUID().replace(/-/g, '').slice(0, 20)}`;
        patient = await manager.save(
          manager.create(PatientOrmEntity, {
            patientCode: await nextSequenceCode(manager, PatientOrmEntity, 'patientCode', patientCodePrefix()),
            fullName: dto.fullName.trim(),
            dob: dto.dob ?? null,
            gender: dto.gender ?? PATIENT_GENDER.OTHER,
            phone: phone ?? fallbackPhone,
            email: accountEmail,
            address: null,
            cccd: null,
            guardianName: null,
            guardianPhone: null,
            guardianRelation: null,
            avatarUrl: null,
          }),
        );
      }

      return { userId: user.id, patientId: patient.id, linkedExistingProfile: !!match };
    });
  }
}
