import { PATIENT_VISIT_STATUS } from '../../../../../common/constants/workflow.constants';
import { ALLERGEN_TYPE, CLINICAL_MESSAGES, MEDICAL_RECORD_STATUS } from '../../constants/clinical.constants';
import { findAllergyConflicts, normalizeForMatch } from '../allergy-check.policy';
import {
  buildVisitClinicalSummary,
  formatMedicationName,
  getEditBlockReason,
  validateDiagnoses,
} from '../medical-record.policy';

describe('allergy-check.policy', () => {
  const penicillin = { id: 'a1', allergen: 'Penicillin', allergenType: ALLERGEN_TYPE.DRUG, severity: 'SEVERE' as const };
  const shrimp = { id: 'a2', allergen: 'Tôm', allergenType: ALLERGEN_TYPE.FOOD, severity: null };

  it('normalizes case, Vietnamese accents and spaces', () => {
    expect(normalizeForMatch('  Đường   HUYẾT ')).toBe('duong huyet');
    expect(normalizeForMatch(null)).toBe('');
  });

  it('flags a drug whose active ingredient contains the allergen, and same-class drugs (Amoxicillin is a penicillin)', () => {
    const conflicts = findAllergyConflicts(
      [{ medicationName: 'Augmentin 625mg', activeIngredient: 'Amoxicillin + Clavulanate', allergyOverrideReason: null },
       { medicationName: 'Pen V', activeIngredient: 'Phenoxymethylpenicillin', allergyOverrideReason: null }],
      [penicillin],
    );
    expect(conflicts).toEqual([
      { itemIndex: 0, medicationName: 'Augmentin 625mg', allergyId: 'a1', allergen: 'Penicillin', severity: 'SEVERE', drugClass: 'Penicillin' },
      { itemIndex: 1, medicationName: 'Pen V', allergyId: 'a1', allergen: 'Penicillin', severity: 'SEVERE' },
    ]);
  });

  it('cross-checks drug classes written in Vietnamese or as a class name', () => {
    const drug = (name: string, ingredient: string) => ({ medicationName: name, activeIngredient: ingredient, allergyOverrideReason: null });
    const allergy = (allergen: string) => [{ id: 'k', allergen, allergenType: ALLERGEN_TYPE.DRUG, severity: null }];
    expect(findAllergyConflicts([drug('Amoxicillin 500mg', 'Amoxicillin')], allergy('Penicilin'))).toHaveLength(1);
    expect(findAllergyConflicts([drug('Zinnat 500mg', 'Cefuroxime')], allergy('Cephalosporin'))).toHaveLength(1);
    expect(findAllergyConflicts([drug('Biseptol', 'Sulfamethoxazole + Trimethoprim')], allergy('Sulfa'))).toHaveLength(1);
    expect(findAllergyConflicts([drug('Ciprobay', 'Ciprofloxacin')], allergy('nhóm Quinolon'))).toHaveLength(1);
    expect(findAllergyConflicts([drug('Mobic', 'Meloxicam')], allergy('Thuốc kháng viêm không steroid'))).toHaveLength(1);
    // beta-lactam gồm cả penicillin và cephalosporin
    expect(findAllergyConflicts([drug('Ceftriaxone 1g', 'Ceftriaxone'), drug('Ampicillin', 'Ampicillin')], allergy('Beta-lactam'))).toHaveLength(2);
  });

  it('does not flag drugs outside the allergy class', () => {
    const items = [
      { medicationName: 'Paracetamol 500mg', activeIngredient: 'Paracetamol', allergyOverrideReason: null },
      { medicationName: 'Azithromycin 250mg', activeIngredient: 'Azithromycin', allergyOverrideReason: null },
      { medicationName: 'Metformin 500mg', activeIngredient: 'Metformin hydrochloride', allergyOverrideReason: null },
    ];
    expect(findAllergyConflicts(items, [penicillin])).toEqual([]);
  });

  it('matches regardless of accents and case', () => {
    const conflicts = findAllergyConflicts(
      [{ medicationName: 'Thuốc X', activeIngredient: 'ASPIRIN', allergyOverrideReason: null }],
      [{ id: 'a3', allergen: 'aspirín', allergenType: ALLERGEN_TYPE.DRUG, severity: null }],
    );
    expect(conflicts).toHaveLength(1);
  });

  it('ignores food allergies and items with an override reason', () => {
    const conflicts = findAllergyConflicts(
      [{ medicationName: 'Penicillin G', activeIngredient: 'Penicillin', allergyOverrideReason: 'Đã test da âm tính' },
       { medicationName: 'Tôm khô', activeIngredient: null, allergyOverrideReason: null }],
      [penicillin, shrimp],
    );
    expect(conflicts).toEqual([]);
  });

  it('does not substring-match very short allergens (only exact)', () => {
    const items = [{ medicationName: 'Vitamin C', activeIngredient: 'Ascorbic acid', allergyOverrideReason: null }];
    expect(findAllergyConflicts(items, [{ id: 'x', allergen: 'C', allergenType: ALLERGEN_TYPE.DRUG, severity: null }])).toEqual([]);
    expect(
      findAllergyConflicts(
        [{ medicationName: 'C', activeIngredient: null, allergyOverrideReason: null }],
        [{ id: 'x', allergen: 'c', allergenType: ALLERGEN_TYPE.DRUG, severity: null }],
      ),
    ).toHaveLength(1);
  });
});

describe('medical-record.policy', () => {
  describe('getEditBlockReason', () => {
    it('blocks closed visits', () => {
      expect(getEditBlockReason(PATIENT_VISIT_STATUS.COMPLETED, MEDICAL_RECORD_STATUS.DRAFT)).toBe(CLINICAL_MESSAGES.VISIT_CLOSED);
      expect(getEditBlockReason(PATIENT_VISIT_STATUS.CANCELLED, null)).toBe(CLINICAL_MESSAGES.VISIT_CLOSED);
    });
    it('blocks finalized records', () => {
      expect(getEditBlockReason(PATIENT_VISIT_STATUS.IN_CONCLUSION, MEDICAL_RECORD_STATUS.FINALIZED)).toBe(
        CLINICAL_MESSAGES.RECORD_FINALIZED,
      );
    });
    it('allows open visits with a draft or no record', () => {
      expect(getEditBlockReason(PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM, null)).toBeNull();
      expect(getEditBlockReason(PATIENT_VISIT_STATUS.WAITING_RESULTS, MEDICAL_RECORD_STATUS.DRAFT)).toBeNull();
    });
  });

  describe('validateDiagnoses', () => {
    it('rejects more than one primary diagnosis', () => {
      expect(validateDiagnoses([{ isPrimary: true }, { isPrimary: true }], false)).toBe(CLINICAL_MESSAGES.MULTIPLE_PRIMARY_DIAGNOSES);
    });
    it('requires a primary diagnosis only when asked', () => {
      expect(validateDiagnoses([{ isPrimary: false }], false)).toBeNull();
      expect(validateDiagnoses([{ isPrimary: false }], true)).toBe(CLINICAL_MESSAGES.PRIMARY_DIAGNOSIS_REQUIRED);
      expect(validateDiagnoses([], true)).toBe(CLINICAL_MESSAGES.PRIMARY_DIAGNOSIS_REQUIRED);
      expect(validateDiagnoses([{ isPrimary: false }, { isPrimary: true }], true)).toBeNull();
    });
  });

  describe('buildVisitClinicalSummary', () => {
    const record = {
      status: MEDICAL_RECORD_STATUS.FINALIZED,
      advice: 'Giảm muối',
      diagnoses: [
        { icd10Id: null, code: 'E78.5', name: 'Rối loạn lipid máu', isPrimary: false, note: null, sortOrder: 0 },
        { icd10Id: 'i', code: 'I10', name: 'Tăng huyết áp vô căn', isPrimary: true, note: null, sortOrder: 1 },
        { icd10Id: null, code: null, name: 'Đau đầu', isPrimary: false, note: null, sortOrder: 2 },
      ],
    };
    const prescription = {
      items: [
        {
          medicationId: 'm', medicationName: 'Amlodipin', activeIngredient: 'Amlodipine', concentration: '5mg', unit: 'viên',
          quantity: 14, dosage: 'Sáng 1 viên', days: 14, route: 'ORAL', note: null, allergyOverrideReason: null, sortOrder: 0,
        },
      ],
    };

    it('returns nothing for drafts or missing records (patients must not see drafts)', () => {
      const empty = { diagnosis: null, advice: null, prescriptions: [] };
      expect(buildVisitClinicalSummary(null, null)).toEqual(empty);
      expect(buildVisitClinicalSummary({ ...record, status: MEDICAL_RECORD_STATUS.DRAFT }, prescription)).toEqual(empty);
    });

    it('puts the primary diagnosis first and formats prescriptions for the patient app', () => {
      expect(buildVisitClinicalSummary(record, prescription)).toEqual({
        diagnosis: 'I10 - Tăng huyết áp vô căn; E78.5 - Rối loạn lipid máu; Đau đầu',
        advice: 'Giảm muối',
        prescriptions: [{ name: 'Amlodipin 5mg', instruction: 'Sáng 1 viên · 14 ngày', quantity: '14 viên' }],
      });
    });

    it('handles a finalized record without prescription', () => {
      expect(buildVisitClinicalSummary(record, null).prescriptions).toEqual([]);
    });
  });

  describe('formatMedicationName', () => {
    it('appends the concentration when the name has no strength', () => {
      expect(formatMedicationName('Amlodipin', '5mg')).toBe('Amlodipin 5mg');
      expect(formatMedicationName('Paracetamol', null)).toBe('Paracetamol');
    });

    it('does not repeat the strength already written in catalog names', () => {
      expect(formatMedicationName('Amlodipine 5mg', '5mg')).toBe('Amlodipine 5mg');
      expect(formatMedicationName('Augmentin 1g', '1000mg')).toBe('Augmentin 1g');
      expect(formatMedicationName('Betadine 10%', '10%')).toBe('Betadine 10%');
      expect(formatMedicationName('Vitamin D3 1000 IU', '1000IU')).toBe('Vitamin D3 1000 IU');
    });

    it('does not treat a number followed by a word as a strength', () => {
      expect(formatMedicationName('Siro ho 2 lần', '5ml')).toBe('Siro ho 2 lần 5ml');
    });
  });
});
