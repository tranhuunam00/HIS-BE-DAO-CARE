const MS_PER_SECOND = 1000;

/** Mặc định API nhạy cảm (đăng nhập, OTP, đặt lịch): 5 request / 60 giây / IP (skill.md 4.1). */
export const SENSITIVE_RATE_LIMIT_DEFAULT = { TTL_SECONDS: 60, MAX: 5 } as const;

/** Mặc định API công khai: 100 request / 15 phút / IP. */
export const PUBLIC_RATE_LIMIT_DEFAULT = { TTL_SECONDS: 900, MAX: 100 } as const;

const toPositiveNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/** Cấu hình throttler (ttl tính bằng ms theo @nestjs/throttler v6). Giá trị env tính bằng giây. */
export function buildSensitiveThrottle(ttlSeconds?: string, max?: string): { ttl: number; limit: number } {
  return {
    ttl: toPositiveNumber(ttlSeconds, SENSITIVE_RATE_LIMIT_DEFAULT.TTL_SECONDS) * MS_PER_SECOND,
    limit: toPositiveNumber(max, SENSITIVE_RATE_LIMIT_DEFAULT.MAX),
  };
}

/** Giới hạn tần suất cho API công khai (dùng với @Throttle({ default: ... })). */
export const PUBLIC_THROTTLE = {
  ttl: PUBLIC_RATE_LIMIT_DEFAULT.TTL_SECONDS * MS_PER_SECOND,
  limit: PUBLIC_RATE_LIMIT_DEFAULT.MAX,
} as const;
