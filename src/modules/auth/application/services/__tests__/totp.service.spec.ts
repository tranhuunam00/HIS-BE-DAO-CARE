import {
  buildOtpAuthUrl,
  decodeBase32,
  encodeBase32,
  generateTotpSecret,
  generateTotpToken,
  verifyTotpToken,
} from '../totp.service';

describe('TOTP RFC 6238 Service', () => {
  it('encodes and decodes Base32 symmetrically', () => {
    const raw = Buffer.from('12345678901234567890', 'ascii');
    const b32 = encodeBase32(raw);
    expect(b32).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(decodeBase32(b32)).toEqual(raw);
  });

  it('matches RFC 6238 SHA1 test vector at t = 59s', () => {
    const secret = encodeBase32(Buffer.from('12345678901234567890', 'ascii'));
    // RFC 6238 SHA-1 (8 digits = 94287082 -> 6 digits = 287082)
    expect(generateTotpToken(secret, 59_000, 30)).toBe('287082');
  });

  it('verifies valid token within ±30s window and rejects invalid or out-of-window codes', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const currentCode = generateTotpToken(secret, now);
    const prevCode = generateTotpToken(secret, now - 30_000);
    const staleCode = generateTotpToken(secret, now - 120_000);

    expect(verifyTotpToken(secret, currentCode, now)).toBe(true);
    expect(verifyTotpToken(secret, prevCode, now)).toBe(true);
    expect(verifyTotpToken(secret, staleCode, now)).toBe(false);
    expect(verifyTotpToken(secret, '00000a', now)).toBe(false);
  });

  it('builds standard otpauth URI for Authenticator apps', () => {
    const url = buildOtpAuthUrl('bs.nam@dcare.vn', 'JBSWY3DPEHPK3PXP');
    expect(url).toContain('otpauth://totp/');
    expect(url).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(url).toContain('issuer=D-CARE');
  });
});
