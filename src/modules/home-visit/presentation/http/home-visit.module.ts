import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeModule } from '../../../realtime/presentation/http/realtime.module';
import { PatientAccessService } from '../../../reception/infrastructure/services/patient-access.service';
import { HomeCarePlanOrmEntity, HomeVisitOrmEntity } from '../../infrastructure/database/home-visit.entity';
import { HomeVisitRepository } from '../../infrastructure/repositories/home-visit.repository';
import { HomeVisitNotifier } from '../../infrastructure/services/home-visit-notifier.service';
import { IHomeVisitNotifierToken, IHomeVisitRepositoryToken } from '../../domain/repositories/home-visit.repository.interface';
import { HomeVisitService } from '../../application/use-cases/home-visit.use-cases';
import { HomeVisitPatientController } from './controllers/home-visit-patient.controller';
import { HomeVisitController } from './controllers/home-visit.controller';

/** Mục 3.1 – khám & dịch vụ tại nhà */
@Module({
  imports: [TypeOrmModule.forFeature([HomeVisitOrmEntity, HomeCarePlanOrmEntity]), RealtimeModule],
  // Controller người bệnh trước để /home-visits/patient/... không bị /home-visits/:id bắt nhầm
  controllers: [HomeVisitPatientController, HomeVisitController],
  providers: [
    PatientAccessService,
    HomeVisitService,
    { provide: IHomeVisitRepositoryToken, useClass: HomeVisitRepository },
    { provide: IHomeVisitNotifierToken, useClass: HomeVisitNotifier },
  ],
})
export class HomeVisitModule {}
