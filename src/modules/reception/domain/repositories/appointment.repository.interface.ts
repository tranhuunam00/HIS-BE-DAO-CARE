import { Appointment } from '../entities/appointment.model';

export interface IAppointmentRepository {
  findAll(filters: { patientId?: string; branchId?: string; branchIds?: string[]; doctorId?: string; date?: string; status?: string; phone?: string; startDate?: string; endDate?: string; visitMode?: string }): Promise<Appointment[]>;
  findById(id: string): Promise<Appointment | null>;
  findByCode(code: string): Promise<Appointment | null>;
  save(appointment: Omit<Appointment, 'id'> & { id?: string }): Promise<Appointment>;
  countAll(): Promise<number>;
  getDoctorAppointments(doctorId: string, date: string): Promise<Appointment[]>;
  /** Mã kế tiếp theo tiền tố, vd LH261215- => LH261215-0003 */
  nextCode(prefix: string): Promise<string>;
}
