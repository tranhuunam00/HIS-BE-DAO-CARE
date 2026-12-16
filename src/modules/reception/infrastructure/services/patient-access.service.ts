import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserOrmEntity } from '../../../auth/infrastructure/database/user.entity';
import { PatientOrmEntity } from '../database/patient.entity';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';

/** Đuôi email hệ thống sinh cho tài khoản bệnh nhân không có email (xem ensurePatientUser). */
export const PATIENT_SYNTHETIC_EMAIL_DOMAIN = '@hisdaocare.com';

export const PATIENT_ACCESS_MESSAGES = {
  FORBIDDEN: 'Bạn chỉ được truy cập hồ sơ của chính mình',
  PATIENT_ID_REQUIRED: 'Vui lòng chọn hồ sơ bệnh nhân (patientId)',
  STAFF_ONLY: 'Chức năng này chỉ dành cho nhân viên phòng khám',
} as const;

/** Thông tin người dùng do JwtAuthGuard gắn vào request. */
export interface RequestUser {
  sub: string;
  roleId?: string;
  roleName?: string | null;
}

export interface PatientContactInfo {
  email?: string | null;
  phone?: string | null;
}

/** Trường hồ sơ nhân viên được phép trả cho tài khoản bệnh nhân. */
const PUBLIC_STAFF_FIELDS = ['id', 'fullName', 'title', 'academicTitle', 'degree', 'avatarUrl', 'gender'] as const;

/** Các quan hệ nhân viên gắn trong lượt khám / lịch hẹn cần ẩn thông tin cá nhân. */
const STAFF_RELATION_KEYS = ['doctor', 'currentDoctor', 'currentNurse', 'performedBy', 'createdBy'] as const;

/** Rút gọn hồ sơ nhân viên: bỏ CCCD, SĐT, email, địa chỉ, ngày sinh, tài khoản... */
export function toPublicStaffRef(staff: any): any {
  if (!staff || typeof staff !== 'object') return staff ?? null;
  const out: Record<string, unknown> = {};
  for (const key of PUBLIC_STAFF_FIELDS) {
    if (key in staff) out[key] = staff[key] ?? null;
  }
  return out;
}

/**
 * Bản sao của lượt khám / lịch hẹn đã rút gọn mọi quan hệ nhân viên (kể cả appointment.doctor lồng bên trong).
 * Dùng cho phản hồi gửi tài khoản bệnh nhân.
 */
export function redactStaffRelations<T>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  const copy: any = { ...(record as any) };
  for (const key of STAFF_RELATION_KEYS) {
    if (key in copy) copy[key] = toPublicStaffRef(copy[key]);
  }
  if (copy.appointment && typeof copy.appointment === 'object') {
    copy.appointment = redactStaffRelations(copy.appointment);
  }
  return copy;
}

/**
 * Phạm vi dữ liệu của tài khoản bệnh nhân (role PATIENT).
 * Một tài khoản sở hữu các hồ sơ có: email trùng email tài khoản, hoặc SĐT trùng username,
 * hoặc `${phone}@hisdaocare.com` trùng email tài khoản (quy ước của ensurePatientUser).
 */
@Injectable()
export class PatientAccessService {
  constructor(private readonly dataSource: DataSource) {}

  isPatient(user?: RequestUser | null): boolean {
    return !!user && user.roleName === PATIENT_ROLE_NAME;
  }

  private async loadAccount(user: RequestUser): Promise<UserOrmEntity> {
    const account = await this.dataSource.getRepository(UserOrmEntity).findOneBy({ id: user.sub });
    if (!account) {
      throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.FORBIDDEN);
    }
    return account;
  }

  /** Hồ sơ có thuộc tài khoản không (theo email/SĐT). */
  matchesAccount(account: Pick<UserOrmEntity, 'email' | 'username'>, contact: PatientContactInfo): boolean {
    const accountEmail = account.email?.trim().toLowerCase() || null;
    const username = account.username?.trim() || null;
    const email = contact.email?.trim().toLowerCase() || null;
    const phone = contact.phone?.trim() || null;
    if (accountEmail && email && accountEmail === email) return true;
    if (username && phone && username === phone) return true;
    if (accountEmail && phone && accountEmail === `${phone}${PATIENT_SYNTHETIC_EMAIL_DOMAIN}`) return true;
    return false;
  }

  async getOwnedPatientIds(user: RequestUser): Promise<string[]> {
    const account = await this.loadAccount(user);
    const accountEmail = account.email?.trim().toLowerCase() || '';
    const username = account.username?.trim() || '';
    const conditions: string[] = [];
    if (accountEmail) {
      conditions.push('LOWER(patient.email) = :accountEmail');
      // CONCAT nhận kiểu "any": phải ép kiểu tham số, nếu không PostgreSQL báo
      // "could not determine data type of parameter" và mọi tài khoản bệnh nhân bị lỗi 500.
      conditions.push('CONCAT(patient.phone, CAST(:domain AS text)) = :accountEmail');
    }
    if (username) {
      conditions.push('patient.phone = :username');
    }
    if (conditions.length === 0) return [];

    const rows = await this.dataSource
      .getRepository(PatientOrmEntity)
      .createQueryBuilder('patient')
      .select('patient.id', 'id')
      .where(`(${conditions.join(' OR ')})`, {
        accountEmail,
        username,
        domain: PATIENT_SYNTHETIC_EMAIL_DOMAIN,
      })
      .getRawMany<{ id: string }>();
    return rows.map((row) => row.id);
  }

  /** Nhân viên: luôn cho phép. Bệnh nhân: chỉ hồ sơ của mình. */
  async assertCanAccessPatient(user: RequestUser | undefined, patientId: string | null | undefined): Promise<void> {
    if (!this.isPatient(user)) return;
    if (!patientId) {
      throw new BadRequestException(PATIENT_ACCESS_MESSAGES.PATIENT_ID_REQUIRED);
    }
    const owned = await this.getOwnedPatientIds(user!);
    if (!owned.includes(patientId)) {
      throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.FORBIDDEN);
    }
  }

  /** Bệnh nhân tạo/sửa hồ sơ: thông tin liên hệ mới phải vẫn thuộc tài khoản. */
  async assertContactBelongsToAccount(user: RequestUser | undefined, contact: PatientContactInfo): Promise<void> {
    if (!this.isPatient(user)) return;
    const account = await this.loadAccount(user!);
    if (!this.matchesAccount(account, contact)) {
      throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.FORBIDDEN);
    }
  }

  /** Email thật của tài khoản (bỏ email hệ thống tự sinh) để gắn vào hồ sơ mới. */
  async getAccountRealEmail(user: RequestUser): Promise<string | null> {
    const account = await this.loadAccount(user);
    const email = account.email?.trim().toLowerCase() || null;
    if (!email || email.endsWith(PATIENT_SYNTHETIC_EMAIL_DOMAIN)) return null;
    return email;
  }

  /** Bệnh nhân: ẩn thông tin cá nhân của nhân viên trong phản hồi. Nhân viên: giữ nguyên. */
  redactForPatient<T>(user: RequestUser | undefined | null, data: T): T {
    if (!this.isPatient(user)) return data;
    return (Array.isArray(data) ? data.map((item) => redactStaffRelations(item)) : redactStaffRelations(data)) as T;
  }

  assertStaff(user: RequestUser | undefined): void {
    if (this.isPatient(user)) {
      throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.STAFF_ONLY);
    }
  }
}
