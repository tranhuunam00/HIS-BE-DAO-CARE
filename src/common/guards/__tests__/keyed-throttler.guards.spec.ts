import { isAuthenticatedStaff, loginThrottleKey, requestIp } from '../keyed-throttler.guards';

describe('keyed throttler helpers', () => {
  it('keys login attempts by IP and account so colleagues behind one IP are not blocked', () => {
    const a = loginThrottleKey({ ip: '1.2.3.4', body: { email: 'lb.BsHuy ' } });
    const b = loginThrottleKey({ ip: '1.2.3.4', body: { email: 'lb.bstrang' } });
    expect(a).toBe('1.2.3.4:lb.bshuy');
    expect(b).not.toBe(a);
    expect(loginThrottleKey({ ip: '1.2.3.4', body: { phone: '0966000111' } })).toBe('1.2.3.4:0966000111');
    expect(loginThrottleKey({ ip: '1.2.3.4', body: {} })).toBe('1.2.3.4');
  });

  it('prefers the forwarded client IP', () => {
    expect(requestIp({ ips: ['9.9.9.9', '10.0.0.1'], ip: '10.0.0.1' })).toBe('9.9.9.9');
    expect(requestIp({ ip: '5.5.5.5' })).toBe('5.5.5.5');
  });

  it('skips throttling only for authenticated staff', () => {
    expect(isAuthenticatedStaff({ user: { sub: 'u1', roleName: 'RECEPTION' } })).toBe(true);
    expect(isAuthenticatedStaff({ user: { sub: 'u2', roleName: 'PATIENT' } })).toBe(false);
    expect(isAuthenticatedStaff({})).toBe(false);
  });
});
