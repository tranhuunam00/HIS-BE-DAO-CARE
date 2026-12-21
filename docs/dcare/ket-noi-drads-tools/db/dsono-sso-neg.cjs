// Kiểm tra từ chối của /api/dsono-sso/* trên D-RADS local (khoá đọc từ D:/DSONO/backend/.env, không in)
const p = 'D:/DSONO/backend/';
require(p + 'node_modules/dotenv').config({ path: p + '.env' });
const base = process.env.HOMECARE_API_URL;
const call = async (path, body, withSecret = true) => {
  const r = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(withSecret ? { 'x-dsono-secret': process.env.DSONO_SHARED_SECRET } : {}) },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return `${r.status} ${String(j.message || j?.data?.message || '').slice(0, 110)}`;
};
(async () => {
  console.log('exchange thiếu khoá      ->', await call('/api/dsono-sso/exchange', { code: 'x' }, false));
  console.log('exchange mã sai          ->', await call('/api/dsono-sso/exchange', { code: 'khong-ton-tai' }));
  console.log('launch không đăng nhập   ->', await call('/api/dsono-sso/launch', {}, false));
  console.log('link BS không phải đối tác ->', await call('/api/dsono-sso/link-doctor', { homecare_doctor_id: 1, dsono_doctor_code: 'DS99999' }));
  console.log('link sai định dạng mã    ->', await call('/api/dsono-sso/link-doctor', { homecare_doctor_id: 98, dsono_doctor_code: 'HACK' }));
  console.log('link đè mã khác          ->', await call('/api/dsono-sso/link-doctor', { homecare_doctor_id: 98, dsono_doctor_code: 'DS99999' }));
})();
