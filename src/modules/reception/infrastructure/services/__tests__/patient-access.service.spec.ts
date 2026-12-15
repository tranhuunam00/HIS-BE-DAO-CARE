import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PatientAccessService, PATIENT_SYNTHETIC_EMAIL_DOMAIN } from '../patient-access.service';
import { PATIENT_ROLE_NAME } from '../../../../auth/domain/constants/auth.constants';

function makeService(account: Record<string, unknown> | null, ownedIds: string[] = []) {
  const whereCalls: any[] = [];
  const qb: any = {
    select: () => qb,
    where: (sql: string, params: unknown) => {
      whereCalls.push({ sql, params });
      return qb;
    },
    getRawMany: async () => ownedIds.map((id) => ({ id })),
  };
  const dataSource = {
    getRepository: jest.fn(() => ({
      findOneBy: jest.fn(async () => account),
      createQueryBuilder: jest.fn(() => qb),
    })),
  };
  return { service: new PatientAccessService(dataSource as any), whereCalls };
}

const patientUser = { sub: 'user-1', roleName: PATIENT_ROLE_NAME };
const staffUser = { sub: 'staff-1', roleName: 'RECEPTION' };

describe('PatientAccessService', () => {
  it('lets staff access any patient without querying', async () => {
    const { service, whereCalls } = makeService(null);
    await expect(service.assertCanAccessPatient(staffUser, 'patient-9')).resolves.toBeUndefined();
    await expect(service.assertCanAccessPatient(staffUser, undefined)).resolves.toBeUndefined();
    expect(whereCalls).toHaveLength(0);
  });

  it('requires a patientId for patient accounts', async () => {
    const { service } = makeService({ email: 'a@x.vn', username: '0901' }, ['patient-1']);
    await expect(service.assertCanAccessPatient(patientUser, undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows a patient account only on its own records', async () => {
    const { service } = makeService({ email: 'a@x.vn', username: '0901' }, ['patient-1']);
    await expect(service.assertCanAccessPatient(patientUser, 'patient-1')).resolves.toBeUndefined();
    await expect(service.assertCanAccessPatient(patientUser, 'patient-2')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('never matches on empty account fields', async () => {
    const { service, whereCalls } = makeService({ email: '', username: '' }, ['patient-1']);
    await expect(service.getOwnedPatientIds(patientUser)).resolves.toEqual([]);
    expect(whereCalls).toHaveLength(0);
  });

  it('matches by real email, by phone username or by the synthetic phone email', () => {
    const { service } = makeService(null);
    expect(service.matchesAccount({ email: 'A@x.vn', username: null } as any, { email: 'a@x.vn' })).toBe(true);
    expect(service.matchesAccount({ email: null, username: '0901' } as any, { phone: '0901' })).toBe(true);
    expect(
      service.matchesAccount({ email: `0902${PATIENT_SYNTHETIC_EMAIL_DOMAIN}`, username: null } as any, { phone: '0902' }),
    ).toBe(true);
    expect(service.matchesAccount({ email: 'a@x.vn', username: '0901' } as any, { email: 'b@x.vn', phone: '0999' })).toBe(false);
  });

  it('rejects patient contact changes that would move the record away from the account', async () => {
    const { service } = makeService({ email: 'a@x.vn', username: '0901' });
    await expect(service.assertContactBelongsToAccount(patientUser, { email: 'other@x.vn', phone: '0999' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.assertContactBelongsToAccount(patientUser, { email: 'a@x.vn' })).resolves.toBeUndefined();
  });

  it('hides synthetic emails and blocks patients from staff-only actions', async () => {
    const { service } = makeService({ email: `0901${PATIENT_SYNTHETIC_EMAIL_DOMAIN}`, username: '0901' });
    await expect(service.getAccountRealEmail(patientUser)).resolves.toBeNull();
    expect(() => service.assertStaff(patientUser)).toThrow(ForbiddenException);
    expect(() => service.assertStaff(staffUser)).not.toThrow();
  });
});
