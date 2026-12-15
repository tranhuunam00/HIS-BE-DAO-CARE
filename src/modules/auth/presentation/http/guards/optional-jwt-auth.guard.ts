import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Xác thực tùy chọn: không có token thì cho qua với request.user = undefined (khách vãng lai);
 * có token thì bắt buộc token phải hợp lệ.
 */
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (!this.extractTokenFromHeader(request)) {
      return true;
    }
    return super.canActivate(context);
  }
}
