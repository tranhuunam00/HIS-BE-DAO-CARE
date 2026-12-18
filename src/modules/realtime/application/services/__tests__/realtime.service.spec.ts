import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RealtimeService } from '../realtime.service';

describe('RealtimeService', () => {
  const PATIENT = { sub: 'u-patient', roleName: 'PATIENT' };
  const STAFF = { sub: 'u-doctor', roleName: 'DOCTOR', staffName: 'BS. Minh' };

  function makeRepo(initial: any[] = []) {
    const items = [...initial];
    return {
      items,
      find: jest.fn(async () => items),
      findOne: jest.fn(async ({ where }: any) => {
        if (!where) return items[0] ?? null;
        return items.find((i) => Object.entries(where).every(([k, v]) => i[k] === v)) ?? null;
      }),
      findOneBy: jest.fn(async (where: any) =>
        items.find((i) => Object.entries(where).every(([k, v]) => i[k] === v)) ?? null,
      ),
      create: jest.fn((x: any) => ({ id: `id-${items.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...x })),
      save: jest.fn(async (x: any) => {
        const idx = items.findIndex((i) => i.id === x.id);
        const saved = { unreadPatient: 0, unreadStaff: 0, ...x };
        if (idx >= 0) items[idx] = saved;
        else items.push(saved);
        return saved;
      }),
      createQueryBuilder: jest.fn(() => {
        const q = {
          update: () => q,
          set: () => q,
          where: () => q,
          andWhere: () => q,
          leftJoin: () => q,
          select: () => q,
          orderBy: () => q,
          addOrderBy: () => q,
          take: () => q,
          execute: async () => ({ affected: 1 }),
          getMany: async () => items,
          getRawMany: async () => [],
        };
        return q;
      }),
    };
  }

  function setup() {
    const convRepo = makeRepo([
      {
        id: 'conv-1',
        patientId: 'p-1',
        householdId: null,
        branchId: 'b-1',
        title: 'Chăm sóc · Nguyễn An',
        unreadPatient: 0,
        unreadStaff: 0,
        status: 'OPEN',
        lastMessageAt: null,
        lastMessagePreview: null,
      },
    ]);
    const msgRepo = makeRepo();
    const sessionRepo = makeRepo();
    const tokenRepo = makeRepo();
    const dataSource: any = {
      getRepository: jest.fn(() => ({
        findOneBy: async ({ id }: any) => (id === 'p-1' ? { id: 'p-1', fullName: 'Nguyễn An', phone: '0909' } : null),
        findBy: async () => [{ id: 'p-1', fullName: 'Nguyễn An', phone: '0909' }],
        createQueryBuilder: () => ({
          leftJoin: function () { return this; },
          select: function () { return this; },
          where: function () { return this; },
          andWhere: function () { return this; },
          getRawMany: async () => [{ id: 'u-patient' }],
        }),
      })),
    };
    const patientAccess: any = {
      isPatient: (u: any) => u?.roleName === 'PATIENT',
      getOwnedPatientIds: async (u: any) => (u.sub === 'u-patient' ? ['p-1'] : []),
      assertCanAccessPatient: async (u: any, pid: string) => {
        if (u?.roleName === 'PATIENT' && (u?.sub !== 'u-patient' || pid !== 'p-1')) {
          throw new ForbiddenException('Bạn chỉ được truy cập hồ sơ của chính mình');
        }
      },
    };
    const fcmPush: any = {
      getStatus: () => ({ fcmConfigured: false }),
      sendToTokens: jest.fn(async () => ({ enabled: false, sent: 0, failed: 0 })),
    };

    const service = new RealtimeService(
      convRepo as any,
      msgRepo as any,
      sessionRepo as any,
      tokenRepo as any,
      dataSource,
      patientAccess,
      fcmPush,
    );
    return { service, convRepo, msgRepo, sessionRepo, tokenRepo, fcmPush };
  }

  it('bệnh nhân gửi tin nhắn tăng unreadStaff; bác sĩ trả lời tăng unreadPatient và gọi FCM hook', async () => {
    const { service, fcmPush } = setup();
    const fromPatient = await service.sendMessage(PATIENT, 'conv-1', { content: 'Bác sĩ ơi huyết áp em 150/95' });
    expect(fromPatient.message.senderRole).toBe('PATIENT');
    expect(fromPatient.conversation.unreadStaff).toBe(1);

    const fromStaff = await service.sendMessage(STAFF, 'conv-1', { content: 'Em nghỉ ngơi 15 phút rồi đo lại nhé' });
    expect(fromStaff.message.senderRole).toBe('STAFF');
    expect(fromStaff.conversation.unreadPatient).toBe(1);
    expect(fcmPush.sendToTokens).not.toHaveBeenCalled(); // chưa đăng ký push token

    await service.registerPushToken(PATIENT, { platform: 'ANDROID', token: 'fcm-token-12345678' });
    await service.sendMessage(STAFF, 'conv-1', { content: 'Nhắc tái khám sáng mai' });
    expect(fcmPush.sendToTokens).toHaveBeenCalledTimes(1);
  });

  it('chặn bệnh nhân khác truy cập hội thoại không phải của mình; báo lỗi khi thiếu hội thoại', async () => {
    const { service } = setup();
    await expect(
      service.listMessages({ sub: 'u-other', roleName: 'PATIENT' }, 'conv-1'),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.listMessages(STAFF, 'missing')).rejects.toThrow(NotFoundException);
  });

  it('tạo và kết thúc phiên khám từ xa WebRTC tính đúng thời lượng', async () => {
    const { service } = setup();
    const s = await service.createTelehealthSession(STAFF, { patientId: 'p-1' });
    expect(s.roomCode).toMatch(/^DCARE-/);
    expect(s.status).toBe('WAITING');

    await service.markSessionActive(s.roomCode);
    const ended = await service.endTelehealthSession(STAFF, s.id, { callSummary: 'Ổn định, tiếp tục toa cũ' });
    expect(ended.status).toBe('ENDED');
    expect(ended.durationSeconds).toBeGreaterThanOrEqual(0);
    expect(ended.callSummary).toBe('Ổn định, tiếp tục toa cũ');
  });

  describe('getIceServers (TURN)', () => {
    const KEYS = ['TURN_SECRET', 'TURN_HOST', 'TURN_URLS', 'TURN_USERNAME', 'TURN_CREDENTIAL', 'TURN_TTL_SECONDS'];
    const saved: Record<string, string | undefined> = {};
    beforeEach(() => KEYS.forEach((k) => { saved[k] = process.env[k]; delete process.env[k]; }));
    afterEach(() => KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }));

    it('chỉ có STUN khi chưa cấu hình TURN', () => {
      const { service } = setup();
      const res = service.getIceServers({ sub: 'u1' });
      expect(res.hasTurn).toBe(false);
      expect(res.iceServers).toHaveLength(1);
    });

    it('coturn tự dựng: sinh mật khẩu có hạn theo chuẩn TURN REST API', () => {
      process.env.TURN_SECRET = 's3cret';
      process.env.TURN_HOST = 'dcare.home-care.vn';
      const { service } = setup();
      const now = Date.UTC(2026, 11, 18, 8, 0, 0);
      const res = service.getIceServers({ sub: 'user-1' }, now);
      const turn = res.iceServers[1];
      expect(res.hasTurn).toBe(true);
      expect(turn.urls).toEqual([
        'turn:dcare.home-care.vn:3478?transport=udp',
        'turn:dcare.home-care.vn:3478?transport=tcp',
      ]);
      const expires = now / 1000 + 12 * 3600;
      expect(turn.username).toBe(`${expires}:user-1`);
      const expected = require('crypto').createHmac('sha1', 's3cret').update(`${expires}:user-1`).digest('base64');
      expect(turn.credential).toBe(expected);
    });

    it('TURN dịch vụ ngoài: dùng tài khoản cố định', () => {
      process.env.TURN_URLS = 'turn:turn.example.com:3478, turns:turn.example.com:5349';
      process.env.TURN_USERNAME = 'u';
      process.env.TURN_CREDENTIAL = 'p';
      const { service } = setup();
      const turn = service.getIceServers({ sub: 'x' }).iceServers[1];
      expect(turn).toEqual({ urls: ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'], username: 'u', credential: 'p' });
    });
  });

  it('tin nhắn kèm tệp: chỉ giữ link http(s), tối đa 5 tệp, kind lạ về TEXT', async () => {
    const { service } = setup();
    const res = await service.sendMessage(PATIENT, 'conv-1', {
      content: '📎 ket-qua-xn.pdf',
      kind: 'FILE',
      attachments: [
        'https://cdn.example.com/his-dao-care/a.pdf',
        'javascript:alert(1)',
        'http://x/1.png', 'http://x/2.png', 'http://x/3.png', 'http://x/4.png', 'http://x/5.png',
      ],
    });
    expect(res.message.kind).toBe('FILE');
    expect(res.message.attachments).toEqual([
      'https://cdn.example.com/his-dao-care/a.pdf',
      'http://x/1.png', 'http://x/2.png', 'http://x/3.png', 'http://x/4.png',
    ]);
    const odd = await service.sendMessage(PATIENT, 'conv-1', { content: 'hi', kind: 'HACK' as any });
    expect(odd.message.kind).toBe('TEXT');
  });
});
