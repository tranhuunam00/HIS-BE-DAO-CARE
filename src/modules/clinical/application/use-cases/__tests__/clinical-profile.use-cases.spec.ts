import { NotFoundException } from '@nestjs/common';
import { ALLERGEN_TYPE, ALLERGY_SEVERITY } from '../../../domain/constants/clinical.constants';
import {
  CreateAllergyUseCase,
  DeleteAllergyUseCase,
  GetClinicalProfileUseCase,
  UpdateAllergyUseCase,
  UpdateClinicalProfileUseCase,
} from '../clinical-profile.use-cases';
import { FakeClinicalRepository } from './fake-clinical.repository';

describe('Clinical profile use cases (tiền sử & dị ứng)', () => {
  let repo: FakeClinicalRepository;
  let getProfile: GetClinicalProfileUseCase;

  beforeEach(() => {
    repo = new FakeClinicalRepository();
    repo.patients.set('p1', { id: 'p1', medicalHistory: null, familyHistory: null });
    getProfile = new GetClinicalProfileUseCase(repo);
  });

  it('returns history and allergies of the patient', async () => {
    repo.allergies.push(
      { id: 'a1', patientId: 'p1', allergen: 'Penicillin', allergenType: ALLERGEN_TYPE.DRUG, reaction: null, severity: null, note: null },
      { id: 'a2', patientId: 'p2', allergen: 'Tôm', allergenType: ALLERGEN_TYPE.FOOD, reaction: null, severity: null, note: null },
    );
    const profile = await getProfile.execute('p1');
    expect(profile.patientId).toBe('p1');
    expect(profile.allergies.map((a) => a.id)).toEqual(['a1']);
  });

  it('404 when the patient does not exist', async () => {
    await expect(getProfile.execute('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(new CreateAllergyUseCase(repo).execute('missing', { allergen: 'X', allergenType: ALLERGEN_TYPE.DRUG })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates only the fields sent and trims empty text to null', async () => {
    repo.patients.set('p1', { id: 'p1', medicalHistory: 'THA 5 năm', familyHistory: 'Bố đột quỵ' });
    const update = new UpdateClinicalProfileUseCase(repo, getProfile);

    const result = await update.execute('p1', { familyHistory: '   ' });
    expect(result.medicalHistory).toBe('THA 5 năm');
    expect(result.familyHistory).toBeNull();
  });

  it('creates, updates and deletes an allergy', async () => {
    const created = await new CreateAllergyUseCase(repo).execute('p1', {
      allergen: '  Penicillin ',
      allergenType: ALLERGEN_TYPE.DRUG,
      reaction: 'Mề đay',
      severity: ALLERGY_SEVERITY.SEVERE,
    });
    expect(created).toMatchObject({ allergen: 'Penicillin', reaction: 'Mề đay', severity: 'SEVERE', note: null });

    const updated = await new UpdateAllergyUseCase(repo).execute('p1', created.id, { severity: null, note: 'Ghi nhận 2020' });
    expect(updated).toMatchObject({ allergen: 'Penicillin', reaction: 'Mề đay', severity: null, note: 'Ghi nhận 2020' });

    const deleted = await new DeleteAllergyUseCase(repo).execute('p1', created.id);
    expect(deleted.id).toBe(created.id);
    expect(repo.allergies).toHaveLength(0);
  });

  it('cannot touch an allergy of another patient', async () => {
    repo.allergies.push({ id: 'a9', patientId: 'p2', allergen: 'X', allergenType: ALLERGEN_TYPE.DRUG, reaction: null, severity: null, note: null });
    await expect(new UpdateAllergyUseCase(repo).execute('p1', 'a9', { note: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(new DeleteAllergyUseCase(repo).execute('p1', 'a9')).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.allergies).toHaveLength(1);
  });
});
