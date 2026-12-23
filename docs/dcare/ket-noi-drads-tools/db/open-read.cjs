// Gọi thẳng DradsIntegrationService.openReadSession (không giả token): kiểm tra luồng D-CARE -> D-RADS.
// Ghi launchUrl ra file (không in mã ra màn hình).
const HIS = 'C:/Users/Admin/Desktop/HIS/HIS-BE-DAO-CARE/';
process.chdir(HIS);
process.env.INTEGRATION_SYNC_DISABLED = 'true';
process.env.POST_VISIT_JOB_DISABLED = 'true';
require(HIS + 'node_modules/dotenv').config({ path: HIS + '.env' });
const fs = require('fs');
const { NestFactory } = require(HIS + 'node_modules/@nestjs/core');
const { AppModule } = require(HIS + 'dist/app.module');
const { DradsIntegrationService } = require(HIS + 'dist/modules/integration/application/drads-integration.service');
(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const svc = app.get(DradsIntegrationService);
    const res = await svc.openReadSession(process.argv[2], process.argv[3]);
    fs.writeFileSync(process.argv[4], res.launchUrl);
    console.log('OK', JSON.stringify({ ...res, launchUrl: res.launchUrl.replace(/code=.*/, 'code=***') }));
  } catch (e) {
    console.log('ERR', e.status || '', e.message, JSON.stringify(e.response || ''));
  } finally {
    await app.close();
    process.exit(0);
  }
})();
