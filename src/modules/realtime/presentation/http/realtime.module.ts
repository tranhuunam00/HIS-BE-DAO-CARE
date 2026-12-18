import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CareConversationOrmEntity,
  CareMessageOrmEntity,
  ConsultationRatingOrmEntity,
  PushTokenOrmEntity,
  TelehealthSessionOrmEntity,
} from '../../infrastructure/database/realtime.entities';
import { PatientAccessService } from '../../../reception/infrastructure/services/patient-access.service';
import { FcmPushService } from '../../infrastructure/services/fcm-push.service';
import { RealtimeService } from '../../application/services/realtime.service';
import { RealtimeGateway } from '../ws/realtime.gateway';
import { RealtimeController } from './realtime.controller';
import { PatientEventsSubscriber } from '../../infrastructure/services/patient-events.subscriber';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CareConversationOrmEntity,
      CareMessageOrmEntity,
      TelehealthSessionOrmEntity,
      PushTokenOrmEntity,
      ConsultationRatingOrmEntity,
    ]),
  ],
  controllers: [RealtimeController],
  providers: [
    PatientAccessService,
    FcmPushService,
    RealtimeService,
    RealtimeGateway,
    PatientEventsSubscriber,
  ],
  exports: [RealtimeService, RealtimeGateway, FcmPushService],
})
export class RealtimeModule {}
