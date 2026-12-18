import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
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

export interface ConversationView extends CareConversationOrmEntity {
  patientName?: string | null;
  patientPhone?: string | null;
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
    return rows.map((r) => {
      const p = pMap.get(r.patientId);
      return {
        ...r,
        patientName: p?.fullName ?? null,
        patientPhone: p?.phone ?? null,
      };
    });
  }

  async openConversation(user: RequestUser, dto: OpenConversationDto): Promise<CareConversationOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    const inflight = this.openingConvLocks.get(dto.patientId);
    if (inflight) return inflight;

    const task = (async () => {
      const existing = await this.convRepo.findOne({
        where: { patientId: dto.patientId, status: 'OPEN' },
        order: { updatedAt: 'DESC' },
      });
      if (existing) return existing;

      const patient = await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id: dto.patientId });
      if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

      const conv = this.convRepo.create({
        patientId: dto.patientId,
        householdId: dto.householdId ?? null,
        branchId: dto.branchId ?? null,
        assignedStaffId: dto.assignedStaffId ?? null,
        title: dto.title?.trim() || `Chăm sóc · ${patient.fullName}`,
        status: 'OPEN',
      });
      return this.convRepo.save(conv);
    })().finally(() => {
      this.openingConvLocks.delete(dto.patientId);
    });

    this.openingConvLocks.set(dto.patientId, task);
    return task;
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
        kind: dto.kind ?? 'TEXT',
        content: dto.content.trim(),
        attachments: dto.attachments ?? [],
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
    const inflight = this.openingSessionLocks.get(patientId);
    if (inflight) return inflight;

    const task = (async () => {
      const active = await this.sessionRepo.findOne({
        where: { patientId, status: In(['WAITING', 'ACTIVE']) },
        order: { createdAt: 'DESC' },
      });
      if (active) return active;
      return this.createTelehealthSession(user, { patientId });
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
      return this.sessionRepo.find({
        where: { patientId: In(owned) },
        order: { createdAt: 'DESC' },
        take: 30,
      });
    }
    return this.sessionRepo.find({
      order: { createdAt: 'DESC' },
      take: 50,
    });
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

  async submitRating(
    user: RequestUser,
    dto: SubmitConsultationRatingDto,
  ): Promise<ConsultationRatingOrmEntity> {
    await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    const repo = this.dataSource.getRepository(ConsultationRatingOrmEntity);
    if (dto.telehealthSessionId) {
      const existing = await repo.findOneBy({ telehealthSessionId: dto.telehealthSessionId });
      if (existing) {
        existing.rating = dto.rating;
        existing.tags = dto.tags ?? [];
        existing.comment = dto.comment?.trim() || null;
        return repo.save(existing);
      }
    }
    if (dto.appointmentId) {
      const existing = await repo.findOneBy({ appointmentId: dto.appointmentId });
      if (existing) {
        existing.rating = dto.rating;
        existing.tags = dto.tags ?? [];
        existing.comment = dto.comment?.trim() || null;
        return repo.save(existing);
      }
    }
    return repo.save(
      repo.create({
        patientId: dto.patientId,
        doctorId: dto.doctorId ?? null,
        appointmentId: dto.appointmentId ?? null,
        telehealthSessionId: dto.telehealthSessionId ?? null,
        rating: dto.rating,
        tags: dto.tags ?? [],
        comment: dto.comment?.trim() || null,
        createdBy: user.sub,
      }),
    );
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

  private async findUserIdsForPatient(patientId: string): Promise<string[]> {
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
