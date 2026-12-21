// Cấu hình dev 3 bên D-RADS <-> D-SONO (không in khoá):
// - DSONO_SHARED_SECRET: giống nhau ở Homecare_BE/.env và D:/DSONO/backend/.env
// - D-SONO backend .env: cổng 6001, DB local WSL (5432), HOMECARE_API_URL = D-RADS local, DSONO_AUTH_SECRET
const fs = require('fs');
const crypto = require('crypto');
const BE = 'C:/Users/Admin/Desktop/HIS/Homecare_BE/.env';
const DS_ROOT = 'D:/DSONO/.env';
const DS_BE = 'D:/DSONO/backend/.env';

const parse = (txt) =>
  Object.fromEntries(
    txt
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
  );
const be = parse(fs.readFileSync(BE, 'utf8'));
const root = parse(fs.readFileSync(DS_ROOT, 'utf8'));

let shared = be.DSONO_SHARED_SECRET;
if (!shared) {
  shared = crypto.randomBytes(32).toString('hex');
  fs.appendFileSync(BE, `\n# Khoá tích hợp D-SONO (trùng D:/DSONO/backend/.env)\nDSONO_SHARED_SECRET=${shared}\n`);
  console.log('Homecare_BE: thêm DSONO_SHARED_SECRET');
} else console.log('Homecare_BE: đã có DSONO_SHARED_SECRET');

if (fs.existsSync(DS_BE)) {
  console.log('D-SONO backend/.env đã có, không ghi đè');
} else {
  fs.writeFileSync(
    DS_BE,
    [
      '# Dev local (không commit): D-SONO backend chạy cổng 6001, DB trên Postgres WSL',
      'PORT=6001',
      'DB_HOST=127.0.0.1',
      'DB_PORT=5432',
      `DB_USER=${root.DB_USER || 'dsono_user'}`,
      `DB_PASSWORD=${root.DB_PASSWORD}`,
      `DB_NAME=${root.DB_NAME || 'dsono_db'}`,
      'HOMECARE_API_URL=http://localhost:3001',
      `DSONO_SHARED_SECRET=${shared}`,
      `DSONO_AUTH_SECRET=${crypto.randomBytes(32).toString('hex')}`,
      '',
    ].join('\n'),
  );
  console.log('D-SONO: tạo backend/.env');
}
