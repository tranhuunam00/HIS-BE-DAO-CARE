import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ICareAccessToken,
  ICareClockToken,
  ICareRepositoryToken,
} from '../../domain/repositories/care.repository.interface';
import { CareRepository } from '../../infrastructure/repositories/care.repository';
import {
  CareAlertOrmEntity,
  HomeVitalOrmEntity,
  HouseholdMemberOrmEntity,
  HouseholdOrmEntity,
  MedicationIntakeOrmEntity,
  ReferralOrmEntity,
  ScreeningResultOrmEntity,
  VaccinationOrmEntity,
} from '../../infrastructure/database/care.entity';
import { PatientAccessService } from '../../../reception/infrastructure/services/patient-access.service';
import { StorageService } from '../../../medical/infrastructure/storage/storage.service';
import {
  AddHouseholdMemberUseCase,
  CreateHouseholdUseCase,
  GetHouseholdUseCase,
  GetMyHouseholdUseCase,
  RemoveHouseholdMemberUseCase,
  UpdateHouseholdMemberUseCase,
  UpdateHouseholdUseCase,
} from '../../application/use-cases/household.use-cases';
import {
  ListPatientAlertsUseCase,
  ListVitalsUseCase,
  RecordVitalUseCase,
  UpdateAlertUseCase,
} from '../../application/use-cases/vitals.use-cases';
import {
  CreateReferralUseCase,
  ListPatientReferralsUseCase,
  ListReferralsUseCase,
  PartnerReferralUseCase,
  PatientCounterUploadUseCase,
  RemindReferralUseCase,
  ReviewReferralUseCase,
} from '../../application/use-cases/referral.use-cases';
import {
  AddScreeningUseCase,
  AddVaccinationUseCase,
  DeleteVaccinationUseCase,
  ListScreeningsUseCase,
  ListVaccinationsUseCase,
  MedicationIntakeUseCase,
} from '../../application/use-cases/prevention.use-cases';
import {
  GetCarePanelUseCase,
  GetPatientChartUseCase,
} from '../../application/use-cases/panel.use-cases';
import { CareController } from './controllers/care.controller';
import { CareStaffController } from './controllers/care-staff.controller';
import { CarePartnerController } from './controllers/care-partner.controller';
import { StaffProfileController } from './controllers/staff-profile.controller';
import { StaffProfileChangeOrmEntity } from '../../infrastructure/database/staff-profile-change.entity';
import { StaffProfileRepository } from '../../infrastructure/repositories/staff-profile.repository';
import { IStaffProfileRepositoryToken } from '../../domain/repositories/staff-profile.repository.interface';
import {
  CancelProfileChangeUseCase,
  GetMyStaffProfileUseCase,
  ListProfileChangesUseCase,
  ReviewProfileChangeUseCase,
  SubmitProfileChangeUseCase,
  UpdateMyStaffProfileUseCase,
} from '../../application/use-cases/staff-profile.use-cases';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HouseholdOrmEntity,
      HouseholdMemberOrmEntity,
      HomeVitalOrmEntity,
      CareAlertOrmEntity,
      ReferralOrmEntity,
      VaccinationOrmEntity,
      ScreeningResultOrmEntity,
      MedicationIntakeOrmEntity,
      StaffProfileChangeOrmEntity,
    ]),
  ],
  // CareStaffController trước để /care/panel không bị route khác bắt nhầm
  controllers: [
    CareStaffController,
    StaffProfileController,
    CareController,
    CarePartnerController,
  ],
  providers: [
    { provide: ICareRepositoryToken, useClass: CareRepository },
    PatientAccessService,
    { provide: ICareAccessToken, useExisting: PatientAccessService },
    { provide: ICareClockToken, useValue: { now: () => new Date() } },
    StorageService,
    GetMyHouseholdUseCase,
    GetHouseholdUseCase,
    CreateHouseholdUseCase,
    UpdateHouseholdUseCase,
    AddHouseholdMemberUseCase,
    UpdateHouseholdMemberUseCase,
    RemoveHouseholdMemberUseCase,
    RecordVitalUseCase,
    ListVitalsUseCase,
    ListPatientAlertsUseCase,
    UpdateAlertUseCase,
    CreateReferralUseCase,
    ListReferralsUseCase,
    ListPatientReferralsUseCase,
    ReviewReferralUseCase,
    RemindReferralUseCase,
    PatientCounterUploadUseCase,
    PartnerReferralUseCase,
    ListVaccinationsUseCase,
    AddVaccinationUseCase,
    DeleteVaccinationUseCase,
    ListScreeningsUseCase,
    AddScreeningUseCase,
    MedicationIntakeUseCase,
    GetCarePanelUseCase,
    GetPatientChartUseCase,
    { provide: IStaffProfileRepositoryToken, useClass: StaffProfileRepository },
    GetMyStaffProfileUseCase,
    UpdateMyStaffProfileUseCase,
    SubmitProfileChangeUseCase,
    CancelProfileChangeUseCase,
    ListProfileChangesUseCase,
    ReviewProfileChangeUseCase,
  ],
})
export class CareModule {}
