import { EntityManager, In } from 'typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';

export const PHONE_CLAIM_MESSAGES = {
  HAS_CLINICAL_HISTORY:
    'Số điện thoại này đã có hồ sơ khám tại phòng khám. Để bảo vệ bệnh án, vui lòng liên hệ lễ tân ' +
    '(hoặc hotline 1900 6060) để kích hoạt tài khoản app.',
} as const;

export interface PhoneClaimCheck {
  /** Hồ sơ đang dùng SĐT này (cả gia đình có thể dùng chung). */
  profiles: PatientOrmEntity[];
  /** true nếu có ít nhất 1 hồ sơ đã từng đến khám. */
  hasClinicalHistory: boolean;
}

/**
 * Chưa có OTP SMS nên không xác minh được ai đang giữ số điện thoại.
 * Vì vậy chỉ cho tự nhận các hồ sơ CHƯA có lượt khám nào (vd. hồ sơ sinh ra từ đặt lịch nhanh).
 * Hồ sơ đã có bệnh án phải được lễ tân kích hoạt sau khi đối chiếu giấy tờ.
 */
export async function checkPhoneClaim(manager: EntityManager, phone: string): Promise<PhoneClaimCheck> {
  const profiles = await manager.find(PatientOrmEntity, { where: { phone }, order: { createdAt: 'ASC' } });
  if (profiles.length === 0) {
    return { profiles, hasClinicalHistory: false };
  }
  const visits = await manager.count(PatientVisitOrmEntity, {
    where: { patientId: In(profiles.map((p) => p.id)) },
  });
  return { profiles, hasClinicalHistory: visits > 0 };
}
