import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { STAFF_TITLE } from '../../../../common/constants/workflow.constants';
import {
  REGISTRATION_STATUS,
  SUPPORT_STATUS,
  WEBSITE_CODE_PREFIX,
  WEBSITE_MESSAGES,
} from '../../domain/constants/website.constants';
import {
  acceptsNewFamilies,
  normalizeVnPhone,
  quoteAmount,
} from '../../domain/policies/website.policies';
import {
  IWebsiteRepositoryToken,
  type IWebsiteRepository,
} from '../../domain/repositories/website.repository.interface';
import {
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';
import {
  CreateRegistrationDto,
  CreateSupportRequestDto,
  RegistrationQueryDto,
  RegistrationReceiptDto,
  RegistrationResponseDto,
  SupportQueryDto,
  SupportReceiptDto,
  SupportResponseDto,
  UpdateRegistrationDto,
  UpdateSupportRequestDto,
} from '../dtos/website.dto';
import {
  toRegistrationDto,
  toRegistrationReceipt,
  toSupportDto,
  toSupportReceipt,
  trimOrNull,
} from './website.mappers';

export const INVALID_PHONE_MESSAGE =
  'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';

/** Tiền tố mã theo ngày, vd DK261217- */
const dailyPrefix = (prefix: string, now: Date) =>
  `${prefix}${toShortDate(todayIsoDate(now))}-`;

@Injectable()
export class CreateRegistrationUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    dto: CreateRegistrationDto,
    userId: string | null,
    now: Date = new Date(),
  ): Promise<RegistrationReceiptDto> {
    const phone = normalizeVnPhone(dto.phone);
    if (!phone) throw new BadRequestException(INVALID_PHONE_MESSAGE);
    const pkg = await this.repo.findPackage(dto.packageId);
    if (!pkg) throw new NotFoundException(WEBSITE_MESSAGES.PACKAGE_NOT_FOUND);
    if (!pkg.isActive)
      throw new BadRequestException(WEBSITE_MESSAGES.PACKAGE_INACTIVE);
    if (dto.memberCount > pkg.maxMembers)
      throw new BadRequestException(WEBSITE_MESSAGES.MEMBERS_EXCEED_PACKAGE);

    if (dto.doctorId) {
      const doctor = await this.repo.findDirectoryStaff(dto.doctorId);
      if (!doctor || doctor.title !== STAFF_TITLE.DOCTOR)
        throw new NotFoundException(WEBSITE_MESSAGES.DOCTOR_NOT_FOUND);
      const profile = (await this.repo.listStaffProfiles()).find(
        (p) => p.staffId === dto.doctorId,
      );
      const households =
        (await this.repo.countActiveHouseholds())[dto.doctorId] ?? 0;
      if (
        !acceptsNewFamilies(
          profile?.isAcceptingFamilies ?? true,
          profile?.familyCapacity,
          households,
        )
      ) {
        throw new BadRequestException(WEBSITE_MESSAGES.DOCTOR_NOT_ACCEPTING);
      }
    }
    if (dto.branchId) {
      const branches = await this.repo.listDirectoryBranches();
      if (!branches.some((b) => b.id === dto.branchId))
        throw new NotFoundException(WEBSITE_MESSAGES.BRANCH_NOT_FOUND);
    }

    const created = await this.repo.createRegistration(
      {
        packageId: pkg.id,
        doctorId: dto.doctorId ?? null,
        branchId: dto.branchId ?? null,
        memberCount: dto.memberCount,
        fullName: dto.fullName.trim(),
        phone,
        note: trimOrNull(dto.note),
        userId,
        householdId: dto.householdId ?? null,
        paymentMethod: dto.paymentMethod ?? null,
        quotedAmount: quoteAmount(
          pkg.priceAmount,
          pkg.extraMemberPrice,
          pkg.baseMembers,
          dto.memberCount,
        ),
        status: REGISTRATION_STATUS.NEW,
      },
      dailyPrefix(WEBSITE_CODE_PREFIX.REGISTRATION, now),
    );
    return toRegistrationReceipt(created, pkg.name);
  }
}

@Injectable()
export class ListRegistrationsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    query: RegistrationQueryDto,
  ): Promise<RegistrationResponseDto[]> {
    const list = await this.repo.listRegistrations({
      status: query.status,
      search: query.q?.trim() || undefined,
    });
    return list.map(toRegistrationDto);
  }
}

@Injectable()
export class UpdateRegistrationUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string,
    dto: UpdateRegistrationDto,
    staffUserId: string | null,
    now: Date = new Date(),
  ): Promise<RegistrationResponseDto> {
    const existing = await this.repo.findRegistration(id);
    if (!existing)
      throw new NotFoundException(WEBSITE_MESSAGES.REGISTRATION_NOT_FOUND);
    const doctorId =
      dto.doctorId !== undefined ? dto.doctorId : existing.doctorId;
    const becomingActive =
      dto.status === REGISTRATION_STATUS.ACTIVE &&
      existing.status !== REGISTRATION_STATUS.ACTIVE;
    const changingDoctor = doctorId !== existing.doctorId;
    if (
      doctorId &&
      (becomingActive ||
        (changingDoctor &&
          (dto.status ?? existing.status) === REGISTRATION_STATUS.ACTIVE))
    ) {
      const doctor = await this.repo.findDirectoryStaff(doctorId);
      if (!doctor || doctor.title !== STAFF_TITLE.DOCTOR)
        throw new NotFoundException(WEBSITE_MESSAGES.DOCTOR_NOT_FOUND);
      const profile = (await this.repo.listStaffProfiles()).find(
        (p) => p.staffId === doctorId,
      );
      const households =
        (await this.repo.countActiveHouseholds())[doctorId] ?? 0;
      if (
        !acceptsNewFamilies(
          profile?.isAcceptingFamilies ?? true,
          profile?.familyCapacity,
          households,
        )
      ) {
        throw new BadRequestException(WEBSITE_MESSAGES.DOCTOR_NOT_ACCEPTING);
      }
    }
    const updated = await this.repo.updateRegistration(id, {
      status: dto.status ?? existing.status,
      doctorId,
      branchId: dto.branchId !== undefined ? dto.branchId : existing.branchId,
      staffNote:
        dto.staffNote !== undefined
          ? trimOrNull(dto.staffNote)
          : existing.staffNote,
      handledBy: staffUserId,
      activatedAt: becomingActive ? now : existing.activatedAt,
    });
    return toRegistrationDto(updated);
  }
}

@Injectable()
export class CreateSupportRequestUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    dto: CreateSupportRequestDto,
    userId: string | null,
    now: Date = new Date(),
  ): Promise<SupportReceiptDto> {
    const phone = normalizeVnPhone(dto.phone);
    if (!phone) throw new BadRequestException(INVALID_PHONE_MESSAGE);
    const created = await this.repo.createSupportRequest(
      {
        fullName: dto.fullName.trim(),
        phone,
        topic: dto.topic,
        content: dto.content.trim(),
        userId,
        status: SUPPORT_STATUS.NEW,
      },
      dailyPrefix(WEBSITE_CODE_PREFIX.SUPPORT, now),
    );
    return toSupportReceipt(created);
  }
}

@Injectable()
export class ListSupportRequestsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(query: SupportQueryDto): Promise<SupportResponseDto[]> {
    const list = await this.repo.listSupportRequests({
      status: query.status,
      type: query.topic,
      search: query.q?.trim() || undefined,
    });
    return list.map(toSupportDto);
  }
}

@Injectable()
export class UpdateSupportRequestUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string,
    dto: UpdateSupportRequestDto,
    staffUserId: string | null,
    now: Date = new Date(),
  ): Promise<SupportResponseDto> {
    const existing = await this.repo.findSupportRequest(id);
    if (!existing)
      throw new NotFoundException(WEBSITE_MESSAGES.SUPPORT_NOT_FOUND);
    const status = dto.status ?? existing.status;
    const updated = await this.repo.updateSupportRequest(id, {
      status,
      staffNote:
        dto.staffNote !== undefined
          ? trimOrNull(dto.staffNote)
          : existing.staffNote,
      handledBy: staffUserId,
      resolvedAt:
        status === SUPPORT_STATUS.RESOLVED
          ? (existing.resolvedAt ?? now)
          : null,
    });
    return toSupportDto(updated);
  }
}
