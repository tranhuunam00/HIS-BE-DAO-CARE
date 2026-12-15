import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../optional-jwt-auth.guard';
import { JwtAuthGuard } from '../jwt-auth.guard';

const contextFor = (request: any) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as any;

describe('OptionalJwtAuthGuard', () => {
  const guard = Object.create(OptionalJwtAuthGuard.prototype) as OptionalJwtAuthGuard;
  afterEach(() => jest.restoreAllMocks());

  it('lets anonymous requests through without a user', async () => {
    const request: any = { headers: {} };
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('treats an expired/invalid token as anonymous instead of failing a public endpoint', async () => {
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockImplementation(async (ctx: any) => {
      ctx.switchToHttp().getRequest().user = { sub: 'half-set' };
      throw new UnauthorizedException();
    });
    const request: any = { headers: { authorization: 'Bearer expired' } };
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('keeps a valid token user', async () => {
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockImplementation(async (ctx: any) => {
      ctx.switchToHttp().getRequest().user = { sub: 'user-1' };
      return true;
    });
    const request: any = { headers: { authorization: 'Bearer ok' } };
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toEqual({ sub: 'user-1' });
  });

  it('does not swallow other errors such as a locked account', async () => {
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockRejectedValue(new ForbiddenException());
    await expect(guard.canActivate(contextFor({ headers: { authorization: 'Bearer x' } }))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
