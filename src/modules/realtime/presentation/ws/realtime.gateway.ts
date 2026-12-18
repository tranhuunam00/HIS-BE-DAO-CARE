import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import type { Server, Socket } from 'socket.io';
import { UserOrmEntity } from '../../../auth/infrastructure/database/user.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { RealtimeService } from '../../application/services/realtime.service';
import type {
  CareConversationOrmEntity,
  CareMessageOrmEntity,
  TelehealthSessionOrmEntity,
} from '../../infrastructure/database/realtime.entities';
import type { RequestUser } from '../../../reception/infrastructure/services/patient-access.service';

interface AuthedUser extends RequestUser {
  staffName?: string | null;
  staffId?: string | null;
  defaultBranchId?: string | null;
}

@WebSocketGateway({
  path: '/api/v1/socket.io',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly authPromises = new WeakMap<Socket, Promise<AuthedUser | null>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource,
    private readonly realtimeService: RealtimeService,
  ) {}

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string') {
      const [type, token] = header.split(' ');
      if (type === 'Bearer' && token) return token.trim();
    }
    return null;
  }

  private async authenticateClient(client: Socket): Promise<AuthedUser | null> {
    if (client.data?.user?.sub) return client.data.user as AuthedUser;
    try {
      const token = this.extractToken(client);
      if (!token) {
        client.disconnect(true);
        return null;
      }
      const payload = await this.jwtService.verifyAsync(token);
      const user = await this.dataSource.getRepository(UserOrmEntity).findOne({
        where: { id: payload.sub },
        relations: { role: true },
      });
      if (!user || !user.isActive || user.lockedAt) {
        client.disconnect(true);
        return null;
      }
      const staff = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId: user.id });
      const authed: AuthedUser = {
        sub: user.id,
        roleId: user.roleId,
        roleName: user.role?.name ?? null,
        staffName: staff?.fullName ?? null,
        staffId: staff?.id ?? null,
        defaultBranchId: user.defaultBranchId ?? null,
      };
      client.data.user = authed;
      await client.join(`user:${authed.sub}`);
      if (authed.roleName && authed.roleName !== PATIENT_ROLE_NAME) {
        await client.join('staff:all');
        if (authed.defaultBranchId) {
          await client.join(`staff:branch:${authed.defaultBranchId}`);
        }
      }
      return authed;
    } catch {
      client.disconnect(true);
      return null;
    }
  }

  handleConnection(client: Socket): void {
    const p = this.authenticateClient(client);
    this.authPromises.set(client, p);
    p.then((user) => {
      if (user && user.roleName !== PATIENT_ROLE_NAME) {
        return this.replayWaitingCalls(client);
      }
      return undefined;
    }).catch(() => undefined);
  }

  handleDisconnect(client: Socket): void {
    const rooms = [...client.rooms].filter((r) => r.startsWith('call:'));
    const isPatient = client.data?.user?.roleName === PATIENT_ROLE_NAME;
    for (const room of rooms) {
      const roomCode = room.slice(5);
      client.to(room).emit('rtc:peer-left', {
        roomCode,
        socketId: client.id,
      });
      if (isPatient) {
        this.server.to('staff:all').emit('telehealth:ended', { roomCode });
      }
    }
  }

  /** Đếm người bệnh / nhân viên đang có mặt trong phòng gọi */
  private async roomPresence(roomCode: string): Promise<{ patients: number; staff: number }> {
    const sockets = await this.server.in(`call:${roomCode}`).fetchSockets();
    let patients = 0;
    let staff = 0;
    for (const s of sockets) {
      if (s.data?.user?.roleName === PATIENT_ROLE_NAME) patients += 1;
      else staff += 1;
    }
    return { patients, staff };
  }

  /**
   * Bác sĩ mở trang (hoặc mất mạng rồi kết nối lại) SAU khi người bệnh đã gọi:
   * vẫn phải thấy "đang gọi" thay vì bỏ lỡ cuộc gọi.
   */
  private async replayWaitingCalls(client: Socket): Promise<void> {
    const open = await this.realtimeService.listOpenSessionsSince(30);
    for (const s of open) {
      const presence = await this.roomPresence(s.roomCode);
      if (presence.patients > 0 && presence.staff === 0) {
        client.emit('notification:new', this.waitingPayload(s, s.patientName, s.patientPhone));
      }
    }
  }

  private waitingPayload(
    session: Pick<TelehealthSessionOrmEntity, 'id' | 'roomCode' | 'patientId'>,
    patientName?: string | null,
    patientPhone?: string | null,
  ) {
    return {
      type: 'TELEHEALTH_WAITING',
      title: patientName ? `${patientName} đang gọi khám từ xa` : 'Người bệnh đang chờ khám từ xa',
      body: `Phòng ${session.roomCode}`,
      sessionId: session.id,
      roomCode: session.roomCode,
      patientId: session.patientId,
      patientName: patientName ?? 'Người bệnh',
      patientPhone: patientPhone ?? null,
      at: new Date().toISOString(),
    };
  }

  /** Gửi sự kiện tới mọi tài khoản app người bệnh sở hữu hồ sơ này */
  async emitToPatientUsers(patientId: string, event: string, payload: unknown): Promise<void> {
    if (!this.server) return;
    const userIds = await this.realtimeService.findUserIdsForPatient(patientId);
    for (const uid of userIds) {
      this.server.to(`user:${uid}`).emit(event, payload);
    }
  }

  /**
   * Thông báo quan trọng cho người bệnh: realtime vào chuông trong app + push điện thoại (nếu có FCM).
   * type: RESULT_READY | APPOINTMENT_BOOKED | APPOINTMENT_CHANGED | APPOINTMENT_CANCELLED | TELEHEALTH_INCOMING
   */
  async notifyPatient(
    patientId: string,
    notif: { type: string; title: string; body: string; [key: string]: unknown },
  ): Promise<void> {
    const payload = { ...notif, patientId, at: new Date().toISOString() };
    await this.emitToPatientUsers(patientId, 'notification:new', payload);
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined && v !== null && typeof v !== 'object') data[k] = String(v);
    }
    await this.realtimeService.pushToPatient(patientId, { title: notif.title, body: notif.body, data });
  }

  /** Phát tin nhắn mới tới hội thoại + chuông thông báo của phía còn lại */
  async broadcastChatMessage(result: {
    message: CareMessageOrmEntity;
    conversation: CareConversationOrmEntity;
  }): Promise<void> {
    if (!this.server) return;
    const { message, conversation } = result;
    this.server.to(`conv:${conversation.id}`).emit('chat:message', { message, conversation });
    const notif = {
      type: 'CARE_CHAT',
      title: message.senderRole === 'PATIENT' ? conversation.title : `Tin nhắn từ ${message.senderName}`,
      body: message.content.slice(0, 120),
      conversationId: conversation.id,
      patientId: conversation.patientId,
      senderName: message.senderName,
      at: new Date().toISOString(),
    };
    if (message.senderRole === 'PATIENT') {
      // Chat gửi riêng cho một bác sĩ/điều dưỡng → chỉ báo người đó; chat chung → mọi nhân viên
      const targetUserId = conversation.assignedStaffId
        ? await this.realtimeService.findUserIdForStaff(conversation.assignedStaffId)
        : null;
      this.server
        .to(targetUserId ? `user:${targetUserId}` : 'staff:all')
        .emit('notification:new', { ...notif, assignedStaffId: conversation.assignedStaffId ?? null });
    } else {
      await this.emitToPatientUsers(conversation.patientId, 'notification:new', notif);
    }
  }

  /**
   * Một bên bấm "Kết thúc": đóng cuộc gọi ở MỌI phía (bác sĩ kết thúc thì app người bệnh cũng thoát,
   * và ngược lại), đồng thời tắt chuông ở các máy nhân viên khác.
   */
  async notifySessionEnded(
    session: TelehealthSessionOrmEntity,
    endedBy: { userId: string; isPatient: boolean; name?: string | null },
  ): Promise<void> {
    if (!this.server) return;
    const payload = {
      roomCode: session.roomCode,
      sessionId: session.id,
      patientId: session.patientId,
      endedByUserId: endedBy.userId,
      endedByRole: endedBy.isPatient ? 'PATIENT' : 'STAFF',
      endedByName: endedBy.name || (endedBy.isPatient ? 'Người bệnh' : 'Bác sĩ'),
      durationSeconds: session.durationSeconds,
      at: new Date().toISOString(),
    };
    this.server.to(`call:${session.roomCode}`).emit('rtc:ended', payload);
    this.server.to('staff:all').emit('telehealth:ended', payload);
    await this.emitToPatientUsers(session.patientId, 'telehealth:ended', payload);
  }

  private async getUser(client: Socket): Promise<AuthedUser> {
    if (client.data?.user?.sub) return client.data.user as AuthedUser;
    const inflight = this.authPromises.get(client);
    const user = inflight ? await inflight : await this.authenticateClient(client);
    if (!user?.sub) throw new WsException('Chưa xác thực kết nối realtime');
    return user;
  }

  @SubscribeMessage('chat:join')
  async handleJoinChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const user = await this.getUser(client);
    if (!body?.conversationId) throw new WsException('Thiếu conversationId');
    await this.realtimeService.assertCanAccessConversation(user, body.conversationId);
    await client.join(`conv:${body.conversationId}`);
    return { joined: body.conversationId };
  }

  @SubscribeMessage('chat:send')
  async handleSendChat(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      conversationId: string;
      content: string;
      kind?: 'TEXT' | 'IMAGE' | 'FILE' | 'CALL_LOG';
      attachments?: string[];
    },
  ) {
    const user = await this.getUser(client);
    if (!body?.conversationId || typeof body.content !== 'string' || !body.content.trim()) {
      throw new WsException('Nội dung tin nhắn không hợp lệ');
    }
    const { message, conversation } = await this.realtimeService.sendMessage(
      user,
      body.conversationId,
      {
        content: body.content,
        kind: body.kind,
        attachments: body.attachments,
      },
    );
    await this.broadcastChatMessage({ message, conversation });
    return message;
  }

  @SubscribeMessage('rtc:join')
  async handleRtcJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string },
  ) {
    const user = await this.getUser(client);
    if (!body?.roomCode) throw new WsException('Thiếu mã phòng khám từ xa');
    const session = await this.realtimeService.assertCanAccessRoom(user, body.roomCode);
    await this.realtimeService.markSessionActive(body.roomCode);
    if (user.roleName !== PATIENT_ROLE_NAME) {
      await this.realtimeService.assignSessionDoctor(body.roomCode, user.staffId);
    }
    const roomName = `call:${body.roomCode}`;
    const peerSockets = (await this.server.in(roomName).fetchSockets()).filter((s) => s.id !== client.id);
    const existingPeers = peerSockets.length;
    // Tên người đang ở trong phòng (app người bệnh hiển thị đúng bác sĩ đang khám)
    const peers = peerSockets.map((s) => ({
      roleName: s.data?.user?.roleName ?? null,
      // App người bệnh mở đúng hội thoại riêng với bác sĩ đang gọi (chat + gửi tệp trong cuộc gọi)
      staffId: s.data?.user?.staffId ?? null,
      displayName: s.data?.user?.staffName || (s.data?.user?.roleName === PATIENT_ROLE_NAME ? 'Người bệnh' : 'Bác sĩ'),
    }));
    await client.join(roomName);
    client.to(roomName).emit('rtc:peer-joined', {
      roomCode: body.roomCode,
      socketId: client.id,
      roleName: user.roleName,
      staffId: user.staffId ?? null,
      displayName: user.staffName || (user.roleName === PATIENT_ROLE_NAME ? 'Người bệnh' : 'Bác sĩ'),
    });
    const patient = await this.dataSource
      .getRepository(PatientOrmEntity)
      .findOne({ where: { id: session.patientId }, select: { id: true, fullName: true, phone: true } });
    const presence = await this.roomPresence(body.roomCode);
    if (user.roleName === PATIENT_ROLE_NAME) {
      // Chỉ đổ chuông nhân viên khi chưa có bác sĩ trong phòng
      if (presence.staff === 0) {
        this.server
          .to('staff:all')
          .emit('notification:new', this.waitingPayload(session, patient?.fullName, patient?.phone));
      }
    } else {
      this.server.to('staff:all').emit('telehealth:answered', {
        roomCode: body.roomCode,
        answeredBy: user.staffName || 'Bác sĩ',
      });
      // Bác sĩ chủ động mở phòng mà người bệnh chưa vào: đổ chuông trên app người bệnh
      if (presence.patients === 0) {
        await this.emitToPatientUsers(session.patientId, 'telehealth:incoming', {
          type: 'TELEHEALTH_INCOMING',
          roomCode: body.roomCode,
          sessionId: session.id,
          patientId: session.patientId,
          patientName: patient?.fullName ?? null,
          doctorName: user.staffName || 'Bác sĩ',
          doctorStaffId: user.staffId ?? null,
          at: new Date().toISOString(),
        });
        // App đang đóng / chạy nền: đẩy push để người bệnh biết bác sĩ đang gọi
        await this.realtimeService.pushToPatient(session.patientId, {
          title: `${user.staffName || 'Bác sĩ'} đang gọi video cho bạn`,
          body: 'Mở ứng dụng D-CARE để nghe máy',
          data: { type: 'TELEHEALTH_INCOMING', roomCode: body.roomCode, sessionId: session.id },
        });
      }
    }
    return { roomCode: body.roomCode, peersInRoom: existingPeers, peers };
  }

  @SubscribeMessage('rtc:leave')
  async handleRtcLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string },
  ) {
    if (!body?.roomCode) return { ok: true };
    const roomName = `call:${body.roomCode}`;
    await client.leave(roomName);
    client.to(roomName).emit('rtc:peer-left', {
      roomCode: body.roomCode,
      socketId: client.id,
    });
    if (client.data?.user?.roleName === PATIENT_ROLE_NAME) {
      this.server.to('staff:all').emit('telehealth:ended', { roomCode: body.roomCode });
    }
    return { ok: true };
  }

  @SubscribeMessage('rtc:offer')
  async handleRtcOffer(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string; sdp: unknown },
  ) {
    await this.getUser(client);
    if (!body?.roomCode || !body?.sdp) return;
    client.to(`call:${body.roomCode}`).emit('rtc:offer', {
      roomCode: body.roomCode,
      sdp: body.sdp,
      from: client.id,
    });
  }

  @SubscribeMessage('rtc:answer')
  async handleRtcAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string; sdp: unknown },
  ) {
    await this.getUser(client);
    if (!body?.roomCode || !body?.sdp) return;
    client.to(`call:${body.roomCode}`).emit('rtc:answer', {
      roomCode: body.roomCode,
      sdp: body.sdp,
      from: client.id,
    });
  }

  @SubscribeMessage('rtc:ice')
  async handleRtcIce(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string; candidate: unknown },
  ) {
    await this.getUser(client);
    if (!body?.roomCode || !body?.candidate) return;
    client.to(`call:${body.roomCode}`).emit('rtc:ice', {
      roomCode: body.roomCode,
      candidate: body.candidate,
      from: client.id,
    });
  }

  @SubscribeMessage('rtc:media-state')
  async handleRtcMediaState(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { roomCode: string; mic: boolean; cam: boolean },
  ) {
    await this.getUser(client);
    if (!body?.roomCode) return;
    client.to(`call:${body.roomCode}`).emit('rtc:media-state', {
      roomCode: body.roomCode,
      mic: !!body.mic,
      cam: !!body.cam,
      from: client.id,
    });
  }
}
