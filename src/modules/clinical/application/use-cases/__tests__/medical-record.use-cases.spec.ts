import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PATIENT_VISIT_STATUS } from '../../../../../common/constants/workflow.constants';
import {
  CLINICAL_MESSAGES,
  MEDICAL_RECORD_NEW_STATUS,
  MEDICAL_RECORD_STATUS,
} from '../../../domain/constants/clinical.constants';
import {
  FinalizeMedicalRecordUseCase,
  GetVisitMedicalRecordUseCase,
  ListPatientMedicalRecordsUseCase,
  SaveMedicalRecordUseCase,
} from '../medical-record.use-cases';
import { FakeClinicalRepository } from './fake-clinical.repository';

describe('Medical record use cases (bệnh án SOAP)', () => {
  let repo: FakeClinicalRepository;
  let save: SaveMedicalRecordUseCase;
  let finalize: FinalizeMedicalRecordUseCase;
  let get: GetVisitMedicalRecordUseCase;

  beforeEach(() => {
    repo = new FakeClinicalRepository();
    repo.visits.set('v1', { id: 'v1', patientId: 'p1', status: PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM, currentDoctorId: 'doc1' });
    repo.patients.set('p1', { id: 'p1', medicalHistory: null, familyHistory: null });
    repo.icd10 = [
      { id: 'icd-i10', code: 'I10', name: 'Tăng huyết áp vô căn' },
      { id: 'icd-e785', code: 'E78.5', name: 'Rối loạn lipid máu' },
    ];
    save = new SaveMedicalRecordUseCase(repo);
    finalize = new FinalizeMedicalRecordUseCase(repo);
    get = new GetVisitMedicalRecordUseCase(repo);
  });

  describe('GetVisitMedicalRecordUseCase', () => {
    it('returns an empty editable NEW record when nothing was saved yet', async () => {
      const result = await get.execute('v1');
      expect(result).toMatchObject({ id: null, status: MEDICAL_RECORD_NEW_STATUS, editable: true, doctorId: 'doc1', diagnoses: [], prescription: null });
    });

    it('404 for an unknown visit', async () => {
      await expect(get.execute('nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('hides drafts from patients (finalizedOnly)', async () => {
      await save.execute('v1', { subjective: 'Đau đầu' });
      const forPatient = await get.execute('v1', { finalizedOnly: true });
      expect(forPatient).toMatchObject({ status: MEDICAL_RECORD_NEW_STATUS, subjective: null, editable: false });
      const forStaff = await get.execute('v1');
      expect(forStaff).toMatchObject({ status: MEDICAL_RECORD_STATUS.DRAFT, subjective: 'Đau đầu' });
    });
  });

  describe('SaveMedicalRecordUseCase', () => {
    it('creates a draft with ICD-10 snapshot and the visit doctor', async () => {
      const result = await save.execute('v1', {
        subjective: ' Đau đầu vùng chẩm ',
        advice: 'Giảm muối',
        followUpDate: '2026-12-29',
        diagnoses: [
          { icd10Id: 'icd-i10', isPrimary: true },
          { name: 'Theo dõi rối loạn giấc ngủ', isPrimary: false },
        ],
      });
      expect(result).toMatchObject({
        status: MEDICAL_RECORD_STATUS.DRAFT,
        editable: true,
        doctorId: 'doc1',
        subjective: 'Đau đầu vùng chẩm',
        followUpDate: '2026-12-29',
      });
      expect(result.diagnoses).toEqual([
        expect.objectContaining({ icd10Id: 'icd-i10', code: 'I10', name: 'Tăng huyết áp vô căn', isPrimary: true }),
        expect.objectContaining({ icd10Id: null, code: null, name: 'Theo dõi rối loạn giấc ngủ', isPrimary: false }),
      ]);
    });

    it('keeps fields and diagnoses that are not sent', async () => {
      await save.execute('v1', { subjective: 'S1', plan: 'P1', diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await save.execute('v1', { plan: 'P2' });
      expect(result).toMatchObject({ subjective: 'S1', plan: 'P2' });
      expect(result.diagnoses).toHaveLength(1);
    });

    it('replaces diagnoses when sent (empty array clears them)', async () => {
      await save.execute('v1', { diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await save.execute('v1', { diagnoses: [] });
      expect(result.diagnoses).toEqual([]);
    });

    it('rejects two primary diagnoses, unknown ICD-10 and nameless free-text diagnosis', async () => {
      await expect(
        save.execute('v1', { diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }, { icd10Id: 'icd-e785', isPrimary: true }] }),
      ).rejects.toThrow(CLINICAL_MESSAGES.MULTIPLE_PRIMARY_DIAGNOSES);
      await expect(save.execute('v1', { diagnoses: [{ icd10Id: '00000000-0000-0000-0000-000000000000', isPrimary: true }] })).rejects.toThrow(
        CLINICAL_MESSAGES.ICD10_NOT_FOUND,
      );
      await expect(save.execute('v1', { diagnoses: [{ name: '  ', isPrimary: false }] })).rejects.toThrow(
        CLINICAL_MESSAGES.DIAGNOSIS_NAME_REQUIRED,
      );
    });

    it('rejects editing when the visit is closed', async () => {
      repo.visits.set('v1', { ...repo.visits.get('v1')!, status: PATIENT_VISIT_STATUS.COMPLETED });
      await expect(save.execute('v1', { subjective: 'x' })).rejects.toThrow(CLINICAL_MESSAGES.VISIT_CLOSED);
    });
  });

  describe('FinalizeMedicalRecordUseCase', () => {
    const now = new Date('2026-12-15T10:00:00Z');

    it('404 when there is no record yet', async () => {
      await expect(finalize.execute('v1', 'user1', now)).rejects.toThrow(CLINICAL_MESSAGES.RECORD_NOT_FOUND);
    });

    it('requires a primary diagnosis', async () => {
      await save.execute('v1', { diagnoses: [{ icd10Id: 'icd-e785', isPrimary: false }] });
      await expect(finalize.execute('v1', 'user1', now)).rejects.toThrow(CLINICAL_MESSAGES.PRIMARY_DIAGNOSIS_REQUIRED);
    });

    it('finalizes, keeps diagnoses, and then blocks further edits', async () => {
      await save.execute('v1', { assessment: 'THA chưa kiểm soát', diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await finalize.execute('v1', 'user1', now);
      expect(result).toMatchObject({ status: MEDICAL_RECORD_STATUS.FINALIZED, editable: false, finalizedAt: now });
      expect(result.diagnoses).toHaveLength(1);
      expect(repo.records.get('v1')!.finalizedByUserId).toBe('user1');

      await expect(save.execute('v1', { plan: 'x' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(finalize.execute('v1', 'user1', now)).rejects.toThrow(CLINICAL_MESSAGES.RECORD_FINALIZED);
    });
  });

  describe('Hẹn tái khám tự tạo khi hoàn tất (1.5)', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    const ref = { id: 'appt-1', appointmentCode: 'LH261222-0001', appointmentDate: '2026-12-22', startTime: '08:00' };

    it('có ngày tái khám -> tạo lịch và trả về trong kết quả', async () => {
      const scheduler = { scheduleFollowUp: jest.fn().mockResolvedValue(ref) };
      const useCase = new FinalizeMedicalRecordUseCase(repo, scheduler);
      await save.execute('v1', { followUpDate: '2026-12-22', followUpNote: 'Xem lại HA', diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await useCase.execute('v1', 'user1', now);
      expect(scheduler.scheduleFollowUp).toHaveBeenCalledWith(
        expect.objectContaining({ visitId: 'v1', patientId: 'p1', doctorId: 'doc1', followUpDate: '2026-12-22', followUpNote: 'Xem lại HA' }),
      );
      expect(result.followUpAppointment).toEqual(ref);
    });

    it('không có ngày tái khám hoặc ngày đã qua -> không tạo', async () => {
      const scheduler = { scheduleFollowUp: jest.fn() };
      const useCase = new FinalizeMedicalRecordUseCase(repo, scheduler);
      await save.execute('v1', { followUpDate: '2026-12-01', diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await useCase.execute('v1', 'user1', now);
      expect(scheduler.scheduleFollowUp).not.toHaveBeenCalled();
      expect(result.followUpAppointment).toBeNull();
    });

    it('tạo lịch lỗi vẫn hoàn tất bệnh án', async () => {
      const scheduler = { scheduleFollowUp: jest.fn().mockRejectedValue(new Error('DB down')) };
      const useCase = new FinalizeMedicalRecordUseCase(repo, scheduler);
      await save.execute('v1', { followUpDate: '2026-12-22', diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      const result = await useCase.execute('v1', 'user1', now);
      expect(result.status).toBe(MEDICAL_RECORD_STATUS.FINALIZED);
      expect(result.followUpAppointment).toBeNull();
    });
  });

  describe('ListPatientMedicalRecordsUseCase', () => {
    it('lists records; patients only get finalized ones', async () => {
      repo.visits.set('v2', { id: 'v2', patientId: 'p1', status: PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM, currentDoctorId: null });
      await save.execute('v1', { diagnoses: [{ icd10Id: 'icd-i10', isPrimary: true }] });
      await finalize.execute('v1', 'u');
      await save.execute('v2', { subjective: 'nháp' });

      const list = new ListPatientMedicalRecordsUseCase(repo);
      expect(await list.execute('p1', { finalizedOnly: false })).toHaveLength(2);
      const patientView = await list.execute('p1', { finalizedOnly: true });
      expect(patientView.map((r) => r.visitId)).toEqual(['v1']);
      await expect(list.execute('nobody', { finalizedOnly: false })).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
