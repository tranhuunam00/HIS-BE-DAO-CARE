import { ForbiddenException } from '@nestjs/common';
import { AppointmentController } from '../appointment.controller';
import { PatientController } from '../patient.controller';
import { PATIENT_ROLE_NAME } from '../../../../../auth/domain/constants/auth.constants';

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
});
