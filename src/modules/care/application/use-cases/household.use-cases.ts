import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CARE_MESSAGES,
  HOUSEHOLD_ACCESS,
  HOUSEHOLD_RELATION,
  type HouseholdAccess,
  type HouseholdRelation,
} from '../../domain/constants/care.constants';
import type {
  Household,
  HouseholdMember,
} from '../../domain/entities/care.models';
import {
  ICareAccessToken,
  ICareRepositoryToken,
  type ICareAccess,
  type ICareRepository,
} from '../../domain/repositories/care.repository.interface';
import { assertStaff, type CareUser } from './care.context';
import { acceptsNewFamilies } from '../../../website/domain/policies/website.policies';

const HOUSEHOLD_CODE_PREFIX = 'HH';
const HOUSEHOLD_CODE_DIGITS = 6;

export interface CreateHouseholdInput {
  ownerPatientId: string;
  name?: string | null;
  branchId?: string | null;
  primaryDoctorId?: string | null;
  environmentNote?: string | null;
}

export interface AddMemberInput {
  patientId?: string | null;
  displayName?: string | null;
  relation: HouseholdRelation;
  access?: HouseholdAccess;
  isDeceased?: boolean;
  note?: string | null;
}

export interface UpdateMemberInput {
  relation?: HouseholdRelation;
  access?: HouseholdAccess;
  note?: string | null;
  isDeceased?: boolean;
  /** Chỉ nhân viên */
  bpThresholdSys?: number | null;
  bpThresholdDia?: number | null;
  glucoseThreshold?: number | null;
  dischargedAt?: string | null;
}

export interface UpdateHouseholdInput {
  name?: string;
  branchId?: string | null;
  primaryDoctorId?: string | null;
  primaryNurseId?: string | null;
  environmentNote?: string | null;
}

/** Mục 2.2: gán bác sĩ gia đình phải còn định mức (hồ sơ công khai: số hộ tối đa + đang nhận hộ mới). */
async function assertDoctorHasRoom(repo: ICareRepository, doctorId: string | null | undefined, currentDoctorId: string | null): Promise<void> {
  if (!doctorId || doctorId === currentDoctorId) return;
  const quota = await repo.getFamilyQuota(doctorId);
  if (!acceptsNewFamilies(quota.isAccepting, quota.capacity, quota.assigned)) {
    throw new ConflictException(CARE_MESSAGES.DOCTOR_FULL);
  }
}

/** Kiểm tra người dùng được sửa hộ: nhân viên luôn được; bệnh nhân phải sở hữu hồ sơ của một thành viên toàn quyền. */
async function assertCanManage(
  access: ICareAccess,
  user: CareUser,
  household: Household,
): Promise<void> {
  if (!access.isPatient(user)) return;
  const owned = await access.getOwnedPatientIds(user);
  const canManage = household.members.some(
    (m) =>
      m.patientId &&
      owned.includes(m.patientId) &&
      m.access === HOUSEHOLD_ACCESS.FULL,
  );
  if (!canManage) throw new ForbiddenException(CARE_MESSAGES.OWNER_REQUIRED);
}

/** Hộ gia đình của tài khoản bệnh nhân (theo hồ sơ sở hữu). */
@Injectable()
export class GetMyHouseholdUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser): Promise<Household | null> {
    const owned = await this.access.getOwnedPatientIds(user);
    for (const patientId of owned) {
      const household = await this.repo.findHouseholdByPatient(patientId);
      if (household) return household;
    }
    return null;
  }
}

@Injectable()
export class GetHouseholdUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, id: string): Promise<Household> {
    const household = await this.repo.findHouseholdById(id);
    if (!household)
      throw new NotFoundException(CARE_MESSAGES.HOUSEHOLD_NOT_FOUND);
    if (this.access.isPatient(user)) {
      const owned = await this.access.getOwnedPatientIds(user);
      if (
        !household.members.some(
          (m) => m.patientId && owned.includes(m.patientId),
        )
      ) {
        throw new ForbiddenException(CARE_MESSAGES.HOUSEHOLD_NOT_FOUND);
      }
    }
    return household;
  }
}

@Injectable()
export class CreateHouseholdUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    input: CreateHouseholdInput,
  ): Promise<Household> {
    await this.access.assertCanAccessPatient(user, input.ownerPatientId);
    const existing = await this.repo.findHouseholdByPatient(
      input.ownerPatientId,
    );
    if (existing) return existing;
    const owner = await this.repo.getPatient(input.ownerPatientId);
    if (!owner) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    await assertDoctorHasRoom(this.repo, input.primaryDoctorId, null);

    const seq = (await this.repo.countHouseholds()) + 1;
    const household = await this.repo.createHousehold({
      code: `${HOUSEHOLD_CODE_PREFIX}-${String(seq).padStart(HOUSEHOLD_CODE_DIGITS, '0')}`,
      name: input.name?.trim() || `HỘ ${owner.fullName.toUpperCase()}`,
      branchId: input.branchId ?? null,
      primaryDoctorId: input.primaryDoctorId ?? null,
      primaryNurseId: null,
      environmentNote: input.environmentNote ?? null,
    });
    await this.repo.addMember({
      householdId: household.id,
      patientId: owner.id,
      displayName: null,
      relation: HOUSEHOLD_RELATION.OWNER,
      access: HOUSEHOLD_ACCESS.FULL,
      isDeceased: false,
      note: null,
      bpThresholdSys: null,
      bpThresholdDia: null,
      glucoseThreshold: null,
      dischargedAt: null,
    });
    return (await this.repo.findHouseholdById(household.id))!;
  }
}

@Injectable()
export class UpdateHouseholdUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    id: string,
    input: UpdateHouseholdInput,
  ): Promise<Household> {
    const household = await this.repo.findHouseholdById(id);
    if (!household)
      throw new NotFoundException(CARE_MESSAGES.HOUSEHOLD_NOT_FOUND);
    const staffFields = ['primaryNurseId'] as const;
    if (this.access.isPatient(user)) {
      await assertCanManage(this.access, user, household);
      if (staffFields.some((k) => input[k] !== undefined))
        assertStaff(this.access, user);
    }
    await assertDoctorHasRoom(this.repo, input.primaryDoctorId, household.primaryDoctorId);
    await this.repo.updateHousehold(id, input);
    return (await this.repo.findHouseholdById(id))!;
  }
}

@Injectable()
export class AddHouseholdMemberUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    householdId: string,
    input: AddMemberInput,
  ): Promise<Household> {
    const household = await this.repo.findHouseholdById(householdId);
    if (!household)
      throw new NotFoundException(CARE_MESSAGES.HOUSEHOLD_NOT_FOUND);
    await assertCanManage(this.access, user, household);
    if (!input.patientId && !input.displayName?.trim()) {
      throw new BadRequestException('Cần chọn hồ sơ hoặc nhập tên người thân');
    }
    if (input.relation === HOUSEHOLD_RELATION.OWNER) {
      throw new BadRequestException('Hộ đã có chủ hộ');
    }
    if (input.patientId) {
      await this.access.assertCanAccessPatient(user, input.patientId);
      const current = await this.repo.findMemberByPatient(input.patientId);
      if (current) {
        if (current.householdId === householdId) return household;
        throw new ConflictException(CARE_MESSAGES.MEMBER_EXISTS);
      }
    }
    await this.repo.addMember({
      householdId,
      patientId: input.patientId ?? null,
      displayName: input.patientId ? null : input.displayName!.trim(),
      relation: input.relation,
      access: input.access ?? HOUSEHOLD_ACCESS.VIEW,
      isDeceased: !!input.isDeceased,
      note: input.note ?? null,
      bpThresholdSys: null,
      bpThresholdDia: null,
      glucoseThreshold: null,
      dischargedAt: null,
    });
    return (await this.repo.findHouseholdById(householdId))!;
  }
}

const STAFF_MEMBER_FIELDS = [
  'bpThresholdSys',
  'bpThresholdDia',
  'glucoseThreshold',
  'dischargedAt',
] as const;

@Injectable()
export class UpdateHouseholdMemberUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    memberId: string,
    input: UpdateMemberInput,
  ): Promise<HouseholdMember> {
    const member = await this.repo.findMember(memberId);
    if (!member) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    const household = (await this.repo.findHouseholdById(member.householdId))!;
    await assertCanManage(this.access, user, household);
    if (STAFF_MEMBER_FIELDS.some((k) => input[k] !== undefined))
      assertStaff(this.access, user);
    if (
      member.relation === HOUSEHOLD_RELATION.OWNER &&
      input.relation &&
      input.relation !== HOUSEHOLD_RELATION.OWNER
    ) {
      throw new BadRequestException(CARE_MESSAGES.CANNOT_REMOVE_OWNER);
    }
    if (
      input.relation === HOUSEHOLD_RELATION.OWNER &&
      member.relation !== HOUSEHOLD_RELATION.OWNER
    ) {
      throw new BadRequestException('Hộ đã có chủ hộ');
    }
    await this.repo.updateMember(memberId, input);
    return (await this.repo.findMember(memberId))!;
  }
}

@Injectable()
export class RemoveHouseholdMemberUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, memberId: string): Promise<void> {
    const member = await this.repo.findMember(memberId);
    if (!member) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    if (member.relation === HOUSEHOLD_RELATION.OWNER)
      throw new BadRequestException(CARE_MESSAGES.CANNOT_REMOVE_OWNER);
    const household = (await this.repo.findHouseholdById(member.householdId))!;
    await assertCanManage(this.access, user, household);
    await this.repo.removeMember(memberId);
  }
}
