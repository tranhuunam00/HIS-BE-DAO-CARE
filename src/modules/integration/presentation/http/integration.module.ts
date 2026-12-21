import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillingModule } from '../../../billing/presentation/http/billing.module';
import {
  ExternalOrderOrmEntity,
  ExternalOrderResultOrmEntity,
  IntegrationInboundEventOrmEntity,
  IntegrationMappingOrmEntity,
  IntegrationSystemOrmEntity,
} from '../../infrastructure/database/integration.entity';
import { DradsClient } from '../../infrastructure/drads/drads.client';
import { DradsIntegrationService } from '../../application/drads-integration.service';
import { DradsSyncService } from '../../application/drads-sync.service';
import { DradsAttachmentService } from '../../application/drads-attachment.service';
import { StorageService } from '../../../medical/infrastructure/storage/storage.service';
import { IntegrationConfigService } from '../../application/integration-config.service';
import {
  DradsConfigController,
  DradsController,
} from './integration.controller';

/** Kết nối phần mềm ngoài (D-RADS). Chỉ nói chuyện qua API đối tác của họ, không đọc DB của họ. */
@Module({
  imports: [
    BillingModule,
    TypeOrmModule.forFeature([
      IntegrationSystemOrmEntity,
      IntegrationMappingOrmEntity,
      ExternalOrderOrmEntity,
      ExternalOrderResultOrmEntity,
      IntegrationInboundEventOrmEntity,
    ]),
  ],
  controllers: [DradsController, DradsConfigController],
  providers: [
    DradsClient,
    DradsIntegrationService,
    DradsAttachmentService,
    StorageService,
    DradsSyncService,
    IntegrationConfigService,
  ],
})
export class IntegrationModule {}
