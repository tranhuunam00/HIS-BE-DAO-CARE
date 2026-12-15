import { ConflictException } from '@nestjs/common';
import { PATIENT_VISIT_STATUS } from '../../../../../common/constants/workflow.constants';
import { ALLERGEN_TYPE, CLINICAL_MESSAGES, MEDICAL_RECORD_STATUS } from '../../../domain/constants/clinical.constants';
import { SavePrescriptionUseCase } from '../prescription.use-cases';
import { FakeClinicalRepository } from './fake-clinical.repository';

describe('SavePrescriptionUseCase (kê đơn + kiểm tra dị ứng)', () => {
  let repo: FakeClinicalRepository;
  let useCase: SavePrescriptionUseCase;

  beforeEach(() => {
    repo = new FakeClinicalRepository();
    repo.visits.set('v1', { id: 'v1', patientId: 'p1', status: PATIENT_VISIT_STATUS.IN_CONCLUSION, currentDoctorId: 'doc1' });
    repo.medications = [
      { id: 'm-amlo', name: 'Amlodipin', activeIngredient: 'Amlodipine', concentration: '5mg', unit: 'viên', routeOfAdministration: 'ORAL' },
      { id: 'm-amox', name: 'Amoxicillin', activeIngredient: 'Amoxicillin', concentration: '500mg', unit: 'viên', routeOfAdministration: 'ORAL' },
    ];
    useCase = new SavePrescriptionUseCase(repo);
  });

  it('snapshots catalog data and accepts off-catalog drugs', async () => {
    const result = await useCase.execute('v1', {
      note: ' Uống sau ăn ',
      items: [
        { medicationId: 'm-amlo', quantity: 14, dosage: 'Sáng 1 viên', days: 14 },
        { medicationName: 'Siro ho thảo dược', unit: 'chai', quantity: 1 },
      ],
    });
    expect(result.note).toBe('Uống sau ăn');
    expect(result.items).toEqual([
      expect.objectContaining({
        medicationId: 'm-amlo', medicationName: 'Amlodipin', activeIngredient: 'Amlodipine', concentration: '5mg', unit: 'viên', route: 'ORAL', quantity: 14,
      }),
      expect.objectContaining({ medicationId: null, medicationName: 'Siro ho thảo dược', unit: 'chai', quantity: 1 }),
    ]);
    expect(repo.prescriptions.get('v1')!.doctorId).toBe('doc1');
  });

  it('replaces all items on each save and keeps the same prescription', async () => {
    const first = await useCase.execute('v1', { items: [{ medicationId: 'm-amlo', quantity: 14 }] });
    const second = await useCase.execute('v1', { items: [{ medicationId: 'm-amox', quantity: 10 }] });
    expect(second.id).toBe(first.id);
    expect(second.items.map((i) => i.medicationName)).toEqual(['Amoxicillin']);
  });

  it('rejects the same catalog drug on two lines', async () => {
    await expect(
      useCase.execute('v1', { items: [{ medicationId: 'm-amox', quantity: 14 }, { medicationId: 'm-amox', quantity: 1 }] }),
    ).rejects.toThrow(CLINICAL_MESSAGES.DUPLICATE_MEDICATION);
    expect(repo.prescriptions.get('v1')).toBeUndefined();
  });

  it('rejects unknown catalog drugs and nameless off-catalog drugs', async () => {
    await expect(
      useCase.execute('v1', { items: [{ medicationId: '00000000-0000-0000-0000-000000000000', quantity: 1 }] }),
    ).rejects.toThrow(CLINICAL_MESSAGES.MEDICATION_NOT_FOUND);
    await expect(useCase.execute('v1', { items: [{ medicationName: ' ', quantity: 1 }] })).rejects.toThrow(
      CLINICAL_MESSAGES.MEDICATION_NAME_REQUIRED,
    );
  });

  it('409 with conflicts when a drug matches a drug allergy, and saves nothing', async () => {
    repo.allergies.push({
      id: 'a1', patientId: 'p1', allergen: 'Amoxicillin', allergenType: ALLERGEN_TYPE.DRUG, reaction: null, severity: 'SEVERE', note: null,
    });
    const attempt = useCase.execute('v1', {
      items: [{ medicationId: 'm-amlo', quantity: 14 }, { medicationId: 'm-amox', quantity: 10 }],
    });
    await expect(attempt).rejects.toBeInstanceOf(ConflictException);
    const error = await attempt.catch((e: ConflictException) => e.getResponse() as any);
    expect(error.conflicts).toEqual([
      { itemIndex: 1, medicationName: 'Amoxicillin', allergyId: 'a1', allergen: 'Amoxicillin', severity: 'SEVERE' },
    ]);
    expect(repo.prescriptions.has('v1')).toBe(false);
  });

  it('allows the conflicting drug when the doctor gives an override reason', async () => {
    repo.allergies.push({
      id: 'a1', patientId: 'p1', allergen: 'Amoxicillin', allergenType: ALLERGEN_TYPE.DRUG, reaction: null, severity: null, note: null,
    });
    const result = await useCase.execute('v1', {
      items: [{ medicationId: 'm-amox', quantity: 10, allergyOverrideReason: 'Đã test da âm tính 15/12' }],
    });
    expect(result.items[0].allergyOverrideReason).toBe('Đã test da âm tính 15/12');
  });

  it('blocks changes after the record is finalized or the visit is closed', async () => {
    repo.records.set('v1', {
      id: 'r1', visitId: 'v1', patientId: 'p1', doctorId: 'doc1', subjective: null, objective: null, assessment: null, plan: null,
      advice: null, followUpDate: null, followUpNote: null, status: MEDICAL_RECORD_STATUS.FINALIZED, finalizedAt: new Date(),
      finalizedByUserId: 'u', diagnoses: [],
    });
    await expect(useCase.execute('v1', { items: [] })).rejects.toThrow(CLINICAL_MESSAGES.RECORD_FINALIZED);

    repo.records.clear();
    repo.visits.set('v1', { ...repo.visits.get('v1')!, status: PATIENT_VISIT_STATUS.CANCELLED });
    await expect(useCase.execute('v1', { items: [] })).rejects.toThrow(CLINICAL_MESSAGES.VISIT_CLOSED);
  });
});
