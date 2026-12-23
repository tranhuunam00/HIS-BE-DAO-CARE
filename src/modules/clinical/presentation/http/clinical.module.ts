import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { PatientAccessService } from '../../../reception/infrastructure/services/patient-access.service';
import { Icd10OrmEntity } from '../../../medical/infrastructure/database/icd10.entity';
import { MedicationOrmEntity } from '../../../medical/infrastructure/database/medication.entity';
import { PatientAllergyOrmEntity } from '../../infrastructure/database/patient-allergy.entity';
import { MedicalRecordOrmEntity } from '../../infrastructure/database/medical-record.entity';
import { MedicalRecordDiagnosisOrmEntity } from '../../infrastructure/database/medical-record-diagnosis.entity';
import { PrescriptionOrmEntity } from '../../infrastructure/database/prescription.entity';
import { PrescriptionItemOrmEntity } from '../../infrastructure/database/prescription-item.entity';
import { ClinicalRepository } from '../../infrastructure/repositories/clinical.repository';
import { IClinicalRepositoryToken, IFollowUpSchedulerToken } from '../../domain/repositories/clinical.repository.interface';
import { FollowUpSchedulerService } from '../../infrastructure/services/follow-up-scheduler.service';
import { AppointmentOrmEntity } from '../../../reception/infrastructure/database/appointment.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import {
  CreateAllergyUseCase,
  DeleteAllergyUseCase,
  GetClinicalProfileUseCase,
  UpdateAllergyUseCase,
  UpdateClinicalProfileUseCase,
} from '../../application/use-cases/clinical-profile.use-cases';
import {
  FinalizeMedicalRecordUseCase,
  GetVisitMedicalRecordUseCase,
  ListPatientMedicalRecordsUseCase,
  SaveMedicalRecordUseCase,
} from '../../application/use-cases/medical-record.use-cases';
import { SavePrescriptionUseCase } from '../../application/use-cases/prescription.use-cases';
import { ClinicalProfileController } from './controllers/clinical-profile.controller';
import { MedicalRecordController } from './controllers/medical-record.controller';

/** Bệnh án điện tử: tiền sử, dị ứng, bệnh án SOAP, chẩn đoán ICD-10, đơn thuốc. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      PatientOrmEntity,
      PatientVisitOrmEntity,
      Icd10OrmEntity,
      MedicationOrmEntity,
      PatientAllergyOrmEntity,
      MedicalRecordOrmEntity,
      MedicalRecordDiagnosisOrmEntity,
      PrescriptionOrmEntity,
      PrescriptionItemOrmEntity,
      AppointmentOrmEntity,
      BranchOrmEntity,
    ]),
  ],
  controllers: [ClinicalProfileController, MedicalRecordController],
  providers: [
    { provide: IClinicalRepositoryToken, useClass: ClinicalRepository },
    { provide: IFollowUpSchedulerToken, useClass: FollowUpSchedulerService },
    PatientAccessService,
    GetClinicalProfileUseCase,
    UpdateClinicalProfileUseCase,
    CreateAllergyUseCase,
    UpdateAllergyUseCase,
    DeleteAllergyUseCase,
    GetVisitMedicalRecordUseCase,
    SaveMedicalRecordUseCase,
    FinalizeMedicalRecordUseCase,
    ListPatientMedicalRecordsUseCase,
    SavePrescriptionUseCase,
  ],
})
export class ClinicalModule {}
