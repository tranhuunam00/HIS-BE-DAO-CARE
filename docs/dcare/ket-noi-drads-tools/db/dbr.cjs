// Truy vấn DB D-RADS (Homecare_BE/.env). Dùng: node dbr.cjs "<sql>"
const path = 'C:/Users/Admin/Desktop/HIS/Homecare_BE/';
require(path + 'node_modules/dotenv').config({ path: path + '.env' });
const { Client } = require(path + 'node_modules/pg');
(async () => {
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  await c.connect();
  try { const r = await c.query(process.argv[2]); const rows = Array.isArray(r) ? r.map((x) => x.rows) : r.rows; console.log(JSON.stringify(rows)); }
  catch (e) { console.log('ERR', e.message); } finally { await c.end(); }
})();
