// Ánh xạ 35 dịch vụ IMAGING của D-CARE -> mã D-RADS (theo tên dịch vụ), bật kết nối D-RADS trên DB dev D-CARE
const HIS = 'C:/Users/Admin/Desktop/HIS/HIS-BE-DAO-CARE/';
require(HIS + 'node_modules/dotenv').config({ path: HIS + '.env' });
const { Client } = require(HIS + 'node_modules/pg');
const rules = [
  // [từ khoá loại, mã loại D-RADS, [[từ khoá vùng, mã vùng] ...], vùng mặc định]
  [/siêu âm/i, 'SACĐ', [[/thai/i, 'THAI_SA'], [/vú/i, 'TUYENVU_SA'], [/giáp/i, 'DMC_SA'], [/tim/i, 'NGUC_SA'], [/phụ khoa|âm đạo/i, 'SINHDUC_SA']], 'BUNG_SA'],
  [/x-quang/i, 'XQTQ', [[/ngực/i, 'NGUC_XQ'], [/cột sống/i, 'COTSONG_XQ'], [/cổ tay/i, 'CHITREN_XQ'], [/cổ chân/i, 'CHIDUOI_XQ'], [/răng/i, 'DMC_XQ']], 'KHAC_XQ'],
  [/ct/i, 'MSCT', [[/sọ não|xoang|não/i, 'DMC_CT'], [/ngực|vành/i, 'NGUC_CT'], [/bụng/i, 'BUNG_CT']], 'WBDCT'],
  [/mri/i, 'CMRI', [[/sọ não/i, 'DMC_MR'], [/cột sống/i, 'COTSONG_MR'], [/gối/i, 'CHIDUOI_MR'], [/vai/i, 'CHITREN_MR'], [/gan|tụy/i, 'BUNG_MR']], 'WBD'],
];
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL.replace(/\?schema=.*/, '') });
  await c.connect();
  const { rows } = await c.query(`SELECT id, name FROM his.services WHERE category = 'IMAGING'`);
  let n = 0;
  for (const s of rows) {
    // CT/MRI trước X-quang/siêu âm vì tên "Chụp CT..." / "Chụp MRI..."
    const ordered = [rules[3], rules[2], rules[0], rules[1]];
    const rule = ordered.find(([re]) => re.test(s.name.replace(/CTA/g, 'CT')));
    if (!rule) { console.log('KHÔNG KHỚP:', s.name); continue; }
    const part = (rule[2].find(([re]) => re.test(s.name)) || [null, rule[3]])[1];
    await c.query(
      `INSERT INTO his.integration_mappings (system_code, entity_type, local_id, external_code, extra)
       VALUES ('DRADS', 'SERVICE', $1, $2, $3)
       ON CONFLICT (system_code, entity_type, local_id) DO UPDATE SET external_code = EXCLUDED.external_code, extra = EXCLUDED.extra, updated_at = now()`,
      [s.id, rule[1], JSON.stringify({ examPartCode: part })],
    );
    n++;
  }
  await c.query(`UPDATE his.integration_systems SET is_enabled = true, updated_at = now() WHERE code = 'DRADS'`);
  const check = await c.query(`SELECT s.name, m.external_code, m.extra->>'examPartCode' part FROM his.integration_mappings m JOIN his.services s ON s.id = m.local_id ORDER BY s.name`);
  console.log('Đã ánh xạ', n, '/', rows.length);
  for (const r of check.rows) console.log(`${r.name} -> ${r.external_code} / ${r.part}`);
  await c.end();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
