import { Patient } from '../entities/patient.model';

export interface IPatientRepository {
  findAll(search?: string): Promise<Patient[]>;
  findById(id: string): Promise<Patient | null>;
  findByPhone(phone: string): Promise<Patient | null>;
  /** Mọi hồ sơ dùng SĐT này (cả gia đình có thể dùng chung 1 số). */
  findAllByPhone(phone: string): Promise<Patient[]>;
  findByCode(code: string): Promise<Patient | null>;
  findByCccd(cccd: string): Promise<Patient | null>;
  save(patient: Omit<Patient, 'id'> & { id?: string }): Promise<Patient>;
  delete(id: string): Promise<void>;
  countAll(): Promise<number>;
  /** Mã kế tiếp theo tiền tố, vd BN-2026- => BN-2026-0042 */
  nextCode(prefix: string): Promise<string>;
}
