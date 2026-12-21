import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  DRADS_RECONCILE_AFTER_MS,
  DRADS_SYNC_BATCH,
  DRADS_SYNC_INTERVAL_MS,
} from '../domain/integration.constants';
import { DradsClient } from '../infrastructure/drads/drads.client';
import { DradsIntegrationService } from './drads-integration.service';

/** Mỗi phút: gửi hủy còn treo, hỏi lại ca chưa có kết quả. Tắt bằng INTEGRATION_SYNC_DISABLED=true. */
@Injectable()
export class DradsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DradsSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly client: DradsClient,
    private readonly integration: DradsIntegrationService,
  ) {}

  onModuleInit() {
    if (
      process.env.INTEGRATION_SYNC_DISABLED === 'true' ||
      process.env.NODE_ENV === 'test'
    )
      return;
    this.timer = setInterval(() => void this.tick(), DRADS_SYNC_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running || !this.client.isConfigured()) return;
    this.running = true;
    try {
      await this.integration.pushCancellations(DRADS_SYNC_BATCH);
      await this.integration.reconcile(
        new Date(Date.now() - DRADS_RECONCILE_AFTER_MS),
        DRADS_SYNC_BATCH,
      );
    } catch (err) {
      this.logger.error(`Đồng bộ D-RADS lỗi: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
