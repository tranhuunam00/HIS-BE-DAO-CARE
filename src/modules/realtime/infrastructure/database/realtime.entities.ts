import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'care_conversations', schema: 'his' })
@Index('IDX_care_conversations_patient', ['patientId'])
@Index('IDX_care_conversations_branch', ['branchId', 'lastMessageAt'])
export class CareConversationOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'household_id', type: 'uuid', nullable: true })
  householdId: string | null;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'assigned_staff_id', type: 'uuid', nullable: true })
  assignedStaffId: string | null;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  lastMessageAt: Date | null;

  @Column({ name: 'last_message_preview', type: 'text', nullable: true })
  lastMessagePreview: string | null;

  @Column({ name: 'unread_patient', type: 'integer', default: 0 })
  unreadPatient: number;

  @Column({ name: 'unread_staff', type: 'integer', default: 0 })
  unreadStaff: number;

  @Column({ type: 'varchar', length: 20, default: 'OPEN' })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'care_messages', schema: 'his' })
@Index('IDX_care_messages_conv', ['conversationId', 'createdAt'])
export class CareMessageOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'conversation_id', type: 'uuid' })
  conversationId: string;

  @ManyToOne(() => CareConversationOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation: CareConversationOrmEntity;

  @Column({ name: 'sender_user_id', type: 'uuid' })
  senderUserId: string;

  @Column({ name: 'sender_role', type: 'varchar', length: 20 })
  senderRole: string; // 'PATIENT' | 'STAFF' | 'SYSTEM'

  @Column({ name: 'sender_name', type: 'varchar', length: 150 })
  senderName: string;

  @Column({ type: 'varchar', length: 20, default: 'TEXT' })
  kind: string; // 'TEXT' | 'IMAGE' | 'CALL_LOG'

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  attachments: string[];

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'telehealth_sessions', schema: 'his' })
@Index('IDX_telehealth_patient', ['patientId', 'createdAt'])
export class TelehealthSessionOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'room_code', type: 'varchar', length: 40, unique: true })
  roomCode: string;

  @Column({ name: 'appointment_id', type: 'uuid', nullable: true })
  appointmentId: string | null;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'doctor_id', type: 'uuid', nullable: true })
  doctorId: string | null;

  @Column({ type: 'varchar', length: 20, default: 'WAITING' })
  status: string; // 'WAITING' | 'ACTIVE' | 'ENDED'

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ name: 'duration_seconds', type: 'integer', nullable: true })
  durationSeconds: number | null;

  @Column({ name: 'call_summary', type: 'text', nullable: true })
  callSummary: string | null;

  /** Đồng ý khám từ xa người bệnh đã ký trước khi vào phòng (mục 3.2) */
  @Column({ name: 'consent_id', type: 'uuid', nullable: true })
  consentId: string | null;

  /** Lý do khám (bệnh trong danh mục) – bác sĩ thấy ngay khi nhận cuộc gọi */
  @Column({ name: 'condition_name', type: 'varchar', length: 255, nullable: true })
  conditionName: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'push_tokens', schema: 'his' })
export class PushTokenOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  platform: string; // 'ANDROID' | 'IOS' | 'WEB'

  @Column({ type: 'text' })
  token: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  lastSeenAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'consultation_ratings', schema: 'his' })
@Index('IDX_consultation_ratings_doctor', ['doctorId', 'createdAt'])
export class ConsultationRatingOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'doctor_id', type: 'uuid', nullable: true })
  doctorId: string | null;

  @Column({ name: 'appointment_id', type: 'uuid', nullable: true })
  appointmentId: string | null;

  /** Đánh giá sau lượt khám tại phòng khám (mời qua thông báo VISIT_SURVEY) */
  @Column({ name: 'visit_id', type: 'uuid', nullable: true })
  visitId: string | null;

  @Column({ name: 'telehealth_session_id', type: 'uuid', nullable: true })
  telehealthSessionId: string | null;

  @Column({ type: 'integer' })
  rating: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tags: string[];

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
