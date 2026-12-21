import { DradsIntegrationService } from '../drads-integration.service';

/** DB giả lập: unique (external_order_id, version) như migration AddExternalIntegrations. */
function setup(
  opts: { failFirstWrite?: boolean; failFirstAttachment?: boolean; dob?: string | null } = {},
) {
  const eo: Record<string, unknown> = {
    id: 'eo1',
    orderItemId: 'it1',
    externalStatus: 'IN_PROCESSING',
    resultVersion: 0,
  };
  const rows: Array<Record<string, any>> = [];
  let fail = !!opts.failFirstWrite;
  const updates: any[] = [];
  const sent: any[] = [];
  const db = {
    query: jest.fn((sql: string) => {
      if (sql.includes('FROM his.staff'))
        return Promise.resolve([
          { id: 's1', staff_code: 'BS1', full_name: 'A', title: 'DOCTOR' },
        ]);
      if (sql.includes('JOIN his.patients'))
        return Promise.resolve([
          {
            item_id: 'it1',
            item_status: 'PENDING',
            is_paid: true,
            item_created_at: new Date(),
            order_code: 'ORD1',
            seq: '1',
            service_id: 'sv1',
            category: 'IMAGING',
            dob: opts.dob ?? null,
          },
        ]);
      return Promise.resolve([
        { id: 'it1', order_id: 'o1', status: 'IN_PROGRESS', is_paid: true },
      ]);
    }),
  };
  const externalOrders = {
    findOne: () => Promise.resolve({ ...eo }),
    save: (e: any) => Promise.resolve(Object.assign(eo, e)),
  };
  const results = {
    create: (x: any) => x,
    findOne: ({ where }: any) =>
      Promise.resolve(rows.find((r) => r.version === where.version) ?? null),
    save: (r: any) => {
      const old = rows.find((x) => x.version === r.version);
      if (old && old.id !== r.id)
        return Promise.reject(new Error('uq_external_order_results_version'));
      if (old) Object.assign(old, r);
      else rows.push({ ...r, id: `r${rows.length + 1}` });
      return Promise.resolve(r);
    },
  };
  const updateOrderItem = {
    execute: (...args: any[]) => {
      if (fail) {
        fail = false;
        return Promise.reject(new Error('mất kết nối DB'));
      }
      updates.push(args);
      return Promise.resolve();
    },
  };
  const client = {
    isConfigured: () => true,
    openReadSession: (body: any) => {
      sent.push(body);
      return Promise.resolve({ caseId: 1, status: 'IN_PROCESSING' });
    },
  };
  let failAttachment = !!opts.failFirstAttachment;
  const attachments = {
    syncFromResult: jest.fn(() => {
      if (failAttachment) {
        failAttachment = false;
        return Promise.reject(new Error('D-RADS không trả phiếu PDF'));
      }
      return Promise.resolve(1);
    }),
  };
  const service = new DradsIntegrationService(
    db as any,
    { findOne: () => Promise.resolve({ isEnabled: true }) } as any,
    {
      findOne: () =>
        Promise.resolve({ externalCode: 'SA', extra: { examPartCode: 'B' } }),
    } as any,
    externalOrders as any,
    results as any,
    {} as any,
    client as any,
    updateOrderItem as any,
    attachments as any,
  );
  return { service, eo, rows, updates, sent, attachments };
}

const verified: any = {
  externalOrderId: 'it1',
  caseId: 1,
  status: 'VERIFIED',
  statusLabel: 'Đã duyệt',
  result: {
    version: 1,
    findingsText: 'mô tả',
    conclusion: 'kết luận',
    recommendation: '',
    doctor: null,
    approvedAt: null,
  },
};

describe('applyCaseState', () => {
  it('lỗi giữa chừng rồi gửi lại: kết quả vẫn vào chỉ định, không trùng bản', async () => {
    const { service, eo, rows, updates } = setup({ failFirstWrite: true });
    await expect(service.applyCaseState(verified)).rejects.toThrow('mất kết nối');
    expect(eo.resultVersion).toBe(0);

    await expect(service.applyCaseState(verified)).resolves.toBe(true);
    expect(rows).toHaveLength(1);
    expect(updates).toHaveLength(1);
    expect(updates[0][2]).toMatchObject({ status: 'COMPLETED' });
    expect(eo).toMatchObject({ resultVersion: 1, externalStatus: 'VERIFIED' });
  });

  it('tải phiếu PDF lỗi: chưa chốt phiên bản, lần gửi lại tải tiếp', async () => {
    const { service, eo, attachments } = setup({ failFirstAttachment: true });
    await expect(service.applyCaseState(verified)).rejects.toThrow('phiếu PDF');
    expect(eo.resultVersion).toBe(0);
    await expect(service.applyCaseState(verified)).resolves.toBe(true);
    expect(attachments.syncFromResult).toHaveBeenCalledTimes(2);
    expect(eo.resultVersion).toBe(1);
  });

  it('nhận lại đúng bản đã xử lý xong: không ghi lần nữa', async () => {
    const { service, updates } = setup();
    await service.applyCaseState(verified);
    await service.applyCaseState(verified);
    expect(updates).toHaveLength(1);
  });
});

describe('openReadSession', () => {
  it('ngày sinh gửi sang D-RADS giữ nguyên, không lùi 1 ngày', async () => {
    const { service, sent } = setup({ dob: '1990-01-01' });
    await service.openReadSession('u1', 'it1');
    expect(sent[0].patient.dob).toBe('1990-01-01');
  });
});
