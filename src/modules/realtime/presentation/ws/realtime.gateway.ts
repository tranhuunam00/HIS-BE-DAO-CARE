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
import type { RequestUser } from '../../../reception/infrastructure/services/patient-access.service';

interface AuthedUser extends RequestUser {
  staffName?: string | null;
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
      kind?: 'TEXT' | 'IMAGE' | 'CALL_LOG';
      attachments?: string[];
    },
  ) {
    const user = await this.getUser(client);
    if (!body?.conversationId || !body?.content?.trim()) {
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
    this.server.to(`conv:${conversation.id}`).emit('chat:message', {
      message,
      conversation,
    });
    if (message.senderRole === 'PATIENT') {
      this.server.to('staff:all').emit('notification:new', {
        type: 'CARE_CHAT',
        title: conversation.title,
        body: message.content.slice(0, 120),
        conversationId: conversation.id,
        patientId: conversation.patientId,
      });
    }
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
    const roomName = `call:${body.roomCode}`;
    const existingPeers = (await this.server.in(roomName).fetchSockets()).filter(
      (s) => s.id !== client.id,
    ).length;
    await client.join(roomName);
    client.to(roomName).emit('rtc:peer-joined', {
      roomCode: body.roomCode,
      socketId: client.id,
      roleName: user.roleName,
      displayName: user.staffName || (user.roleName === PATIENT_ROLE_NAME ? 'Người bệnh' : 'Bác sĩ'),
    });
    if (user.roleName === PATIENT_ROLE_NAME) {
      const patient = await this.dataSource
        .getRepository(PatientOrmEntity)
        .findOne({ where: { id: session.patientId }, select: { id: true, fullName: true, phone: true } });
      this.server.to('staff:all').emit('notification:new', {
        type: 'TELEHEALTH_WAITING',
        title: patient?.fullName ? `${patient.fullName} đang gọi khám từ xa` : 'Người bệnh đang chờ khám từ xa',
        body: `Phòng ${body.roomCode}`,
        sessionId: session.id,
        roomCode: body.roomCode,
        patientId: session.patientId,
        patientName: patient?.fullName ?? 'Người bệnh',
        patientPhone: patient?.phone ?? null,
      });
    } else {
      this.server.to('staff:all').emit('telehealth:answered', {
        roomCode: body.roomCode,
        answeredBy: user.staffName || 'Bác sĩ',
      });
    }
    return { roomCode: body.roomCode, peersInRoom: existingPeers };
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
