import {
  acquireTransactionLock,
  isUniqueViolation,
  nextSequenceCode,
  PG_UNIQUE_VIOLATION,
  retryOnUniqueViolation,
  timeRangesOverlap,
  todayIsoDate,
  toShortDate,
  localDateTime,
} from '../sequence.helpers';

const makeManager = (max: number | string | null) => ({
  query: jest.fn(async (sql: string) => (sql.includes('MAX(') ? [{ max }] : [])),
  getRepository: jest.fn(() => ({
    metadata: {
      tablePath: 'his.orders',
      name: 'OrderOrmEntity',
      findColumnWithPropertyName: (property: string) => (property === 'orderCode' ? { databaseName: 'order_code' } : undefined),
    },
  })),
});

describe('sequence.helpers', () => {
  it('builds the next code from the current max sequence instead of a row count', async () => {
    const manager = makeManager('41');
    await expect(nextSequenceCode(manager as any, class {}, 'orderCode', 'ORD261215-')).resolves.toBe('ORD261215-0042');
    // khóa theo prefix trước khi đọc MAX
    expect(manager.query.mock.calls[0][0]).toContain('pg_advisory_xact_lock');
    expect(manager.query.mock.calls[0][1]).toEqual(['seq:his.orders:ORD261215-']);
    expect(manager.query.mock.calls[1][1]).toEqual(['ORD261215-%']);
  });

  it('starts at 0001 when no code exists for the prefix', async () => {
    await expect(nextSequenceCode(makeManager(null) as any, class {}, 'orderCode', 'ORD261215-')).resolves.toBe('ORD261215-0001');
  });

  it('throws for an unknown column', async () => {
    await expect(nextSequenceCode(makeManager(0) as any, class {}, 'nope', 'X')).rejects.toThrow('Column nope');
  });

  it('acquires advisory locks in a stable order to avoid deadlocks', async () => {
    const manager = { query: jest.fn(async () => []) };
    await acquireTransactionLock(manager as any, 'b', 'a');
    expect(manager.query.mock.calls.map((call: any[]) => call[1][0])).toEqual(['a', 'b']);
  });

  it('retries only on unique violations', async () => {
    const duplicate = Object.assign(new Error('dup'), { code: PG_UNIQUE_VIOLATION });
    const operation = jest.fn().mockRejectedValueOnce(duplicate).mockResolvedValueOnce('ok');
    await expect(retryOnUniqueViolation(operation)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);

    const other = jest.fn().mockRejectedValue(new Error('boom'));
    await expect(retryOnUniqueViolation(other)).rejects.toThrow('boom');
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('gives up after the configured attempts', async () => {
    const duplicate = { driverError: { code: PG_UNIQUE_VIOLATION } };
    expect(isUniqueViolation(duplicate)).toBe(true);
    const operation = jest.fn().mockRejectedValue(duplicate);
    await expect(retryOnUniqueViolation(operation, 2)).rejects.toBe(duplicate);
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('detects overlapping HH:mm ranges (touching edges do not overlap)', () => {
    expect(timeRangesOverlap('08:30', '09:00', '08:45', '09:15')).toBe(true);
    expect(timeRangesOverlap('08:30', '09:00', '09:00', '09:30')).toBe(false);
  });

  it('formats yymmdd and computes clinic local date in Asia/Ho_Chi_Minh across midnight UTC boundary', () => {
    expect(toShortDate('2026-12-15')).toBe('261215');
    // 22:30 UTC on Dec 14 is 05:30 AM Dec 15 in Asia/Ho_Chi_Minh (UTC+7)
    expect(todayIsoDate(new Date('2026-12-14T22:30:00.000Z'))).toBe('2026-12-15');
  });

  it('reads date and time in the clinic timezone (UTC+7), across midnight', () => {
    expect(localDateTime('Asia/Ho_Chi_Minh', new Date('2026-12-15T19:40:00Z'))).toEqual({ date: '2026-12-16', time: '02:40' });
    expect(localDateTime('Asia/Ho_Chi_Minh', new Date('2026-12-15T06:05:00Z'))).toEqual({ date: '2026-12-15', time: '13:05' });
  });
});
