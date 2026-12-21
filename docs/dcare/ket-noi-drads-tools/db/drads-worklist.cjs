// Gọi /api/dsono/worklist của D-RADS local bằng khoá tích hợp (đọc từ D:/DSONO/backend/.env, không in)
const p = 'D:/DSONO/backend/';
require(p + 'node_modules/dotenv').config({ path: p + '.env' });
(async () => {
  const res = await fetch(`${process.env.HOMECARE_API_URL}/api/dsono/worklist${process.argv[2] || ''}`, {
    headers: { 'x-dsono-secret': process.env.DSONO_SHARED_SECRET },
  });
  const j = await res.json();
  const list = j?.data?.data || j?.data || [];
  console.log('HTTP', res.status, 'count', Array.isArray(list) ? list.length : JSON.stringify(j).slice(0, 300));
  if (Array.isArray(list)) for (const x of list.slice(0, 8)) console.log(x.id, x.status, x.sid, x.his_service_code, x.patient_name, x.clinic_name);
})();
