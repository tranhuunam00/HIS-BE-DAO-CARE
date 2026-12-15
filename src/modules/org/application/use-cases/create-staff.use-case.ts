import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IStaffRepositoryToken } from '../../domain/repositories/staff.repository.interface';
import type { IStaffRepository } from '../../domain/repositories/staff.repository.interface';
import { CreateStaffDto, StaffResponseDto } from '../dtos/staff.dto';
import { Staff } from '../../domain/entities/staff.model';
import { ensureStaffUser, syncStaffUserBranchScopes } from './staff-user.helper';
import { IStaffAssignmentRepositoryToken } from '../../domain/repositories/staff-assignment.repository.interface';
import type { IStaffAssignmentRepository } from '../../domain/repositories/staff-assignment.repository.interface';
import { StaffAssignment } from '../../domain/entities/staff-assignment.model';
import { BranchOrmEntity } from '../../infrastructure/database/branch.entity';
import * as crypto from 'crypto';

@Injectable()
export class CreateStaffUseCase {
  constructor(
    @Inject(IStaffRepositoryToken)
    private readonly staffRepository: IStaffRepository,
    private readonly dataSource: DataSource,
    @Inject(IStaffAssignmentRepositoryToken)
    private readonly staffAssignmentRepository: IStaffAssignmentRepository,
  ) {}

  async execute(dto: CreateStaffDto): Promise<StaffResponseDto> {
    const existingCode = await this.staffRepository.findByCode(dto.staffCode);
    if (existingCode) {
      throw new ConflictException(`Mã nhân viên "${dto.staffCode}" đã được sử dụng.`);
    }

    if (dto.email) {
      const existingEmail = await this.staffRepository.findByEmail(dto.email);
      if (existingEmail) {
        throw new ConflictException(`Email "${dto.email}" đã được sử dụng.`);
      }
    }

    const existingIdNumber = await this.staffRepository.findByIdentityNumber(dto.identityNumber);
    if (existingIdNumber) {
      throw new ConflictException(`Số CCCD/Identity number "${dto.identityNumber}" đã được sử dụng.`);
    }

    // Kiểm tra chi nhánh trước khi tạo tài khoản/nhân sự để không để lại dữ liệu dở dang
    if (dto.branchId) {
      const branch = await this.dataSource.getRepository(BranchOrmEntity).findOneBy({ id: dto.branchId });
      if (!branch) {
        throw new NotFoundException(`Không tìm thấy chi nhánh với ID "${dto.branchId}"`);
      }
    }

    const id = crypto.randomUUID();
    const now = new Date();

    const userId = await ensureStaffUser(
      this.dataSource,
      dto.email || null,
      dto.phone,
      dto.username,
      dto.password,
      dto.roleId,
      null
    );

    const staff = new Staff(
      id,
      dto.fullName,
      new Date(dto.dateOfBirth),
      dto.gender,
      dto.identityNumber,
      dto.phone,
      dto.email || null,
      dto.address || null,
      dto.staffCode,
      new Date(dto.joinDate),
      dto.title,
      true,
      userId || dto.userId || null,
      dto.nickname || null,
      dto.avatarUrl || null,
      dto.academicTitle || null,
      dto.degree || null,
      now,
      now,
      null,
      []
    );

    const saved = await this.staffRepository.save(staff);

    if (dto.branchId) {
      await this.staffAssignmentRepository.save(
        new StaffAssignment(crypto.randomUUID(), saved.id, dto.branchId, dto.specialtyId ?? null, null, true, now, now),
      );
      await syncStaffUserBranchScopes(this.dataSource, saved.id);
    }
    return {
      id: saved.id,
      fullName: saved.fullName,
      dateOfBirth: saved.dateOfBirth,
      gender: saved.gender,
      identityNumber: saved.identityNumber,
      phone: saved.phone,
      email: saved.email,
      address: saved.address,
      staffCode: saved.staffCode,
      joinDate: saved.joinDate,
      title: saved.title,
      isActive: saved.isActive,
      userId: saved.userId,
      certificate: null,
      assignments: [],
      nickname: saved.nickname,
      avatarUrl: saved.avatarUrl,
      academicTitle: saved.academicTitle,
      degree: saved.degree,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  }
}
