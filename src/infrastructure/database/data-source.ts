import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables from .env file
dotenv.config({ path: path.join(process.cwd(), '.env') });

const MIGRATION_EXT = __filename.endsWith('.ts') ? 'ts' : 'js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'postgres',
  database: process.env.DATABASE_NAME || 'postgres',
  schema: process.env.DATABASE_SCHEMA || 'public',
  extra: {
    // Đồng bộ múi giờ phiên PostgreSQL với server Node.js (UTC+7) vì các cột timestamp dùng WITHOUT TIME ZONE.
    options: '-c timezone=Asia/Ho_Chi_Minh',
  },
  synchronize: false, // Must be false to enforce migrations
  logging: process.env.NODE_ENV === 'development',
  entities: [path.join(__dirname, '../../modules/**/*.entity.{ts,js}')],
  // Chạy từ dist (.js) thì chỉ lấy .js: bản build có cả .d.ts, nạp nhầm sẽ lỗi lúc tự chạy migration
  migrations: [path.join(__dirname, `./migrations/*.${MIGRATION_EXT}`)],
  subscribers: [],
});
