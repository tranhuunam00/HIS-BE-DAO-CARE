import type { DataSource } from 'typeorm';
import { PostVisitJobService, POST_VISIT_NOTIFICATION } from '../post-visit-job.service';
import type { RealtimeGateway } from '../../../../realtime/presentation/ws/realtime.gateway';

// 01:05 UTC = 08:05 giờ VN → buổi sáng
const MORNING = new Date('2026-12-23T01:05:00Z');

function setup(opts: { taken?: string[]; alreadyLogged?: boolean; items?: Array<{ name: string; instruction: string | null; days: number | null }> }) {
  const items = opts.items ?? [
    { name: 'Paracetamol', instruction: 'Sáng 1 viên, tối 1 viên', days: 5 },
    { name: 'Vitamin C', instruction: 'Trưa 1 viên', days: 5 },
  ];
  const query = jest.fn(async (sql: string) => {
    if (sql.includes('WITH latest')) {
      return items.map((i) => ({ patient_id: 'p1', prescribed_date: '2026-12-21', medication_name: i.name, concentration: null, instruction: i.instruction, days: i.days }));
    }
    if (sql.includes('FROM "his"."medication_intakes"')) return (opts.taken ?? []).map((m) => ({ medication_name: m }));
    if (sql.includes('INSERT INTO "his"."medication_reminder_logs"')) return opts.alreadyLogged ? [] : [{ patient_id: 'p1' }];
    return [];
  });
  const notifyPatient = jest.fn().mockResolvedValue(undefined);
  const job = new PostVisitJobService({ query } as unknown as DataSource, { notifyPatient } as unknown as RealtimeGateway);
  return { job, query, notifyPatient };
}

describe('PostVisitJobService.sendMedicationReminders', () => {
  it('nhắc thuốc của buổi sáng chưa uống', async () => {
    const { job, notifyPatient } = setup({});
    await job.sendMedicationReminders(MORNING);
    expect(notifyPatient).toHaveBeenCalledWith('p1', expect.objectContaining({ type: POST_VISIT_NOTIFICATION.MED_REMINDER, slot: 'MORNING', doseDate: '2026-12-23' }));
    expect(notifyPatient.mock.calls[0][1].body).toContain('Paracetamol');
    expect(notifyPatient.mock.calls[0][1].body).not.toContain('Vitamin C');
  });

  it('đã bấm "Đã uống" thì không nhắc', async () => {
    const { job, notifyPatient } = setup({ taken: ['Paracetamol'] });
    await job.sendMedicationReminders(MORNING);
    expect(notifyPatient).not.toHaveBeenCalled();
  });

  it('tiến trình khác đã nhắc buổi này thì không gửi trùng', async () => {
    const { job, notifyPatient } = setup({ alreadyLogged: true });
    await job.sendMedicationReminders(MORNING);
    expect(notifyPatient).not.toHaveBeenCalled();
  });

  it('ngoài giờ buổi uống thì không truy vấn gì', async () => {
    const { job, query } = setup({});
    await job.sendMedicationReminders(new Date('2026-12-23T03:30:00Z')); // 10:30 VN
    expect(query).not.toHaveBeenCalled();
  });

  it('đơn đã hết số ngày thì không nhắc', async () => {
    const { job, notifyPatient } = setup({ items: [{ name: 'Paracetamol', instruction: 'Sáng 1 viên', days: 2 }] });
    await job.sendMedicationReminders(MORNING);
    expect(notifyPatient).not.toHaveBeenCalled();
  });

  it('chỉ lấy đơn của bệnh án đã hoàn tất (bản nháp bệnh nhân chưa thấy)', async () => {
    const { job, query } = setup({});
    await job.sendMedicationReminders(MORNING);
    expect(query.mock.calls[0][0]).toMatch(/"medical_records" mr ON mr\."visit_id" = p\."visit_id" AND mr\."status" = 'FINALIZED'/);
  });
});

describe('PostVisitJobService.sendSurveys', () => {
  it('gửi mời đánh giá kèm visitId cho lượt khám vừa nhận', async () => {
    const notifyPatient = jest.fn().mockResolvedValue(undefined);
    const query = jest.fn().mockResolvedValue([{ visit_id: 'v1', patient_id: 'p1', visit_code: 'LK001' }]);
    const job = new PostVisitJobService({ query } as unknown as DataSource, { notifyPatient } as unknown as RealtimeGateway);
    await job.sendSurveys();
    expect(notifyPatient).toHaveBeenCalledWith('p1', expect.objectContaining({ type: POST_VISIT_NOTIFICATION.VISIT_SURVEY, visitId: 'v1' }));
  });

  it('đọc đúng kết quả UPDATE … RETURNING của Postgres ([rows, rowCount])', async () => {
    const notifyPatient = jest.fn().mockResolvedValue(undefined);
    const query = jest.fn().mockResolvedValue([[{ visit_id: 'v2', patient_id: 'p2', visit_code: null }], 1]);
    const job = new PostVisitJobService({ query } as unknown as DataSource, { notifyPatient } as unknown as RealtimeGateway);
    await job.sendSurveys();
    expect(notifyPatient).toHaveBeenCalledTimes(1);
    expect(notifyPatient).toHaveBeenCalledWith('p2', expect.objectContaining({ visitId: 'v2' }));
  });
});
