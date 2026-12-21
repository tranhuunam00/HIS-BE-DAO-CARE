// Cấu hình đối tác D-CARE trên DB dev D-RADS + ghi khoá vào .env 2 bên (không in khoá ra màn hình)
const fs = require('fs');
const crypto = require('crypto');
const BE = 'C:/Users/Admin/Desktop/HIS/Homecare_BE/';
const HIS = 'C:/Users/Admin/Desktop/HIS/HIS-BE-DAO-CARE/';
require(BE + 'node_modules/dotenv').config({ path: BE + '.env' });
const { Client } = require(BE + 'node_modules/pg');
const rnd = () => crypto.randomBytes(32).toString('hex');
(async () => {
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  await c.connect();
  await c.query('BEGIN');
  const existing = await c.query(`SELECT id FROM partners WHERE code = 'DCARE'`);
  if (existing.rows.length) { console.log('Đối tác DCARE đã có, id', existing.rows[0].id); await c.query('ROLLBACK'); await c.end(); return; }
  const clinic = await c.query(`INSERT INTO clinics (id_user, name, "createdAt", "updatedAt") VALUES (1, 'D-CARE (đối tác HIS)', NOW(), NOW()) RETURNING id`);
  const apiSecret = rnd(), webhookSecret = rnd();
  const p = await c.query(
    `INSERT INTO partners (name, description, status, code, api_secret, webhook_url, webhook_secret, web_return_url, default_clinic_id, skip_package_check, "createdAt", "updatedAt")
     VALUES ('D-CARE', 'HIS D-CARE: đọc ca CĐHA một chạm, nhận kết quả về', 'active', 'DCARE', $1,
             'http://localhost:5000/api/v1/integrations/drads/webhook', $2, 'http://localhost:5173/admin/billing/orders', $3, true, NOW(), NOW())
     RETURNING id`,
    [apiSecret, webhookSecret, clinic.rows[0].id],
  );
  const partnerId = p.rows[0].id;
  await c.query(`INSERT INTO partner_role_mappings (partner_id, external_role, id_role) VALUES ($1, 'DOCTOR', 2)`, [partnerId]);
  await c.query('COMMIT');
  await c.end();
  fs.appendFileSync(BE + '.env', `\n# Cổng HIS đối tác: địa chỉ web D-RADS để tạo link mở phiên\nPARTNER_WEB_URL=http://localhost:5174\n`);
  fs.appendFileSync(HIS + '.env', `\n# Kết nối D-RADS (docs/dcare/KET-NOI-DRADS.md)\nDRADS_API_URL=http://localhost:3001\nDRADS_PARTNER_ID=${partnerId}\nDRADS_API_SECRET=${apiSecret}\nDRADS_WEBHOOK_SECRET=${webhookSecret}\n`);
  console.log('OK partner id', partnerId, 'clinic id', clinic.rows[0].id);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
