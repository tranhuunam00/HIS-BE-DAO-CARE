import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MedicalModule } from '../../../medical/presentation/http/medical.module';
import { IWebsiteRepositoryToken } from '../../domain/repositories/website.repository.interface';
import { WebsiteRepository } from '../../infrastructure/repositories/website.repository';
import { MembershipPackageOrmEntity } from '../../infrastructure/database/membership-package.entity';
import { MembershipBenefitOrmEntity } from '../../infrastructure/database/membership-benefit.entity';
import { MembershipRegistrationOrmEntity } from '../../infrastructure/database/membership-registration.entity';
import { HealthContentOrmEntity } from '../../infrastructure/database/health-content.entity';
import { SupportRequestOrmEntity } from '../../infrastructure/database/support-request.entity';
import { PartnerFacilityOrmEntity } from '../../infrastructure/database/partner-facility.entity';
import { SiteSettingOrmEntity } from '../../infrastructure/database/site-setting.entity';
import { StaffPublicProfileOrmEntity } from '../../infrastructure/database/staff-public-profile.entity';
import { BranchPublicProfileOrmEntity } from '../../infrastructure/database/branch-public-profile.entity';
import {
  DeleteBenefitUseCase,
  DeleteContentUseCase,
  DeletePartnerUseCase,
  GetContentUseCase,
  GetPackageCatalogUseCase,
  GetSiteSettingsUseCase,
  ListBranchProfilesUseCase,
  ListContentsUseCase,
  ListPartnersUseCase,
  ListStaffProfilesUseCase,
  UpdateSiteSettingUseCase,
  UpsertBenefitUseCase,
  UpsertBranchProfileUseCase,
  UpsertContentUseCase,
  UpsertPackageUseCase,
  UpsertPartnerUseCase,
  UpsertStaffProfileUseCase,
} from '../../application/use-cases/catalog.use-cases';
import {
  GetPublicDoctorUseCase,
  GetWebsiteStatsUseCase,
  ListPublicBranchesUseCase,
  ListPublicDoctorsUseCase,
} from '../../application/use-cases/directory.use-cases';
import {
  CreateRegistrationUseCase,
  CreateSupportRequestUseCase,
  ListRegistrationsUseCase,
  ListSupportRequestsUseCase,
  UpdateRegistrationUseCase,
  UpdateSupportRequestUseCase,
} from '../../application/use-cases/request.use-cases';
import { WebsitePublicController } from './controllers/website-public.controller';
import { WebsiteAdminController } from './controllers/website-admin.controller';

@Module({
  imports: [
    MedicalModule,
    TypeOrmModule.forFeature([
      MembershipPackageOrmEntity,
      MembershipBenefitOrmEntity,
      MembershipRegistrationOrmEntity,
      HealthContentOrmEntity,
      SupportRequestOrmEntity,
      PartnerFacilityOrmEntity,
      SiteSettingOrmEntity,
      StaffPublicProfileOrmEntity,
      BranchPublicProfileOrmEntity,
    ]),
  ],
  controllers: [WebsitePublicController, WebsiteAdminController],
  providers: [
    { provide: IWebsiteRepositoryToken, useClass: WebsiteRepository },
    GetPackageCatalogUseCase,
    UpsertPackageUseCase,
    UpsertBenefitUseCase,
    DeleteBenefitUseCase,
    ListContentsUseCase,
    GetContentUseCase,
    UpsertContentUseCase,
    DeleteContentUseCase,
    ListPartnersUseCase,
    UpsertPartnerUseCase,
    DeletePartnerUseCase,
    GetSiteSettingsUseCase,
    UpdateSiteSettingUseCase,
    ListStaffProfilesUseCase,
    UpsertStaffProfileUseCase,
    ListBranchProfilesUseCase,
    UpsertBranchProfileUseCase,
    ListPublicDoctorsUseCase,
    GetPublicDoctorUseCase,
    ListPublicBranchesUseCase,
    GetWebsiteStatsUseCase,
    CreateRegistrationUseCase,
    ListRegistrationsUseCase,
    UpdateRegistrationUseCase,
    CreateSupportRequestUseCase,
    ListSupportRequestsUseCase,
    UpdateSupportRequestUseCase,
  ],
})
export class WebsiteModule {}
