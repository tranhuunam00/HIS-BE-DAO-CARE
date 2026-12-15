import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CLINICAL_MESSAGES } from '../../domain/constants/clinical.constants';
import type { AllergenType, AllergySeverity } from '../../domain/constants/clinical.constants';
import {
  IClinicalRepositoryToken,
  type IClinicalRepository,
} from '../../domain/repositories/clinical.repository.interface';
import {
  AllergyResponseDto,
  ClinicalProfileResponseDto,
  CreateAllergyDto,
  UpdateAllergyDto,
  UpdateClinicalProfileDto,
} from '../dtos/clinical.dto';
import { toAllergyDto } from './clinical.mappers';

const trimOrNull = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

async function assertPatientExists(repository: IClinicalRepository, patientId: string) {
  const history = await repository.findPatientHistory(patientId);
  if (!history) throw new NotFoundException(CLINICAL_MESSAGES.PATIENT_NOT_FOUND);
  return history;
}

@Injectable()
export class GetClinicalProfileUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(patientId: string): Promise<ClinicalProfileResponseDto> {
    const history = await assertPatientExists(this.repository, patientId);
    const allergies = await this.repository.listAllergies(patientId);
    return {
      patientId,
      medicalHistory: history.medicalHistory,
      familyHistory: history.familyHistory,
      allergies: allergies.map(toAllergyDto),
    };
  }
}

@Injectable()
export class UpdateClinicalProfileUseCase {
  constructor(
    @Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository,
    private readonly getProfile: GetClinicalProfileUseCase,
  ) {}

  async execute(patientId: string, dto: UpdateClinicalProfileDto): Promise<ClinicalProfileResponseDto> {
    await assertPatientExists(this.repository, patientId);
    const changes: { medicalHistory?: string | null; familyHistory?: string | null } = {};
    if (dto.medicalHistory !== undefined) changes.medicalHistory = trimOrNull(dto.medicalHistory);
    if (dto.familyHistory !== undefined) changes.familyHistory = trimOrNull(dto.familyHistory);
    if (Object.keys(changes).length > 0) {
      await this.repository.updatePatientHistory(patientId, changes);
    }
    return this.getProfile.execute(patientId);
  }
}

@Injectable()
export class CreateAllergyUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(patientId: string, dto: CreateAllergyDto): Promise<AllergyResponseDto> {
    await assertPatientExists(this.repository, patientId);
    const saved = await this.repository.saveAllergy({
      patientId,
      allergen: dto.allergen.trim(),
      allergenType: dto.allergenType as AllergenType,
      reaction: trimOrNull(dto.reaction),
      severity: (dto.severity as AllergySeverity) ?? null,
      note: trimOrNull(dto.note),
    });
    return toAllergyDto(saved);
  }
}

@Injectable()
export class UpdateAllergyUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(patientId: string, allergyId: string, dto: UpdateAllergyDto): Promise<AllergyResponseDto> {
    const allergy = await this.repository.findAllergy(patientId, allergyId);
    if (!allergy) throw new NotFoundException(CLINICAL_MESSAGES.ALLERGY_NOT_FOUND);
    const saved = await this.repository.saveAllergy({
      ...allergy,
      allergen: dto.allergen !== undefined ? dto.allergen.trim() : allergy.allergen,
      allergenType: (dto.allergenType as AllergenType) ?? allergy.allergenType,
      reaction: dto.reaction !== undefined ? trimOrNull(dto.reaction) : allergy.reaction,
      severity: dto.severity !== undefined ? ((dto.severity as AllergySeverity) ?? null) : allergy.severity,
      note: dto.note !== undefined ? trimOrNull(dto.note) : allergy.note,
    });
    return toAllergyDto(saved);
  }
}

@Injectable()
export class DeleteAllergyUseCase {
  constructor(@Inject(IClinicalRepositoryToken) private readonly repository: IClinicalRepository) {}

  async execute(patientId: string, allergyId: string): Promise<AllergyResponseDto> {
    const allergy = await this.repository.findAllergy(patientId, allergyId);
    if (!allergy) throw new NotFoundException(CLINICAL_MESSAGES.ALLERGY_NOT_FOUND);
    await this.repository.deleteAllergy(allergyId);
    return toAllergyDto(allergy);
  }
}
