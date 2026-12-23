import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RealtimeGateway } from '../../../realtime/presentation/ws/realtime.gateway';
import { formatMedicationName } from '../../../clinical/domain/policies/medical-record.policy';
import { nowClinicTime, todayIsoDate } from '../../../../common/database/sequence.helpers';
import { PATIENT_VISIT_STATUS } from '../../../../common/constants/workflow.constants';
import {
  FOLLOW_UP_CALL_DELAY_HOURS,
  FOLLOW_UP_CALL_LOOKBACK_DAYS,
  POST_VISIT_JOB_INTERVAL_MS,
  medicationReminderText,
  medicationsForSlot,
  slotDueAt,
  type PrescribedItem,
} from '../../domain/policies/post-visit.policy';

/** Loại thông báo app nhận (app mở đúng màn hình theo type) */
export const POST_VISIT_NOTIFICATION = {
  MED_REMINDER: 'MED_REMINDER',
  VISIT_SURVEY: 'VISIT_SURVEY',
} as const;

/** Chỉ nhắc thuốc cho đơn kê trong ngần này ngày (tránh quét cả lịch sử) */
const MED_PRESCRIPTION_LOOKBACK_DAYS = 30;
const SURVEY_BATCH = 50;
const UUID_PATTERN = '^[0-9a-fA-F-]{36}$';

/** Postgres + TypeORM: UPDATE/DELETE … RETURNING trả về [rows, rowCount]; INSERT/SELECT trả về rows */
export function returnedRows<T>(raw: unknown): T[] {
  if (Array.isArray(raw) && raw.length === 2 && Array.isArray(raw[0]) && typeof raw[1] === 'number') return raw[0] as T[];
  return Array.isArray(raw) ? (raw as T[]) : [];
}

/**
 * Mục 2.6 – chạy mỗi 5 phút:
 * 1) tạo việc "gọi hỏi thăm 48h" cho lượt khám vừa xong;
 * 2) gửi mời đánh giá buổi khám (1 lần / lượt khám);
 * 3) nhắc uống thuốc đúng buổi nếu chưa bấm "Đã uống" (1 lần / buổi / người bệnh).
 * Mọi bước chống trùng bằng ràng buộc DB nên chạy nhiều tiến trình vẫn an toàn.
 * Tắt bằng POST_VISIT_JOB_DISABLED=true.
 */
@Injectable()
export class PostVisitJobService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostVisitJobService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly gateway: RealtimeGateway,
  ) {}

  onModuleInit() {
    if (process.env.POST_VISIT_JOB_DISABLED === 'true' || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), POST_VISIT_JOB_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      await this.createFollowUpCalls();
      await this.sendSurveys();
      await this.sendMedicationReminders(now);
    } catch (err) {
      this.logger.error(`Theo dõi sau khám lỗi: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async createFollowUpCalls(): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO "his"."follow_up_calls" ("visit_id", "patient_id", "branch_id", "doctor_id", "due_at")
       SELECT v."id", v."patient_id", v."branch_id",
              CASE WHEN v."current_doctor_id"::text ~ $4 THEN v."current_doctor_id"::text::uuid END,
              v."updated_at" + make_interval(hours => $2)
       FROM "his"."patient_visits" v
       WHERE v."status" = $1 AND v."updated_at" >= now() - make_interval(days => $3)
       ON CONFLICT ("visit_id") DO NOTHING`,
      [PATIENT_VISIT_STATUS.COMPLETED, FOLLOW_UP_CALL_DELAY_HOURS, FOLLOW_UP_CALL_LOOKBACK_DAYS, UUID_PATTERN],
    );
  }

  async sendSurveys(): Promise<void> {
    // Đánh dấu trước rồi mới gửi: lỡ gửi lỗi thì thôi, không spam người bệnh
    const raw: unknown = await this.dataSource.query(
      `UPDATE "his"."follow_up_calls" c SET "survey_sent_at" = now()
       FROM "his"."patient_visits" v
       WHERE v."id" = c."visit_id" AND c."id" IN (
         SELECT "id" FROM "his"."follow_up_calls" WHERE "survey_sent_at" IS NULL
         ORDER BY "created_at" LIMIT $1 FOR UPDATE SKIP LOCKED)
       RETURNING c."visit_id", c."patient_id", v."visit_code"`,
      [SURVEY_BATCH],
    );
    const claimed = returnedRows<{ visit_id: string; patient_id: string; visit_code: string | null }>(raw);
    for (const row of claimed) {
      await this.gateway
        .notifyPatient(row.patient_id, {
          type: POST_VISIT_NOTIFICATION.VISIT_SURVEY,
          title: 'Bạn thấy buổi khám thế nào?',
          body: `Dành 30 giây đánh giá lượt khám${row.visit_code ? ` ${row.visit_code}` : ''} để phòng khám phục vụ tốt hơn.`,
          visitId: row.visit_id,
        })
        .catch((err: Error) => this.logger.warn(`Gửi mời đánh giá lỗi: ${err.message}`));
    }
  }

  async sendMedicationReminders(now: Date): Promise<void> {
    const slot = slotDueAt(nowClinicTime(now));
    if (!slot) return;
    const doseDate = todayIsoDate(now);
    const rows: Array<{
      patient_id: string;
      prescribed_date: string;
      medication_name: string;
      concentration: string | null;
      instruction: string | null;
      days: number | null;
    }> = await this.dataSource.query(
      `WITH latest AS (
         SELECT DISTINCT ON (p."patient_id") p."id", p."patient_id", to_char(p."created_at", 'YYYY-MM-DD') AS prescribed_date
         FROM "his"."prescriptions" p
         JOIN "his"."medical_records" mr ON mr."visit_id" = p."visit_id" AND mr."status" = 'FINALIZED'
         WHERE p."created_at" >= now() - make_interval(days => $1)
         ORDER BY p."patient_id", p."created_at" DESC)
       SELECT l."patient_id", l.prescribed_date, i."medication_name", i."concentration",
              COALESCE(i."dosage", i."note") AS instruction, i."days"
       FROM latest l JOIN "his"."prescription_items" i ON i."prescription_id" = l."id"
       WHERE NOT EXISTS (SELECT 1 FROM "his"."medication_reminder_logs" r
                         WHERE r."patient_id" = l."patient_id" AND r."dose_date" = $2 AND r."slot" = $3)
       ORDER BY l."patient_id", i."sort_order"`,
      [MED_PRESCRIPTION_LOOKBACK_DAYS, doseDate, slot.slot],
    );
    const byPatient = new Map<string, { date: string; items: PrescribedItem[] }>();
    for (const r of rows) {
      const entry = byPatient.get(r.patient_id) ?? { date: r.prescribed_date, items: [] };
      entry.items.push({
        name: formatMedicationName(r.medication_name, r.concentration),
        instruction: r.instruction,
        days: r.days,
      });
      byPatient.set(r.patient_id, entry);
    }
    for (const [patientId, { date, items }] of byPatient) {
      const due = medicationsForSlot(items, date, doseDate, slot.slot);
      if (!due.length) continue;
      const taken: Array<{ medication_name: string }> = await this.dataSource.query(
        `SELECT "medication_name" FROM "his"."medication_intakes" WHERE "patient_id" = $1 AND "dose_date" = $2 AND "slot" = $3`,
        [patientId, doseDate, slot.slot],
      );
      const takenSet = new Set(taken.map((t) => t.medication_name));
      const pending = due.filter((name) => !takenSet.has(name));
      if (!pending.length) continue;
      const claimed: unknown[] = await this.dataSource.query(
        `INSERT INTO "his"."medication_reminder_logs" ("patient_id", "dose_date", "slot") VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING RETURNING "patient_id"`,
        [patientId, doseDate, slot.slot],
      );
      if (!claimed.length) continue;
      const text = medicationReminderText(slot.label, pending);
      await this.gateway
        .notifyPatient(patientId, { type: POST_VISIT_NOTIFICATION.MED_REMINDER, ...text, slot: slot.slot, doseDate })
        .catch((err: Error) => this.logger.warn(`Gửi nhắc thuốc lỗi: ${err.message}`));
    }
  }
}
