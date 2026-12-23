import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
} from '@nestjs/common';
import {
  FakeAccess,
  FakeCareRepository,
  FakeClock,
  patient,
} from './fake-care.repository';
import {
  AddHouseholdMemberUseCase,
  CreateHouseholdUseCase,
  GetMyHouseholdUseCase,
  RemoveHouseholdMemberUseCase,
  UpdateHouseholdMemberUseCase,
  UpdateHouseholdUseCase,
} from '../household.use-cases';
import {
  ListVitalsUseCase,
  RecordVitalUseCase,
  UpdateAlertUseCase,
} from '../vitals.use-cases';
import {
  CreateReferralUseCase,
  ListPatientReferralsUseCase,
  ListReferralsUseCase,
  PartnerReferralUseCase,
  PatientCounterUploadUseCase,
  RemindReferralUseCase,
  ReviewReferralUseCase,
} from '../referral.use-cases';
import {
  AddScreeningUseCase,
  AddVaccinationUseCase,
  DeleteVaccinationUseCase,
  MedicationIntakeUseCase,
} from '../prevention.use-cases';
import {
  GetCarePanelUseCase,
  GetPatientChartUseCase,
} from '../panel.use-cases';
import {
  ALERT_STATUS,
  REFERRAL_STATUS,
  RISK_TIER,
  VITAL_TYPE,
} from '../../../domain/constants/care.constants';

const PATIENT_USER = { sub: 'patient-lan', roleName: 'PATIENT' };
const OTHER_PATIENT = { sub: 'patient-x', roleName: 'PATIENT' };
const DOCTOR = { sub: 'user-doctor', roleName: 'DOCTOR' };

function setup() {
  const repo = new FakeCareRepository();
  const access = new FakeAccess();
  const clock = new FakeClock();
  repo.patients.push(
    patient('p-lan', 'Trần Thị Lan'),
    patient('p-an', 'Nguyễn Minh An', { gender: 'MALE', dob: '1985-01-01' }),
    patient('p-ngoc', 'Nguyễn Bảo Ngọc', { dob: '2022-05-01' }),
  );
  repo.staff.push({
    id: 's-mai',
    userId: 'user-doctor',
    fullName: 'Lê Thị Mai',
    title: 'BS.',
    capacity: 200,
  });
  access.owned['patient-lan'] = ['p-lan', 'p-an', 'p-ngoc'];
  return { repo, access, clock };
}

async function household(ctx: ReturnType<typeof setup>) {
  const create = new CreateHouseholdUseCase(ctx.repo, ctx.access);
  return create.execute(PATIENT_USER, { ownerPatientId: 'p-an' });
}

describe('Household use cases', () => {
  it('tạo hộ với chủ hộ toàn quyền, gọi lại trả hộ sẵn có', async () => {
    const ctx = setup();
    const h = await household(ctx);
    expect(h.code).toBe('HH-000001');
    expect(h.name).toBe('HỘ NGUYỄN MINH AN');
    expect(h.members).toHaveLength(1);
    expect(h.members[0]).toMatchObject({ relation: 'OWNER', access: 'FULL' });
    const again = await household(ctx);
    expect(again.id).toBe(h.id);
    expect(
      await new GetMyHouseholdUseCase(ctx.repo, ctx.access).execute(
        PATIENT_USER,
      ),
    ).toMatchObject({ id: h.id });
  });

  it('bệnh nhân khác không tạo được hộ cho hồ sơ không sở hữu', async () => {
    const ctx = setup();
    await expect(
      new CreateHouseholdUseCase(ctx.repo, ctx.access).execute(OTHER_PATIENT, {
        ownerPatientId: 'p-an',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('thêm thành viên, người thân không hồ sơ; chặn trùng hộ', async () => {
    const ctx = setup();
    const h = await household(ctx);
    const add = new AddHouseholdMemberUseCase(ctx.repo, ctx.access);
    await add.execute(PATIENT_USER, h.id, {
      patientId: 'p-lan',
      relation: 'PARENT',
    });
    const withDeceased = await add.execute(PATIENT_USER, h.id, {
      displayName: 'Chồng (đã mất)',
      relation: 'OTHER',
      isDeceased: true,
    });
    expect(withDeceased.members).toHaveLength(3);
    // thêm lại cùng hộ: bỏ qua
    await add.execute(PATIENT_USER, h.id, {
      patientId: 'p-lan',
      relation: 'PARENT',
    });
    expect(ctx.repo.members).toHaveLength(3);

    const other = await ctx.repo.createHousehold({
      code: 'HH-9',
      name: 'X',
      branchId: null,
      primaryDoctorId: null,
      primaryNurseId: null,
      environmentNote: null,
    });
    await expect(
      add.execute(DOCTOR, other.id, { patientId: 'p-lan', relation: 'OTHER' }),
    ).rejects.toThrow(ConflictException);
    await expect(
      add.execute(PATIENT_USER, h.id, { relation: 'CHILD' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      add.execute(PATIENT_USER, h.id, {
        patientId: 'p-ngoc',
        relation: 'OWNER',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('chỉ nhân viên đặt ngưỡng cá nhân; không xoá chủ hộ', async () => {
    const ctx = setup();
    const h = await household(ctx);
    const member = await ctx.repo.addMember({
      ...h.members[0],
      id: undefined as never,
      patientId: 'p-lan',
      relation: 'PARENT',
      access: 'VIEW',
    });
    const update = new UpdateHouseholdMemberUseCase(ctx.repo, ctx.access);
    await expect(
      update.execute(PATIENT_USER, member.id, { bpThresholdSys: 130 }),
    ).rejects.toThrow(ForbiddenException);
    const updated = await update.execute(DOCTOR, member.id, {
      bpThresholdSys: 130,
      bpThresholdDia: 80,
    });
    expect(updated.bpThresholdSys).toBe(130);
    await expect(
      update.execute(DOCTOR, h.members[0].id, { relation: 'CHILD' }),
    ).rejects.toThrow(BadRequestException);
    const remove = new RemoveHouseholdMemberUseCase(ctx.repo, ctx.access);
    await expect(remove.execute(PATIENT_USER, h.members[0].id)).rejects.toThrow(
      BadRequestException,
    );
    await remove.execute(PATIENT_USER, member.id);
    expect(ctx.repo.members).toHaveLength(1);
  });

  it('chủ hộ cập nhật chi nhánh, bác sĩ gia đình và môi trường sống; chặn đổi điều dưỡng', async () => {
    const ctx = setup();
    const h = await household(ctx);
    const update = new UpdateHouseholdUseCase(ctx.repo, ctx.access);
    const saved = await update.execute(PATIENT_USER, h.id, {
      branchId: 'branch-1',
      primaryDoctorId: 's-mai',
      environmentNote: 'Nhà có người cao tuổi, bậc thềm thấp',
    });
    expect(saved).toMatchObject({
      branchId: 'branch-1',
      primaryDoctorId: 's-mai',
      environmentNote: 'Nhà có người cao tuổi, bậc thềm thấp',
    });
    await expect(
      update.execute(PATIENT_USER, h.id, { primaryNurseId: 'n-1' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      update.execute(OTHER_PATIENT, h.id, { environmentNote: 'x' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('bác sĩ đã đủ định mức hộ → 409; giữ nguyên bác sĩ hiện tại vẫn sửa được hộ', async () => {
    const ctx = setup();
    ctx.repo.staff[0].capacity = 1;
    const h = await household(ctx);
    const update = new UpdateHouseholdUseCase(ctx.repo, ctx.access);
    await update.execute(PATIENT_USER, h.id, { primaryDoctorId: 's-mai' });
    // Hộ thứ 2 chọn cùng bác sĩ → vượt định mức 1 hộ
    ctx.repo.patients.push(patient('p-x', 'Phạm X'));
    ctx.access.owned['patient-lan'].push('p-x');
    await expect(
      new CreateHouseholdUseCase(ctx.repo, ctx.access).execute(PATIENT_USER, { ownerPatientId: 'p-x', primaryDoctorId: 's-mai' }),
    ).rejects.toThrow(ConflictException);
    await expect(
      update.execute(PATIENT_USER, h.id, { primaryDoctorId: 's-mai', environmentNote: 'ok' }),
    ).resolves.toMatchObject({ environmentNote: 'ok' });
  });

  it('bác sĩ tạm ngưng nhận hộ mới → 409', async () => {
    const ctx = setup();
    ctx.repo.staff[0].accepting = false;
    const h = await household(ctx);
    await expect(
      new UpdateHouseholdUseCase(ctx.repo, ctx.access).execute(PATIENT_USER, h.id, { primaryDoctorId: 's-mai' }),
    ).rejects.toThrow(ConflictException);
  });
});

describe('Vitals & alerts', () => {
  it('vượt ngưỡng lần 2 liên tiếp → cảnh báo đỏ SLA 15 phút, không phát trùng', async () => {
    const ctx = setup();
    const h = await household(ctx);
    await new AddHouseholdMemberUseCase(ctx.repo, ctx.access).execute(
      PATIENT_USER,
      h.id,
      { patientId: 'p-lan', relation: 'PARENT' },
    );
    const record = new RecordVitalUseCase(ctx.repo, ctx.access, ctx.clock);

    const ok = await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 125,
      diastolic: 80,
    });
    expect(ok.vital.isAbnormal).toBe(false);
    ctx.clock.advanceMinutes(60);
    const first = await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 158,
      diastolic: 96,
    });
    expect(first).toMatchObject({ alert: null, consecutiveAbnormal: 1 });
    ctx.clock.advanceMinutes(60);
    const second = await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 165,
      diastolic: 100,
    });
    expect(second.alert).toMatchObject({
      level: RISK_TIER.RED,
      status: ALERT_STATUS.OPEN,
      householdId: h.id,
    });
    expect(second.alert!.message).toContain('165/100');
    expect(second.alert!.slaDueAt!.getTime() - ctx.clock.now().getTime()).toBe(
      15 * 60_000,
    );
    ctx.clock.advanceMinutes(10);
    const third = await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 170,
      diastolic: 100,
    });
    expect(third.alert).toBeNull();
    expect(ctx.repo.alerts).toHaveLength(1);

    const list = await new ListVitalsUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(PATIENT_USER, 'p-lan', { type: VITAL_TYPE.BLOOD_PRESSURE });
    expect(list).toHaveLength(4);

    const handled = await new UpdateAlertUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, second.alert!.id, {
      status: ALERT_STATUS.CALLED,
      note: 'Đã gọi, hẹn telehealth',
    });
    expect(handled).toMatchObject({
      status: 'CALLED',
      handledByName: 'BS. Lê Thị Mai',
    });
    await expect(
      new UpdateAlertUseCase(ctx.repo, ctx.access, ctx.clock).execute(
        PATIENT_USER,
        second.alert!.id,
        { status: 'RESOLVED' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('thiếu giá trị → 400; bệnh nhân khác → 403', async () => {
    const ctx = setup();
    const record = new RecordVitalUseCase(ctx.repo, ctx.access, ctx.clock);
    await expect(
      record.execute(PATIENT_USER, 'p-lan', { type: VITAL_TYPE.GLUCOSE }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      record.execute(OTHER_PATIENT, 'p-lan', {
        type: VITAL_TYPE.GLUCOSE,
        value: 6,
      }),
    ).rejects.toThrow(ForbiddenException);
    const g = await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.GLUCOSE,
      value: 13.2,
    });
    expect(g.vital).toMatchObject({
      isAbnormal: true,
      unit: 'mmol/L',
      systolic: null,
    });
  });
});

describe('Referral closed loop', () => {
  it('tạo phiếu → người bệnh thấy OTP → đối tác mở & hồi chuyển → BSGĐ rà soát', async () => {
    const ctx = setup();
    ctx.repo.meds['p-lan'] = [
      {
        name: 'Amlodipin 5mg',
        instruction: '1 viên sáng',
        prescribedAt: new Date('2026-12-01'),
      },
    ];
    ctx.repo.allergies['p-lan'] = ['Penicillin'];
    const created = await new CreateReferralUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, {
      patientId: 'p-lan',
      specialty: 'Tim mạch',
      partnerName: 'Bệnh viện đối tác',
      priority: 'PRIORITY',
      reason: 'Tăng huyết áp kháng trị',
      diagnosisCodes: ['I10'],
    });
    expect(created.code).toBe('CT-2612-0001');
    expect(created).not.toHaveProperty('otpCode');
    expect(created.currentMedications).toBe('Amlodipin 5mg 1 viên sáng');
    expect(created.fromDoctorId).toBe('s-mai');

    const mine = await new ListPatientReferralsUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(PATIENT_USER, 'p-lan');
    const otp = mine[0].otpCode!;
    expect(otp).toMatch(/^\d{6}$/);
    const token = mine[0].accessToken!;

    const partner = new PartnerReferralUseCase(ctx.repo, ctx.clock);
    expect(await partner.peek(token)).toMatchObject({
      code: 'CT-2612-0001',
      specialty: 'Tim mạch',
    });
    await expect(partner.open(token, '000000x')).rejects.toThrow(
      ForbiddenException,
    );
    const summary = await partner.open(token, otp, '1.2.3.4');
    expect(summary).toMatchObject({
      status: REFERRAL_STATUS.VIEWED,
      allergies: ['Penicillin'],
      patient: { fullName: 'Trần Thị Lan', age: 68 },
    });
    expect(ctx.repo.referrals[0].accessLog[0]).toMatchObject({
      action: 'OPEN',
      ip: '1.2.3.4',
    });

    await expect(
      partner.counter(token, otp, { diagnosis: '' }),
    ).rejects.toThrow(BadRequestException);
    await partner.counter(token, otp, {
      diagnosis: 'THA kháng trị, dày thất trái nhẹ',
      treatment: 'Amlodipin 10mg',
      recommendation: 'Đo HA tại nhà 2 lần/ngày',
    });
    expect(ctx.repo.referrals[0]).toMatchObject({
      status: REFERRAL_STATUS.COUNTER_REFERRED,
      counterSource: 'PARTNER',
    });

    const list = await new ListReferralsUseCase(ctx.repo, ctx.access).execute(
      DOCTOR,
      {},
    );
    expect(list).toMatchObject({ pendingReview: 1, completionRate: 0 });
    expect(list.items[0]).not.toHaveProperty('otpCode');

    const reviewed = await new ReviewReferralUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, created.id, 'Tăng liều Amlodipin');
    expect(reviewed).toMatchObject({
      status: REFERRAL_STATUS.REVIEWED,
      reviewedByName: 'BS. Lê Thị Mai',
    });
    await expect(
      new ReviewReferralUseCase(ctx.repo, ctx.access, ctx.clock).execute(
        DOCTOR,
        created.id,
      ),
    ).rejects.toThrow(BadRequestException);
    // Khép vòng: OTP không còn hiện cho người bệnh
    const after = await new ListPatientReferralsUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(PATIENT_USER, 'p-lan');
    expect(after[0].otpCode).toBeNull();
  });

  it('liên kết hết hạn sau 72 giờ; nhắc lại gia hạn; người bệnh tự tải kết quả', async () => {
    const ctx = setup();
    const created = await new CreateReferralUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, {
      patientId: 'p-lan',
      specialty: 'Nội tiết',
      partnerName: 'Đối tác 2',
      reason: 'Kiểm soát đường huyết kém',
    });
    const token = ctx.repo.referrals[0].accessToken;
    ctx.clock.advanceMinutes(73 * 60);
    await expect(
      new PartnerReferralUseCase(ctx.repo, ctx.clock).peek(token),
    ).rejects.toThrow(GoneException);
    const reminded = await new RemindReferralUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, created.id);
    expect(reminded.remindedAt).toEqual(ctx.clock.now());
    expect(
      await new PartnerReferralUseCase(ctx.repo, ctx.clock).peek(token),
    ).toMatchObject({ code: created.code });

    await new PatientCounterUploadUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(PATIENT_USER, created.id, { attachmentUrl: '/storage/kq.pdf' });
    expect(ctx.repo.referrals[0]).toMatchObject({
      status: REFERRAL_STATUS.COUNTER_REFERRED,
      counterSource: 'PATIENT',
    });
    await expect(
      new CreateReferralUseCase(ctx.repo, ctx.access, ctx.clock).execute(
        PATIENT_USER,
        created as never,
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('Prevention', () => {
  it('khai báo mũi tiêm: bệnh nhân SELF_DECLARED, không xoá mũi do phòng khám ghi', async () => {
    const ctx = setup();
    const add = new AddVaccinationUseCase(ctx.repo, ctx.access, ctx.clock);
    const self = await add.execute(PATIENT_USER, 'p-ngoc', {
      vaccineCode: 'JE',
      vaccineName: 'Viêm não Nhật Bản',
      administeredAt: '2026-10-01',
    });
    const clinic = await add.execute(DOCTOR, 'p-ngoc', {
      vaccineCode: 'FLU',
      vaccineName: 'Cúm mùa',
      administeredAt: '2026-11-01',
      doseNo: 20,
    });
    expect(self.source).toBe('SELF_DECLARED');
    expect(clinic).toMatchObject({ source: 'CLINIC', doseNo: 10 });
    await expect(
      add.execute(PATIENT_USER, 'p-ngoc', {
        vaccineCode: 'X',
        vaccineName: 'X',
        administeredAt: '2027-01-01',
      }),
    ).rejects.toThrow(BadRequestException);
    const del = new DeleteVaccinationUseCase(ctx.repo, ctx.access);
    await expect(del.execute(PATIENT_USER, clinic.id)).rejects.toThrow(
      ForbiddenException,
    );
    await del.execute(PATIENT_USER, self.id);
    expect(ctx.repo.vaccinations).toHaveLength(1);
  });

  it('lưu kết quả sàng lọc và đánh dấu đã uống thuốc', async () => {
    const ctx = setup();
    const s = await new AddScreeningUseCase(ctx.repo, ctx.access).execute(
      PATIENT_USER,
      'p-lan',
      {
        toolId: 'findrisc',
        toolName: 'Nguy cơ ĐTĐ típ 2',
        score: 14,
        level: 'MEDIUM',
        summary: 'Nguy cơ trung bình',
      },
    );
    expect(s.level).toBe('MEDIUM');
    await expect(
      new AddScreeningUseCase(ctx.repo, ctx.access).execute(
        PATIENT_USER,
        'p-lan',
        { toolId: 'x', toolName: 'x', level: 'BAD' as never, summary: '' },
      ),
    ).rejects.toThrow(BadRequestException);

    const intake = new MedicationIntakeUseCase(ctx.repo, ctx.access, ctx.clock);
    const dose = {
      medicationName: 'Amlodipin 5mg',
      doseDate: '2026-12-14',
      slot: 'MORNING' as const,
    };
    await intake.toggle(PATIENT_USER, 'p-lan', { ...dose, taken: true });
    await intake.toggle(PATIENT_USER, 'p-lan', { ...dose, taken: true });
    expect(
      await intake.list(PATIENT_USER, 'p-lan', '2026-12-01', '2026-12-14'),
    ).toHaveLength(1);
    await intake.toggle(PATIENT_USER, 'p-lan', { ...dose, taken: false });
    expect(ctx.repo.intakes).toHaveLength(0);
    await expect(
      intake.toggle(PATIENT_USER, 'p-lan', {
        ...dose,
        doseDate: '2026-12-20',
        taken: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('Care panel & chart', () => {
  it('phân tầng hộ, cảnh báo đỏ, hồi chuyển chờ rà soát và chỉ số chất lượng', async () => {
    const ctx = setup();
    const h = await household(ctx);
    const add = new AddHouseholdMemberUseCase(ctx.repo, ctx.access);
    await add.execute(PATIENT_USER, h.id, {
      patientId: 'p-lan',
      relation: 'PARENT',
    });
    await add.execute(PATIENT_USER, h.id, {
      patientId: 'p-ngoc',
      relation: 'CHILD',
    });
    const record = new RecordVitalUseCase(ctx.repo, ctx.access, ctx.clock);
    await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 160,
      diastolic: 95,
    });
    ctx.clock.advanceMinutes(30);
    await record.execute(PATIENT_USER, 'p-lan', {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      systolic: 165,
      diastolic: 100,
    });

    // Hộ thứ 2: xanh
    repoHousehold(ctx, 'p-green');
    ctx.repo.visits.push(
      visit('p-an', 's-mai', '2026-12-01'),
      visit('p-an', 's-mai', '2026-12-10'),
      visit('p-lan', 's-mai', '2026-12-02'),
      visit('p-lan', 's-other', '2026-12-05'),
    );
    const panel = await new GetCarePanelUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, {});
    expect(panel.totals).toMatchObject({
      households: 2,
      red: 1,
      green: 1,
      yellow: 0,
      capacity: 200,
      openRedAlerts: 1,
    });
    expect(panel.households[0]).toMatchObject({ tier: 'RED', memberCount: 3 });
    expect(panel.households[0].reason).toMatch(/^Mẹ: Huyết áp 165\/100/);
    expect(panel.redAlerts[0]).toMatchObject({
      patientAge: 68,
      slaRemainingMinutes: 15,
    });
    expect(panel.quality.coci.value).toBe(50);
    await expect(
      new GetCarePanelUseCase(ctx.repo, ctx.access, ctx.clock).execute(
        PATIENT_USER,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);

    const chart = await new GetPatientChartUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, 'p-lan');
    expect(chart.tier).toBe('RED');
    expect(chart.familyTree.map((m) => m.relationLabel)).toEqual([
      'Chủ hộ',
      'Mẹ',
      'Con',
    ]);
    expect(chart.vitals).toHaveLength(2);
    expect(chart.timeline.filter((t) => t.kind === 'VISIT')).toHaveLength(2);
  });

  it('tuân thủ thuốc tính từ nút Đã uống', async () => {
    const ctx = setup();
    ctx.repo.meds['p-lan'] = [
      {
        name: 'Atorvastatin 10mg',
        instruction: '1 viên tối',
        prescribedAt: new Date('2026-12-11T08:00:00'),
      },
    ];
    const intake = new MedicationIntakeUseCase(ctx.repo, ctx.access, ctx.clock);
    for (const d of ['2026-12-11', '2026-12-12', '2026-12-14']) {
      await intake.toggle(PATIENT_USER, 'p-lan', {
        medicationName: 'Atorvastatin 10mg',
        doseDate: d,
        slot: 'EVENING',
        taken: true,
      });
    }
    const chart = await new GetPatientChartUseCase(
      ctx.repo,
      ctx.access,
      ctx.clock,
    ).execute(DOCTOR, 'p-lan');
    expect(chart.medications[0].adherence).toBe(75);
  });
});

function visit(patientId: string, doctorId: string, date: string) {
  return {
    id: `v-${patientId}-${date}`,
    patientId,
    visitCode: 'LK',
    createdAt: new Date(`${date}T08:00:00`),
    status: 'COMPLETED',
    doctorId,
    doctorName: null,
    branchName: null,
    symptoms: null,
    diagnosis: null,
    bloodPressure: null,
    pulse: null,
    spo2: null,
    weight: null,
    height: null,
  };
}

function repoHousehold(ctx: ReturnType<typeof setup>, pid: string) {
  ctx.repo.patients.push(patient(pid, 'Đinh Thị Nga'));
  ctx.repo.households.push({
    id: 'h-green',
    code: 'HH-2',
    name: 'HỘ ĐINH THỊ NGA',
    branchId: null,
    primaryDoctorId: null,
    primaryNurseId: null,
    environmentNote: null,
  });
  ctx.repo.members.push({
    id: 'm-green',
    householdId: 'h-green',
    patientId: pid,
    displayName: null,
    relation: 'OWNER',
    access: 'FULL',
    isDeceased: false,
    note: null,
    bpThresholdSys: null,
    bpThresholdDia: null,
    glucoseThreshold: null,
    dischargedAt: null,
  });
}
