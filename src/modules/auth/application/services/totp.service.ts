import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Mã hóa Buffer nhị phân sang chuỗi Base32 chuẩn RFC 4648 (không đệm '='). */
export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

/** Giải mã chuỗi Base32 sang Buffer (bỏ qua khoảng trắng, gạch nối và '='). */
export function decodeBase32(secret: string): Buffer {
  const cleaned = String(secret || '')
    .toUpperCase()
    .replace(/[\s=-]+/g, '');
  if (!cleaned) throw new Error('TOTP secret trống');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Ký tự Base32 không hợp lệ');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Sinh secret Base32 20 bytes (160 bit) cho ứng dụng Authenticator. */
export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

/** Tạo URL otpauth:// chuẩn để quét bằng Google Authenticator / Authy / Microsoft Authenticator. */
export function buildOtpAuthUrl(accountLabel: string, secret: string, issuer = 'D-CARE Pro'): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountLabel)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Sinh mã HOTP/TOTP 6 chữ số theo RFC 6238 tại mốc thời gian `timestampMs`. */
export function generateTotpToken(secret: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(code % 1_000_000).padStart(6, '0');
}

/** Xác thực mã 6 số TOTP với cửa sổ dung sai ±window (mặc định ±1 bước = ±30 giây). */
export function verifyTotpToken(
  secret: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1,
): boolean {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  const inputBuf = Buffer.from(normalized, 'utf8');
  for (let w = -windowSteps; w <= windowSteps; w++) {
    const candidate = generateTotpToken(secret, timestampMs + w * 30_000);
    const candBuf = Buffer.from(candidate, 'utf8');
    if (candBuf.length === inputBuf.length && timingSafeEqual(candBuf, inputBuf)) {
      return true;
    }
  }
  return false;
}
