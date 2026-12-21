// Tạo role + DB D-SONO trên Postgres của WSL Ubuntu (máy local), mật khẩu lấy từ D:/DSONO/.env, không in ra màn hình.
const fs = require('fs');
const { spawnSync } = require('child_process');
const env = Object.fromEntries(
  fs
    .readFileSync('D:/DSONO/.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const user = env.DB_USER || 'dsono_user';
const db = env.DB_NAME || 'dsono_db';
const pw = env.DB_PASSWORD;
if (!pw) throw new Error('Thiếu DB_PASSWORD trong D:/DSONO/.env');
const sql = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${user}') THEN
    CREATE ROLE ${user} LOGIN PASSWORD '${pw.replace(/'/g, "''")}';
  END IF;
END $$;`;
const run = (args, input) => spawnSync('wsl', ['-d', 'Ubuntu', '-u', 'postgres', '--', ...args], { input, encoding: 'utf8' });
let r = run(['psql', '-v', 'ON_ERROR_STOP=1', '-q'], sql);
console.log('role', r.status, (r.stderr || '').trim());
r = run(['psql', '-tAc', `SELECT 1 FROM pg_database WHERE datname='${db}'`]);
if (!r.stdout.trim()) {
  r = run(['createdb', '-O', user, db]);
  console.log('createdb', r.status, (r.stderr || '').trim());
} else console.log('db exists');
