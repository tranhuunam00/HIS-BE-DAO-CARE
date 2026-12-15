import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Người dùng đã xác thực (do JwtAuthGuard/OptionalJwtAuthGuard gắn vào request.user). */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest();
  return request.user;
});
