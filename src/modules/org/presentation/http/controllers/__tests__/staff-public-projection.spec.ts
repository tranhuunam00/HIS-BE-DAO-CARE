import { StaffController } from '../staff.controller';
import { PATIENT_ROLE_NAME } from '../../../../../auth/domain/constants/auth.constants';

const fullStaff = {
  id: 'staff-1', fullName: 'BS. E2E', dateOfBirth: new Date('1990-01-01'), gender: 'MALE',
  identityNumber: '037090123456', phone: '0988777666', email: 'bs@daocare.vn', address: 'Ha Noi',
  staffCode: 'NV1', joinDate: new Date(), title: 'DOCTOR', isActive: true, userId: 'user-1',
  certificate: null, nickname: null, avatarUrl: 'a.png', academicTitle: 'ThS', degree: 'BS CKI',
  createdAt: new Date(), updatedAt: new Date(),
  assignments: [{ id: 'as-1', staffId: 'staff-1', branchId: 'b-1', specialtyId: 'sp-1', roomId: 'r-1', isPrimary: true, createdAt: new Date(), updatedAt: new Date() }],
};

function makeController() {
  const listStaffUseCase = { execute: jest.fn(async () => [fullStaff]) };
  return Object.assign(Object.create(StaffController.prototype), { listStaffUseCase }) as StaffController;
}

const SENSITIVE_FIELDS = ['identityNumber', 'phone', 'dateOfBirth', 'email', 'address', 'userId', 'staffCode'];

describe('GET /staff projection', () => {
  it.each([
    ['anonymous caller', undefined],
    ['patient account', { roleName: PATIENT_ROLE_NAME }],
  ])('returns only public fields to a %s', async (_label, user) => {
    const [staff] = (await makeController().getAll(user as any, undefined, 'DOCTOR')) as any[];
    for (const field of SENSITIVE_FIELDS) {
      expect(staff).not.toHaveProperty(field);
    }
    expect(staff).toEqual(
      expect.objectContaining({ id: 'staff-1', fullName: 'BS. E2E', title: 'DOCTOR', academicTitle: 'ThS', degree: 'BS CKI', avatarUrl: 'a.png' }),
    );
    expect(staff.assignments[0]).toEqual(expect.objectContaining({ branchId: 'b-1', specialtyId: 'sp-1', roomId: 'r-1' }));
  });

  it('returns the full record to logged-in staff', async () => {
    const [staff] = (await makeController().getAll({ roleName: 'RECEPTION' } as any)) as any[];
    expect(staff.identityNumber).toBe('037090123456');
  });
});
