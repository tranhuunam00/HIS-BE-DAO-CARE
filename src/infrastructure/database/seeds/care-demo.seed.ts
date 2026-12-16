/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return -- script seed dùng SQL thô */
/**
 * Dữ liệu DEMO cho module Care (Bảng điều khiển hộ, bệnh án SOAP, chuyển tuyến, app bệnh nhân).
 * Theo các màn D-CARE Pro trong bản thiết kế (trang 56–59).
 *
 *   npm run seed:care-demo            # xoá DEMO cũ rồi tạo lại
 *   npm run seed:care-demo -- --clean # chỉ xoá
 *
 * Nhận diện để xoá: bệnh nhân mã "DEMO-*", hộ "DEMO-HH-*", lượt khám "DEMO-LK-*",
 * cơ sở đối tác có tên kết thúc " (DEMO)". Dữ liệu care xoá theo khoá ngoại CASCADE.
 * Hộ NGUYỄN MINH AN dùng SĐT của tài khoản bệnh nhân test (DEMO_ACCOUNT_PHONE) để app đăng nhập thấy dữ liệu.
 */
import { randomUUID } from 'crypto';
import { AppDataSource } from '../data-source';

const DEMO_ACCOUNT_PHONE = process.env.DEMO_ACCOUNT_PHONE ?? '0909621536';
const BRANCH_CODE = 'CN_HBT_HN';
const DOCTOR_CODE = 'NV0001'; // BS. Trần Hữu Nam (tài khoản admin)
const NURSE_CODES = ['NV0007', 'NV0006']; // ĐD. Trần Thị Thu, ĐD. Nguyễn Văn Hải
const PARTNER_SUFFIX = ' (DEMO)';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type Q = (sql: string, params?: unknown[]) => Promise<any[]>;

interface PersonSeed {
  key: string;
  name: string;
  gender: 'MALE' | 'FEMALE';
  dob: string;
  relation: string;
  access?: 'FULL' | 'VIEW';
  phone?: string;
}

interface HouseholdSeed {
  code: string;
  name: string;
  nurse: 0 | 1;
  phone: string;
  env?: string;
  members: PersonSeed[];
  deceased?: { name: string; relation: string; note: string };
}

const HOUSEHOLDS: HouseholdSeed[] = [
  {
    code: 'DEMO-HH-001',
    name: 'HỘ NGUYỄN MINH AN',
    nurse: 0,
    phone: DEMO_ACCOUNT_PHONE,
    env: 'Nhà 3 tầng, người bệnh ở tầng 1; ăn mặn theo thói quen gia đình.',
    members: [
      {
        key: 'an',
        name: 'Nguyễn Minh An',
        gender: 'MALE',
        dob: '1983-04-12',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'lan',
        name: 'Trần Thị Lan',
        gender: 'FEMALE',
        dob: '1958-03-02',
        relation: 'PARENT',
      },
      {
        key: 'hang',
        name: 'Đỗ Thu Hằng',
        gender: 'FEMALE',
        dob: '1987-09-20',
        relation: 'SPOUSE',
        access: 'FULL',
      },
      {
        key: 'ngoc',
        name: 'Nguyễn Bảo Ngọc',
        gender: 'FEMALE',
        dob: '2022-06-15',
        relation: 'CHILD',
      },
    ],
    deceased: {
      name: 'Nguyễn Văn Bình',
      relation: 'PARENT',
      note: 'Đột quỵ · 72t',
    },
  },
  {
    code: 'DEMO-HH-002',
    name: 'HỘ PHẠM VĂN ĐỨC',
    nurse: 0,
    phone: '0900100002',
    members: [
      {
        key: 'duc',
        name: 'Phạm Văn Đức',
        gender: 'MALE',
        dob: '1967-02-08',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'duc_w',
        name: 'Lương Thị Hoa',
        gender: 'FEMALE',
        dob: '1969-11-01',
        relation: 'SPOUSE',
      },
      {
        key: 'duc_c',
        name: 'Phạm Đức Minh',
        gender: 'MALE',
        dob: '1996-05-30',
        relation: 'CHILD',
      },
    ],
  },
  {
    code: 'DEMO-HH-003',
    name: 'HỘ LÊ HOÀNG NAM',
    nurse: 1,
    phone: '0900100003',
    members: [
      {
        key: 'nam',
        name: 'Lê Hoàng Nam',
        gender: 'MALE',
        dob: '1952-07-19',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'nam_w',
        name: 'Phan Thị Thoa',
        gender: 'FEMALE',
        dob: '1955-01-25',
        relation: 'SPOUSE',
      },
    ],
  },
  {
    code: 'DEMO-HH-004',
    name: 'HỘ VŨ THỊ HẠNH',
    nurse: 1,
    phone: '0900100004',
    members: [
      {
        key: 'hanh',
        name: 'Vũ Thị Hạnh',
        gender: 'FEMALE',
        dob: '1964-10-10',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'hanh_h',
        name: 'Đặng Văn Tú',
        gender: 'MALE',
        dob: '1961-03-14',
        relation: 'SPOUSE',
      },
      {
        key: 'hanh_c1',
        name: 'Đặng Thu Trà',
        gender: 'FEMALE',
        dob: '1990-08-08',
        relation: 'CHILD',
      },
      {
        key: 'hanh_c2',
        name: 'Đặng Văn Long',
        gender: 'MALE',
        dob: '1993-12-02',
        relation: 'CHILD',
      },
      {
        key: 'hanh_g',
        name: 'Đặng Gia Huy',
        gender: 'MALE',
        dob: '2019-04-04',
        relation: 'GRANDCHILD',
      },
    ],
  },
  {
    code: 'DEMO-HH-005',
    name: 'HỘ HOÀNG ANH TUẤN',
    nurse: 0,
    phone: '0900100005',
    members: [
      {
        key: 'tuan',
        name: 'Hoàng Anh Tuấn',
        gender: 'MALE',
        dob: '1988-01-21',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'tuan_w',
        name: 'Trịnh Mỹ Linh',
        gender: 'FEMALE',
        dob: '1990-06-06',
        relation: 'SPOUSE',
        access: 'FULL',
      },
      {
        key: 'tuan_c',
        name: 'Hoàng Minh Khôi',
        gender: 'MALE',
        dob: '2023-03-11',
        relation: 'CHILD',
      },
    ],
  },
  {
    code: 'DEMO-HH-006',
    name: 'HỘ ĐINH THỊ NGA',
    nurse: 1,
    phone: '0900100006',
    members: [
      {
        key: 'nga',
        name: 'Đinh Thị Nga',
        gender: 'FEMALE',
        dob: '1975-09-09',
        relation: 'OWNER',
        access: 'FULL',
      },
      {
        key: 'nga_c',
        name: 'Bùi Quang Vinh',
        gender: 'MALE',
        dob: '2004-02-17',
        relation: 'CHILD',
      },
    ],
  },
  ...[
    [
      'DEMO-HH-007',
      'Trương Văn Hùng',
      'MALE',
      '1972-05-05',
      'Nguyễn Thị Bích',
      'FEMALE',
      '1975-07-07',
    ],
    [
      'DEMO-HH-008',
      'Mai Thị Thanh',
      'FEMALE',
      '1980-02-02',
      'Lý Văn Cường',
      'MALE',
      '1978-10-10',
    ],
    [
      'DEMO-HH-009',
      'Đoàn Quốc Bảo',
      'MALE',
      '1991-11-11',
      'Tạ Thu Uyên',
      'FEMALE',
      '1993-12-12',
    ],
    [
      'DEMO-HH-010',
      'Cao Thị Hiền',
      'FEMALE',
      '1966-03-03',
      'Kiều Văn Sơn',
      'MALE',
      '1963-04-04',
    ],
  ].map(
    ([code, n1, g1, d1, n2, g2, d2], i): HouseholdSeed => ({
      code,
      name: `HỘ ${n1.toUpperCase()}`,
      nurse: (i % 2) as 0 | 1,
      phone: `09001000${String(i + 7).padStart(2, '0')}`,
      members: [
        {
          key: `g${i}a`,
          name: n1,
          gender: g1 as 'MALE' | 'FEMALE',
          dob: d1,
          relation: 'OWNER',
          access: 'FULL',
        },
        {
          key: `g${i}b`,
          name: n2,
          gender: g2 as 'MALE' | 'FEMALE',
          dob: d2,
          relation: 'SPOUSE',
        },
      ],
    }),
  ),
];

const PARTNERS = [
  { key: 'tim', name: 'Bệnh viện đối tác Tim mạch', specialty: 'Tim mạch' },
  { key: 'noitiet', name: 'Bệnh viện đối tác Nội tiết', specialty: 'Nội tiết' },
  {
    key: 'thankinh',
    name: 'Bệnh viện đối tác Thần kinh',
    specialty: 'Thần kinh',
  },
  { key: 'mat', name: 'Bệnh viện đối tác Mắt', specialty: 'Mắt' },
];

async function clean(q: Q): Promise<void> {
  const visits = await q(
    `SELECT v.id FROM his.patient_visits v JOIN his.patients p ON p.id = v.patient_id WHERE p.patient_code LIKE 'DEMO-%'`,
  );
  const visitIds = visits.map((v) => v.id);
  if (visitIds.length) {
    await q(
      `DELETE FROM his.prescription_items WHERE prescription_id IN (SELECT id FROM his.prescriptions WHERE visit_id = ANY($1))`,
      [visitIds],
    );
    await q(`DELETE FROM his.prescriptions WHERE visit_id = ANY($1)`, [
      visitIds,
    ]);
    await q(
      `DELETE FROM his.medical_record_diagnoses WHERE medical_record_id IN (SELECT id FROM his.medical_records WHERE visit_id = ANY($1))`,
      [visitIds],
    );
    await q(`DELETE FROM his.medical_records WHERE visit_id = ANY($1)`, [
      visitIds,
    ]);
    await q(`DELETE FROM his.patient_visits WHERE id = ANY($1)`, [visitIds]);
  }
  await q(`DELETE FROM his.households WHERE code LIKE 'DEMO-HH-%'`);
  await q(`DELETE FROM his.patients WHERE patient_code LIKE 'DEMO-%'`);
  await q(`DELETE FROM his.partner_facilities WHERE name LIKE $1`, [
    `%${PARTNER_SUFFIX}`,
  ]);
  // Tài khoản test: gỡ khỏi hộ DEMO (đã xoá theo CASCADE)
}

async function seed(q: Q): Promise<void> {
  const now = new Date();
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const date = (d: Date) => d.toISOString().slice(0, 10);

  const [branch] = await q(`SELECT id FROM his.branches WHERE code = $1`, [
    BRANCH_CODE,
  ]);
  if (!branch) throw new Error(`Không thấy chi nhánh ${BRANCH_CODE}`);
  const [doctor] = await q(`SELECT id FROM his.staff WHERE staff_code = $1`, [
    DOCTOR_CODE,
  ]);
  const nurses = await q(
    `SELECT id, staff_code FROM his.staff WHERE staff_code = ANY($1)`,
    [NURSE_CODES],
  );
  const nurseId = (i: 0 | 1) =>
    nurses.find((n) => n.staff_code === NURSE_CODES[i])?.id ?? null;

  // Định mức hộ của BSGĐ (hồ sơ công khai)
  await q(
    `INSERT INTO his.staff_public_profiles (staff_id, family_capacity, is_accepting_families, updated_at)
     VALUES ($1, 200, true, now())
     ON CONFLICT (staff_id) DO UPDATE SET family_capacity = COALESCE(his.staff_public_profiles.family_capacity, 200)`,
    [doctor.id],
  );

  const partners: Record<string, string> = {};
  for (const p of PARTNERS) {
    const [row] = await q(
      `INSERT INTO his.partner_facilities (type, name, specialty, province, accepts_referral, is_active)
       VALUES ('HOSPITAL', $1, $2, 'Hà Nội', true, true) RETURNING id`,
      [`${p.name}${PARTNER_SUFFIX}`, p.specialty],
    );
    partners[p.key] = row.id;
  }

  const pid: Record<string, string> = {};
  const hid: Record<string, string> = {};
  let n = 0;
  for (const h of HOUSEHOLDS) {
    const [hh] = await q(
      `INSERT INTO his.households (code, name, branch_id, primary_doctor_id, primary_nurse_id, environment_note)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [h.code, h.name, branch.id, doctor.id, nurseId(h.nurse), h.env ?? null],
    );
    hid[h.code] = hh.id;
    for (const m of h.members) {
      n += 1;
      const [p] = await q(
        `INSERT INTO his.patients (patient_code, full_name, dob, gender, phone, address)
         VALUES ($1, $2, $3, $4, $5, 'Hai Bà Trưng, Hà Nội') RETURNING id`,
        [
          `DEMO-${String(n).padStart(4, '0')}`,
          m.name,
          m.dob,
          m.gender,
          m.phone ?? h.phone,
        ],
      );
      pid[m.key] = p.id;
      await q(
        `INSERT INTO his.household_members (household_id, patient_id, relation, access) VALUES ($1, $2, $3, $4)`,
        [hh.id, p.id, m.relation, m.access ?? 'VIEW'],
      );
    }
    if (h.deceased) {
      await q(
        `INSERT INTO his.household_members (household_id, display_name, relation, access, is_deceased, note)
         VALUES ($1, $2, $3, 'VIEW', true, $4)`,
        [hh.id, h.deceased.name, h.deceased.relation, h.deceased.note],
      );
    }
  }

  // Tài khoản bệnh nhân test cũng thuộc hộ NGUYỄN MINH AN (người thân)
  const [testPatient] = await q(
    `SELECT p.id FROM his.patients p WHERE p.phone = $1 AND p.patient_code NOT LIKE 'DEMO-%'
     AND NOT EXISTS (SELECT 1 FROM his.household_members m WHERE m.patient_id = p.id) LIMIT 1`,
    [DEMO_ACCOUNT_PHONE],
  );
  if (testPatient) {
    await q(
      `INSERT INTO his.household_members (household_id, patient_id, relation, access) VALUES ($1, $2, 'OTHER', 'FULL')`,
      [hid['DEMO-HH-001'], testPatient.id],
    );
  }

  // Ngưỡng cá nhân, ra viện
  await q(
    `UPDATE his.household_members SET bp_threshold_sys = 140, bp_threshold_dia = 90 WHERE patient_id = $1`,
    [pid.lan],
  );
  await q(
    `UPDATE his.household_members SET glucose_threshold = 10 WHERE patient_id = $1`,
    [pid.duc],
  );
  const discharged = new Date(now.getTime() - 4 * DAY);
  await q(
    `UPDATE his.household_members SET discharged_at = $2 WHERE patient_id = $1`,
    [pid.nam, date(discharged)],
  );

  // Dị ứng
  await q(
    `INSERT INTO his.patient_allergies (patient_id, allergen, allergen_type, reaction, severity) VALUES ($1, 'Penicillin', 'DRUG', 'Nổi mề đay', 'MODERATE')`,
    [pid.lan],
  );

  // Chỉ số tại nhà – HA của bà Lan 30 ngày, 2 lần cuối vượt ngưỡng
  const vital = (
    p: string,
    type: string,
    at: Date,
    v: { s?: number; d?: number; val?: number },
    unit: string,
    abnormal: boolean,
    source = 'APP',
  ) =>
    q(
      `INSERT INTO his.home_vitals (patient_id, type, systolic, diastolic, value, unit, source, is_abnormal, measured_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        p,
        type,
        v.s ?? null,
        v.d ?? null,
        v.val ?? null,
        unit,
        source,
        abnormal,
        at,
      ],
    );
  const lanBp = [
    138, 135, 142, 133, 136, 139, 131, 137, 134, 141, 136, 132, 138, 135, 137,
    133, 139, 136, 134, 138, 135, 137, 133, 136, 139, 134, 137, 135,
  ];
  for (let i = 0; i < lanBp.length; i += 1) {
    const s = lanBp[i];
    const d = Math.round(s * 0.62);
    await vital(
      pid.lan,
      'BLOOD_PRESSURE',
      ago((30 - i) * DAY + 10 * HOUR),
      { s, d },
      'mmHg',
      s >= 140 || d >= 90,
      'DEVICE',
    );
  }
  await vital(
    pid.lan,
    'BLOOD_PRESSURE',
    ago(DAY + 2 * HOUR),
    { s: 158, d: 96 },
    'mmHg',
    true,
    'DEVICE',
  );
  await vital(
    pid.lan,
    'BLOOD_PRESSURE',
    ago(4 * MIN),
    { s: 165, d: 100 },
    'mmHg',
    true,
    'DEVICE',
  );
  await vital(
    pid.lan,
    'PULSE',
    ago(4 * MIN),
    { val: 82 },
    'lần/phút',
    false,
    'DEVICE',
  );
  await vital(pid.lan, 'SPO2', ago(4 * MIN), { val: 97 }, '%', false, 'DEVICE');
  await vital(pid.lan, 'WEIGHT', ago(2 * DAY), { val: 58 }, 'kg', false);
  for (let i = 0; i < 10; i += 1) {
    await vital(
      pid.an,
      'BLOOD_PRESSURE',
      ago((20 - 2 * i) * DAY + 8 * HOUR),
      { s: 118 + (i % 4), d: 76 + (i % 3) },
      'mmHg',
      false,
    );
  }
  await vital(pid.an, 'GLUCOSE', ago(3 * DAY), { val: 6.1 }, 'mmol/L', false);
  for (const [i, g] of [7.8, 9.2, 8.6, 10.4, 11.8].entries()) {
    await vital(
      pid.duc,
      'GLUCOSE',
      ago((10 - 2 * i) * DAY + 6 * HOUR),
      { val: g },
      'mmol/L',
      g >= 10,
      'DEVICE',
    );
  }
  await vital(
    pid.duc,
    'GLUCOSE',
    ago(25 * MIN),
    { val: 13.2 },
    'mmol/L',
    true,
    'DEVICE',
  );
  await vital(
    pid.nga,
    'BLOOD_PRESSURE',
    ago(2 * DAY),
    { s: 122, d: 78 },
    'mmHg',
    false,
  );
  await vital(
    pid.tuan,
    'BLOOD_PRESSURE',
    ago(5 * DAY),
    { s: 126, d: 82 },
    'mmHg',
    false,
  );

  // Cảnh báo
  const alert = (
    p: string,
    h: string,
    level: string,
    kind: string,
    msg: string,
    createdAgo: number,
    extra: Record<string, unknown> = {},
  ) =>
    q(
      `INSERT INTO his.care_alerts (patient_id, household_id, level, kind, message, status, sla_due_at, handled_at, handled_by_name, note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        p,
        hid[h],
        level,
        kind,
        msg,
        extra.status ?? 'OPEN',
        level === 'RED'
          ? new Date(now.getTime() - createdAgo + 15 * MIN)
          : null,
        extra.handledAt ?? null,
        extra.handledBy ?? null,
        extra.note ?? null,
        ago(createdAgo),
      ],
    );
  const hhmm = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  await alert(
    pid.lan,
    'DEMO-HH-001',
    'RED',
    'VITAL_THRESHOLD',
    `Huyết áp 165/100 mmHg · vượt ngưỡng lần 2 liên tiếp · ${hhmm(ago(4 * MIN))}`,
    4 * MIN,
  );
  await alert(
    pid.duc,
    'DEMO-HH-002',
    'RED',
    'VITAL_THRESHOLD',
    `Đường huyết 13,2 mmol/L · đồng bộ từ máy đo Bluetooth · ${hhmm(ago(25 * MIN))}`,
    25 * MIN,
  );
  await alert(
    pid.nam,
    'DEMO-HH-003',
    'RED',
    'DISCHARGE',
    `Mới ra viện ${date(discharged).split('-').reverse().slice(0, 2).join('/')} · cần lập lộ trình theo dõi`,
    3 * HOUR,
    {
      status: 'CALLED',
      handledAt: ago(2 * HOUR),
      handledBy: 'ĐD. Nguyễn Văn Hải',
      note: 'Đã gọi, hẹn khám tại nhà',
    },
  );
  await alert(
    pid.hanh,
    'DEMO-HH-004',
    'YELLOW',
    'OVERDUE_FOLLOW_UP',
    'Quá hạn tái khám đái tháo đường 18 ngày',
    2 * DAY,
  );
  await alert(
    pid.tuan_c,
    'DEMO-HH-005',
    'YELLOW',
    'VACCINE_OVERDUE',
    'Trẻ quá hạn mũi Viêm não Nhật Bản',
    5 * DAY,
  );

  // Lượt khám (Gói A): lượt cũ đã hoàn tất + lượt telehealth hôm nay của bà Lan
  let lk = 0;
  const visitRow = async (
    p: string,
    at: Date,
    status: string,
    reason: string,
    vitals: {
      bp?: string;
      pulse?: number;
      spo2?: number;
      weight?: number;
      height?: number;
    },
  ) => {
    lk += 1;
    const [v] = await q(
      `INSERT INTO his.patient_visits (visit_code, patient_id, branch_id, current_doctor_id, queue_number, priority_level, status, reason,
         blood_pressure, pulse, spo2, weight, height, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,'REGULAR',$6,$7,$8,$9,$10,$11,$12,$13,$13) RETURNING id`,
      [
        `DEMO-LK-${String(lk).padStart(4, '0')}`,
        p,
        branch.id,
        doctor.id,
        900 + lk,
        status,
        reason,
        vitals.bp ?? null,
        vitals.pulse ?? null,
        vitals.spo2 ?? null,
        vitals.weight ?? null,
        vitals.height ?? null,
        at,
      ],
    );
    return v.id as string;
  };
  const record = async (
    visitId: string,
    p: string,
    soap: { s: string; o: string; a: string; p: string },
    status: string,
    followUp: string | null,
    dx: Array<[string, string]>,
  ) => {
    const [r] = await q(
      `INSERT INTO his.medical_records (visit_id, patient_id, doctor_id, subjective, objective, assessment, plan, status, follow_up_date, finalized_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        visitId,
        p,
        doctor.id,
        soap.s,
        soap.o,
        soap.a,
        soap.p,
        status,
        followUp,
        status === 'FINALIZED' ? now : null,
      ],
    );
    for (const [i, [code, name]] of dx.entries()) {
      await q(
        // Gắn danh mục ICD-10 khi có mã (để màn SOAP lưu lại không mất mã)
        `INSERT INTO his.medical_record_diagnoses (medical_record_id, icd10_id, code, name, is_primary, sort_order)
         VALUES ($1, (SELECT id FROM his.icd10_codes WHERE code = $2 LIMIT 1), $2, $3, $4, $5)`,
        [r.id, code, name, i === 0, i],
      );
    }
  };
  const prescribe = async (
    visitId: string,
    p: string,
    at: Date,
    items: Array<[string, string, string, number]>,
  ) => {
    const [rx] = await q(
      `INSERT INTO his.prescriptions (visit_id, patient_id, doctor_id, created_at, updated_at) VALUES ($1,$2,$3,$4,$4) RETURNING id`,
      [visitId, p, doctor.id, at],
    );
    for (const [i, [name, conc, dosage, qty]] of items.entries()) {
      await q(
        `INSERT INTO his.prescription_items (prescription_id, medication_name, concentration, dosage, quantity, unit, sort_order) VALUES ($1,$2,$3,$4,$5,'viên',$6)`,
        [rx.id, name, conc, dosage, qty, i],
      );
    }
  };

  const lanOld = await visitRow(
    pid.lan,
    ago(4 * DAY + 2 * HOUR),
    'COMPLETED',
    'Tái khám tăng huyết áp, rối loạn mỡ máu',
    {
      bp: '146/88',
      pulse: 80,
      spo2: 98,
      weight: 58,
      height: 155,
    },
  );
  await record(
    lanOld,
    pid.lan,
    {
      s: 'Đau đầu vùng chẩm buổi sáng, thỉnh thoảng chóng mặt.',
      o: 'HA 146/88 mmHg, mạch 80, SpO2 98%, cân nặng 58 kg, BMI 24,1.',
      a: 'Tăng huyết áp chưa kiểm soát tốt; rối loạn lipid máu.',
      p: 'Duy trì Amlodipin 5mg, Atorvastatin 10mg. Đo HA tại nhà 2 lần/ngày. Xét nghiệm mỡ máu, HbA1c.',
    },
    'FINALIZED',
    date(new Date(now.getTime() + 10 * DAY)),
    [
      ['I10', 'Tăng huyết áp vô căn'],
      ['E78', 'Rối loạn lipid máu'],
    ],
  );
  await prescribe(lanOld, pid.lan, ago(4 * DAY + 2 * HOUR), [
    ['Amlodipin', '5mg', '1 viên sáng', 30],
    ['Atorvastatin', '10mg', '1 viên tối', 30],
  ]);
  const lanToday = await visitRow(
    pid.lan,
    ago(20 * MIN),
    'IN_CLINICAL_EXAM',
    'Tái khám bệnh mạn tính · Telehealth',
    { bp: '165/100', pulse: 82, spo2: 97, weight: 58 },
  );
  await record(
    lanToday,
    pid.lan,
    {
      s: 'Đau đầu vùng chẩm 2 ngày nay, không đau ngực, không khó thở.',
      o: 'HA 165/100 mmHg (từ thiết bị), mạch 82, SpO2 97%, cân nặng 58 kg.',
      a: 'Tăng huyết áp vô căn chưa kiểm soát; rối loạn lipid máu.',
      p: 'Cập nhật đơn thuốc & nhắc uống. Ngưỡng cảnh báo HA ≥ 140/90. Hẹn tái khám sau 14 ngày.',
    },
    'DRAFT',
    null,
    [
      ['I10', 'Tăng huyết áp vô căn'],
      ['E78', 'Rối loạn lipid máu'],
    ],
  );

  const hanhVisit = await visitRow(
    pid.hanh,
    ago(48 * DAY),
    'COMPLETED',
    'Khám đái tháo đường típ 2',
    { bp: '132/84', weight: 64, height: 156 },
  );
  await record(
    hanhVisit,
    pid.hanh,
    {
      s: 'Khát nhiều, tiểu đêm.',
      o: 'Đường huyết đói 8,9 mmol/L.',
      a: 'Đái tháo đường típ 2.',
      p: 'Metformin 500mg x 2. Tái khám sau 30 ngày.',
    },
    'FINALIZED',
    date(new Date(now.getTime() - 18 * DAY)),
    [['E11', 'Đái tháo đường típ 2']],
  );
  await prescribe(hanhVisit, pid.hanh, ago(48 * DAY), [
    ['Metformin', '500mg', '1 viên sáng, 1 viên tối', 60],
  ]);
  for (const [p, days] of [
    ['an', 9],
    ['an', 30],
    ['nga', 6],
    ['duc', 16],
    ['tuan', 12],
  ] as const) {
    await visitRow(
      pid[p],
      ago(days * DAY),
      'COMPLETED',
      'Khám sức khoẻ định kỳ',
      { bp: '120/80', pulse: 76 },
    );
  }

  // Uống thuốc: Amlodipin 12/14 ngày, Atorvastatin đủ
  for (let i = 0; i < 4; i += 1) {
    const d = date(ago(i * DAY));
    if (i !== 2) {
      await q(
        `INSERT INTO his.medication_intakes (patient_id, medication_name, dose_date, slot, taken_at) VALUES ($1,'Amlodipin 5mg',$2,'MORNING',$3)`,
        [pid.lan, d, ago(i * DAY)],
      );
    }
    if (i > 0) {
      await q(
        `INSERT INTO his.medication_intakes (patient_id, medication_name, dose_date, slot, taken_at) VALUES ($1,'Atorvastatin 10mg',$2,'EVENING',$3)`,
        [pid.lan, d, ago(i * DAY)],
      );
    }
  }

  // Chuyển tuyến
  const referral = async (
    code: string,
    p: string,
    partner: string,
    specialty: string,
    createdAgo: number,
    status: string,
    reason: string,
    extra: Record<string, unknown> = {},
  ) => {
    await q(
      `INSERT INTO his.referrals (code, patient_id, branch_id, from_doctor_id, specialty, partner_facility_id, partner_name, priority, reason,
         diagnosis_codes, current_medications, attachments, status, access_token, access_expires_at, otp_code,
         counter_diagnosis, counter_treatment, counter_recommendation, counter_source, counter_at, reviewed_at, reviewed_by_name, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$24)`,
      [
        code,
        p,
        branch.id,
        doctor.id,
        specialty,
        partners[partner],
        `${PARTNERS.find((x) => x.key === partner)!.name}${PARTNER_SUFFIX}`,
        extra.priority ?? 'ROUTINE',
        reason,
        JSON.stringify(extra.dx ?? []),
        extra.meds ?? null,
        JSON.stringify(extra.attachments ?? []),
        status,
        randomUUID(),
        new Date(now.getTime() - createdAgo + 72 * HOUR),
        String(Math.floor(100000 + Math.random() * 900000)),
        extra.counterDx ?? null,
        extra.counterTx ?? null,
        extra.counterRec ?? null,
        extra.counterSource ?? null,
        extra.counterAt ?? null,
        extra.reviewedAt ?? null,
        extra.reviewedBy ?? null,
        ago(createdAgo),
      ],
    );
  };
  const yymm = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  await referral(
    `CT-${yymm}-0481`,
    pid.lan,
    'tim',
    'Tim mạch',
    40 * HOUR,
    'COUNTER_REFERRED',
    'Tăng huyết áp kháng trị sau tăng liều, đau đầu vùng chẩm – đề nghị đánh giá tổn thương cơ quan đích.',
    {
      priority: 'PRIORITY',
      dx: ['I10', 'E78'],
      meds: 'Amlodipin 5mg sáng · Atorvastatin 10mg tối',
      attachments: [
        { label: 'Mỡ máu, HbA1c', date: date(ago(4 * DAY)), kind: 'PDF' },
        { label: 'Siêu âm tim', date: date(ago(9 * DAY)), kind: 'DICOM' },
        { label: 'Huyết áp tại nhà 30 ngày', kind: 'CHART' },
      ],
      counterDx: 'Tăng huyết áp độ 2, dày thất trái nhẹ trên siêu âm.',
      counterTx: 'Tăng Amlodipin 10mg sáng, thêm Losartan 50mg tối.',
      counterRec:
        'Theo dõi HA tại nhà 2 lần/ngày, tái khám chuyên khoa sau 3 tháng.',
      counterSource: 'PARTNER',
      counterAt: ago(6 * HOUR),
    },
  );
  await referral(
    `CT-${yymm}-0466`,
    pid.hanh,
    'noitiet',
    'Nội tiết',
    60 * HOUR,
    'COUNTER_REFERRED',
    'Đường huyết kiểm soát kém dù tuân thủ Metformin.',
    {
      dx: ['E11'],
      meds: 'Metformin 500mg x 2',
      counterDx: 'Người bệnh tự tải lên kết quả khám chuyên khoa',
      counterSource: 'PATIENT',
      counterAt: ago(30 * HOUR),
    },
  );
  await referral(
    `CT-${yymm}-0459`,
    pid.nam,
    'thankinh',
    'Thần kinh',
    20 * DAY,
    'REVIEWED',
    'Theo dõi sau đột quỵ nhẹ, đánh giá phục hồi chức năng.',
    {
      counterDx: 'Nhồi máu não ổ khuyết, phục hồi tốt.',
      counterTx: 'Aspirin 81mg, tập phục hồi chức năng.',
      counterRec: 'Kiểm soát HA < 130/80.',
      counterSource: 'PARTNER',
      counterAt: ago(15 * DAY),
      reviewedAt: ago(14 * DAY),
      reviewedBy: 'BS. Trần Hữu Nam',
    },
  );
  await referral(
    `CT-${yymm}-0490`,
    pid.duc,
    'mat',
    'Mắt',
    30 * HOUR,
    'SENT',
    'Tầm soát bệnh võng mạc đái tháo đường.',
    { dx: ['E11'] },
  );

  // Tiêm chủng của bé Ngọc (EPI) + cúm của bà Lan
  const vax = (
    p: string,
    code: string,
    name: string,
    dose: number,
    at: string,
    source: string,
    place: string,
  ) =>
    q(
      `INSERT INTO his.vaccinations (patient_id, vaccine_code, vaccine_name, dose_no, administered_at, place, source) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [p, code, name, dose, at, place, source],
    );
  await vax(
    pid.ngoc,
    'BCG',
    'Lao (BCG)',
    1,
    '2022-06-20',
    'SELF_DECLARED',
    'Trạm y tế phường',
  );
  await vax(
    pid.ngoc,
    'HEPB',
    'Viêm gan B sơ sinh',
    1,
    '2022-06-15',
    'SELF_DECLARED',
    'Bệnh viện phụ sản',
  );
  for (const [i, m] of ['2022-08-15', '2022-09-15', '2022-10-15'].entries()) {
    await vax(
      pid.ngoc,
      '5IN1',
      'Bạch hầu – Ho gà – Uốn ván – Bại liệt – Hib',
      i + 1,
      m,
      'SELF_DECLARED',
      'Trạm y tế phường',
    );
  }
  await vax(
    pid.ngoc,
    'MR',
    'Sởi – Rubella',
    1,
    '2023-12-20',
    'CLINIC',
    'D-CARE Hà Nội',
  );
  await vax(
    pid.lan,
    'FLU',
    'Cúm mùa',
    1,
    date(ago(60 * DAY)),
    'CLINIC',
    'D-CARE Hà Nội',
  );

  // Kết quả tự sàng lọc
  const screen = (
    p: string,
    tool: string,
    name: string,
    score: number,
    level: string,
    summary: string,
    at: Date,
  ) =>
    q(
      `INSERT INTO his.screening_results (patient_id, tool_id, tool_name, score, level, summary, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [p, tool, name, score, level, summary, at],
    );
  await screen(
    pid.an,
    'findrisc',
    'Nguy cơ đái tháo đường típ 2 (FINDRISC)',
    12,
    'MEDIUM',
    'Nguy cơ trung bình – nên tầm soát đường huyết',
    ago(3 * DAY),
  );
  await screen(
    pid.lan,
    'cv-risk',
    'Yếu tố nguy cơ tim mạch',
    4,
    'HIGH',
    'Nhiều yếu tố nguy cơ tim mạch',
    ago(10 * DAY),
  );
  await screen(
    pid.nga,
    'bmi',
    'BMI & vòng eo',
    22.4,
    'LOW',
    'BMI 22,4 – bình thường',
    ago(5 * DAY),
  );
}

async function main(): Promise<void> {
  const onlyClean = process.argv.includes('--clean');
  await AppDataSource.initialize();
  const runner = AppDataSource.createQueryRunner();
  await runner.startTransaction();
  const q: Q = (sql, params) => runner.query(sql, params);
  try {
    await clean(q);
    if (!onlyClean) await seed(q);
    await runner.commitTransaction();
    console.log(
      onlyClean
        ? 'Đã xoá dữ liệu DEMO.'
        : 'Đã tạo dữ liệu DEMO cho module Care.',
    );
  } catch (e) {
    await runner.rollbackTransaction();
    throw e;
  } finally {
    await runner.release();
    await AppDataSource.destroy();
  }
}

void main();
