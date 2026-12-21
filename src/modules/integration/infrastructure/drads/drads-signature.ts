import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { SIGNATURE_MAX_SKEW_MS } from '../../domain/integration.constants';

/**
 * Chữ ký hợp đồng v1 (giống bên D-RADS, mỗi phần mềm tự giữ bản của mình):
 * hex(HMAC-SHA256(secret, `${timestamp}.${METHOD}.${path}.${sha256hex(body)}`)).
 */
export function sha256Hex(body: Buffer | string | undefined | null): string {
  return createHash('sha256')
    .update(body ?? '')
    .digest('hex');
}

export function signRequest(
  secret: string,
  timestamp: string,
  method: string,
  path: string,
  body: Buffer | string | undefined | null,
): string {
  const base = `${timestamp}.${method.toUpperCase()}.${path}.${sha256Hex(body)}`;
  return createHmac('sha256', secret).update(base).digest('hex');
}

export function verifySignature(params: {
  secret: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
  method: string;
  path: string;
  body: Buffer | string | undefined | null;
  now?: number;
}): boolean {
  const {
    secret,
    timestamp,
    signature,
    method,
    path,
    body,
    now = Date.now(),
  } = params;
  if (!secret || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > SIGNATURE_MAX_SKEW_MS)
    return false;
  const expected = Buffer.from(
    signRequest(secret, timestamp, method, path, body),
    'hex',
  );
  const given = Buffer.from(String(signature), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
