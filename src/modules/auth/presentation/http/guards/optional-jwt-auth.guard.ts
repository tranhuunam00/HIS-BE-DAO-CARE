import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Xác thực tùy chọn cho API công khai: không có token, hoặc token hết hạn/không hợp lệ,
 * thì cho qua như khách vãng lai (request.user = undefined) — chỉ nhận được dữ liệu công khai.
 */
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    if (!this.extractTokenFromHeader(request)) {
      return true;
    }
    try {
      return await super.canActivate(context);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        request.user = undefined;
        return true;
      }
      throw error;
    }
  }
}
