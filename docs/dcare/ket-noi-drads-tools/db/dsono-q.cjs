// Truy vấn DB D-SONO local (WSL Postgres). Dùng: node dsono-q.cjs "<sql>"
const p = 'D:/DSONO/backend/';
require(p + 'node_modules/dotenv').config({ path: p + '.env' });
const { Client } = require(p + 'node_modules/pg');
(async () => {
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  await c.connect();
  try { console.log(JSON.stringify((await c.query(process.argv[2])).rows)); } catch (e) { console.log('ERR', e.message); } finally { await c.end(); }
})();
