import { BadRequestException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { CLINICAL_MESSAGES, MEDICAL_RECORD_STATUS } from '../../domain/constants/clinical.constants';
import type {
  ClinicalVisitRef,
  MedicalRecord,
  MedicalRecordDiagnosis,
} from '../../domain/entities/clinical.models';
import { getEditBlockReason, validateDiagnoses } from '../../domain/policies/medical-record.policy';
import {
  IClinicalRepositoryToken,
  IFollowUpSchedulerToken,
  type FollowUpAppointmentRef,
  type IClinicalRepository,
  type IFollowUpScheduler,
} from '../../domain/repositories/clinical.repository.interface';
import { todayIsoDate } from '../../../../common/database/sequence.helpers';
import { DiagnosisInputDto, MedicalRecordResponseDto, SaveMedicalRecordDto } from '../dtos/clinical.dto';
import { toMedicalRecordDto, toMedicalRecordListDto } from './clinical.mappers';

const trimOrNull = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/** Lấy lượt khám hoặc 404. Dùng chung cho các use case theo lượt khám. */
export async function loadVisitOrFail(repository: IClinicalRepository, visitId: string): Promise<ClinicalVisitRef> {
  const visit = await repository.findVisit(visitId);
  if (!visit) throw new NotFoundException(CLINICAL_MESSAGES.VISIT_NOT_FOUND);
  return visit;
}

@Injectable()
export class GetVisitMedicalRecordUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  /** finalizedOnly: tài khoản bệnh nhân không được thấy bản nháp. */
  async execute(visitId: string, options: { finalizedOnly: boolean } = { finalizedOnly: false }): Promise<MedicalRecordResponseDto> {
    const visit = await loadVisitOrFail(this.repository, visitId);
    const record = await this.repository.findRecordByVisit(visitId);
    if (options.finalizedOnly && record?.status !== MEDICAL_RECORD_STATUS.FINALIZED) {
      return { ...toMedicalRecordDto(visit, null, null), editable: false };
    }
    const prescription = await this.repository.findPrescriptionByVisit(visitId);
    return toMedicalRecordDto(visit, record, prescription);
  }
}

@Injectable()
export class SaveMedicalRecordUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(visitId: string, dto: SaveMedicalRecordDto): Promise<MedicalRecordResponseDto> {
    const visit = await loadVisitOrFail(this.repository, visitId);
    const existing = await this.repository.findRecordByVisit(visitId);

    const blockReason = getEditBlockReason(visit.status, existing?.status);
    if (blockReason) throw new BadRequestException(blockReason);

    const replaceDiagnoses = dto.diagnoses !== undefined;
    const diagnoses = replaceDiagnoses
      ? await this.resolveDiagnoses(dto.diagnoses!)
      : (existing?.diagnoses ?? []);

    const pick = <K extends keyof SaveMedicalRecordDto & keyof MedicalRecord>(key: K): string | null => {
      const value = dto[key] as string | null | undefined;
      return value !== undefined ? trimOrNull(value) : ((existing?.[key] as string | null | undefined) ?? null);
    };

    const record: MedicalRecord = {
      id: existing?.id,
      visitId,
      patientId: visit.patientId,
      doctorId: existing?.doctorId ?? visit.currentDoctorId,
      subjective: pick('subjective'),
      objective: pick('objective'),
      assessment: pick('assessment'),
      plan: pick('plan'),
      advice: pick('advice'),
      followUpDate: dto.followUpDate !== undefined ? (dto.followUpDate || null) : (existing?.followUpDate ?? null),
      followUpNote: pick('followUpNote'),
      status: MEDICAL_RECORD_STATUS.DRAFT,
      finalizedAt: null,
      finalizedByUserId: null,
      diagnoses,
    };

    const saved = await this.repository.saveRecord(record, { replaceDiagnoses });
    const prescription = await this.repository.findPrescriptionByVisit(visitId);
    return toMedicalRecordDto(visit, saved, prescription);
  }

  /** Kiểm tra chẩn đoán, lấy mã/tên ICD-10 từ danh mục (lưu bản chụp). */
  private async resolveDiagnoses(inputs: DiagnosisInputDto[]): Promise<MedicalRecordDiagnosis[]> {
    const invalid = validateDiagnoses(inputs, false);
    if (invalid) throw new BadRequestException(invalid);

    const icdIds = [...new Set(inputs.map((d) => d.icd10Id).filter((id): id is string => !!id))];
    const icdRows = icdIds.length > 0 ? await this.repository.findActiveIcd10ByIds(icdIds) : [];
    const icdById = new Map(icdRows.map((row) => [row.id, row]));

    return inputs.map((input, index) => {
      if (input.icd10Id) {
        const icd = icdById.get(input.icd10Id);
        if (!icd) throw new BadRequestException(CLINICAL_MESSAGES.ICD10_NOT_FOUND);
        return {
          icd10Id: icd.id,
          code: icd.code,
          name: icd.name,
          isPrimary: input.isPrimary,
          note: trimOrNull(input.note),
          sortOrder: index,
        };
      }
      const name = trimOrNull(input.name);
      if (!name) throw new BadRequestException(CLINICAL_MESSAGES.DIAGNOSIS_NAME_REQUIRED);
      return { icd10Id: null, code: null, name, isPrimary: input.isPrimary, note: trimOrNull(input.note), sortOrder: index };
    });
  }
}

@Injectable()
export class FinalizeMedicalRecordUseCase {
  private readonly logger = new Logger(FinalizeMedicalRecordUseCase.name);

  constructor(
    @Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository,
    @Optional() @Inject(IFollowUpSchedulerToken) private readonly followUpScheduler?: IFollowUpScheduler,
  ) {}

  async execute(visitId: string, userId: string | null, now: Date = new Date()): Promise<MedicalRecordResponseDto> {
    const visit = await loadVisitOrFail(this.repository, visitId);
    const record = await this.repository.findRecordByVisit(visitId);
    if (!record) throw new NotFoundException(CLINICAL_MESSAGES.RECORD_NOT_FOUND);

    const blockReason = getEditBlockReason(visit.status, record.status);
    if (blockReason) throw new BadRequestException(blockReason);

    const invalid = validateDiagnoses(record.diagnoses, true);
    if (invalid) throw new BadRequestException(invalid);

    const saved = await this.repository.saveRecord(
      {
        ...record,
        status: MEDICAL_RECORD_STATUS.FINALIZED,
        finalizedAt: now,
        finalizedByUserId: userId,
      },
      { replaceDiagnoses: false },
    );
    const followUpAppointment = await this.scheduleFollowUp(visit.id, saved, now);
    const prescription = await this.repository.findPrescriptionByVisit(visitId);
    return { ...toMedicalRecordDto(visit, saved, prescription), followUpAppointment };
  }

  /** Có hẹn tái khám từ hôm nay trở đi -> tự tạo lịch hẹn. Lỗi không làm hỏng việc hoàn tất bệnh án. */
  private async scheduleFollowUp(visitId: string, record: MedicalRecord, now: Date): Promise<FollowUpAppointmentRef | null> {
    if (!this.followUpScheduler || !record.followUpDate || !record.id) return null;
    if (String(record.followUpDate).slice(0, 10) < todayIsoDate(now)) return null;
    try {
      return await this.followUpScheduler.scheduleFollowUp({
        visitId,
        patientId: record.patientId,
        doctorId: record.doctorId,
        followUpDate: String(record.followUpDate).slice(0, 10),
        followUpNote: record.followUpNote,
        recordId: record.id,
      });
    } catch (err: any) {
      this.logger.warn(`Không tạo được lịch tái khám cho lượt ${visitId}: ${err?.message || err}`);
      return null;
    }
  }
}

@Injectable()
export class ListPatientMedicalRecordsUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(patientId: string, options: { finalizedOnly: boolean }): Promise<MedicalRecordResponseDto[]> {
    const history = await this.repository.findPatientHistory(patientId);
    if (!history) throw new NotFoundException(CLINICAL_MESSAGES.PATIENT_NOT_FOUND);
    const records = await this.repository.listRecordsByPatient(patientId, options);
    return records.map(toMedicalRecordListDto);
  }
}
