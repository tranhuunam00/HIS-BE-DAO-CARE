/**
 * Chạy ĐÚNG các migration được chỉ định theo tên (không chạy các migration đang chờ khác).
 * Dùng khi DB dùng chung còn migration chưa được duyệt (vd BackfillDefaultRoleBranchPermissions).
 *
 *   npm run migration:run-named -- AddWebsiteContentSchema1783900000000 SeedWebsiteContent1783900000001
 *
 * Mỗi migration chạy trong một transaction và được ghi vào bảng migrations như migration:run,
 * nên lần migration:run sau sẽ bỏ qua chúng.
 */
import { AppDataSource } from './data-source';

async function main(): Promise<void> {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    console.error('Cần truyền tên migration (thuộc tính name của class).');
    process.exit(1);
  }
  await AppDataSource.initialize();
  try {
    const table = AppDataSource.options.migrationsTableName ?? 'migrations';
    const schema =
      (AppDataSource.options as { schema?: string }).schema ?? 'public';
    const all = AppDataSource.migrations;
    for (const name of names) {
      const migration = all.find(
        (m) => (m.name ?? m.constructor.name) === name,
      );
      if (!migration) throw new Error(`Không tìm thấy migration ${name}`);
      const done: unknown[] = await AppDataSource.query(
        `SELECT 1 FROM "${schema}"."${table}" WHERE "name" = $1`,
        [name],
      );
      if (done.length > 0) {
        console.log(`Bỏ qua ${name}: đã chạy trước đó`);
        continue;
      }
      const timestamp = Number(/(\d{13})$/.exec(name)?.[1]);
      if (!Number.isFinite(timestamp))
        throw new Error(`Tên ${name} không kết thúc bằng timestamp 13 chữ số`);
      const runner = AppDataSource.createQueryRunner();
      await runner.startTransaction();
      try {
        await migration.up(runner);
        await runner.query(
          `INSERT INTO "${schema}"."${table}" ("timestamp", "name") VALUES ($1, $2)`,
          [timestamp, name],
        );
        await runner.commitTransaction();
        console.log(`Đã chạy ${name}`);
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      } finally {
        await runner.release();
      }
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
