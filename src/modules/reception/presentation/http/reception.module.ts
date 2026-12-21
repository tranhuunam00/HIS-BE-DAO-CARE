import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientOrmEntity } from '../../infrastructure/database/patient.entity';
import { AppointmentOrmEntity } from '../../infrastructure/database/appointment.entity';
import { PatientVisitOrmEntity } from '../../infrastructure/database/patient-visit.entity';
import { StaffAttendanceOrmEntity } from '../../../engine/infrastructure/database/staff-attendance.entity';
import { StaffAssignmentOrmEntity } from '../../../org/infrastructure/database/staff-assignment.entity';
import { PatientRepository } from '../../infrastructure/repositories/patient.repository';
import { AppointmentRepository } from '../../infrastructure/repositories/appointment.repository';
import { PatientVisitRepository } from '../../infrastructure/repositories/patient-visit.repository';

import { PatientController } from './controllers/patient.controller';
import { AppointmentController } from './controllers/appointment.controller';
import { PatientVisitController } from './controllers/patient-visit.controller';

import { IPatientRepositoryToken, ListPatientsUseCase, GetPatientUseCase, CreatePatientUseCase, UpdatePatientUseCase } from '../../application/use-cases/patient.use-cases';
import { ResetPatientPasswordUseCase } from '../../application/use-cases/reset-patient-password.use-case';
import { IAppointmentRepositoryToken, ListAppointmentsUseCase, GetAppointmentUseCase, CreateAppointmentUseCase, UpdateAppointmentUseCase, CancelAppointmentUseCase, GetDoctorBusySlotsUseCase } from '../../application/use-cases/appointment.use-cases';
import { IPatientVisitRepositoryToken, ListPatientVisitsUseCase, GetPatientVisitUseCase, CheckInUseCase, UpdateVitalSignsUseCase, TransferRoomUseCase, ConfirmResultsWaitUseCase, AcceptPatientUseCase, CompletePatientUseCase, GetVisitServicesUseCase } from '../../application/use-cases/patient-visit.use-cases';

import { RoomOrmEntity } from '../../../org/infrastructure/database/room.entity';
import { RoomServiceCapabilityOrmEntity } from '../../../org/infrastructure/database/room-service-capability.entity';
import { BillingModule } from '../../../billing/presentation/http/billing.module';
import { PatientAccessService } from '../../infrastructure/services/patient-access.service';
import { VisitReportDocumentService } from '../../infrastructure/services/visit-report-document.service';
import { StorageService } from '../../../medical/infrastructure/storage/storage.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PatientOrmEntity,
      AppointmentOrmEntity,
      PatientVisitOrmEntity,
      StaffAttendanceOrmEntity,
      StaffAssignmentOrmEntity,
      RoomOrmEntity,
      RoomServiceCapabilityOrmEntity,
    ]),
    BillingModule,
  ],
  controllers: [
    PatientController,
    AppointmentController,
    PatientVisitController,
  ],
  providers: [
    {
      provide: IPatientRepositoryToken,
      useClass: PatientRepository,
    },
    {
      provide: IAppointmentRepositoryToken,
      useClass: AppointmentRepository,
    },
    {
      provide: IPatientVisitRepositoryToken,
      useClass: PatientVisitRepository,
    },
    // Patient Use Cases
    ListPatientsUseCase,
    GetPatientUseCase,
    CreatePatientUseCase,
    UpdatePatientUseCase,
    ResetPatientPasswordUseCase,
    // Appointment Use Cases
    ListAppointmentsUseCase,
    GetDoctorBusySlotsUseCase,
    GetAppointmentUseCase,
    CreateAppointmentUseCase,
    UpdateAppointmentUseCase,
    CancelAppointmentUseCase,
    // PatientVisit Use Cases
    ListPatientVisitsUseCase,
    GetPatientVisitUseCase,
    CheckInUseCase,
    UpdateVitalSignsUseCase,
    TransferRoomUseCase,
    ConfirmResultsWaitUseCase,
    AcceptPatientUseCase,
    CompletePatientUseCase,
    GetVisitServicesUseCase,
    PatientAccessService,
    VisitReportDocumentService,
    StorageService,
  ],
  exports: [
    IPatientRepositoryToken,
    IAppointmentRepositoryToken,
    IPatientVisitRepositoryToken,
  ],
})
export class ReceptionModule {}
