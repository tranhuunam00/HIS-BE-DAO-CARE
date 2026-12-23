import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { TelehealthConsentService } from '../telehealth-consent.service';
import { TELEHEALTH_CONSENT_ERROR_CODE, TELEHEALTH_CONSENT_VERSION } from '../../../domain/telehealth-consent.constants';

const condition = { id: 'c1', code: 'I10', name: 'Tăng huyết áp', groupName: null, note: null, isActive: true, sortOrder: 10 };

function setup(opts: { consent?: object | null; isPatient?: boolean } = {}) {
  const conditions = {
    find: jest.fn().mockResolvedValue([condition]),
    findOneBy: jest.fn(async (w: { code?: string; isActive?: boolean; id?: string }) => (w.code === 'I10' || w.id === 'c1' ? condition : null)),
    create: jest.fn((x) => x),
    save: jest.fn(async (x) => ({ id: 'new', ...x })),
  };
  const consents = {
    findOne: jest.fn().mockResolvedValue(opts.consent ?? null),
    create: jest.fn((x) => x),
    save: jest.fn(async (x) => ({ id: 'k1', createdAt: new Date(), ...x })),
  };
  const patientAccess = { assertCanAccessPatient: jest.fn().mockResolvedValue(undefined), isPatient: jest.fn(() => opts.isPatient ?? true) };
  const service = new TelehealthConsentService(conditions as never, consents as never, patientAccess as never);
  return { service, conditions, consents, patientAccess };
}

const patient = { sub: 'u1', roleName: 'PATIENT' };
const admin = { sub: 'a1', roleName: 'ADMIN' };

describe('TelehealthConsentService', () => {
  it('ghi đồng ý kèm phiên bản điều khoản và tên bệnh từ danh mục', async () => {
    const { service, consents, patientAccess } = setup();
    const out = await service.createConsent(patient, { patientId: 'p1', conditionCode: 'I10', agreed: true, symptomNote: ' đau đầu ' });
    expect(patientAccess.assertCanAccessPatient).toHaveBeenCalledWith(patient, 'p1');
    expect(consents.save).toHaveBeenCalledWith(expect.objectContaining({ conditionName: 'Tăng huyết áp', termsVersion: TELEHEALTH_CONSENT_VERSION, symptomNote: 'đau đầu', consentedBy: 'u1' }));
    expect(out.conditionCode).toBe('I10');
  });

  it('bệnh ngoài danh mục → 400', async () => {
    const { service } = setup();
    await expect(service.createConsent(patient, { patientId: 'p1', conditionCode: 'C50', agreed: true })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('người bệnh chưa đồng ý mà mở phòng → 403 kèm mã TELEHEALTH_CONSENT_REQUIRED', async () => {
    const { service } = setup({ consent: null, isPatient: true });
    await expect(service.requireConsentForPatient(patient, 'p1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: TELEHEALTH_CONSENT_ERROR_CODE }),
    });
  });

  it('nhân viên gọi người bệnh thì không bị chặn', async () => {
    const { service } = setup({ consent: null, isPatient: false });
    await expect(service.requireConsentForPatient({ sub: 'd1', roleName: 'DOCTOR' }, 'p1')).resolves.toBeNull();
  });

  it('chỉ lấy đồng ý trong 24 giờ và đúng phiên bản', async () => {
    const { service, consents } = setup({ consent: { id: 'k1' } });
    const now = new Date('2026-12-23T10:00:00Z');
    await service.findValidConsent('p1', now);
    const where = consents.findOne.mock.calls[0][0].where;
    expect(where.termsVersion).toBe(TELEHEALTH_CONSENT_VERSION);
    expect(where.createdAt.value).toEqual(new Date('2026-12-22T10:00:00Z'));
  });

  it('chỉ quản trị viên sửa danh mục; trùng mã → 409', async () => {
    const { service } = setup();
    await expect(service.createCondition(patient, { code: 'J45', name: 'Hen' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createCondition(admin, { code: 'I10', name: 'THA' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.createCondition(admin, { code: 'J45', name: ' Hen phế quản ' })).resolves.toMatchObject({ code: 'J45', name: 'Hen phế quản' });
  });
});
