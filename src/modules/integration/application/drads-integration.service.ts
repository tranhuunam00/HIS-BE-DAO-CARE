import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
} from '../../../common/constants/workflow.constants';
import { UpdateOrderItemUseCase } from '../../billing/application/use-cases/update-order-item.use-case';
import {
  DRADS_ALLOWED_STAFF_TITLES,
  DRADS_CASE_STATUS,
  DRADS_EVENT_TYPE,
  DRADS_FINAL_STATUSES,
  DRADS_SERVICE_CATEGORY,
  DRADS_STARTED_STATUSES,
  INTEGRATION_MESSAGES,
  INTEGRATION_SYSTEM,
  MAPPING_ENTITY,
} from '../domain/integration.constants';
import {
  ExternalOrderOrmEntity,
  ExternalOrderResultOrmEntity,
  IntegrationInboundEventOrmEntity,
  IntegrationMappingOrmEntity,
  IntegrationSystemOrmEntity,
} from '../infrastructure/database/integration.entity';
import {
  DradsCaseResult,
  DradsCaseState,
  DradsClient,
} from '../infrastructure/drads/drads.client';
import { verifySignature } from '../infrastructure/drads/drads-signature';
import { buildDradsFacility } from '../domain/facility';
import { DradsAttachmentService } from './drads-attachment.service';
import { pickAccessionNo } from '../domain/accession-no';

/** Thứ tự trạng thái để không lùi trạng thái khi sự kiện đến không theo thứ tự. */
const STATUS_RANK: Record<string, number> = {
  [DRADS_CASE_STATUS.NEW]: 1,
  [DRADS_CASE_STATUS.CONSULTATION]: 2,
  [DRADS_CASE_STATUS.IN_PROCESSING]: 3,
  [DRADS_CASE_STATUS.READ_DONE]: 4,
  [DRADS_CASE_STATUS.WAIT_VERIFY]: 5,
  [DRADS_CASE_STATUS.VERIFIED]: 6,
  [DRADS_CASE_STATUS.CANCELLED]: 7,
};

interface OrderItemContext {
  item_id: string;
  item_status: string;
  is_paid: boolean;
  item_created_at: Date;
  order_id: string;
  order_code: string;
  seq: string;
  service_id: string;
  service_code: string;
  service_name: string;
  category: string;
  patient_code: string;
  patient_name: string;
  gender: string | null;
  dob: string | null;
  cccd: string | null;
  phone: string | null;
  reason: string | null;
  branch_id: string | null;
  assessment: string | null;
  branch_name: string | null;
  branch_address_detail: string | null;
  branch_district: string | null;
  branch_province: string | null;
  branch_hotline: string | null;
}

interface StaffContext {
  id: string;
  staff_code: string | null;
  full_name: string;
  title: string;
  academic_title: string | null;
  degree: string | null;
}

export interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
  body: unknown;
}

const header = (
  h: WebhookRequest['headers'],
  name: string,
): string | undefined => {
  const v = h[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
};

/** Ngày sinh đọc từ DB dạng chuỗi YYYY-MM-DD; không đi qua Date để không lùi 1 ngày theo múi giờ. */
const toIsoDate = (d: string | null): string | null =>
  d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;

/** Đường dẫn webhook (sau tiền tố api/v1) dùng để kiểm chữ ký. */
export const DRADS_WEBHOOK_PATH = '/api/v1/integrations/drads/webhook';

@Injectable()
export class DradsIntegrationService {
  private readonly logger = new Logger(DradsIntegrationService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(IntegrationSystemOrmEntity)
    private readonly systems: Repository<IntegrationSystemOrmEntity>,
    @InjectRepository(IntegrationMappingOrmEntity)
    private readonly mappings: Repository<IntegrationMappingOrmEntity>,
    @InjectRepository(ExternalOrderOrmEntity)
    private readonly externalOrders: Repository<ExternalOrderOrmEntity>,
    @InjectRepository(ExternalOrderResultOrmEntity)
    private readonly results: Repository<ExternalOrderResultOrmEntity>,
    @InjectRepository(IntegrationInboundEventOrmEntity)
    private readonly inbound: Repository<IntegrationInboundEventOrmEntity>,
    private readonly client: DradsClient,
    private readonly updateOrderItem: UpdateOrderItemUseCase,
    private readonly attachments: DradsAttachmentService,
  ) {}

  // ───────────── [Đọc]: mở D-RADS cho bác sĩ

  async openReadSession(userId: string, orderItemId: string) {
    if (!this.client.isConfigured())
      throw new ServiceUnavailableException(
        INTEGRATION_MESSAGES.NOT_CONFIGURED,
      );
    const staff = await this.findStaff(userId);
    if (!staff) throw new ForbiddenException(INTEGRATION_MESSAGES.NO_STAFF);
    if (
      !(DRADS_ALLOWED_STAFF_TITLES as readonly string[]).includes(staff.title)
    ) {
      throw new ForbiddenException(INTEGRATION_MESSAGES.ONLY_DOCTOR);
    }

    const ctx = await this.findOrderItem(orderItemId);
    if (!ctx) throw new NotFoundException(INTEGRATION_MESSAGES.ITEM_NOT_FOUND);
    if (ctx.category !== DRADS_SERVICE_CATEGORY)
      throw new BadRequestException(INTEGRATION_MESSAGES.NOT_IMAGING);
    if (ctx.item_status === ORDER_ITEM_STATUS.CANCELLED)
      throw new BadRequestException(INTEGRATION_MESSAGES.CANCELLED);
    if (!ctx.is_paid)
      throw new BadRequestException(INTEGRATION_MESSAGES.NOT_PAID);
    await this.assertEnabledForBranch(ctx.branch_id);

    const mapping = await this.mappings.findOne({
      where: {
        systemCode: INTEGRATION_SYSTEM.DRADS,
        entityType: MAPPING_ENTITY.SERVICE,
        localId: ctx.service_id,
      },
    });
    const examPartCode =
      typeof mapping?.extra?.examPartCode === 'string'
        ? mapping.extra.examPartCode
        : null;
    if (!mapping || !examPartCode)
      throw new BadRequestException(INTEGRATION_MESSAGES.NO_MAPPING);

    let eo = await this.externalOrders.findOne({
      where: { systemCode: INTEGRATION_SYSTEM.DRADS, orderItemId: ctx.item_id },
    });
    // Mã phiếu cấp 1 lần cho mỗi dòng chỉ định; dòng mới không dùng lại số đã cấp
    const accessionNo =
      eo?.accessionNo ??
      pickAccessionNo(
        ctx.order_code,
        Number(ctx.seq),
        await this.usedAccessionNos(ctx.order_code),
      );
    const indication =
      [ctx.reason, ctx.assessment ? `Chẩn đoán: ${ctx.assessment}` : null]
        .filter(Boolean)
        .join(' · ') || null;

    const session = await this.client.openReadSession({
      order: {
        externalOrderId: ctx.item_id,
        accessionNo,
        serviceCode: ctx.service_code,
        serviceName: ctx.service_name,
        templateServiceCode: mapping.externalCode,
        examPartCode,
        indication,
        orderedAt: new Date(ctx.item_created_at).toISOString(),
      },
      patient: {
        externalPatientId: ctx.patient_code,
        fullName: ctx.patient_name,
        gender: ctx.gender || 'OTHER',
        dob: toIsoDate(ctx.dob),
        nationalId: ctx.cccd || null,
        phone: ctx.phone || null,
      },
      staff: {
        externalUserCode: staff.staff_code || staff.id,
        fullName: staff.full_name,
        role: staff.title,
        academicTitle: staff.academic_title,
        degree: staff.degree,
      },
      facility: buildDradsFacility(ctx),
    });

    if (!eo)
      eo = this.externalOrders.create({
        systemCode: INTEGRATION_SYSTEM.DRADS,
        orderItemId: ctx.item_id,
        accessionNo,
      });
    eo.externalCaseId = String(session.caseId);
    if (
      !eo.externalStatus ||
      (STATUS_RANK[session.status ?? ''] ?? 0) >=
        (STATUS_RANK[eo.externalStatus] ?? 0)
    ) {
      eo.externalStatus = session.status;
      eo.externalStatusLabel = session.statusLabel;
    }
    eo.lastLaunchedByStaffId = staff.id;
    eo.lastLaunchedAt = new Date();
    eo.lastError = null;
    await this.externalOrders.save(eo);

    return {
      launchUrl: session.launchUrl,
      expiresAt: session.expiresAt,
      externalStatus: eo.externalStatus,
      externalStatusLabel: eo.externalStatusLabel,
    };
  }

  private async assertEnabledForBranch(branchId: string | null) {
    const sys = await this.systems.findOne({
      where: { code: INTEGRATION_SYSTEM.DRADS },
    });
    const branches = sys?.enabledBranchIds ?? [];
    if (
      !sys?.isEnabled ||
      (branches.length > 0 && (!branchId || !branches.includes(branchId)))
    ) {
      throw new ForbiddenException(INTEGRATION_MESSAGES.DISABLED);
    }
  }

  private async usedAccessionNos(orderCode: string): Promise<string[]> {
    const rows: { accession_no: string }[] = await this.db.query(
      `SELECT accession_no FROM his.external_orders
        WHERE system_code = $1 AND accession_no LIKE $2`,
      [INTEGRATION_SYSTEM.DRADS, `${orderCode}-%`],
    );
    return rows.map((r) => r.accession_no);
  }

  private async findStaff(userId: string): Promise<StaffContext | null> {
    const rows: StaffContext[] = await this.db.query(
      `SELECT id, staff_code, full_name, title, academic_title, degree
         FROM his.staff WHERE user_id = $1 AND is_active = true LIMIT 1`,
      [userId],
    );
    return rows[0] ?? null;
  }

  private async findOrderItem(
    orderItemId: string,
  ): Promise<OrderItemContext | null> {
    const rows: OrderItemContext[] = await this.db.query(
      `SELECT oi.id AS item_id, oi.status AS item_status, oi.is_paid, oi.created_at AS item_created_at,
              o.id AS order_id, o.order_code,
              (SELECT COUNT(*) FROM his.order_items x WHERE x.order_id = o.id AND x.created_at <= oi.created_at)::text AS seq,
              s.id AS service_id, s.code AS service_code, s.name AS service_name, s.category,
              p.patient_code, p.full_name AS patient_name, p.gender, p.dob::text AS dob, p.cccd, p.phone,
              v.reason, v.branch_id,
              b.name AS branch_name, b.address_detail AS branch_address_detail,
              b.district AS branch_district, b.province AS branch_province, b.hotline AS branch_hotline,
              (SELECT mr.assessment FROM his.medical_records mr WHERE mr.visit_id = o.visit_id LIMIT 1) AS assessment
         FROM his.order_items oi
         JOIN his.orders o ON o.id = oi.order_id
         JOIN his.services s ON s.id = oi.service_id
         JOIN his.patients p ON p.id = o.patient_id
         LEFT JOIN his.patient_visits v ON v.id = o.visit_id
         LEFT JOIN his.branches b ON b.id = v.branch_id
        WHERE oi.id = $1`,
      [orderItemId],
    );
    return rows[0] ?? null;
  }

  // ───────────── Trạng thái cho Worklist

  /** Kết nối đang bật cho chi nhánh (rỗng = mọi chi nhánh) và đã có cấu hình máy chủ. */
  async isEnabledForBranch(
    branchId: string | null | undefined,
  ): Promise<boolean> {
    if (!this.client.isConfigured()) return false;
    const sys = await this.systems.findOne({
      where: { code: INTEGRATION_SYSTEM.DRADS },
    });
    const branches = sys?.enabledBranchIds ?? [];
    return (
      !!sys?.isEnabled &&
      (branches.length === 0 || (!!branchId && branches.includes(branchId)))
    );
  }

  async getWorklistStates(orderItemIds: string[], branchId?: string) {
    return {
      enabled: await this.isEnabledForBranch(branchId),
      items: await this.getItemStates(orderItemIds),
    };
  }

  async getItemStates(orderItemIds: string[]) {
    if (!orderItemIds.length) return [];
    const eos = await this.externalOrders.find({
      where: {
        systemCode: INTEGRATION_SYSTEM.DRADS,
        orderItemId: In(orderItemIds),
      },
    });
    const latest = new Map<string, ExternalOrderResultOrmEntity>();
    if (eos.length) {
      const rs = await this.results.find({
        where: { externalOrderId: In(eos.map((e) => e.id)) },
        order: { version: 'DESC' },
      });
      for (const r of rs)
        if (!latest.has(r.externalOrderId)) latest.set(r.externalOrderId, r);
    }
    return eos.map((e) => {
      const r = latest.get(e.id);
      return {
        orderItemId: e.orderItemId,
        accessionNo: e.accessionNo,
        externalStatus: e.externalStatus,
        externalStatusLabel: e.externalStatusLabel,
        resultVersion: e.resultVersion,
        lastError: e.lastError,
        lastEventAt: e.lastEventAt,
        result: r
          ? {
              version: r.version,
              findingsText: r.findingsText,
              conclusion: r.conclusion,
              recommendation: r.recommendation,
              reader: r.reader,
              approvedAt: r.approvedAt,
            }
          : null,
      };
    });
  }

  // ───────────── Sự kiện D-RADS gửi về

  async handleWebhook(req: WebhookRequest) {
    const ok = verifySignature({
      secret: process.env.DRADS_WEBHOOK_SECRET,
      timestamp: header(req.headers, 'x-timestamp'),
      signature: header(req.headers, 'x-signature'),
      method: 'POST',
      path: DRADS_WEBHOOK_PATH,
      body: req.rawBody,
    });
    if (!ok)
      throw new UnauthorizedException(INTEGRATION_MESSAGES.BAD_SIGNATURE);

    const event = req.body as {
      eventId?: string;
      type?: string;
      data?: DradsCaseState;
    };
    if (!event?.eventId || !event.type || !event.data?.externalOrderId) {
      throw new BadRequestException(
        'Sự kiện thiếu eventId / type / data.externalOrderId',
      );
    }
    const inserted: Array<{ event_id: string }> = await this.db.query(
      `INSERT INTO his.integration_inbound_events (event_id, system_code, type, payload)
       VALUES ($1, $2, $3, $4) ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
      [
        event.eventId,
        INTEGRATION_SYSTEM.DRADS,
        event.type,
        JSON.stringify(event),
      ],
    );
    if (!inserted.length) return { duplicate: true };

    const data =
      event.type === DRADS_EVENT_TYPE.CANCELLED
        ? { ...event.data, status: DRADS_CASE_STATUS.CANCELLED }
        : event.data;
    try {
      const applied = await this.applyCaseState(data);
      return { applied };
    } catch (err) {
      // Xử lý lỗi -> bỏ đánh dấu đã nhận để lần D-RADS gửi lại được xử lý (không bị coi là trùng)
      await this.inbound.delete({ eventId: event.eventId });
      throw err;
    }
  }

  /**
   * Áp trạng thái/kết quả ca D-RADS vào dòng chỉ định. Dùng chung cho webhook và job đối soát.
   * Trả false nếu không có dòng nối (ca không do D-CARE mở).
   */
  async applyCaseState(state: DradsCaseState): Promise<boolean> {
    const eo = await this.externalOrders.findOne({
      where: {
        systemCode: INTEGRATION_SYSTEM.DRADS,
        orderItemId: state.externalOrderId,
      },
    });
    if (!eo) {
      this.logger.warn(
        `Sự kiện D-RADS cho chỉ định không có liên kết: ${state.externalOrderId}`,
      );
      return false;
    }
    const incomingRank = STATUS_RANK[state.status ?? ''] ?? 0;
    if (incomingRank >= (STATUS_RANK[eo.externalStatus ?? ''] ?? 0)) {
      eo.externalStatus = state.status;
      eo.externalStatusLabel = state.statusLabel;
    }
    if (state.caseId) eo.externalCaseId = String(state.caseId);
    eo.lastEventAt = new Date();

    const item = await this.loadItem(eo.orderItemId);
    if (!item) return true;

    const result = state.result;
    if (result && result.version > eo.resultVersion) {
      // Lần xử lý trước có thể đã lưu bản này rồi lỗi ở bước sau: ghi đè cùng bản, không tạo dòng trùng.
      // resultVersion chỉ được lưu ở cuối, nên lần gửi lại luôn làm tiếp được phần còn thiếu.
      const saved = await this.results.findOne({
        where: { externalOrderId: eo.id, version: result.version },
      });
      await this.results.save(
        this.results.create({
          ...(saved ? { id: saved.id } : {}),
          externalOrderId: eo.id,
          version: result.version,
          findingsText: result.findingsText || null,
          conclusion: result.conclusion || null,
          recommendation: result.recommendation || null,
          reader: result.doctor ? { ...result.doctor } : null,
          approvedAt: result.approvedAt ? new Date(result.approvedAt) : null,
          raw: { ...result },
        }),
      );
      // Phiếu PDF của phiên bản này -> bucket riêng tư (lỗi thì ném để D-RADS gửi lại sự kiện)
      await this.attachments.syncFromResult(eo, result);
      eo.resultVersion = result.version;
      if (item.status !== ORDER_ITEM_STATUS.CANCELLED) {
        await this.writeResult(item, result);
      }
    } else if (
      DRADS_STARTED_STATUSES.includes(state.status ?? '') &&
      item.status === ORDER_ITEM_STATUS.PENDING &&
      item.is_paid
    ) {
      await this.updateOrderItem.execute(item.order_id, item.id, {
        status: ORDER_ITEM_STATUS.IN_PROGRESS,
      });
    }
    await this.externalOrders.save(eo);
    return true;
  }

  private async loadItem(orderItemId: string) {
    const rows: Array<{
      id: string;
      order_id: string;
      status: string;
      is_paid: boolean;
    }> = await this.db.query(
      `SELECT id, order_id, status, is_paid FROM his.order_items WHERE id = $1`,
      [orderItemId],
    );
    return rows[0] ?? null;
  }

  /** Ghi kết quả qua đúng luồng cập nhật dịch vụ (lượt khám tự chuyển trạng thái như khi nhập tay). */
  private async writeResult(
    item: { id: string; order_id: string; is_paid: boolean },
    result: DradsCaseResult,
  ) {
    if (!item.is_paid) return;
    let performedById: string | null | undefined;
    if (result.doctor?.externalUserCode) {
      const rows: Array<{ id: string }> = await this.db.query(
        `SELECT id FROM his.staff WHERE staff_code = $1 OR id::text = $1 LIMIT 1`,
        [result.doctor.externalUserCode],
      );
      performedById = rows[0]?.id;
    }
    await this.updateOrderItem.execute(item.order_id, item.id, {
      status: ORDER_ITEM_STATUS.COMPLETED,
      resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED,
      resultNotes: formatResultNotes(result),
      ...(performedById ? { performedById } : {}),
    });
  }

  // ───────────── Job đồng bộ (DradsSyncService gọi)

  /** Chỉ định đã hủy bên D-CARE mà ca D-RADS còn mở -> gửi hủy. */
  async pushCancellations(limit: number) {
    const rows: Array<{ id: string; order_item_id: string }> =
      await this.db.query(
        `SELECT eo.id, eo.order_item_id FROM his.external_orders eo
         JOIN his.order_items oi ON oi.id = eo.order_item_id
        WHERE eo.system_code = $1 AND oi.status = $2
          AND (eo.external_status IS NULL OR eo.external_status <> ALL($3))
        LIMIT $4`,
        [
          INTEGRATION_SYSTEM.DRADS,
          ORDER_ITEM_STATUS.CANCELLED,
          [...DRADS_FINAL_STATUSES],
          limit,
        ],
      );
    for (const row of rows) {
      try {
        const state = await this.client.cancelCase(
          row.order_item_id,
          'Hủy chỉ định trên D-CARE',
        );
        await this.externalOrders.update(row.id, {
          externalStatus: state.status,
          externalStatusLabel: state.statusLabel,
          cancelPending: false,
          lastError: null,
        });
      } catch (err) {
        await this.externalOrders.update(row.id, {
          cancelPending: true,
          lastError: (err as Error).message,
        });
      }
    }
  }

  /** Ca chưa xong, hoặc đã duyệt mà chưa nhận kết quả, lâu không có sự kiện -> hỏi lại D-RADS. */
  async reconcile(staleBefore: Date, limit: number) {
    const rows: Array<{ order_item_id: string }> = await this.db.query(
      `SELECT order_item_id FROM his.external_orders
        WHERE system_code = $1 AND external_case_id IS NOT NULL
          AND (external_status IS NULL OR external_status <> ALL($2)
               OR (external_status = $5 AND result_version = 0))
          AND COALESCE(last_event_at, last_launched_at, created_at) < $3
        ORDER BY updated_at LIMIT $4`,
      [
        INTEGRATION_SYSTEM.DRADS,
        [...DRADS_FINAL_STATUSES],
        staleBefore,
        limit,
        DRADS_CASE_STATUS.VERIFIED,
      ],
    );
    for (const row of rows) {
      try {
        const state = await this.client.getCase(row.order_item_id);
        await this.applyCaseState(state);
      } catch (err) {
        await this.externalOrders.update(
          {
            orderItemId: row.order_item_id,
            systemCode: INTEGRATION_SYSTEM.DRADS,
          },
          { lastError: (err as Error).message },
        );
      }
    }
  }
}

/** Nội dung ghi vào order_items.result_notes (kết luận là phần chính; mô tả chi tiết xem ở bản kết quả). */
export function formatResultNotes(result: DradsCaseResult): string {
  const doctor = result.doctor
    ? [
        result.doctor.academicTitle,
        result.doctor.degree,
        result.doctor.fullName,
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  return [
    result.conclusion ? `KẾT LUẬN: ${result.conclusion}` : null,
    result.recommendation ? `ĐỀ NGHỊ: ${result.recommendation}` : null,
    `(D-RADS${doctor ? ` · ${doctor}` : ''} · bản ${result.version})`,
  ]
    .filter(Boolean)
    .join('\n');
}
