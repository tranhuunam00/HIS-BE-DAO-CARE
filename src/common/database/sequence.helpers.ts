import type { EntityManager, EntityTarget, ObjectLiteral } from 'typeorm';
import { CLINIC_TIMEZONE, CODE_SEQUENCE_PAD } from '../constants/workflow.constants';

export { CLINIC_TIMEZONE };

/**
 * Khóa advisory theo khóa chuỗi, tự nhả khi transaction kết thúc.
 * BẮT BUỘC gọi bên trong dataSource.transaction(...).
 */
export async function acquireTransactionLock(manager: EntityManager, ...keys: string[]): Promise<void> {
  for (const key of [...keys].sort()) {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
  }
}

function resolveTable<T extends ObjectLiteral>(manager: EntityManager, entity: EntityTarget<T>, property: string) {
  const metadata = manager.getRepository(entity).metadata;
  const column = metadata.findColumnWithPropertyName(property);
  if (!column) {
    throw new Error(`Column ${property} not found on ${metadata.name}`);
  }
  return { table: metadata.tablePath, column: column.databaseName };
}

/**
 * Sinh mã kế tiếp dạng <prefix><seq> (vd LK261215-0007) theo số lớn nhất đang có của prefix,
 * được khóa theo prefix nên 2 request đồng thời không sinh trùng mã.
 */
export async function nextSequenceCode<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  property: string,
  prefix: string,
  pad: number = CODE_SEQUENCE_PAD,
): Promise<string> {
  const { table, column } = resolveTable(manager, entity, property);
  await acquireTransactionLock(manager, `seq:${table}:${prefix}`);
  const rows: Array<{ max: number | string | null }> = await manager.query(
    `SELECT COALESCE(MAX(CAST(substring("${column}" from '([0-9]+)$') AS integer)), 0) AS max
       FROM ${table} WHERE "${column}" LIKE $1`,
    [`${prefix}%`],
  );
  const next = Number(rows[0]?.max ?? 0) + 1;
  return `${prefix}${next.toString().padStart(pad, '0')}`;
}

/** yymmdd từ chuỗi yyyy-mm-dd */
export function toShortDate(isoDate: string): string {
  return isoDate.replace(/-/g, '').slice(2);
}


/** Ngày hiện tại yyyy-mm-dd theo múi giờ phòng khám (Asia/Ho_Chi_Minh, khớp với session PostgreSQL). */
export function todayIsoDate(now: Date = new Date(), timeZone: string = CLINIC_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Mã lỗi PostgreSQL khi vi phạm ràng buộc unique. */
export const PG_UNIQUE_VIOLATION = '23505';

/** Giờ phút hiện tại HH:mm theo múi giờ phòng khám. */
export function nowClinicTime(now: Date = new Date(), timeZone: string = CLINIC_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
}

export function isUniqueViolation(error: unknown): boolean {
  const err = error as { code?: string; driverError?: { code?: string } } | null;
  return err?.code === PG_UNIQUE_VIOLATION || err?.driverError?.code === PG_UNIQUE_VIOLATION;
}

/**
 * Chạy lại thao tác khi trùng mã (unique) do 2 request sinh mã cùng lúc.
 * Chỉ dùng cho thao tác tự sinh mã lại ở mỗi lần thử.
 */
export async function retryOnUniqueViolation<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === attempts) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/** So sánh khung giờ HH:mm (chuỗi cùng định dạng so sánh được theo thứ tự từ điển). */
export function timeRangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && startB < endA;
}

/** Ngày (yyyy-mm-dd) và giờ (HH:mm) hiện tại theo múi giờ cho trước, vd giờ phòng khám. */
export function localDateTime(timeZone: string, now: Date = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}
