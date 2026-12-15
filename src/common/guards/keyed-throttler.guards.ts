import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PATIENT_ROLE_NAME } from '../../modules/auth/domain/constants/auth.constants';

/** IP thật của client (ưu tiên X-Forwarded-For khi app chạy sau proxy). */
export function requestIp(req: Record<string, any>): string {
  if (Array.isArray(req.ips) && req.ips.length > 0) return String(req.ips[0]);
  return String(req.ip ?? 'unknown');
}

/** Khóa giới hạn đăng nhập: theo IP + tài khoản. */
export function loginThrottleKey(req: Record<string, any>): string {
  const ip = requestIp(req);
  const account = String(req.body?.email ?? req.body?.phone ?? '')
    .trim()
    .toLowerCase();
  return account ? `${ip}:${account}` : ip;
}

/**
 * Giới hạn đăng nhập theo IP + tài khoản thay vì chỉ IP: cả phòng khám dùng chung một IP public
 * nên đầu ca nhiều nhân viên đăng nhập cùng lúc không bị chặn, nhưng dò mật khẩu một tài khoản vẫn bị giới hạn
 * (kết hợp khóa tài khoản khi sai quá số lần cho phép).
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return loginThrottleKey(req);
  }
}

/** Nhân sự đã đăng nhập (không phải bệnh nhân) thao tác nghiệp vụ, không áp giới hạn chống spam công khai. */
export function isAuthenticatedStaff(req: Record<string, any>): boolean {
  return !!req.user?.sub && req.user.roleName !== PATIENT_ROLE_NAME;
}

/**
 * Dùng SAU OptionalJwtAuthGuard: bỏ qua giới hạn cho nhân sự (lễ tân đặt lịch qua điện thoại liên tục),
 * bệnh nhân đăng nhập tính theo tài khoản, khách vãng lai tính theo IP.
 */
@Injectable()
export class StaffAwareThrottlerGuard extends ThrottlerGuard {
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    return isAuthenticatedStaff(context.switchToHttp().getRequest());
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    return req.user?.sub ? `user:${req.user.sub}` : requestIp(req);
  }
}
