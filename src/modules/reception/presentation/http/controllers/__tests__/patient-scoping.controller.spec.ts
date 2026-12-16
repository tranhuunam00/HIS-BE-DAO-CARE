import { ForbiddenException } from '@nestjs/common';
import { AppointmentController } from '../appointment.controller';
import { PatientController } from '../patient.controller';
import { PatientVisitController } from '../patient-visit.controller';
import { PATIENT_ROLE_NAME } from '../../../../../auth/domain/constants/auth.constants';
import { PatientAccessService } from '../../../../infrastructure/services/patient-access.service';

const patientUser = { sub: 'user-1', roleName: PATIENT_ROLE_NAME };

function makeAccess(ownedIds: string[]) {
  return {
    isPatient: (user: any) => user?.roleName === PATIENT_ROLE_NAME,
    getOwnedPatientIds: jest.fn(async () => ownedIds),
    assertCanAccessPatient: jest.fn(async (user: any, id?: string) => {
      if (user?.roleName === PATIENT_ROLE_NAME && !ownedIds.includes(id as string)) throw new ForbiddenException();
    }),
    assertStaff: jest.fn((user: any) => {
      if (user?.roleName === PATIENT_ROLE_NAME) throw new ForbiddenException();
    }),
    redactForPatient: PatientAccessService.prototype.redactForPatient,
  };
}

describe('Patient-scoped controllers', () => {
  it('anonymous booking always goes through the guest flow (patientId ignored)', async () => {
    const createAppointmentUseCase = { execute: jest.fn(async (dto: any) => dto) };
    const controller = Object.assign(Object.create(AppointmentController.prototype), {
      createAppointmentUseCase,
      patientAccess: makeAccess([]),
    });

    await controller.create(undefined, { patientId: 'someone-else', phone: '0900000000' });

    expect(createAppointmentUseCase.execute).toHaveBeenCalledWith(expect.objectContaining({ patientId: undefined }));
  });

  it('a patient account cannot book for a record it does not own', async () => {
    const controller = Object.assign(Object.create(AppointmentController.prototype), {
      createAppointmentUseCase: { execute: jest.fn() },
      patientAccess: makeAccess(['patient-1']),
    });
    await expect(controller.create(patientUser, { patientId: 'patient-2' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('a patient account must filter appointments by its own patientId', async () => {
    const listAppointmentsUseCase = { execute: jest.fn(async () => []) };
    const controller = Object.assign(Object.create(AppointmentController.prototype), {
      listAppointmentsUseCase,
      patientAccess: makeAccess(['patient-1']),
    });
    await expect(controller.getAll(patientUser, 'patient-2')).rejects.toBeInstanceOf(ForbiddenException);
    await controller.getAll(patientUser, 'patient-1');
    expect(listAppointmentsUseCase.execute).toHaveBeenCalledWith(expect.objectContaining({ patientId: 'patient-1' }));
  });

  it('patient list returns only owned records for a patient account', async () => {
    const listPatientsUseCase = { execute: jest.fn(async () => [{ id: 'patient-1' }, { id: 'patient-2' }]) };
    const controller = Object.assign(Object.create(PatientController.prototype), {
      listPatientsUseCase,
      patientAccess: makeAccess(['patient-1']),
    });
    await expect(controller.getAll(patientUser)).resolves.toEqual([{ id: 'patient-1' }]);
    await expect(controller.getAll({ sub: 'staff', roleName: 'RECEPTION' })).resolves.toHaveLength(2);
  });

  it('reset-password is staff only', async () => {
    const controller = Object.assign(Object.create(PatientController.prototype), {
      resetPatientPasswordUseCase: { execute: jest.fn() },
      patientAccess: makeAccess(['patient-1']),
    });
    await expect(controller.resetPassword(patientUser, 'patient-1', { newPassword: 'x' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  describe('staff personal data is hidden from patient accounts', () => {
    const fullDoctor = {
      id: 'doc-1',
      fullName: 'BS Nguyễn Văn A',
      title: 'DOCTOR',
      academicTitle: null,
      degree: 'ThS',
      avatarUrl: null,
      gender: 'MALE',
      identityNumber: '001234567890',
      phone: '0912345678',
      email: 'doctor@example.com',
      address: '1 Đường X',
      dateOfBirth: '1980-01-01',
      userId: 'user-doc',
    };
    const leakedKeys = ['identityNumber', 'phone', 'email', 'address', 'dateOfBirth', 'userId'];
    const expectRedacted = (staff: any) => {
      expect(staff).toEqual(expect.objectContaining({ id: 'doc-1', fullName: 'BS Nguyễn Văn A' }));
      for (const key of leakedKeys) expect(staff).not.toHaveProperty(key);
    };
    const visit = () => ({
      id: 'v1',
      patientId: 'patient-1',
      currentDoctor: { ...fullDoctor },
      currentNurse: { ...fullDoctor },
      appointment: { id: 'a1', doctor: { ...fullDoctor } },
    });

    it('GET /visits and /visits/:id redact currentDoctor, currentNurse and appointment.doctor', async () => {
      const controller = Object.assign(Object.create(PatientVisitController.prototype), {
        listPatientVisitsUseCase: { execute: jest.fn(async () => [visit()]) },
        getPatientVisitUseCase: { execute: jest.fn(async () => visit()) },
        patientAccess: makeAccess(['patient-1']),
      });
      const [listed] = await controller.getAll(patientUser, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'patient-1');
      expectRedacted(listed.currentDoctor);
      expectRedacted(listed.currentNurse);
      expectRedacted(listed.appointment.doctor);
      const detail = await controller.getById(patientUser, 'v1');
      expectRedacted(detail.currentDoctor);
    });

    it('staff accounts still get the full visit', async () => {
      const controller = Object.assign(Object.create(PatientVisitController.prototype), {
        getPatientVisitUseCase: { execute: jest.fn(async () => visit()) },
        patientAccess: makeAccess([]),
      });
      const detail = await controller.getById({ sub: 'staff', roleName: 'RECEPTION' }, 'v1');
      expect(detail.currentDoctor.identityNumber).toBe('001234567890');
    });

    it('appointments for patients and guests hide the doctor personal data', async () => {
      const appt = () => ({ id: 'a1', patientId: 'patient-1', doctor: { ...fullDoctor } });
      const controller = Object.assign(Object.create(AppointmentController.prototype), {
        listAppointmentsUseCase: { execute: jest.fn(async () => [appt()]) },
        getAppointmentUseCase: { execute: jest.fn(async () => appt()) },
        createAppointmentUseCase: { execute: jest.fn(async () => appt()) },
        patientAccess: makeAccess(['patient-1']),
      });
      const [listed] = await controller.getAll(patientUser, 'patient-1');
      expectRedacted(listed.doctor);
      expectRedacted((await controller.getById(patientUser, 'a1')).doctor);
      expectRedacted((await controller.create(undefined, { phone: '0900000000' })).doctor);
      expectRedacted((await controller.create(patientUser, { patientId: 'patient-1' })).doctor);
      const staffCreated = await controller.create({ sub: 'staff', roleName: 'RECEPTION' }, { patientId: 'patient-1' });
      expect(staffCreated.doctor.phone).toBe('0912345678');
    });
  });
});
