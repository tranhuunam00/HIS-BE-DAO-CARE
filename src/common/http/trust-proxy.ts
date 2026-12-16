/**
 * Backend chạy sau nginx (và docker-proxy) nên địa chỉ kết nối luôn là IP nội bộ.
 * Chỉ tin X-Forwarded-For do các proxy nằm trong mạng nội bộ thêm vào: IP thật của người dùng là
 * địa chỉ đầu tiên không thuộc mạng nội bộ tính từ cuối chuỗi, nên client không giả được bằng cách tự gửi header.
 */
export const DEFAULT_TRUST_PROXY = 'loopback, linklocal, uniquelocal';

/** Giá trị cho app.set('trust proxy'): số bước proxy, danh sách IP/subnet, hoặc mặc định ở trên. */
export function resolveTrustProxy(value?: string): string | number | boolean {
  const raw = (value ?? '').trim();
  if (!raw) return DEFAULT_TRUST_PROXY;
  if (/^\d+$/.test(raw)) return Number(raw);
  if (raw === 'false') return false;
  return raw;
}
