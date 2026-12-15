import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IStaffRepositoryToken } from '../../domain/repositories/staff.repository.interface';
import type { IStaffRepository } from '../../domain/repositories/staff.repository.interface';
import { UpdateStaffDto, StaffResponseDto } from '../dtos/staff.dto';
import { Staff } from '../../domain/entities/staff.model';
import { ensureStaffUser, syncStaffUserBranchScopes } from './staff-user.helper';

@Injectable()
export class UpdateStaffUseCase {
  constructor(
    @Inject(IStaffRepositoryToken)
    private readonly staffRepository: IStaffRepository,
    private readonly dataSource: DataSource
  ) {}

  async execute(id: string, dto: UpdateStaffDto): Promise<StaffResponseDto> {
    const staff = await this.staffRepository.findById(id);
    if (!staff) {
      throw new NotFoundException(`Không tìm thấy nhân viên với ID "${id}"`);
    }

    if (dto.email && dto.email !== staff.email) {
      const existingEmail = await this.staffRepository.findByEmail(dto.email);
      if (existingEmail) {
        throw new ConflictException(`Email "${dto.email}" đã được sử dụng.`);
      }
    }

    if (dto.identityNumber && dto.identityNumber !== staff.identityNumber) {
      const existingIdNumber = await this.staffRepository.findByIdentityNumber(dto.identityNumber);
      if (existingIdNumber) {
        throw new ConflictException(`Số CCCD/Identity number "${dto.identityNumber}" đã được sử dụng.`);
      }
    }

    const finalEmail = dto.email !== undefined ? dto.email : staff.email;
    const finalPhone = dto.phone !== undefined ? dto.phone : staff.phone;

    const userId = await ensureStaffUser(
      this.dataSource,
      finalEmail,
      finalPhone,
      dto.username,
      dto.password,
      dto.roleId,
      staff.userId
    );

    const updatedStaff = new Staff(
      staff.id,
      dto.fullName !== undefined ? dto.fullName : staff.fullName,
      dto.dateOfBirth !== undefined ? new Date(dto.dateOfBirth) : staff.dateOfBirth,
      dto.gender !== undefined ? dto.gender : staff.gender,
      dto.identityNumber !== undefined ? dto.identityNumber : staff.identityNumber,
      dto.phone !== undefined ? dto.phone : staff.phone,
      dto.email !== undefined ? dto.email : staff.email,
      dto.address !== undefined ? dto.address : staff.address,
      staff.staffCode, // code remains read-only
      staff.joinDate, // join date stays same or from model
      dto.title !== undefined ? dto.title : staff.title,
      staff.isActive,
      userId !== null ? userId : (dto.userId !== undefined ? dto.userId : staff.userId),
      dto.nickname !== undefined ? dto.nickname : staff.nickname,
      dto.avatarUrl !== undefined ? dto.avatarUrl : staff.avatarUrl,
      dto.academicTitle !== undefined ? dto.academicTitle : staff.academicTitle,
      dto.degree !== undefined ? dto.degree : staff.degree,
      staff.createdAt,
      new Date(),
      staff.certificate,
      staff.assignments
    );

    const saved = await this.staffRepository.save(updatedStaff);
    // Tài khoản vừa được tạo cho nhân sự cũ: cấp phạm vi theo nơi làm việc đã phân công
    if (userId && userId !== staff.userId) {
      await syncStaffUserBranchScopes(this.dataSource, staff.id);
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
      certificate: saved.certificate ? {
        id: saved.certificate.id,
        staffId: saved.certificate.staffId,
        certificateNumber: saved.certificate.certificateNumber,
        issuedDate: saved.certificate.issuedDate,
        expiryDate: saved.certificate.expiryDate,
        issuedBy: saved.certificate.issuedBy,
        scopeOfPractice: saved.certificate.scopeOfPractice,
        signatureScanUrl: saved.certificate.signatureScanUrl,
        createdAt: saved.certificate.createdAt,
        updatedAt: saved.certificate.updatedAt
      } : null,
      assignments: saved.assignments ? saved.assignments.map(a => ({
        id: a.id,
        staffId: a.staffId,
        branchId: a.branchId,
        specialtyId: a.specialtyId,
        roomId: a.roomId,
        isPrimary: a.isPrimary,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt
      })) : [],
      nickname: saved.nickname,
      avatarUrl: saved.avatarUrl,
      academicTitle: saved.academicTitle,
      degree: saved.degree,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  }
}
