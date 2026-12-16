import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { IBranchRepositoryToken } from '../../domain/repositories/branch.repository.interface';
import type { IBranchRepository } from '../../domain/repositories/branch.repository.interface';
import { IOrganizationRepositoryToken } from '../../domain/repositories/organization.repository.interface';
import type { IOrganizationRepository } from '../../domain/repositories/organization.repository.interface';
import { CreateBranchDto, BranchResponseDto } from '../dtos/branch.dto';
import { Branch } from '../../domain/entities/branch.model';
import * as crypto from 'crypto';
import { DataSource, In } from 'typeorm';
import { ScopedPermissionOrmEntity } from '../../../auth/infrastructure/database/scoped-permission.entity';
import { RoleOrmEntity } from '../../../auth/infrastructure/database/role.entity';
import { AUTH_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { FEATURE_FLAGS } from '../../../../common/constants/feature-flags.constants';
import { DEFAULT_ROLE_BRANCH_PERMISSIONS } from '../../../../common/constants/permission.constants';

/** Tiền tố tên cột quyền chi tiết theo chi nhánh (canView, canCheckIn, ...). */
const SCOPED_FLAG_PREFIX = 'can';

@Injectable()
export class CreateBranchUseCase {
  constructor(
    @Inject(IBranchRepositoryToken)
    private readonly branchRepository: IBranchRepository,
    @Inject(IOrganizationRepositoryToken)
    private readonly orgRepository: IOrganizationRepository,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Chi nhánh mới mặc định chưa có quyền theo phạm vi nào => ADMIN bị khóa các thao tác nghiệp vụ.
   * Sao chép bộ quyền ADMIN của một chi nhánh có sẵn (cũ nhất); nếu chưa có thì bật toàn bộ quyền
   * (trừ hoàn tiền khi tính năng đang tắt).
   */
  private async grantAdminScopedPermissions(branchId: string): Promise<void> {
    const adminRole = await this.dataSource.getRepository(RoleOrmEntity).findOneBy({ name: AUTH_ROLE_NAME.ADMIN });
    if (!adminRole) return;

    const scopedRepository = this.dataSource.getRepository(ScopedPermissionOrmEntity);
    const existing = await scopedRepository.findOneBy({ roleId: adminRole.id, branchId });
    if (existing) return;

    const template = await scopedRepository.findOne({
      where: { roleId: adminRole.id },
      order: { createdAt: 'ASC' },
    });

    const flagColumns = scopedRepository.metadata.columns
      .map((column) => column.propertyName)
      .filter((name) => name.startsWith(SCOPED_FLAG_PREFIX));
    const flags: Record<string, boolean> = {};
    for (const flag of flagColumns) {
      flags[flag] = template ? Boolean((template as unknown as Record<string, unknown>)[flag]) : true;
    }
    if (!template) {
      flags.canRefundPayment = FEATURE_FLAGS.REFUND_ENABLED;
    }

    await scopedRepository.save(
      scopedRepository.create({ ...flags, roleId: adminRole.id, userId: null, branchId }),
    );
  }

  /**
   * Chi nhánh mới chưa có dòng quyền cho các vai trò nhân viên => nhân viên chỉ thấy màn điểm danh.
   * Cấp bộ quyền mặc định của từng vai trò (DEFAULT_ROLE_BRANCH_PERMISSIONS), bỏ qua vai trò đã có cấu hình.
   */
  private async grantDefaultRoleScopedPermissions(branchId: string): Promise<void> {
    const roleNames = Object.keys(DEFAULT_ROLE_BRANCH_PERMISSIONS);
    const roles = await this.dataSource.getRepository(RoleOrmEntity).find({ where: { name: In(roleNames) } });
    const scopedRepository = this.dataSource.getRepository(ScopedPermissionOrmEntity);
    for (const role of roles) {
      const existing = await scopedRepository.findOneBy({ roleId: role.id, branchId });
      if (existing) continue;
      const flags = Object.fromEntries(DEFAULT_ROLE_BRANCH_PERMISSIONS[role.name].map((flag) => [flag, true]));
      await scopedRepository.save(scopedRepository.create({ ...flags, roleId: role.id, userId: null, branchId }));
    }
  }

  async execute(dto: CreateBranchDto): Promise<BranchResponseDto> {
    const org = await this.orgRepository.findDefault();
    if (!org) {
      throw new NotFoundException('Không tìm thấy cấu hình Tổ chức mặc định. Vui lòng chạy dữ liệu seed.');
    }

    const existingCode = await this.branchRepository.findByCode(dto.code);
    if (existingCode) {
      throw new ConflictException(`Mã chi nhánh "${dto.code}" đã được sử dụng.`);
    }

    const branchId = crypto.randomUUID();
    const branch = Branch.create(
      branchId,
      org.id,
      dto.name,
      dto.code,
      dto.type,
      dto.technicalDirector,
      dto.hotline,
      dto.email,
      dto.province,
      dto.district,
      dto.addressDetail,
      dto.googleMapUrl,
      dto.workingDays,
      dto.openTime,
      dto.closeTime,
      dto.bankName,
      dto.bankAccountNo,
      dto.bankAccountName
    );

    const saved = await this.branchRepository.save(branch);
    await this.grantAdminScopedPermissions(saved.id);
    await this.grantDefaultRoleScopedPermissions(saved.id);
    return {
      id: saved.id,
      organizationId: saved.organizationId,
      name: saved.name,
      code: saved.code,
      type: saved.type,
      technicalDirector: saved.technicalDirector,
      operatingLicense: saved.operatingLicense,
      isActive: saved.isActive,
      hotline: saved.hotline,
      email: saved.email,
      country: saved.country,
      province: saved.province,
      district: saved.district,
      addressDetail: saved.addressDetail,
      googleMapUrl: saved.googleMapUrl,
      workingDays: saved.workingDays,
      openTime: saved.openTime,
      closeTime: saved.closeTime,
      bankName: saved.bankName,
      bankAccountNo: saved.bankAccountNo,
      bankAccountName: saved.bankAccountName,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  }
}
