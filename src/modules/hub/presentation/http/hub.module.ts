import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  HubCrmCampaignOrmEntity,
  HubKpiTargetOrmEntity,
  HubPayrollOrmEntity,
  HubSalaryConfigOrmEntity,
} from '../../infrastructure/database/hub.entities';
import { RealtimeModule } from '../../../realtime/presentation/http/realtime.module';
import { HubService } from '../../application/services/hub.service';
import { HubController } from './hub.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HubKpiTargetOrmEntity,
      HubSalaryConfigOrmEntity,
      HubPayrollOrmEntity,
      HubCrmCampaignOrmEntity,
    ]),
    RealtimeModule,
  ],
  controllers: [HubController],
  providers: [HubService],
  exports: [HubService],
})
export class HubModule {}
