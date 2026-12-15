import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { CLINICAL_MESSAGES } from '../../domain/constants/clinical.constants';
import type { PrescriptionItem } from '../../domain/entities/clinical.models';
import { findAllergyConflicts } from '../../domain/policies/allergy-check.policy';
import { getEditBlockReason } from '../../domain/policies/medical-record.policy';
import {
  IClinicalRepositoryToken,
  type IClinicalRepository,
} from '../../domain/repositories/clinical.repository.interface';
import { PrescriptionItemInputDto, PrescriptionResponseDto, SavePrescriptionDto } from '../dtos/clinical.dto';
import { toPrescriptionDto } from './clinical.mappers';
import { loadVisitOrFail } from './medical-record.use-cases';

const trimOrNull = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

@Injectable()
export class SavePrescriptionUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(visitId: string, dto: SavePrescriptionDto): Promise<PrescriptionResponseDto> {
    const visit = await loadVisitOrFail(this.repository, visitId);
    const record = await this.repository.findRecordByVisit(visitId);

    const blockReason = getEditBlockReason(visit.status, record?.status);
    if (blockReason) throw new BadRequestException(blockReason);

    // Cùng một thuốc trong danh mục kê 2 dòng dễ cộng dồn quá liều → gộp vào một dòng
    const seen = new Set<string>();
    for (const input of dto.items) {
      if (!input.medicationId) continue;
      if (seen.has(input.medicationId)) throw new BadRequestException(CLINICAL_MESSAGES.DUPLICATE_MEDICATION);
      seen.add(input.medicationId);
    }

    const items = await this.resolveItems(dto.items);

    const allergies = await this.repository.listAllergies(visit.patientId);
    const conflicts = findAllergyConflicts(items, allergies);
    if (conflicts.length > 0) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: CLINICAL_MESSAGES.ALLERGY_CONFLICT,
        conflicts,
      });
    }

    const existing = await this.repository.findPrescriptionByVisit(visitId);
    const saved = await this.repository.savePrescription({
      id: existing?.id,
      visitId,
      patientId: visit.patientId,
      doctorId: existing?.doctorId ?? record?.doctorId ?? visit.currentDoctorId,
      note: trimOrNull(dto.note),
      items,
    });
    return toPrescriptionDto(visitId, saved)!;
  }

  /** Thuốc trong danh mục: lấy tên/hoạt chất/hàm lượng/đơn vị từ danh mục (bản chụp). */
  private async resolveItems(inputs: PrescriptionItemInputDto[]): Promise<PrescriptionItem[]> {
    const medIds = [...new Set(inputs.map((i) => i.medicationId).filter((id): id is string => !!id))];
    const meds = medIds.length > 0 ? await this.repository.findActiveMedicationsByIds(medIds) : [];
    const medById = new Map(meds.map((m) => [m.id, m]));

    return inputs.map((input, index) => {
      const common = {
        quantity: input.quantity,
        dosage: trimOrNull(input.dosage),
        days: input.days ?? null,
        note: trimOrNull(input.note),
        allergyOverrideReason: trimOrNull(input.allergyOverrideReason),
        sortOrder: index,
      };
      if (input.medicationId) {
        const med = medById.get(input.medicationId);
        if (!med) throw new BadRequestException(CLINICAL_MESSAGES.MEDICATION_NOT_FOUND);
        return {
          ...common,
          medicationId: med.id,
          medicationName: med.name,
          activeIngredient: med.activeIngredient,
          concentration: med.concentration,
          unit: med.unit,
          route: med.routeOfAdministration,
        };
      }
      const name = trimOrNull(input.medicationName);
      if (!name) throw new BadRequestException(CLINICAL_MESSAGES.MEDICATION_NAME_REQUIRED);
      return {
        ...common,
        medicationId: null,
        medicationName: name,
        activeIngredient: trimOrNull(input.activeIngredient),
        concentration: null,
        unit: trimOrNull(input.unit),
        route: null,
      };
    });
  }
}
