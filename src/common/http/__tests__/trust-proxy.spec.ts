import express from 'express';
import request from 'supertest';
import { DEFAULT_TRUST_PROXY, resolveTrustProxy } from '../trust-proxy';

// Mô phỏng nginx/docker: kết nối tới backend luôn từ 127.0.0.1, nginx nối IP người dùng vào cuối X-Forwarded-For
const appWith = (trust: ReturnType<typeof resolveTrustProxy>) => {
  const app = express();
  app.set('trust proxy', trust);
  app.get('/ip', (req, res) => res.json({ ip: req.ip }));
  return app;
};

describe('trust proxy', () => {
  it('parses TRUST_PROXY (default: only internal proxies)', () => {
    expect(resolveTrustProxy(undefined)).toBe(DEFAULT_TRUST_PROXY);
    expect(resolveTrustProxy(' ')).toBe(DEFAULT_TRUST_PROXY);
    expect(resolveTrustProxy('2')).toBe(2);
    expect(resolveTrustProxy('false')).toBe(false);
    expect(resolveTrustProxy('10.0.0.0/8')).toBe('10.0.0.0/8');
  });

  it("sees each user's real IP behind nginx (so they do not share one login quota)", async () => {
    const app = appWith(resolveTrustProxy(undefined));
    const a = await request(app).get('/ip').set('X-Forwarded-For', '113.160.1.10');
    const b = await request(app).get('/ip').set('X-Forwarded-For', '14.232.5.6');
    expect(a.body.ip).toBe('113.160.1.10');
    expect(b.body.ip).toBe('14.232.5.6');
  });

  it('ignores an IP the client forged in X-Forwarded-For (nginx appends the real one last)', async () => {
    const app = appWith(resolveTrustProxy(undefined));
    // client tự gửi "X-Forwarded-For: 10.10.10.10" (IP được phép) → nginx nối IP thật 14.232.5.6 vào sau
    const res = await request(app).get('/ip').set('X-Forwarded-For', '1.2.3.4, 10.10.10.10, 14.232.5.6');
    expect(res.body.ip).toBe('14.232.5.6');
    // qua 2 lớp nginx nội bộ (domain → nginx web → backend) vẫn ra đúng IP người dùng
    const two = await request(app).get('/ip').set('X-Forwarded-For', '14.232.5.6, 127.0.0.1');
    expect(two.body.ip).toBe('14.232.5.6');
  });
});
