import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { createHmac, randomBytes } from 'crypto';
import {
  CareConversationOrmEntity,
  CareMessageOrmEntity,
  ConsultationRatingOrmEntity,
  PushTokenOrmEntity,
  TelehealthSessionOrmEntity,
} from '../../infrastructure/database/realtime.entities';
import {
  CreateTelehealthSessionDto,
  EndTelehealthSessionDto,
  OpenConversationDto,
  RegisterPushTokenDto,
  SendMessageDto,
  SubmitConsultationRatingDto,
} from '../dtos/realtime.dto';
import {
  PatientAccessService,
  type RequestUser,
} from '../../../reception/infrastructure/services/patient-access.service';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { UserOrmEntity } from '../../../auth/infrastructure/database/user.entity';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { FcmPushService } from '../../infrastructure/services/fcm-push.service';
import { TelehealthConsentService } from './telehealth-consent.service';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';

const VISIT_NOT_FOUND_MESSAGE = 'Không tìm thấy lượt khám của người bệnh này';

export interface ConversationView extends CareConversationOrmEntity {
  patientName?: string | null;
  patientPhone?: string | null;
  assignedStaffName?: string | null;
  assignedStaffAvatar?: string | null;
}

@Injectable()
export class RealtimeService {
  private readonly openingConvLocks = new Map<string, Promise<CareConversationOrmEntity>>();
  private readonly openingSessionLocks = new Map<string, Promise<TelehealthSessionOrmEntity>>();

  constructor(
    @InjectRepository(CareConversationOrmEntity)
    private readonly convRepo: Repository<CareConversationOrmEntity>,
    @InjectRepository(CareMessageOrmEntity)
    private readonly msgRepo: Repository<CareMessageOrmEntity>,
    @InjectRepository(TelehealthSessionOrmEntity)
    private readonly sessionRepo: Repository<TelehealthSessionOrmEntity>,
    @InjectRepository(PushTokenOrmEntity)
    private readonly tokenRepo: Repository<PushTokenOrmEntity>,
    private readonly dataSource: DataSource,
    private readonly patientAccess: PatientAccessService,
    private readonly fcmPush: FcmPushService,
    @Optional() private readonly consentService?: TelehealthConsentService,
  ) {}

  private isPatient(user: RequestUser): boolean {
    return this.patientAccess.isPatient(user);
  }

  private async resolveSenderName(user: RequestUser & { staffName?: string | null; email?: string; username?: string }): Promise<string> {
    if (user.staffName) return user.staffName;
    const acc = await this.dataSource.getRepository(UserOrmEntity).findOneBy({ id: user.sub });
    return acc?.username || acc?.email || (this.isPatient(user) ? 'Người bệnh' : 'Nhân viên D-CARE');
  }

  async listConversations(user: RequestUser, branchId?: string): Promise<ConversationView[]> {
    let rows: CareConversationOrmEntity[];
    if (this.isPatient(user)) {
      const owned = await this.patientAccess.getOwnedPatientIds(user);
      if (!owned.length) return [];
      rows = await this.convRepo.find({
        where: { patientId: In(owned) },
        order: { lastMessageAt: 'DESC', updatedAt: 'DESC' },
      });
    } else {
      const qb = this.convRepo.createQueryBuilder('c');
      if (branchId) {
        qb.where('(c.branchId = :branchId OR c.branchId IS NULL)', { branchId });
      }
      qb.orderBy('c.lastMessageAt', 'DESC', 'NULLS LAST').addOrderBy('c.updatedAt', 'DESC');
      rows = await qb.take(100).getMany();
    }
    if (!rows.length) return [];
    const patients = await this.dataSource
      .getRepository(PatientOrmEntity)
      .findBy({ id: In([...new Set(rows.map((r) => r.patientId))]) });
    const pMap = new Map(patients.map((p) => [p.id, p]));
    const staffIds = [...new Set(rows.map((r) => r.assignedStaffId).filter((x): x is string => !!x))];
    const staff = staffIds.length
      ? await this.dataSource.getRepository(StaffOrmEntity).find({
          where: { id: In(staffIds) },
          select: { id: true, fullName: true, avatarUrl: true },
        })
      : [];
    const sMap = new Map(staff.map((s) => [s.id, s]));
    return rows.map((r) => {
      const p = pMap.get(r.patientId);
      const s = r.assignedStaffId ? sMap.get(r.assignedStaffId) : null;
      return {
        ...r,
        patientName: p?.fullName ?? null,
        patientPhone: p?.phone ?? null,
        assignedStaffName: s?.fullName ?? null,
        assignedStaffAvatar: s?.avatarUrl ?? null,
      };
    });
  }

  async findUserIdForStaff(staffId: string): Promise<string | null> {
    const s = await this.dataSource
      .getRepository(StaffOrmEntity)
      .findOne({ where: { id: staffId }, select: { id: true, userId: true } });
    return s?.userId ?? null;
  }

  /**
   * Mỗi người bệnh có thể chat riêng với từng người: bác sĩ gia đình, điều dưỡng, hoặc "Điều phối chung"
   * (assignedStaffId = null, mọi nhân viên trả lời). Nhân viên tự mở chat → hội thoại riêng của chính họ.
   */
  async openConversation(
    user: RequestUser & { staffId?: string | null },
    dto: OpenConversationDto,
  ): Promise<CareConversationOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    let staffId: string | null = dto.assignedStaffId ?? null;
    if (!staffId && !this.isPatient(user) && !dto.shared) {
      staffId = user.staffId ?? (await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId: user.sub }))?.id ?? null;
    }
    const lockKey = `${dto.patientId}:${staffId ?? 'shared'}`;
    const inflight = this.openingConvLocks.get(lockKey);
    if (inflight) return inflight;

    const task = (async () => {
      const existing = await this.convRepo.findOne({
        where: { patientId: dto.patientId, status: 'OPEN', assignedStaffId: staffId ?? IsNull() },
        order: { updatedAt: 'DESC' },
      });
      if (existing) return existing;

      const patient = await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id: dto.patientId });
      if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');
      const staff = staffId
        ? await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ id: staffId })
        : null;
      if (staffId && !staff) throw new NotFoundException('Không tìm thấy bác sĩ / nhân viên nhận tin');

      const conv = this.convRepo.create({
        patientId: dto.patientId,
        householdId: dto.householdId ?? null,
        branchId: dto.branchId ?? null,
        assignedStaffId: staffId,
        title: staff ? `${staff.fullName} · ${patient.fullName}` : dto.title?.trim() || `Điều phối · ${patient.fullName}`,
        status: 'OPEN',
      });
      return this.convRepo.save(conv);
    })().finally(() => {
      this.openingConvLocks.delete(lockKey);
    });

    this.openingConvLocks.set(lockKey, task);
    return task;
  }

  /** Chỉ nhận link http(s), tối đa 5 tệp (đường WebSocket không qua ValidationPipe) */
  sanitizeAttachments(list?: unknown): string[] {
    if (!Array.isArray(list)) return [];
    return list
      .filter((u): u is string => typeof u === 'string' && u.length <= 1000 && /^https?:\/\/\S+$/i.test(u))
      .slice(0, 5);
  }

  async assertCanAccessConversation(user: RequestUser, conversationId: string): Promise<CareConversationOrmEntity> {
    const conv = await this.convRepo.findOneBy({ id: conversationId });
    if (!conv) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    await this.patientAccess.assertCanAccessPatient(user, conv.patientId);
    return conv;
  }

  async listMessages(user: RequestUser, conversationId: string): Promise<CareMessageOrmEntity[]> {
    await this.assertCanAccessConversation(user, conversationId);
    return this.msgRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
      take: 200,
    });
  }

  async sendMessage(
    user: RequestUser & { staffName?: string | null },
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<{ message: CareMessageOrmEntity; conversation: CareConversationOrmEntity }> {
    const conv = await this.assertCanAccessConversation(user, conversationId);
    const senderIsPatient = this.isPatient(user);
    const senderName = await this.resolveSenderName(user);
    const now = new Date();

    const saved = await this.msgRepo.save(
      this.msgRepo.create({
        conversationId: conv.id,
        senderUserId: user.sub,
        senderRole: senderIsPatient ? 'PATIENT' : 'STAFF',
        senderName,
        kind: ['TEXT', 'IMAGE', 'FILE', 'CALL_LOG'].includes(dto.kind as string) ? (dto.kind as string) : 'TEXT',
        content: dto.content.trim().slice(0, 4000),
        attachments: this.sanitizeAttachments(dto.attachments),
      }),
    );

    conv.lastMessageAt = now;
    conv.lastMessagePreview = saved.content.slice(0, 180);
    if (senderIsPatient) {
      conv.unreadStaff += 1;
    } else {
      conv.unreadPatient += 1;
    }
    const updatedConv = await this.convRepo.save(conv);

    // Gửi FCM push nếu người nhận là bệnh nhân và hệ thống đã cấu hình Firebase
    if (!senderIsPatient) {
      const targetUserIds = await this.findUserIdsForPatient(conv.patientId);
      if (targetUserIds.length) {
        const tokens = await this.tokenRepo.find({
          where: { userId: In(targetUserIds), isActive: true },
        });
        if (tokens.length > 0) {
          await this.fcmPush.sendToTokens(
            tokens.map((t) => t.token),
            {
              title: `Tin nhắn từ ${senderName}`,
              body: saved.content.slice(0, 120),
              data: { type: 'CARE_CHAT', conversationId: conv.id },
            },
          );
        }
      }
    }

    return { message: saved, conversation: updatedConv };
  }

  async markConversationRead(user: RequestUser, conversationId: string): Promise<CareConversationOrmEntity> {
    const conv = await this.assertCanAccessConversation(user, conversationId);
    const senderIsPatient = this.isPatient(user);
    if (senderIsPatient) {
      conv.unreadPatient = 0;
    } else {
      conv.unreadStaff = 0;
    }
    await this.msgRepo
      .createQueryBuilder()
      .update(CareMessageOrmEntity)
      .set({ readAt: new Date() })
      .where('conversation_id = :id AND read_at IS NULL AND sender_role != :role', {
        id: conv.id,
        role: senderIsPatient ? 'PATIENT' : 'STAFF',
      })
      .execute();
    return this.convRepo.save(conv);
  }

  async createTelehealthSession(
    user: RequestUser,
    dto: CreateTelehealthSessionDto,
  ): Promise<TelehealthSessionOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    const patient = await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id: dto.patientId });
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    if (dto.appointmentId) {
      const existing = await this.sessionRepo.findOne({
        where: { appointmentId: dto.appointmentId },
        order: { createdAt: 'DESC' },
      });
      if (existing && existing.status !== 'ENDED') return existing;
    }

    const roomCode = `DCARE-${randomBytes(4).toString('hex').toUpperCase()}`;
    return this.sessionRepo.save(
      this.sessionRepo.create({
        roomCode,
        appointmentId: dto.appointmentId ?? null,
        patientId: dto.patientId,
        doctorId: dto.doctorId ?? null,
        status: 'WAITING',
        startedAt: null,
        endedAt: null,
        durationSeconds: null,
        callSummary: null,
        createdBy: user.sub,
      }),
    );
  }

  async getOrOpenPatientSession(user: RequestUser, patientId: string): Promise<TelehealthSessionOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    const consent = (await this.consentService?.requireConsentForPatient(user, patientId)) ?? null;
    const inflight = this.openingSessionLocks.get(patientId);
    if (inflight) return inflight;

    const task = (async () => {
      const active = await this.sessionRepo.findOne({
        where: { patientId, status: In(['WAITING', 'ACTIVE']) },
        order: { createdAt: 'DESC' },
      });
      const session = active ?? (await this.createTelehealthSession(user, { patientId }));
      if (consent && session.consentId !== consent.id) {
        session.consentId = consent.id;
        session.conditionName = consent.conditionName;
        await this.sessionRepo.update(session.id, { consentId: consent.id, conditionName: consent.conditionName });
      }
      return session;
    })().finally(() => {
      this.openingSessionLocks.delete(patientId);
    });

    this.openingSessionLocks.set(patientId, task);
    return task;
  }

  async assertCanAccessRoom(user: RequestUser, roomCode: string): Promise<TelehealthSessionOrmEntity> {
    const session = await this.sessionRepo.findOneBy({ roomCode });
    if (!session) throw new NotFoundException('Không tìm thấy phòng khám từ xa');
    await this.patientAccess.assertCanAccessPatient(user, session.patientId);
    return session;
  }

  async listTelehealthSessions(user: RequestUser): Promise<TelehealthSessionOrmEntity[]> {
    if (this.isPatient(user)) {
      const owned = await this.patientAccess.getOwnedPatientIds(user);
      if (!owned.length) return [];
      const own = await this.sessionRepo.find({
        where: { patientId: In(owned) },
        order: { createdAt: 'DESC' },
        take: 30,
      });
      return this.withChatCounts(own);
    }
    const rows = await this.sessionRepo.find({
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return this.withChatCounts(await this.withPatientInfo(rows));
  }

  private tableRef(name: string): string {
    const md = this.dataSource.entityMetadatas.find((m) => m.tableName === name);
    return md ? md.tablePath.split('.').map((x) => `"${x}"`).join('.') : `"${name}"`;
  }

  /**
   * Tin nhắn "trong cuộc gọi": mọi tin của các hội thoại thuộc người bệnh, gửi trong khoảng
   * từ lúc mở phòng tới lúc kết thúc (+30 giây để kịp gửi nốt tệp/tóm tắt).
   */
  private callWindowSql(s: string, m: string): string {
    return `${m}.created_at >= COALESCE(${s}.started_at, ${s}.created_at) - INTERVAL '5 seconds'
        AND ${m}.created_at <= COALESCE(${s}.ended_at, NOW()) + INTERVAL '30 seconds'`;
  }

  /** Số tin nhắn & tệp đã gửi trong từng cuộc gọi (hiện ở lịch sử Phòng Video / app) */
  private async withChatCounts<T extends { id: string }>(
    rows: T[],
  ): Promise<(T & { messageCount: number; fileCount: number })[]> {
    if (!rows.length) return [];
    const counts: { id: string; messages: string; files: string }[] = await this.dataSource.query(
      `SELECT s.id, COUNT(m.id) AS messages, COALESCE(SUM(jsonb_array_length(m.attachments)), 0) AS files
         FROM ${this.tableRef('telehealth_sessions')} s
         JOIN ${this.tableRef('care_conversations')} c ON c.patient_id = s.patient_id
         JOIN ${this.tableRef('care_messages')} m ON m.conversation_id = c.id AND ${this.callWindowSql('s', 'm')}
        WHERE s.id = ANY($1::uuid[])
        GROUP BY s.id`,
      [rows.map((r) => r.id)],
    );
    const map = new Map(counts.map((c) => [c.id, c]));
    return rows.map((r) => ({
      ...r,
      messageCount: Number(map.get(r.id)?.messages ?? 0),
      fileCount: Number(map.get(r.id)?.files ?? 0),
    }));
  }

  /** Lịch sử một cuộc gọi: thông tin phiên + tin nhắn/tệp trao đổi trong lúc gọi */
  async getSessionTranscript(user: RequestUser, sessionId: string) {
    const session = await this.sessionRepo.findOneBy({ id: sessionId });
    if (!session) throw new NotFoundException('Không tìm thấy cuộc gọi');
    await this.patientAccess.assertCanAccessPatient(user, session.patientId);
    const rows: Record<string, unknown>[] = await this.dataSource.query(
      `SELECT m.id, m.conversation_id, m.sender_role, m.sender_name, m.kind, m.content, m.attachments, m.created_at
         FROM ${this.tableRef('care_messages')} m
         JOIN ${this.tableRef('care_conversations')} c ON c.id = m.conversation_id
         JOIN ${this.tableRef('telehealth_sessions')} s ON s.id = $1
        WHERE c.patient_id = s.patient_id AND ${this.callWindowSql('s', 'm')}
        ORDER BY m.created_at ASC
        LIMIT 300`,
      [sessionId],
    );
    const messages = rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      senderRole: r.sender_role,
      senderName: r.sender_name,
      kind: r.kind,
      content: r.content,
      attachments: Array.isArray(r.attachments) ? r.attachments : [],
      createdAt: r.created_at,
    }));
    const doctor = session.doctorId
      ? await this.dataSource.getRepository(StaffOrmEntity).findOne({ where: { id: session.doctorId }, select: { id: true, fullName: true } })
      : null;
    const [withInfo] = await this.withPatientInfo([session]);
    return { session: { ...withInfo, doctorName: doctor?.fullName ?? null }, messages };
  }

  /** Bác sĩ đầu tiên vào phòng được ghi nhận là người khám (hiện ở lịch sử cuộc gọi) */
  async assignSessionDoctor(roomCode: string, staffId: string | null | undefined): Promise<void> {
    if (!staffId) return;
    await this.sessionRepo
      .createQueryBuilder()
      .update()
      .set({ doctorId: staffId })
      .where('room_code = :roomCode AND doctor_id IS NULL', { roomCode })
      .execute();
  }

  /** Gắn tên/SĐT người bệnh để màn bác sĩ hiển thị "ai đang gọi" thay vì chỉ mã phòng */
  private async withPatientInfo<T extends { patientId: string }>(
    rows: T[],
  ): Promise<(T & { patientName: string | null; patientPhone: string | null })[]> {
    if (!rows.length) return [];
    const patients = await this.dataSource
      .getRepository(PatientOrmEntity)
      .find({
        where: { id: In([...new Set(rows.map((r) => r.patientId))]) },
        select: { id: true, fullName: true, phone: true },
      });
    const pMap = new Map(patients.map((p) => [p.id, p]));
    return rows.map((r) => ({
      ...r,
      patientName: pMap.get(r.patientId)?.fullName ?? null,
      patientPhone: pMap.get(r.patientId)?.phone ?? null,
    }));
  }

  /** Phiên đang mở gần đây (dùng để báo lại cuộc gọi đang chờ khi bác sĩ vừa mở trang / kết nối lại) */
  async listOpenSessionsSince(minutes: number) {
    const since = new Date(Date.now() - minutes * 60_000);
    const rows = await this.sessionRepo
      .createQueryBuilder('s')
      .where('s.status IN (:...st)', { st: ['WAITING', 'ACTIVE'] })
      .andWhere('s.created_at >= :since', { since })
      .orderBy('s.created_at', 'DESC')
      .take(20)
      .getMany();
    return this.withPatientInfo(rows);
  }

  /**
   * ICE servers cho WebRTC. Chỉ có STUN thì gọi qua 4G/NAT đối xứng thường không có tiếng/hình.
   * - TURN tự dựng (coturn `--use-auth-secret`): đặt TURN_SECRET (+ TURN_URLS hoặc TURN_HOST) → mỗi lần gọi
   *   sinh mật khẩu có hạn theo chuẩn TURN REST API (username = "<hết hạn>:<userId>", HMAC-SHA1 base64).
   * - TURN dịch vụ ngoài với tài khoản cố định: TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL.
   */
  getIceServers(user?: { sub?: string } | null, now: number = Date.now()) {
    const servers: { urls: string | string[]; username?: string; credential?: string }[] = [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ];
    const secret = (process.env.TURN_SECRET || '').trim();
    const host = (process.env.TURN_HOST || '').trim();
    let turnUrls = (process.env.TURN_URLS || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (!turnUrls.length && secret && host) {
      turnUrls = [`turn:${host}:3478?transport=udp`, `turn:${host}:3478?transport=tcp`];
    }
    if (turnUrls.length && secret) {
      const ttl = Math.max(300, Number(process.env.TURN_TTL_SECONDS) || 12 * 3600);
      const expiresAt = Math.floor(now / 1000) + ttl;
      const username = `${expiresAt}:${user?.sub || 'dcare'}`;
      const credential = createHmac('sha1', secret).update(username).digest('base64');
      servers.push({ urls: turnUrls, username, credential });
    } else if (turnUrls.length) {
      servers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME || undefined,
        credential: process.env.TURN_CREDENTIAL || undefined,
      });
    }
    return { iceServers: servers, hasTurn: turnUrls.length > 0 };
  }

  async markSessionActive(roomCode: string): Promise<TelehealthSessionOrmEntity | null> {
    const session = await this.sessionRepo.findOneBy({ roomCode });
    if (!session) return null;
    if (session.status === 'WAITING') {
      session.status = 'ACTIVE';
      session.startedAt = session.startedAt ?? new Date();
      return this.sessionRepo.save(session);
    }
    return session;
  }

  async endTelehealthSession(
    user: RequestUser,
    id: string,
    dto: EndTelehealthSessionDto,
  ): Promise<TelehealthSessionOrmEntity> {
    const session = await this.sessionRepo.findOneBy({ id });
    if (!session) throw new NotFoundException('Không tìm thấy phiên khám từ xa');
    await this.patientAccess.assertCanAccessPatient(user, session.patientId);
    if (session.status === 'ENDED') return session;

    const endedAt = new Date();
    const startRef = session.startedAt ?? session.createdAt;
    session.status = 'ENDED';
    session.endedAt = endedAt;
    session.durationSeconds = Math.max(0, Math.round((endedAt.getTime() - startRef.getTime()) / 1000));
    if (dto.callSummary?.trim()) session.callSummary = dto.callSummary.trim();
    return this.sessionRepo.save(session);
  }

  async registerPushToken(user: RequestUser, dto: RegisterPushTokenDto): Promise<PushTokenOrmEntity> {
    if (!user?.sub) throw new BadRequestException('Thiếu thông tin tài khoản');
    const existing = await this.tokenRepo.findOne({
      where: { userId: user.sub, token: dto.token },
    });
    if (existing) {
      existing.platform = dto.platform;
      existing.isActive = true;
      existing.lastSeenAt = new Date();
      return this.tokenRepo.save(existing);
    }
    return this.tokenRepo.save(
      this.tokenRepo.create({
        userId: user.sub,
        platform: dto.platform,
        token: dto.token,
        isActive: true,
        lastSeenAt: new Date(),
      }),
    );
  }

  getPushStatus() {
    return this.fcmPush.getStatus();
  }

  private async syncDoctorFiveStarRate(doctorId: string | null | undefined): Promise<void> {
    if (!doctorId) return;
    try {
      const summary = await this.getRatingSummary(doctorId);
      if (summary.total > 0) {
        await this.dataSource.query(
          `INSERT INTO "his"."staff_public_profiles" ("staff_id", "five_star_rate", "updated_at")
           VALUES ($1, $2, NOW())
           ON CONFLICT ("staff_id") DO UPDATE SET "five_star_rate" = EXCLUDED."five_star_rate", "updated_at" = NOW()`,
          [doctorId, summary.fiveStarRate],
        );
      }
    } catch {
      /* không làm gián đoạn phản hồi đánh giá nếu đồng bộ bảng hồ sơ lỗi */
    }
  }

  async submitRating(
    user: RequestUser,
    dto: SubmitConsultationRatingDto,
  ): Promise<ConsultationRatingOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    const repo = this.dataSource.getRepository(ConsultationRatingOrmEntity);
    let saved: ConsultationRatingOrmEntity | null = null;
    if (dto.visitId) {
      const visit = await this.findPatientVisit(dto.patientId, dto.visitId);
      dto.doctorId = dto.doctorId ?? visit.doctorId ?? undefined;
      const existing = await repo.findOneBy({ visitId: dto.visitId });
      if (existing) {
        existing.rating = dto.rating;
        existing.tags = dto.tags ?? [];
        existing.comment = dto.comment?.trim() || null;
        saved = await repo.save(existing);
      }
    }
    if (!saved && dto.telehealthSessionId) {
      const existing = await repo.findOneBy({ telehealthSessionId: dto.telehealthSessionId });
      if (existing) {
        existing.rating = dto.rating;
        existing.tags = dto.tags ?? [];
        existing.comment = dto.comment?.trim() || null;
        saved = await repo.save(existing);
      }
    }
    if (!saved && dto.appointmentId) {
      const existing = await repo.findOneBy({ appointmentId: dto.appointmentId });
      if (existing) {
        existing.rating = dto.rating;
        existing.tags = dto.tags ?? [];
        existing.comment = dto.comment?.trim() || null;
        saved = await repo.save(existing);
      }
    }
    if (!saved) {
      saved = await repo.save(
        repo.create({
          patientId: dto.patientId,
          doctorId: dto.doctorId ?? null,
          appointmentId: dto.appointmentId ?? null,
          telehealthSessionId: dto.telehealthSessionId ?? null,
          visitId: dto.visitId ?? null,
          rating: dto.rating,
          tags: dto.tags ?? [],
          comment: dto.comment?.trim() || null,
          createdBy: user.sub,
        }),
      );
    }
    await this.syncDoctorFiveStarRate(saved.doctorId ?? dto.doctorId);
    return saved;
  }

  /** Đánh giá người bệnh đã gửi cho 1 lượt khám (rating = null nếu chưa đánh giá; trả object để client không phải đọc body rỗng) */
  async getVisitRating(user: RequestUser, patientId: string, visitId: string) {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    await this.findPatientVisit(patientId, visitId);
    const r = await this.dataSource.getRepository(ConsultationRatingOrmEntity).findOneBy({ visitId });
    return { visitId, rating: r?.rating ?? null, tags: r?.tags ?? [], comment: r?.comment ?? null, createdAt: r?.createdAt ?? null };
  }

  /** Lượt khám phải thuộc đúng người bệnh – chặn đánh giá hộ lượt khám của người khác */
  private async findPatientVisit(patientId: string, visitId: string): Promise<{ doctorId: string | null }> {
    const rows: Array<{ doctor_id: string | null }> = await this.dataSource.query(
      `SELECT CASE WHEN "current_doctor_id"::text ~ '^[0-9a-fA-F-]{36}$' THEN "current_doctor_id"::text END AS doctor_id
       FROM "his"."patient_visits" WHERE "id" = $1 AND "patient_id" = $2`,
      [visitId, patientId],
    );
    if (!rows.length) throw new NotFoundException(VISIT_NOT_FOUND_MESSAGE);
    return { doctorId: rows[0].doctor_id };
  }

  async getRatingSummary(doctorId?: string) {
    const repo = this.dataSource.getRepository(ConsultationRatingOrmEntity);
    const qb = repo.createQueryBuilder('r').orderBy('r.created_at', 'DESC');
    if (doctorId) qb.where('r.doctor_id = :doctorId', { doctorId });
    const rows = await qb.take(100).getMany();
    const total = rows.length;
    const avgRating = total
      ? Math.round((rows.reduce((sum, r) => sum + Number(r.rating || 0), 0) / total) * 10) / 10
      : 0;
    const fiveStarCount = rows.filter((r) => r.rating === 5).length;
    return {
      total,
      avgRating,
      fiveStarRate: total ? Math.round((fiveStarCount / total) * 100) : 0,
      recent: rows.slice(0, 10),
    };
  }

  /**
   * Lịch sử hoạt động của một người bệnh để họ xem lại trên web/app:
   * cuộc gọi khám từ xa, kết quả đã trả, lịch khám (đặt/đổi/hủy), tin nhắn bác sĩ.
   * Ghép từ dữ liệu sẵn có (không cần bảng mới), mới nhất lên trước.
   */
  async getPatientActivity(user: RequestUser, patientId: string, limit = 80) {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    const t = (name: string) => {
      const md = this.dataSource.entityMetadatas.find((m) => m.tableName === name);
      return md ? md.tablePath.split('.').map((x) => `"${x}"`).join('.') : `"${name}"`;
    };
    const q = (sql: string, params: unknown[]) => this.dataSource.query(sql, params);
    const [calls, results, appts, chats] = await Promise.all([
      q(
        `SELECT id, room_code, status, created_at, started_at, ended_at, duration_seconds, call_summary
           FROM ${t('telehealth_sessions')} WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 30`,
        [patientId],
      ),
      q(
        `SELECT oi.id, oi.updated_at, oi.result_notes, s.name AS service_name, o.visit_id
           FROM ${t('order_items')} oi
           JOIN ${t('orders')} o ON o.id = oi.order_id
           LEFT JOIN ${t('services')} s ON s.id = oi.service_id
          WHERE o.patient_id = $1 AND oi.result_status = 'COMPLETED'
          ORDER BY oi.updated_at DESC LIMIT 30`,
        [patientId],
      ),
      q(
        `SELECT a.id, a.appointment_date, a.start_time, a.status, a.created_at, a.updated_at,
                a.cancel_reason, a.cancelled_at, a.cancelled_by_patient, a.notes,
                st.full_name AS doctor_name, b.name AS branch_name
           FROM ${t('appointments')} a
           LEFT JOIN ${t('staff')} st ON st.id = a.doctor_id
           LEFT JOIN ${t('branches')} b ON b.id = a.branch_id
          WHERE a.patient_id = $1 ORDER BY a.updated_at DESC LIMIT 30`,
        [patientId],
      ),
      q(
        `SELECT m.id, m.content, m.sender_name, m.created_at, m.conversation_id, m.read_at
           FROM ${t('care_messages')} m
           JOIN ${t('care_conversations')} c ON c.id = m.conversation_id
          WHERE c.patient_id = $1 AND m.sender_role <> 'PATIENT'
          ORDER BY m.created_at DESC LIMIT 30`,
        [patientId],
      ),
    ]);
    const dd = (d: unknown) => {
      if (!d) return '';
      // Cột kiểu date về dạng Date lúc 0h giờ máy chủ: đọc theo giờ địa phương, không qua UTC (lệch 1 ngày)
      if (d instanceof Date) {
        const p2 = (n: number) => String(n).padStart(2, '0');
        return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
      }
      const [y, m, day] = String(d).slice(0, 10).split('-');
      return `${day}/${m}/${y}`;
    };
    const mmss = (sec: number | null) =>
      sec == null ? '' : `${Math.floor(sec / 60)} phút ${String(sec % 60).padStart(2, '0')} giây`;
    const items: {
      id: string;
      kind: 'CALL' | 'RESULT' | 'APPOINTMENT' | 'CHAT';
      title: string;
      body: string;
      at: string;
      status?: string;
      ref?: Record<string, unknown>;
    }[] = [];
    const callCounts = new Map(
      (await this.withChatCounts(calls.map((c: { id: string }) => ({ id: c.id })))).map((x) => [x.id, x]),
    );
    for (const c of calls) {
      const cc = callCounts.get(c.id);
      const chatNote = cc && (cc.messageCount || cc.fileCount)
        ? `${cc.messageCount} tin nhắn${cc.fileCount ? `, ${cc.fileCount} tệp` : ''}`
        : '';
      const missed = c.status === 'ENDED' && (!c.duration_seconds || c.duration_seconds < 5);
      items.push({
        id: `call-${c.id}`,
        kind: 'CALL',
        title: c.status !== 'ENDED' ? 'Cuộc gọi khám từ xa đang mở' : missed ? 'Cuộc gọi khám từ xa không kết nối' : 'Khám từ xa với bác sĩ',
        body: [c.duration_seconds ? `Thời lượng ${mmss(c.duration_seconds)}` : '', chatNote, c.call_summary || '']
          .filter(Boolean)
          .join(' · '),
        at: new Date(c.ended_at || c.created_at).toISOString(),
        status: missed ? 'MISSED' : c.status,
        ref: { sessionId: c.id, roomCode: c.room_code, messageCount: cc?.messageCount ?? 0, fileCount: cc?.fileCount ?? 0 },
      });
    }
    for (const r of results) {
      items.push({
        id: `result-${r.id}`,
        kind: 'RESULT',
        title: `Có kết quả: ${r.service_name || 'Dịch vụ'}`,
        body: r.result_notes ? String(r.result_notes).slice(0, 160) : 'Xem chi tiết trong hồ sơ khám',
        at: new Date(r.updated_at).toISOString(),
        ref: { visitId: r.visit_id },
      });
    }
    for (const a of appts) {
      const when = `${String(a.start_time || '').slice(0, 5)} ngày ${dd(a.appointment_date)}`;
      const where = [a.doctor_name, a.branch_name].filter(Boolean).join(' · ');
      const cancelled = a.status === 'CANCELLED';
      items.push({
        id: `appt-${a.id}`,
        kind: 'APPOINTMENT',
        title: cancelled
          ? `Lịch khám ${when} đã hủy${a.cancelled_by_patient ? ' (bạn hủy)' : ''}`
          : a.status === 'CHECKED_IN'
            ? `Đã đến khám ${when}`
            : a.status === 'CONFIRMED'
              ? `Lịch khám ${when} đã xác nhận`
              : `Đã đặt lịch khám ${when}`,
        body: cancelled && a.cancel_reason ? `Lý do: ${a.cancel_reason}` : where,
        at: new Date(a.cancelled_at || a.updated_at || a.created_at).toISOString(),
        status: a.status,
        ref: { appointmentId: a.id },
      });
    }
    for (const m of chats) {
      items.push({
        id: `chat-${m.id}`,
        kind: 'CHAT',
        title: `Tin nhắn từ ${m.sender_name}`,
        body: String(m.content || '').slice(0, 160),
        at: new Date(m.created_at).toISOString(),
        status: m.read_at ? 'READ' : 'UNREAD',
        ref: { conversationId: m.conversation_id },
      });
    }
    items.sort((x, y) => (x.at < y.at ? 1 : -1));
    return items.slice(0, limit);
  }

  /** Push FCM tới app người bệnh (khi máy chủ đã cấu hình Firebase); lỗi push không làm hỏng nghiệp vụ */
  async pushToPatient(
    patientId: string,
    payload: { title: string; body: string; data?: Record<string, string> },
  ): Promise<void> {
    try {
      const userIds = await this.findUserIdsForPatient(patientId);
      if (!userIds.length) return;
      const tokens = await this.tokenRepo.find({ where: { userId: In(userIds), isActive: true } });
      if (!tokens.length) return;
      await this.fcmPush.sendToTokens(tokens.map((t) => t.token), payload);
    } catch {
      /* bỏ qua lỗi push */
    }
  }

  async findUserIdsForPatient(patientId: string): Promise<string[]> {
    const patient = await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id: patientId });
    if (!patient) return [];
    const qb = this.dataSource
      .getRepository(UserOrmEntity)
      .createQueryBuilder('u')
      .leftJoin('u.role', 'r')
      .select('u.id', 'id')
      .where('r.name = :patientRole', { patientRole: PATIENT_ROLE_NAME });
    const checks: string[] = [];
    if (patient.email) checks.push('LOWER(u.email) = :email');
    if (patient.phone) {
      checks.push('u.username = :phone');
      checks.push('u.email = :syntheticEmail');
    }
    if (!checks.length) return [];
    qb.andWhere(`(${checks.join(' OR ')})`, {
      email: patient.email?.trim().toLowerCase() ?? '',
      phone: patient.phone?.trim() ?? '',
      syntheticEmail: `${patient.phone?.trim() ?? ''}@hisdaocare.com`,
    });
    const rows = await qb.getRawMany<{ id: string }>();
    return rows.map((r) => r.id);
  }
}
