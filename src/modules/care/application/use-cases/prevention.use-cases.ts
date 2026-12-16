import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CARE_MESSAGES,
  SCREENING_LEVEL,
  VACCINATION_SOURCE,
  type IntakeSlot,
  type ScreeningLevel,
} from '../../domain/constants/care.constants';
import type {
  MedicationIntake,
  ScreeningResult,
  Vaccination,
} from '../../domain/entities/care.models';
import {
  ICareAccessToken,
  ICareClockToken,
  ICareRepositoryToken,
  type ICareAccess,
  type ICareClock,
  type ICareRepository,
} from '../../domain/repositories/care.repository.interface';
import { isoDate, type CareUser } from './care.context';

const MAX_DOSE_NO = 10;

export interface AddVaccinationInput {
  vaccineCode: string;
  vaccineName: string;
  doseNo?: number;
  administeredAt: string;
  place?: string | null;
}

@Injectable()
export class ListVaccinationsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, patientId: string): Promise<Vaccination[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.repo.listVaccinations([patientId]);
  }
}

/** Bệnh nhân khai báo mũi tiêm ngoài D-CARE; nhân viên ghi nhận mũi tiêm tại phòng khám. */
@Injectable()
export class AddVaccinationUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    patientId: string,
    input: AddVaccinationInput,
  ): Promise<Vaccination> {
    await this.access.assertCanAccessPatient(user, patientId);
    if (
      !input.vaccineCode?.trim() ||
      !input.vaccineName?.trim() ||
      !input.administeredAt
    ) {
      throw new BadRequestException('Cần chọn vắc xin và ngày tiêm');
    }
    if (input.administeredAt > isoDate(this.clock.now())) {
      throw new BadRequestException('Ngày tiêm không được ở tương lai');
    }
    const doseNo = Math.min(Math.max(input.doseNo ?? 1, 1), MAX_DOSE_NO);
    return this.repo.createVaccination({
      patientId,
      vaccineCode: input.vaccineCode.trim(),
      vaccineName: input.vaccineName.trim(),
      doseNo,
      administeredAt: input.administeredAt,
      place: input.place ?? null,
      source: this.access.isPatient(user)
        ? VACCINATION_SOURCE.SELF_DECLARED
        : VACCINATION_SOURCE.CLINIC,
    });
  }
}

@Injectable()
export class DeleteVaccinationUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, id: string): Promise<void> {
    const v = await this.repo.getVaccination(id);
    if (!v) throw new NotFoundException(CARE_MESSAGES.VACCINATION_NOT_FOUND);
    await this.access.assertCanAccessPatient(user, v.patientId);
    if (this.access.isPatient(user) && v.source === VACCINATION_SOURCE.CLINIC) {
      throw new ForbiddenException(CARE_MESSAGES.VACCINATION_CLINIC_LOCKED);
    }
    await this.repo.deleteVaccination(id);
  }
}

export interface AddScreeningInput {
  toolId: string;
  toolName: string;
  score?: number | null;
  level: ScreeningLevel;
  summary: string;
  answers?: Record<string, unknown>;
}

@Injectable()
export class ListScreeningsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, patientId: string): Promise<ScreeningResult[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.repo.listScreenings([patientId]);
  }
}

@Injectable()
export class AddScreeningUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    patientId: string,
    input: AddScreeningInput,
  ): Promise<ScreeningResult> {
    await this.access.assertCanAccessPatient(user, patientId);
    const levels = Object.values(SCREENING_LEVEL) as string[];
    if (
      !input.toolId?.trim() ||
      !input.toolName?.trim() ||
      !levels.includes(input.level)
    ) {
      throw new BadRequestException('Kết quả sàng lọc không hợp lệ');
    }
    return this.repo.createScreening({
      patientId,
      toolId: input.toolId.trim(),
      toolName: input.toolName.trim(),
      score: input.score ?? null,
      level: input.level,
      summary: input.summary?.trim() || '',
      answers: input.answers ?? {},
    });
  }
}

export interface ToggleIntakeInput {
  medicationName: string;
  doseDate: string;
  slot: IntakeSlot;
  taken: boolean;
}

/** Nút "Đã uống" trên app: ghi nhận/huỷ một liều. */
@Injectable()
export class MedicationIntakeUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async list(
    user: CareUser,
    patientId: string,
    from: string,
    to: string,
  ): Promise<MedicationIntake[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.repo.listIntakes(patientId, from, to);
  }

  async toggle(
    user: CareUser,
    patientId: string,
    input: ToggleIntakeInput,
  ): Promise<MedicationIntake | null> {
    await this.access.assertCanAccessPatient(user, patientId);
    if (!input.medicationName?.trim() || !input.doseDate || !input.slot) {
      throw new BadRequestException('Thiếu thông tin liều thuốc');
    }
    if (input.doseDate > isoDate(this.clock.now())) {
      throw new BadRequestException(
        'Không thể đánh dấu liều của ngày chưa tới',
      );
    }
    const existing = await this.repo.findIntake(
      patientId,
      input.medicationName.trim(),
      input.doseDate,
      input.slot,
    );
    if (!input.taken) {
      if (existing) await this.repo.deleteIntake(existing.id);
      return null;
    }
    if (existing) return existing;
    return this.repo.createIntake({
      patientId,
      medicationName: input.medicationName.trim(),
      doseDate: input.doseDate,
      slot: input.slot,
      takenAt: this.clock.now(),
    });
  }
}
