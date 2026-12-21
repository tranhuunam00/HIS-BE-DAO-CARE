import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  DRADS_SERVICE_CATEGORY,
  INTEGRATION_SYSTEM,
  MAPPING_ENTITY,
} from '../domain/integration.constants';
import {
  IntegrationMappingOrmEntity,
  IntegrationSystemOrmEntity,
} from '../infrastructure/database/integration.entity';
import { DradsClient } from '../infrastructure/drads/drads.client';

/** Cấu hình kết nối D-RADS: bật/tắt theo chi nhánh, ánh xạ dịch vụ CĐHA -> mã D-RADS. */
@Injectable()
export class IntegrationConfigService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(IntegrationSystemOrmEntity)
    private readonly systems: Repository<IntegrationSystemOrmEntity>,
    @InjectRepository(IntegrationMappingOrmEntity)
    private readonly mappings: Repository<IntegrationMappingOrmEntity>,
    private readonly client: DradsClient,
  ) {}

  async getDradsConfig() {
    const sys = await this.systems.findOne({
      where: { code: INTEGRATION_SYSTEM.DRADS },
    });
    if (!sys)
      throw new NotFoundException(
        'Chưa có cấu hình D-RADS (chạy migration AddExternalIntegrations)',
      );
    return {
      code: sys.code,
      name: sys.name,
      isEnabled: sys.isEnabled,
      enabledBranchIds: sys.enabledBranchIds ?? [],
      // Chỉ báo đã có cấu hình hay chưa, không bao giờ trả khoá
      apiConfigured: this.client.isConfigured(),
      webhookConfigured: !!process.env.DRADS_WEBHOOK_SECRET,
      updatedAt: sys.updatedAt,
    };
  }

  async updateDradsConfig(
    userId: string,
    dto: { isEnabled?: boolean; enabledBranchIds?: string[] },
  ) {
    const sys = await this.systems.findOne({
      where: { code: INTEGRATION_SYSTEM.DRADS },
    });
    if (!sys) throw new NotFoundException('Chưa có cấu hình D-RADS');
    if (dto.isEnabled !== undefined) sys.isEnabled = dto.isEnabled;
    if (dto.enabledBranchIds !== undefined)
      sys.enabledBranchIds = dto.enabledBranchIds;
    sys.updatedByUserId = userId;
    await this.systems.save(sys);
    return this.getDradsConfig();
  }

  /** Danh mục mã bên D-RADS (lấy qua API của họ) cho ô chọn ánh xạ. */
  getDradsCatalog() {
    return this.client.getCatalog();
  }

  /** Mọi dịch vụ CĐHA kèm ánh xạ (nếu có). */
  async listServiceMappings() {
    const rows: Array<{
      service_id: string;
      code: string;
      name: string;
      is_active: boolean;
      external_code: string | null;
      extra: Record<string, unknown> | null;
    }> = await this.db.query(
      `SELECT s.id AS service_id, s.code, s.name, s.is_active, m.external_code, m.extra
         FROM his.services s
         LEFT JOIN his.integration_mappings m
           ON m.local_id = s.id AND m.system_code = $1 AND m.entity_type = $2
        WHERE s.category = $3
        ORDER BY s.name`,
      [
        INTEGRATION_SYSTEM.DRADS,
        MAPPING_ENTITY.SERVICE,
        DRADS_SERVICE_CATEGORY,
      ],
    );
    return rows.map((r) => ({
      serviceId: r.service_id,
      serviceCode: r.code,
      serviceName: r.name,
      isActive: r.is_active,
      templateServiceCode: r.external_code,
      examPartCode:
        typeof r.extra?.examPartCode === 'string' ? r.extra.examPartCode : null,
    }));
  }

  async upsertServiceMapping(
    serviceId: string,
    dto: { templateServiceCode: string; examPartCode: string },
  ) {
    const rows: Array<{ category: string }> = await this.db.query(
      `SELECT category FROM his.services WHERE id = $1`,
      [serviceId],
    );
    if (!rows.length) throw new NotFoundException('Không tìm thấy dịch vụ');
    if (rows[0].category !== DRADS_SERVICE_CATEGORY)
      throw new BadRequestException('Chỉ ánh xạ dịch vụ chẩn đoán hình ảnh');
    let m = await this.mappings.findOne({
      where: {
        systemCode: INTEGRATION_SYSTEM.DRADS,
        entityType: MAPPING_ENTITY.SERVICE,
        localId: serviceId,
      },
    });
    if (!m)
      m = this.mappings.create({
        systemCode: INTEGRATION_SYSTEM.DRADS,
        entityType: MAPPING_ENTITY.SERVICE,
        localId: serviceId,
      });
    m.externalCode = dto.templateServiceCode.trim();
    m.extra = { ...(m.extra ?? {}), examPartCode: dto.examPartCode.trim() };
    await this.mappings.save(m);
    return {
      serviceId,
      templateServiceCode: m.externalCode,
      examPartCode: dto.examPartCode.trim(),
    };
  }

  async deleteServiceMapping(serviceId: string) {
    await this.mappings.delete({
      systemCode: INTEGRATION_SYSTEM.DRADS,
      entityType: MAPPING_ENTITY.SERVICE,
      localId: serviceId,
    });
  }
}
