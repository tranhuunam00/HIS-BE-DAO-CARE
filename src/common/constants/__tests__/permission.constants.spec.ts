import { PERMISSIONS, PERMISSION_DESCRIPTIONS, ROLE_WORKFLOW_PERMISSIONS } from '../permission.constants';

describe('ROLE_WORKFLOW_PERMISSIONS catalog access', () => {
  it('lets doctors look up ICD-10, medications and services while examining', () => {
    expect(ROLE_WORKFLOW_PERMISSIONS.DOCTOR).toEqual(
      expect.arrayContaining([PERMISSIONS.ICD10_READ, PERMISSIONS.MEDICATION_READ, PERMISSIONS.SERVICE_READ]),
    );
  });

  it('lets nurses read catalogs and reception read services, but never write catalogs', () => {
    expect(ROLE_WORKFLOW_PERMISSIONS.NURSE).toEqual(expect.arrayContaining([PERMISSIONS.ICD10_READ, PERMISSIONS.MEDICATION_READ]));
    expect(ROLE_WORKFLOW_PERMISSIONS.RECEPTION).toContain(PERMISSIONS.SERVICE_READ);
    for (const granted of Object.values(ROLE_WORKFLOW_PERMISSIONS)) {
      expect(granted).not.toContain('icd10:write');
      expect(granted).not.toContain('medication:write');
    }
  });

  it('does not give patients catalog-search permissions', () => {
    expect(ROLE_WORKFLOW_PERMISSIONS.PATIENT).not.toContain(PERMISSIONS.ICD10_READ);
    expect(ROLE_WORKFLOW_PERMISSIONS.PATIENT).not.toContain(PERMISSIONS.MEDICATION_READ);
  });

  it('describes every permission it defines', () => {
    for (const name of Object.values(PERMISSIONS)) {
      expect(PERMISSION_DESCRIPTIONS[name]).toBeTruthy();
    }
  });
});
