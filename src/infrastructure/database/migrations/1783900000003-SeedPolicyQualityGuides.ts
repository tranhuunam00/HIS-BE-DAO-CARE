import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Nội dung website đợt 3 (PDF trang 14–15, 23–44): chính sách, 8 quy trình chuẩn (kiểm soát chất lượng),
 * 3 hướng dẫn sử dụng dịch vụ. Quản trị sửa được ở /admin.
 *
 * Nguyên tắc: không bịa số liệu. Ô thiết kế để trống ([X], [Số], [Tên], [Ngày]) lưu null để web hiện "Đang cập nhật".
 * Số chi nhánh không ghi cứng (web lấy từ API). Phương thức thanh toán chỉ ghi những gì hệ thống đang hỗ trợ.
 */

type Step = {
  title: string;
  text: string;
  owner: string | null;
  duration: string | null;
  commitment: string | null;
};
type Seed = {
  kind: 'POLICY' | 'QUALITY_PROCESS' | 'GUIDE';
  slug: string;
  title: string;
  summary: string;
  topic?: string;
  tag: string;
  bullets?: string[];
  steps?: Step[];
  meta: Record<string, unknown>;
  sortOrder: number;
};

const st = (
  title: string,
  text: string,
  owner: string | null,
  duration: string | null,
  commitment: string | null,
): Step => ({ title, text, owner, duration, commitment });

const kpi = (value: string, label: string) => ({ value, label });
const law = (code: string, text: string) => ({ code, text });

const INCIDENT_NOTE =
  'Mọi sự cố y khoa, kể cả sự cố suýt xảy ra, được báo cáo trên hệ thống và rà soát định kỳ để cải tiến quy trình.';
const KPI_NOTE =
  'Chỉ tiêu đề xuất – cần Hội đồng Quản lý chất lượng phê duyệt trước khi công bố.';
const GUIDE_NOTE =
  'Cam kết đề xuất – cần Ban điều hành phê duyệt trước khi công bố.';
const EXAM = 'Khám bệnh';
const HOME = 'Dịch vụ y tế tại nhà';
const LAW_MOBILE = law(
  'Luật Khám bệnh, chữa bệnh 2023 – Điều 79',
  'Khám bệnh, chữa bệnh lưu động, gồm tại nhà',
);
const LAW_ND96 = law(
  'Nghị định 96/2023/NĐ-CP – Điều 82',
  'Điều kiện thực hiện khám bệnh, chữa bệnh lưu động',
);
const LAW_INFECTION = law('TT 16/2018/TT-BYT', 'Kiểm soát nhiễm khuẩn');
const LAW_WASTE = law('TT 20/2021/TT-BYT', 'Quản lý chất thải y tế');

const sop = (
  slug: string,
  sortOrder: number,
  group: string,
  data: {
    code: string;
    short: string;
    title: string;
    summary: string;
    audience: string;
    duration: string;
    icon: string;
    bookingMode: 'clinic' | 'home' | 'remote';
    kpis: Array<{ value: string; label: string }>;
    steps: Step[];
    safety: string[];
    legal: Array<{ code: string; text: string }>;
  },
): Seed => ({
  kind: 'QUALITY_PROCESS',
  slug,
  title: data.title,
  summary: data.summary,
  topic: group,
  tag: data.short,
  bullets: data.safety,
  steps: data.steps,
  sortOrder,
  meta: {
    code: data.code,
    version: 'v1.0',
    audience: data.audience,
    duration: data.duration,
    icon: data.icon,
    bookingMode: data.bookingMode,
    kpis: data.kpis,
    kpiNote: KPI_NOTE,
    safetyTitle: 'An toàn người bệnh',
    safetyNote: INCIDENT_NOTE,
    legal: data.legal,
    ctaTitle: `Đặt lịch ${data.short.charAt(0).toLowerCase()}${data.short.slice(1)}`,
  },
});

const CONTENTS: Seed[] = [
  // ───────────── Chính sách (trang 14–15) ─────────────
  {
    kind: 'POLICY',
    slug: 'chinh-sach-bao-mat',
    title: 'Chính sách bảo mật',
    tag: 'bao-mat',
    summary:
      'D-CARE xử lý dữ liệu cá nhân và dữ liệu sức khỏe theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân và quy định về hồ sơ bệnh án điện tử của Bộ Y tế.',
    sortOrder: 1,
    meta: {
      icon: 'shield',
      cards: [
        {
          title: 'Dữ liệu chúng tôi thu thập',
          text: 'Thông tin định danh (họ tên, số điện thoại, CCCD), hồ sơ khám chữa bệnh, chỉ số sức khỏe bạn đồng bộ từ thiết bị.',
        },
        {
          title: 'Mục đích sử dụng',
          text: 'Khám chữa bệnh, theo dõi liên tục, nhắc lịch, chuyển tuyến và cải thiện chất lượng dịch vụ.',
        },
        {
          title: 'Chia sẻ dữ liệu',
          text: 'Chỉ với nhóm chăm sóc của bạn và đối tác chuyển tuyến khi bạn đồng ý; liên kết có hiệu lực 72 giờ, xác thực OTP.',
        },
        {
          title: 'Bảo mật kỹ thuật',
          text: 'Mã hóa khi truyền và khi lưu trữ; mọi lượt xem/sửa bệnh án được ghi nhật ký truy cập.',
          wide: true,
        },
        {
          title: 'Quyền của bạn',
          text: 'Được biết, truy cập, chỉnh sửa, rút lại đồng ý, yêu cầu xóa hoặc hạn chế xử lý dữ liệu.',
        },
      ],
      contactLabel: 'Liên hệ bộ phận bảo vệ dữ liệu',
    },
  },
  {
    kind: 'POLICY',
    slug: 'chinh-sach-thanh-toan',
    title: 'Chính sách thanh toán',
    tag: 'thanh-toan',
    summary:
      'Giá dịch vụ và gói thành viên được niêm yết công khai tại chi nhánh, trên website và ứng dụng trước khi bạn xác nhận.',
    sortOrder: 2,
    bullets: [
      'Lượt khám lẻ: thanh toán sau khi khám; khám từ xa thanh toán trước khi vào phòng khám video.',
      'Gói thành viên theo năm: điều dưỡng gọi xác nhận đăng ký, hồ sơ hộ được kích hoạt sau khi thanh toán.',
      'Hóa đơn điện tử được gửi qua email / ứng dụng sau mỗi giao dịch.',
    ],
    meta: {
      icon: 'file',
      methods: [
        { title: 'Tại quầy', text: 'Tiền mặt hoặc quẹt thẻ' },
        {
          title: 'Chuyển khoản',
          text: 'Theo hướng dẫn của thu ngân / điều dưỡng',
        },
      ],
      insuranceScope: null,
    },
  },
  {
    kind: 'POLICY',
    slug: 'chinh-sach-hoan-tien',
    title: 'Chính sách hoàn tiền',
    tag: 'hoan-tien',
    summary: 'Khoản hoàn được trả về đúng phương thức bạn đã thanh toán.',
    sortOrder: 3,
    steps: [
      st(
        'Gửi yêu cầu',
        'Trong ứng dụng hoặc qua trang Hỗ trợ, kèm mã giao dịch.',
        null,
        null,
        null,
      ),
      st(
        'Xác minh',
        'Điều phối viên kiểm tra và phản hồi kết quả.',
        null,
        null,
        null,
      ),
      st(
        'Hoàn tiền',
        'Về đúng phương thức thanh toán ban đầu.',
        null,
        null,
        null,
      ),
    ],
    meta: {
      icon: 'arrow',
      rows: [
        {
          case: 'Hủy lịch đã thanh toán trước, trước giờ hẹn ít nhất 2 giờ',
          rate: '100%',
          time: null,
        },
        {
          case: 'Hủy gói thành viên trong thời hạn quy định, chưa sử dụng dịch vụ',
          rate: null,
          time: null,
        },
        {
          case: 'Giao dịch bị trừ tiền trùng hoặc lỗi hệ thống',
          rate: '100%',
          time: null,
        },
        {
          case: 'D-CARE hủy lịch hoặc bác sĩ không thể khám',
          rate: '100% hoặc đổi lịch miễn phí',
          time: 'Ngay khi xác nhận',
        },
        { case: 'Dịch vụ đã được thực hiện', rate: 'Không hoàn', time: '—' },
      ],
    },
  },
  {
    kind: 'POLICY',
    slug: 'kiem-soat-chat-luong',
    title: 'Kiểm soát chất lượng',
    tag: 'kiem-soat-chat-luong',
    summary:
      'Hệ thống quản lý của D-CARE được xây dựng theo các tiêu chuẩn ISO quốc tế, áp dụng đồng nhất tại mọi chi nhánh.',
    sortOrder: 4,
    meta: {
      icon: 'check',
      standards: [
        {
          code: 'ISO 9001:2026',
          title: 'Hệ thống quản lý chất lượng',
          text: 'Chuẩn hóa quy trình tiếp nhận, khám, kê đơn, chuyển tuyến và chăm sóc liên tục toàn hệ thống.',
          note: 'Phiên bản mới thay thế ISO 9001:2015; chứng chỉ bản 2015 hết hiệu lực sau 30/09/2029.',
          status: null,
          certificateNo: null,
          issuer: null,
        },
        {
          code: 'ISO 15189:2022',
          title: 'Phòng xét nghiệm y tế',
          text: 'Năng lực và chất lượng của phòng xét nghiệm tại chi nhánh và dịch vụ lấy mẫu tại nhà.',
          note: null,
          status: null,
          certificateNo: null,
          issuer: null,
        },
        {
          code: 'ISO/IEC 27001:2022',
          title: 'Hệ thống quản lý an toàn thông tin',
          text: 'Bảo vệ hồ sơ sức khỏe điện tử, dữ liệu chuyển tuyến và nền tảng khám từ xa.',
          note: null,
          status: null,
          certificateNo: null,
          issuer: null,
        },
      ],
      commitments: [
        kpi('≥ 75%', 'Lượt tái khám gặp đúng bác sĩ gia đình phụ trách'),
        kpi('≥ 85%', 'Ca chuyển tuyến có kết quả hồi chuyển'),
        kpi('≥ 80%', 'Nhắc tiêm chủng, tầm soát được xác nhận trong 14 ngày'),
        kpi('15 phút', 'Điều dưỡng gọi lại khi chỉ số vượt ngưỡng'),
      ],
      commitmentNote:
        'Bệnh án ghi theo chuẩn SOAP, mã hóa ICD-10 / ICPC-2; dữ liệu liên thông theo HL7 FHIR R4.',
    },
  },

  // ───────────── Quy trình chuẩn (trang 23–38) ─────────────
  sop('kham-tai-phong-kham', 1, EXAM, {
    code: 'SOP-KCB-01',
    short: 'Khám tại phòng khám',
    title: 'Quy trình khám tại phòng khám',
    summary:
      'Áp dụng thống nhất tại mọi chi nhánh: từ đặt lịch, tiếp đón, khám với bác sĩ gia đình đến nhận kết quả và theo dõi sau khám trên ứng dụng.',
    audience: 'Mọi thành viên trong hộ',
    duration: '45–60 phút',
    icon: 'home',
    bookingMode: 'clinic',
    kpis: [
      kpi('≤ 10 phút', 'Thời gian chờ từ check-in đến lúc gặp bác sĩ'),
      kpi('≤ 60 phút', 'Tổng thời gian một lượt khám không làm cận lâm sàng'),
      kpi(
        '5 phút',
        'Kết quả về đúng hồ sơ trên app sau khi kết thúc lượt khám',
      ),
      kpi('≥ 90%', 'Người bệnh hài lòng với lượt khám'),
    ],
    steps: [
      st(
        'Đặt lịch',
        'Chọn bác sĩ, khung giờ trên web, app hoặc qua tổng đài.',
        'Người bệnh · Tổng đài',
        'Xác nhận ngay',
        'Xác nhận lịch qua SMS / Zalo kèm mã khách hàng',
      ),
      st(
        'Tiếp đón & check-in',
        'Quét mã QR hoặc CCCD tại quầy; hồ sơ cả hộ hiện sẵn trên hệ thống.',
        'Lễ tân',
        '≤ 5 phút',
        'Đối chiếu 2 thông tin nhận diện: họ tên + ngày sinh',
      ),
      st(
        'Đo sinh hiệu & sàng lọc',
        'Huyết áp, mạch, nhiệt độ, SpO₂, cân nặng; hỏi nhanh triệu chứng.',
        'Điều dưỡng',
        '≤ 10 phút',
        'Chỉ số ghi thẳng vào bệnh án điện tử; dấu hiệu nguy hiểm được ưu tiên',
      ),
      st(
        'Khám & tư vấn',
        'Bác sĩ gia đình khám, khai thác tiền sử theo hồ sơ hộ, giải thích và thống nhất hướng xử trí.',
        'Bác sĩ gia đình',
        '15–20 phút',
        'Ghi bệnh án theo SOAP; người bệnh được giải thích và đồng ý',
      ),
      st(
        'Cận lâm sàng (khi có chỉ định)',
        'Lấy mẫu xét nghiệm, chụp X-quang, siêu âm ngay tại chi nhánh.',
        'Kỹ thuật viên',
        'Theo chỉ định',
        'Nhãn mã vạch trên mẫu; kết quả tự động về bệnh án',
      ),
      st(
        'Kết luận & kê đơn điện tử',
        'Bác sĩ kết luận, kê đơn, hẹn tái khám; đơn gửi Hệ thống đơn thuốc quốc gia.',
        'Bác sĩ gia đình',
        '≤ 10 phút',
        'Kiểm tra dị ứng, tương tác thuốc; ký số đơn và bệnh án',
      ),
      st(
        'Thanh toán & nhận kết quả',
        'Thanh toán tại quầy hoặc trên app; hóa đơn điện tử, kết quả và đơn thuốc hiện trong hồ sơ.',
        'Thu ngân · App D-CARE',
        '≤ 5 phút',
        'Dữ liệu về hồ sơ của đúng thành viên trong 5 phút',
      ),
      st(
        'Theo dõi sau khám',
        'Nhắc uống thuốc, nhắc tái khám; điều dưỡng hỏi thăm và ghi nhận phản hồi.',
        'Điều dưỡng điều phối',
        'Trong 48 giờ',
        'Khảo sát hài lòng; phản ánh được xử lý và phản hồi',
      ),
    ],
    safety: [
      'Nhận diện người bệnh bằng 2 thông tin ở mọi bước có chỉ định, lấy mẫu, cấp thuốc',
      'Vệ sinh tay theo 5 thời điểm của WHO',
      'Kiểm tra dị ứng và tương tác thuốc trước khi kê đơn',
      'Báo cáo sự cố y khoa không trừng phạt',
    ],
    legal: [
      law(
        'Luật Khám bệnh, chữa bệnh số 15/2023/QH15',
        'Quyền người bệnh, chuyên môn kỹ thuật, hồ sơ bệnh án',
      ),
      law('TT 13/2025/TT-BYT', 'Hồ sơ bệnh án điện tử'),
      law('TT 27/2021/TT-BYT', 'Kê đơn thuốc điện tử'),
      law('ISO 9001:2026', 'Hệ thống quản lý chất lượng'),
    ],
  }),
  sop('kham-tai-nha', 2, EXAM, {
    code: 'SOP-KCB-02',
    short: 'Khám tại nhà',
    title: 'Quy trình khám tại nhà',
    summary:
      'Đội bác sĩ – điều dưỡng đến tận nhà cho người cao tuổi, người hạn chế vận động và trẻ nhỏ, với cùng tiêu chuẩn an toàn như tại phòng khám.',
    audience: 'Người cao tuổi, người hạn chế vận động, trẻ nhỏ',
    duration: '60–90 phút tại nhà',
    icon: 'pin',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 30 phút', 'Thời gian xác nhận yêu cầu trong giờ làm việc'),
      kpi('± 15 phút', 'Đến nhà đúng giờ hẹn'),
      kpi('100%', 'Chuyến khám có checklist chuẩn bị và thu gom chất thải'),
      kpi('15 phút', 'Điều dưỡng gọi lại khi chỉ số vượt ngưỡng'),
    ],
    steps: [
      st(
        'Đăng ký & sàng lọc yêu cầu',
        'Đặt qua app hoặc tổng đài; điều dưỡng hỏi tình trạng để chọn đúng loại dịch vụ.',
        'Điều dưỡng điều phối',
        '≤ 30 phút',
        'Có dấu hiệu cấp cứu: hướng dẫn gọi 115, không xếp lịch tại nhà',
      ),
      st(
        'Phân công & xác nhận lịch',
        'Xếp bác sĩ phụ trách hộ; gửi giờ đến, tên và ảnh nhân viên qua app.',
        'Điều dưỡng điều phối',
        'Trước 24 giờ',
        'Người bệnh biết trước ai sẽ đến và thời gian dự kiến',
      ),
      st(
        'Chuẩn bị theo danh mục',
        'Túi khám, thiết bị đo, vật tư, thuốc cấp cứu thiết yếu được kiểm theo checklist.',
        'Bác sĩ · Điều dưỡng',
        '≤ 15 phút',
        'Thiết bị đã hiệu chuẩn; vật tư còn hạn, vô khuẩn',
      ),
      st(
        'Đến nhà & xác minh hai chiều',
        'Nhân viên xuất trình thẻ; đối chiếu danh tính người bệnh và người nhà.',
        'Đội khám tại nhà',
        'Đúng giờ ± 15 phút',
        'Đối chiếu 2 thông tin nhận diện; vệ sinh tay trước khi khám',
      ),
      st(
        'Khám, thủ thuật & lấy mẫu',
        'Khám lâm sàng, đo chỉ số, lấy mẫu xét nghiệm hoặc thực hiện thủ thuật theo chỉ định.',
        'Bác sĩ · Điều dưỡng',
        '30–45 phút',
        'Ghi bệnh án ngay trên thiết bị di động; mẫu được bảo quản và vận chuyển đúng quy định',
      ),
      st(
        'Tư vấn & kê đơn',
        'Kê đơn điện tử, hướng dẫn chăm sóc tại nhà cho người bệnh và người chăm sóc.',
        'Bác sĩ',
        '≤ 15 phút',
        'Kế hoạch chăm sóc gửi lên app để cả nhà cùng theo dõi',
      ),
      st(
        'Thu gom chất thải & thanh toán',
        'Chất thải y tế, vật sắc nhọn được thu gom mang về cơ sở; thanh toán trên app.',
        'Điều dưỡng',
        '≤ 10 phút',
        'Không để lại chất thải y tế tại nhà người bệnh',
      ),
      st(
        'Theo dõi từ xa',
        'Chỉ số tại nhà đồng bộ lên hệ thống; vượt ngưỡng sẽ được điều dưỡng gọi lại.',
        'Điều dưỡng điều phối',
        '15 phút khi vượt ngưỡng',
        'Cảnh báo đỏ trên bảng điều khiển hộ gia đình',
      ),
    ],
    safety: [
      'Sàng lọc dấu hiệu cấp cứu trước khi xếp lịch; hướng dẫn gọi 115 khi cần',
      'Nhân viên luôn đi theo cặp và xuất trình thẻ',
      'Chuỗi bảo quản mẫu xét nghiệm từ nhà về phòng xét nghiệm',
      'Thu gom, vận chuyển chất thải y tế về cơ sở xử lý',
    ],
    legal: [
      law(
        'Luật Khám bệnh, chữa bệnh 2023 – Điều 79',
        'Khám bệnh, chữa bệnh lưu động, gồm khám tại nhà',
      ),
      LAW_ND96,
      law('TT 13/2025/TT-BYT', 'Hồ sơ bệnh án điện tử'),
      law('ISO 15189:2022', 'Chất lượng lấy mẫu & xét nghiệm'),
    ],
  }),
  sop('kham-tu-xa', 3, EXAM, {
    code: 'SOP-KCB-03',
    short: 'Khám từ xa',
    title: 'Quy trình khám từ xa',
    summary:
      'Gặp bác sĩ gia đình qua video trên app D-CARE cho các bệnh, tình trạng bệnh được phép khám từ xa; tự động chuyển sang khám trực tiếp khi cần.',
    audience: 'Bệnh, tình trạng bệnh thuộc danh mục được khám từ xa',
    duration: '15–20 phút',
    icon: 'video',
    bookingMode: 'remote',
    kpis: [
      kpi('≤ 5 phút', 'Thời gian chờ vào phòng khám trực tuyến'),
      kpi('≥ 95%', 'Phiên khám kết nối ổn định từ đầu đến cuối'),
      kpi('Ngay', 'Tóm tắt và đơn thuốc hiện trên app sau buổi khám'),
      kpi('100%', 'Ca cần khám trực tiếp được đặt lịch chuyển tiếp'),
    ],
    steps: [
      st(
        'Đặt lịch & sàng lọc phù hợp',
        'Chọn khám từ xa trên app; hệ thống hỏi nhanh để xác định có phù hợp khám từ xa.',
        'Người bệnh · App D-CARE',
        'Xác nhận ngay',
        'Chỉ nhận tình trạng thuộc danh mục được khám từ xa; dấu hiệu cấp cứu chuyển 115',
      ),
      st(
        'Chuẩn bị trước buổi khám',
        'Kiểm tra camera, micro, kết nối; tải ảnh triệu chứng, chỉ số đo tại nhà.',
        'Người bệnh · Điều dưỡng',
        '10 phút trước giờ hẹn',
        'Người bệnh đồng ý hình thức khám từ xa và lưu trữ dữ liệu',
      ),
      st(
        'Vào phòng khám trực tuyến',
        'Bác sĩ mở phiên video có mã hóa; xác minh danh tính qua hình ảnh và mã khách hàng.',
        'Bác sĩ gia đình',
        'Chờ ≤ 5 phút',
        'Bác sĩ ở không gian riêng tư; xác nhận đúng người bệnh trước khi khám',
      ),
      st(
        'Khám & tư vấn qua video',
        'Hỏi bệnh, quan sát, cùng xem kết quả trên màn hình chia sẻ.',
        'Bác sĩ gia đình',
        '10–15 phút',
        'Cần khám trực tiếp: đặt ngay lịch tại phòng khám hoặc tại nhà',
      ),
      st(
        'Kết luận & kê đơn điện tử',
        'Bác sĩ kết luận; đơn thuốc điện tử ký số gửi Hệ thống đơn thuốc quốc gia.',
        'Bác sĩ gia đình',
        '≤ 5 phút',
        'Chỉ kê đơn trong phạm vi cho phép khi khám từ xa',
      ),
      st(
        'Ghi bệnh án & gửi tóm tắt',
        'Bệnh án điện tử được ký số; tóm tắt buổi khám, đơn thuốc hiện ngay trên app.',
        'Bác sĩ · Hệ thống',
        'Ngay sau buổi khám',
        'Đầy đủ như khám trực tiếp; bảo mật theo NĐ 13/2023',
      ),
      st(
        'Theo dõi & tái khám',
        'Nhắc thuốc, theo dõi chỉ số tại nhà; điều dưỡng hỏi thăm sau buổi khám.',
        'Điều dưỡng điều phối',
        'Trong 48 giờ',
        'Vượt ngưỡng hoặc không đỡ: hẹn khám trực tiếp',
      ),
    ],
    safety: [
      'Sàng lọc theo danh mục bệnh, tình trạng bệnh được khám từ xa',
      'Xác minh danh tính hai chiều trước khi khám',
      'Phiên video mã hóa đầu cuối; không ghi hình khi chưa có đồng ý',
      'Ngưỡng chuyển khám trực tiếp rõ ràng',
    ],
    legal: [
      law(
        'Luật Khám bệnh, chữa bệnh 2023 – Điều 80',
        'Khám bệnh, chữa bệnh từ xa',
      ),
      law(
        'TT 30/2023/TT-BYT',
        'Danh mục bệnh, tình trạng bệnh được khám từ xa',
      ),
      law(
        'Nghị định 96/2023/NĐ-CP – Điều 87',
        'Công bố đủ điều kiện khám bệnh, chữa bệnh từ xa',
      ),
      law(
        'ISO/IEC 27001:2022 · NĐ 13/2023',
        'An toàn thông tin, bảo vệ dữ liệu cá nhân',
      ),
    ],
  }),
  sop('lay-mau-xet-nghiem-tai-nha', 4, HOME, {
    code: 'SOP-DV-01',
    short: 'Lấy máu xét nghiệm tại nhà',
    title: 'Quy trình lấy máu xét nghiệm tại nhà',
    summary:
      'Kỹ thuật viên đến lấy mẫu tận nhà; mẫu được bảo quản, vận chuyển và phân tích theo cùng chuẩn của phòng xét nghiệm tại chi nhánh.',
    audience:
      'Người cao tuổi, người bệnh mạn tính cần xét nghiệm định kỳ, trẻ nhỏ',
    duration: '15–20 phút tại nhà',
    icon: 'drop',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 30 phút', 'Thời gian xác nhận lịch trong giờ làm việc'),
      kpi('± 15 phút', 'Đến nhà đúng giờ hẹn'),
      kpi('100%', 'Mẫu có nhãn mã vạch và nhật ký nhiệt độ vận chuyển'),
      kpi('≤ 30 phút', 'Giá trị nguy hiểm được báo cho bác sĩ'),
    ],
    steps: [
      st(
        'Đặt lịch & chọn xét nghiệm',
        'Chọn gói hoặc xét nghiệm theo chỉ định của bác sĩ gia đình; nhận hướng dẫn chuẩn bị trên app.',
        'Người bệnh · Điều dưỡng điều phối',
        '≤ 30 phút',
        'Hướng dẫn nhịn ăn, ngừng thuốc (nếu cần) theo từng xét nghiệm',
      ),
      st(
        'Chuẩn bị dụng cụ & nhãn',
        'Ống nghiệm đúng loại, kim lấy máu dùng một lần, nhãn mã vạch in sẵn theo phiếu chỉ định.',
        'Kỹ thuật viên',
        '≤ 15 phút',
        'Dụng cụ còn hạn; hộp vận chuyển mẫu đạt nhiệt độ quy định',
      ),
      st(
        'Đến nhà & xác minh',
        'Kỹ thuật viên xuất trình thẻ, đối chiếu danh tính và hỏi lại việc chuẩn bị (nhịn ăn, thuốc đang dùng).',
        'Kỹ thuật viên',
        'Đúng giờ ± 15 phút',
        'Đối chiếu 2 thông tin nhận diện trước khi lấy mẫu',
      ),
      st(
        'Lấy mẫu máu',
        'Vệ sinh tay, sát khuẩn vị trí lấy máu, lấy mẫu và dán nhãn ngay tại chỗ.',
        'Kỹ thuật viên',
        '10–15 phút',
        'Dán nhãn ngay trước mặt người bệnh; theo dõi chóng mặt, ngất sau lấy máu',
      ),
      st(
        'Bảo quản & vận chuyển mẫu',
        'Mẫu cho vào hộp vận chuyển chuyên dụng, mang về phòng xét nghiệm trong thời gian cho phép.',
        'Kỹ thuật viên',
        'Trong thời gian bảo quản',
        'Nhật ký nhiệt độ hộp mẫu; bàn giao mẫu có ký nhận',
      ),
      st(
        'Phân tích & duyệt kết quả',
        'Phòng xét nghiệm phân tích, kiểm tra chất lượng và duyệt kết quả.',
        'Phòng xét nghiệm',
        'Theo danh mục xét nghiệm',
        'Nội kiểm, ngoại kiểm theo ISO 15189; giá trị nguy hiểm báo ngay cho bác sĩ',
      ),
      st(
        'Trả kết quả & tư vấn',
        'Kết quả hiện trên app; bác sĩ gia đình giải thích và hẹn khám khi cần.',
        'App D-CARE · Bác sĩ gia đình',
        'Ngay khi có kết quả',
        'Kết quả về đúng hồ sơ thành viên; bất thường được gọi tư vấn',
      ),
    ],
    safety: [
      'Đối chiếu 2 thông tin nhận diện và dán nhãn tại chỗ',
      'Dụng cụ lấy máu dùng một lần; vật sắc nhọn bỏ vào hộp kháng thủng',
      'Theo dõi người bệnh vài phút sau lấy máu',
      'Chuỗi bảo quản mẫu từ nhà về phòng xét nghiệm',
    ],
    legal: [
      LAW_MOBILE,
      law('ISO 15189:2022', 'Chất lượng và năng lực phòng xét nghiệm y tế'),
      LAW_INFECTION,
      LAW_WASTE,
    ],
  }),
  sop('sieu-am-tai-nha', 5, HOME, {
    code: 'SOP-DV-02',
    short: 'Siêu âm tại nhà',
    title: 'Quy trình siêu âm tại nhà',
    summary:
      'Bác sĩ chẩn đoán hình ảnh mang máy siêu âm xách tay đến nhà theo chỉ định; hình ảnh lưu thẳng vào hồ sơ và được đọc, ký số như tại phòng khám.',
    audience: 'Người cao tuổi, người hạn chế vận động có chỉ định siêu âm',
    duration: '30–45 phút tại nhà',
    icon: 'monitor',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 30 phút', 'Thời gian xác nhận lịch trong giờ làm việc'),
      kpi('± 15 phút', 'Đến nhà đúng giờ hẹn'),
      kpi('≤ 24 giờ', 'Kết quả đã ký số hiện trên app'),
      kpi('100%', 'Đầu dò được khử khuẩn và ghi nhật ký sau mỗi lượt'),
    ],
    steps: [
      st(
        'Chỉ định & đặt lịch',
        'Bác sĩ gia đình chỉ định vùng cần siêu âm; điều dưỡng xếp lịch phù hợp.',
        'Bác sĩ gia đình · Điều dưỡng điều phối',
        '≤ 30 phút',
        'Chỉ thực hiện khi có chỉ định; kiểm tra loại siêu âm làm được bằng máy xách tay',
      ),
      st(
        'Hướng dẫn chuẩn bị',
        'Gửi hướng dẫn qua app: nhịn ăn hoặc uống nước tùy vùng siêu âm.',
        'Điều dưỡng điều phối',
        'Trước 24 giờ',
        'Người bệnh xác nhận đã nhận hướng dẫn',
      ),
      st(
        'Chuẩn bị máy & vật tư',
        'Kiểm tra máy siêu âm xách tay, pin, đầu dò, gel và kết nối truyền ảnh.',
        'Bác sĩ chẩn đoán hình ảnh',
        '≤ 15 phút',
        'Máy được bảo dưỡng định kỳ; đầu dò đã khử khuẩn',
      ),
      st(
        'Đến nhà & xác minh',
        'Xuất trình thẻ, đối chiếu danh tính; chuẩn bị không gian riêng tư.',
        'Bác sĩ · Điều dưỡng',
        'Đúng giờ ± 15 phút',
        'Đối chiếu 2 thông tin nhận diện; có người nhà khi người bệnh yêu cầu',
      ),
      st(
        'Thực hiện siêu âm',
        'Siêu âm theo chỉ định; hình ảnh được lưu và tải lên hệ thống lưu trữ ảnh.',
        'Bác sĩ chẩn đoán hình ảnh',
        '15–30 phút',
        'Ảnh lưu đủ theo quy trình; khử khuẩn đầu dò sau mỗi người bệnh',
      ),
      st(
        'Đọc & ký kết quả',
        'Bác sĩ đọc kết quả, ký số; dấu hiệu bất thường được báo ngay cho bác sĩ gia đình.',
        'Bác sĩ chẩn đoán hình ảnh',
        '≤ 24 giờ',
        'Kết quả ký số; bất thường cần xử trí được báo trong ngày',
      ),
      st(
        'Trả kết quả & tư vấn',
        'Kết quả và hình ảnh hiện trên app; bác sĩ gia đình tư vấn bước tiếp theo.',
        'App D-CARE · Bác sĩ gia đình',
        'Ngay khi ký kết quả',
        'Kết quả về đúng hồ sơ; hẹn khám hoặc chuyển tuyến khi cần',
      ),
    ],
    safety: [
      'Chỉ siêu âm khi có chỉ định của bác sĩ',
      'Khử khuẩn đầu dò giữa các người bệnh',
      'Bảo đảm riêng tư khi siêu âm tại nhà',
      'Ngưỡng chuyển siêu âm tại cơ sở khi chất lượng ảnh không đạt',
    ],
    legal: [
      LAW_MOBILE,
      LAW_ND96,
      law('TT 13/2025/TT-BYT', 'Hồ sơ bệnh án điện tử, lưu ảnh chẩn đoán'),
      LAW_INFECTION,
    ],
  }),
  sop('thay-bang-cat-chi-tai-nha', 6, HOME, {
    code: 'SOP-DV-03',
    short: 'Thay băng, cắt chỉ tại nhà',
    title: 'Quy trình thay băng, cắt chỉ tại nhà',
    summary:
      'Điều dưỡng đến nhà thay băng và cắt chỉ vết mổ theo y lệnh, bảo đảm vô khuẩn và theo dõi vết thương liên tục trên app.',
    audience: 'Người bệnh sau phẫu thuật, sau khâu vết thương',
    duration: '20–30 phút tại nhà',
    icon: 'link',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 2 giờ', 'Đánh giá ảnh và xếp lịch sau khi nhận yêu cầu'),
      kpi('± 15 phút', 'Đến nhà đúng giờ hẹn'),
      kpi('100%', 'Lượt thủ thuật dùng dụng cụ vô khuẩn dùng một lần'),
      kpi('48 giờ', 'Điều dưỡng hỏi thăm sau thủ thuật'),
    ],
    steps: [
      st(
        'Đăng ký & gửi thông tin',
        'Gửi ảnh vết mổ, giấy ra viện, ngày phẫu thuật qua app hoặc tổng đài.',
        'Người bệnh · Điều dưỡng điều phối',
        '≤ 30 phút',
        'Đối chiếu thời điểm cắt chỉ theo y lệnh của bác sĩ phẫu thuật',
      ),
      st(
        'Đánh giá qua ảnh & xếp lịch',
        'Điều dưỡng xem ảnh, hỏi triệu chứng và xếp lịch đến nhà.',
        'Điều dưỡng · Bác sĩ',
        '≤ 2 giờ',
        'Dấu hiệu nhiễm trùng (sưng, nóng, đỏ, chảy mủ, sốt): chuyển khám trực tiếp',
      ),
      st(
        'Chuẩn bị bộ dụng cụ vô khuẩn',
        'Bộ thay băng, cắt chỉ vô khuẩn dùng một lần, dung dịch sát khuẩn, băng gạc.',
        'Điều dưỡng',
        '≤ 10 phút',
        'Dụng cụ vô khuẩn còn hạn, nguyên bao gói',
      ),
      st(
        'Xác minh & đánh giá vết thương',
        'Đối chiếu danh tính; quan sát vết mổ, ghi nhận và chụp ảnh lưu hồ sơ.',
        'Điều dưỡng',
        '≤ 5 phút',
        'Chụp ảnh khi người bệnh đồng ý; mô tả vết thương vào bệnh án',
      ),
      st(
        'Thay băng hoặc cắt chỉ',
        'Thực hiện theo kỹ thuật vô khuẩn; cắt chỉ khi vết thương đã liền theo y lệnh.',
        'Điều dưỡng',
        '15–20 phút',
        'Vết thương chưa liền: không cắt chỉ, báo bác sĩ',
      ),
      st(
        'Hướng dẫn & thu gom chất thải',
        'Hướng dẫn giữ vết thương sạch, khô và dấu hiệu cần liên hệ ngay; thu gom chất thải y tế.',
        'Điều dưỡng',
        '≤ 5 phút',
        'Vật sắc nhọn, băng gạc bẩn được mang về cơ sở xử lý',
      ),
      st(
        'Theo dõi sau thủ thuật',
        'Điều dưỡng hỏi thăm; người bệnh cập nhật ảnh vết thương trên app.',
        'Điều dưỡng điều phối',
        'Trong 48 giờ',
        'Bất thường được hẹn khám trong ngày',
      ),
    ],
    safety: [
      'Chỉ cắt chỉ theo y lệnh và khi vết thương đã liền',
      'Kỹ thuật vô khuẩn, vệ sinh tay trước và sau thủ thuật',
      'Nhận biết sớm dấu hiệu nhiễm trùng',
      'Thu gom chất thải y tế về cơ sở',
    ],
    legal: [LAW_MOBILE, LAW_ND96, LAW_INFECTION, LAW_WASTE],
  }),
  sop('cham-soc-vet-thuong-tai-nha', 7, HOME, {
    code: 'SOP-DV-04',
    short: 'Chăm sóc vết thương tại nhà',
    title: 'Quy trình chăm sóc vết thương tại nhà',
    summary:
      'Chăm sóc vết thương lâu lành (loét tì đè, loét bàn chân đái tháo đường, vết thương hở) theo kế hoạch của bác sĩ, đo và theo dõi tiến triển sau mỗi lần.',
    audience: 'Người bệnh có vết thương mạn tính, nằm lâu, đái tháo đường',
    duration: '30–45 phút mỗi lần',
    icon: 'plus',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 24 giờ', 'Có kế hoạch chăm sóc sau khi tiếp nhận'),
      kpi('100%', 'Lượt chăm sóc có số đo và ảnh vết thương'),
      kpi('Mỗi lần', 'Đánh giá đau và dấu hiệu nhiễm trùng'),
      kpi('Định kỳ', 'Bác sĩ tái đánh giá tiến triển theo kế hoạch'),
    ],
    steps: [
      st(
        'Tiếp nhận & đánh giá ban đầu',
        'Thu thập ảnh vết thương, bệnh nền, thuốc đang dùng; bác sĩ phân loại vết thương.',
        'Bác sĩ gia đình · Điều dưỡng',
        '≤ 24 giờ',
        'Ghi nhận bệnh nền ảnh hưởng lành thương (đái tháo đường, tuần hoàn)',
      ),
      st(
        'Lập kế hoạch chăm sóc',
        'Xác định tần suất thay băng, loại vật liệu băng và mục tiêu lành thương.',
        'Bác sĩ gia đình',
        '≤ 24 giờ',
        'Kế hoạch được người bệnh, người nhà đồng ý và lưu trên app',
      ),
      st(
        'Chuẩn bị vật tư theo kế hoạch',
        'Dung dịch rửa, băng gạc chuyên dụng, dụng cụ vô khuẩn theo từng loại vết thương.',
        'Điều dưỡng',
        '≤ 15 phút',
        'Vật tư đúng chỉ định, còn hạn, vô khuẩn',
      ),
      st(
        'Xác minh & đo vết thương',
        'Đối chiếu danh tính; đo kích thước, chụp ảnh để so sánh với lần trước.',
        'Điều dưỡng',
        '≤ 10 phút',
        'Đo và chụp ảnh theo cùng một cách mỗi lần',
      ),
      st(
        'Làm sạch & thay băng',
        'Làm sạch vết thương, thay băng theo kế hoạch; đánh giá mức độ đau.',
        'Điều dưỡng',
        '20–30 phút',
        'Dấu hiệu nhiễm trùng hoặc hoại tử: báo bác sĩ ngay',
      ),
      st(
        'Hướng dẫn người chăm sóc',
        'Hướng dẫn xoay trở chống loét, dinh dưỡng, giữ băng sạch; người nhà thực hành lại.',
        'Điều dưỡng',
        '≤ 10 phút',
        'Người chăm sóc làm lại đúng các bước được hướng dẫn',
      ),
      st(
        'Theo dõi & tái đánh giá',
        'Bác sĩ xem ảnh, số đo qua các lần; điều chỉnh kế hoạch khi cần.',
        'Bác sĩ gia đình',
        'Định kỳ theo kế hoạch',
        'Không cải thiện theo mục tiêu: hội chẩn hoặc chuyển tuyến chuyên khoa',
      ),
    ],
    safety: [
      'Kế hoạch chăm sóc do bác sĩ lập và điều chỉnh',
      'Đo, chụp ảnh vết thương nhất quán giữa các lần',
      'Phòng ngừa loét tì đè cho người nằm lâu',
      'Chuyển tuyến khi vết thương không tiến triển',
    ],
    legal: [
      LAW_MOBILE,
      law('TT 13/2025/TT-BYT', 'Hồ sơ bệnh án điện tử, ảnh theo dõi'),
      LAW_INFECTION,
      LAW_WASTE,
    ],
  }),
  sop('phuc-hoi-chuc-nang-tai-nha', 8, HOME, {
    code: 'SOP-DV-05',
    short: 'Tập phục hồi chức năng tại nhà',
    title: 'Quy trình tập phục hồi chức năng tại nhà',
    summary:
      'Kỹ thuật viên phục hồi chức năng tập cùng người bệnh tại nhà theo chương trình cá nhân hóa, có lượng giá định kỳ và bài tập cho người nhà trên app.',
    audience:
      'Người sau đột quỵ, sau phẫu thuật, người cao tuổi suy giảm vận động',
    duration: '45–60 phút mỗi buổi',
    icon: 'walk',
    bookingMode: 'home',
    kpis: [
      kpi('≤ 48 giờ', 'Có chương trình tập sau buổi lượng giá đầu'),
      kpi('100%', 'Buổi tập có đo sinh hiệu trước và sau'),
      kpi('Định kỳ', 'Lượng giá lại bằng cùng thang đo'),
      kpi('100%', 'Người bệnh có kế hoạch duy trì khi kết thúc'),
    ],
    steps: [
      st(
        'Chỉ định & lượng giá ban đầu',
        'Bác sĩ chỉ định; kỹ thuật viên lượng giá chức năng bằng thang đo chuẩn.',
        'Bác sĩ · Kỹ thuật viên PHCN',
        'Buổi đầu tiên',
        'Mục tiêu phục hồi cụ thể, đo được',
      ),
      st(
        'Lập chương trình tập',
        'Xác định số buổi, bài tập, cường độ phù hợp với từng người bệnh.',
        'Kỹ thuật viên PHCN',
        '≤ 48 giờ',
        'Người bệnh và người nhà hiểu và đồng ý chương trình',
      ),
      st(
        'Đánh giá an toàn tại nhà',
        'Kiểm tra nguy cơ ngã: sàn trơn, cầu thang, ánh sáng; đề xuất dụng cụ hỗ trợ.',
        'Kỹ thuật viên PHCN',
        'Buổi đầu tiên',
        'Nguy cơ ngã được ghi nhận và có biện pháp giảm thiểu',
      ),
      st(
        'Buổi tập tại nhà',
        'Tập theo chương trình; đo mạch, huyết áp trước và sau buổi tập.',
        'Kỹ thuật viên PHCN',
        '45–60 phút',
        'Dừng tập khi có dấu hiệu bất thường (đau ngực, khó thở, chóng mặt)',
      ),
      st(
        'Bài tập cho người nhà',
        'Video bài tập và nhật ký tập trên app để người nhà hỗ trợ giữa các buổi.',
        'Kỹ thuật viên · App D-CARE',
        'Sau mỗi buổi',
        'Người nhà thực hành đúng; nhật ký tập được cập nhật',
      ),
      st(
        'Lượng giá lại định kỳ',
        'So sánh kết quả với mục tiêu; điều chỉnh bài tập theo tiến bộ.',
        'Kỹ thuật viên · Bác sĩ',
        'Định kỳ theo chương trình',
        'Dùng cùng thang đo như lần lượng giá đầu',
      ),
      st(
        'Kết thúc & kế hoạch duy trì',
        'Tóm tắt kết quả, chuyển giao bài tập duy trì; bác sĩ gia đình tiếp tục theo dõi.',
        'Bác sĩ gia đình',
        'Khi đạt mục tiêu',
        'Kế hoạch duy trì lưu trên app; hẹn tái lượng giá',
      ),
    ],
    safety: [
      'Đo sinh hiệu trước và sau mỗi buổi tập',
      'Dừng tập ngay khi có dấu hiệu bất thường',
      'Đánh giá và giảm nguy cơ ngã trong nhà',
      'Bài tập phù hợp bệnh nền, được bác sĩ duyệt',
    ],
    legal: [
      LAW_MOBILE,
      LAW_ND96,
      law('TT 13/2025/TT-BYT', 'Hồ sơ bệnh án điện tử'),
      law('ISO 9001:2026', 'Hệ thống quản lý chất lượng'),
    ],
  }),

  // ───────────── Hướng dẫn sử dụng dịch vụ (trang 39–44) ─────────────
  {
    kind: 'GUIDE',
    slug: 'huong-dan-dat-lich',
    title: 'Hướng dẫn đặt lịch khám',
    tag: 'Đặt lịch khám',
    topic: 'Hướng dẫn',
    summary:
      'Đặt lịch qua website, app D-CARE hoặc tổng đài theo cùng một quy trình: chọn hình thức khám, bác sĩ và giờ phù hợp, nhập số điện thoại và nhận xác nhận lịch hẹn.',
    sortOrder: 1,
    steps: [
      st(
        'Chọn hình thức khám',
        'Khám tại phòng khám, khám tại nhà hoặc khám từ xa qua video; dịch vụ tại nhà chọn thêm địa chỉ.',
        'Khách hàng · Web/App',
        '≈ 20 giây',
        'Hiển thị rõ giá và phạm vi BHYT của từng hình thức',
      ),
      st(
        'Chọn bác sĩ, chi nhánh',
        'Ưu tiên bác sĩ gia đình của hộ; có thể chọn chi nhánh gần nhất.',
        'Khách hàng',
        '≈ 30 giây',
        'Chỉ hiện bác sĩ đang nhận lịch và đúng chuyên môn',
      ),
      st(
        'Chọn ngày giờ',
        'Lịch trống cập nhật theo thời gian thực; khung giờ đã có người đặt không hiện để chọn.',
        'Khách hàng · Hệ thống',
        '≈ 20 giây',
        'Không xếp trùng lịch một khung giờ',
      ),
      st(
        'Nhập thông tin liên hệ',
        'Nhập họ tên và số điện thoại; hồ sơ được tạo tự động nếu chưa có tài khoản.',
        'Khách hàng',
        '≈ 30 giây',
        'Dữ liệu cá nhân xử lý theo chính sách bảo mật',
      ),
      st(
        'Xác nhận lịch hẹn',
        'Nhận mã lịch hẹn ngay trên màn hình; lịch hiện trong tài khoản khi đăng nhập bằng số điện thoại đã đặt.',
        'Hệ thống · Điều phối viên',
        'Ngay lập tức',
        'Lịch tại nhà được điều phối viên gọi xác nhận',
      ),
      st(
        'Đổi hoặc hủy lịch',
        'Thao tác trong mục Lịch hẹn trên app hoặc gửi yêu cầu qua Trung tâm hỗ trợ; miễn phí khi đổi, hủy trước 2 giờ.',
        'Khách hàng',
        'Trước giờ hẹn',
        'Hoàn tiền đã thanh toán trước theo chính sách hoàn tiền',
      ),
      st(
        'Check-in khi đến khám',
        'Đọc mã lịch hẹn tại quầy khi tới chi nhánh.',
        'Lễ tân',
        '≤ 2 phút',
        'Gọi khám theo thứ tự đã hẹn',
      ),
    ],
    bullets: [
      'Được biết trước giá dịch vụ trước khi xác nhận lịch',
      'Được đổi, hủy lịch miễn phí trước 2 giờ',
      'Được chọn bác sĩ và hình thức khám phù hợp',
      'Được bảo vệ dữ liệu cá nhân khi đặt lịch',
    ],
    meta: {
      code: 'HD-01',
      version: 'v1.0',
      audience: 'Khách hàng, hộ gia đình có hoặc chưa có tài khoản D-CARE',
      duration: '≈ 2 phút đặt lịch',
      scope: 'Web · App · Tổng đài',
      icon: 'calendar',
      bookingMode: 'clinic',
      kpis: [
        kpi('≤ 2 phút', 'Hoàn tất một lượt đặt lịch trực tuyến'),
        kpi('100%', 'Lịch hẹn được gửi xác nhận và nhắc lịch'),
        kpi('≤ 15 phút', 'Thời gian chờ so với giờ hẹn tại phòng khám'),
        kpi('≤ 30 phút', 'Điều phối viên xác nhận lịch khám tại nhà'),
      ],
      kpiTitle: 'Cam kết dịch vụ',
      kpiNote: GUIDE_NOTE,
      safetyTitle: 'Quyền lợi khách hàng',
      safetyNote:
        'Cần hỗ trợ đặt lịch: gọi tổng đài hoặc chat với điều phối viên trên app. Trường hợp cấp cứu gọi ngay 115.',
      legal: [
        law(
          'Luật Khám bệnh, chữa bệnh số 15/2023/QH15',
          'Quyền được thông tin, công khai giá dịch vụ',
        ),
        law(
          'Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15',
          'Thu thập, xử lý số điện thoại, hồ sơ khách hàng',
        ),
        law('Chính sách bảo mật D-CARE', 'Mục đích và phạm vi sử dụng dữ liệu'),
        law('Chính sách hoàn tiền D-CARE', 'Đổi, hủy lịch đã thanh toán trước'),
      ],
      ctaTitle: 'Đặt lịch khám ngay',
    },
  },
  {
    kind: 'GUIDE',
    slug: 'huong-dan-thanh-toan',
    title: 'Hướng dẫn thanh toán dịch vụ',
    tag: 'Thanh toán dịch vụ',
    topic: 'Hướng dẫn',
    summary:
      'Các bước thanh toán phí khám, dịch vụ tại nhà và gói thành viên: xem trước chi phí, chọn phương thức, nhận hóa đơn điện tử và yêu cầu hoàn tiền khi cần.',
    sortOrder: 2,
    steps: [
      st(
        'Xem trước chi phí',
        'Bảng giá dịch vụ, gói thành viên được công khai; chi phí dự kiến hiển thị trước khi xác nhận.',
        'Khách hàng · Web/App',
        'Trước khi đặt',
        'Giá niêm yết trùng với giá thu thực tế',
      ),
      st(
        'Áp dụng BHYT, gói, ưu đãi',
        'Hệ thống tự trừ phần quỹ BHYT, quyền lợi gói thành viên và mã ưu đãi hợp lệ.',
        'Hệ thống · Thu ngân',
        '≈ 20 giây',
        'Không cộng trùng quyền lợi trên cùng một khoản',
      ),
      st(
        'Chọn phương thức thanh toán',
        'Tiền mặt, quẹt thẻ hoặc chuyển khoản tại quầy thu ngân của chi nhánh.',
        'Khách hàng',
        '≈ 30 giây',
        'Thu đúng số tiền trên bảng kê',
      ),
      st(
        'Xác nhận giao dịch',
        'Thu ngân xác nhận và đưa mã giao dịch cho khách hàng.',
        'Thu ngân',
        'Ngay lập tức',
        'Giao dịch lỗi được hoàn hoặc đối soát',
      ),
      st(
        'Nhận hóa đơn điện tử',
        'Hóa đơn gửi qua email, lưu trong app; có thể yêu cầu xuất hóa đơn cho doanh nghiệp.',
        'Kế toán · Hệ thống',
        'Trong ngày',
        'Thông tin hóa đơn đúng người mua, đúng dịch vụ',
      ),
      st(
        'Yêu cầu hoàn tiền',
        'Gửi yêu cầu qua Trung tâm hỗ trợ khi hủy lịch đúng hạn hoặc dịch vụ không thực hiện.',
        'Khách hàng · CSKH',
        'Theo chính sách',
        'Tiền hoàn về đúng phương thức đã thanh toán',
      ),
    ],
    bullets: [
      'Được biết trước tổng chi phí và phần tự chi trả',
      'Được chọn phương thức thanh toán phù hợp',
      'Được nhận hóa đơn điện tử cho mọi khoản đã trả',
      'Được hoàn tiền theo chính sách khi đủ điều kiện',
    ],
    meta: {
      code: 'HD-02',
      version: 'v1.0',
      audience:
        'Khách hàng sử dụng dịch vụ D-CARE, gồm người có và không có bảo hiểm y tế',
      duration: '≈ 1 phút thanh toán',
      scope: 'Tại quầy',
      icon: 'card',
      bookingMode: 'clinic',
      kpis: [
        kpi('100%', 'Giao dịch có hóa đơn điện tử'),
        kpi('0', 'Chênh lệch giữa giá niêm yết và giá thu'),
        kpi('Trong ngày', 'Đối soát giao dịch lỗi, treo'),
        kpi('≤ 7 ngày làm việc', 'Xử lý yêu cầu hoàn tiền hợp lệ'),
      ],
      kpiTitle: 'Cam kết dịch vụ',
      kpiNote: GUIDE_NOTE,
      safetyTitle: 'Quyền lợi khách hàng',
      safetyNote:
        'D-CARE không yêu cầu cung cấp mã OTP hay mật khẩu thẻ qua điện thoại. Thắc mắc thanh toán: gọi tổng đài hoặc gửi email.',
      legal: [
        law(
          'Luật Khám bệnh, chữa bệnh số 15/2023/QH15',
          'Công khai giá dịch vụ khám, chữa bệnh',
        ),
        law(
          'Luật Bảo vệ quyền lợi người tiêu dùng số 19/2023/QH15',
          'Thông tin minh bạch, giao dịch từ xa',
        ),
        law(
          'Nghị định 123/2020/NĐ-CP (sửa đổi bởi NĐ 70/2025/NĐ-CP)',
          'Hóa đơn điện tử',
        ),
        law(
          'Chính sách thanh toán & hoàn tiền D-CARE',
          'Phương thức, thời hạn hoàn tiền',
        ),
      ],
      ctaTitle: 'Đặt lịch khám',
    },
  },
  {
    kind: 'GUIDE',
    slug: 'huong-dan-bhyt',
    title: 'Hướng dẫn sử dụng bảo hiểm y tế khi khám, chữa bệnh',
    tag: 'Sử dụng thẻ BHYT khi khám',
    topic: 'Hướng dẫn',
    summary:
      'Hướng dẫn người bệnh và nhân viên các bước để được quỹ bảo hiểm y tế thanh toán đúng quy định: từ kiểm tra quyền lợi, xuất trình giấy tờ đến bảng kê chi phí và gửi dữ liệu giám định.',
    sortOrder: 3,
    steps: [
      st(
        'Kiểm tra quyền lợi trước khi đến',
        'Liên kết mã số BHYT với hồ sơ trên app; hệ thống tra cứu hạn thẻ, nơi đăng ký ban đầu, mức hưởng.',
        'Người bệnh · App D-CARE',
        'Trước giờ hẹn',
        'Thông tin thẻ được tra cứu trực tiếp trên cổng dữ liệu của cơ quan BHXH',
      ),
      st(
        'Xuất trình giấy tờ khi tiếp đón',
        'Căn cước gắn chip, tài khoản VNeID mức 2, ứng dụng VssID hoặc mã số BHYT; thẻ chưa có ảnh xuất trình thêm giấy tờ tùy thân.',
        'Lễ tân · Bộ phận BHYT',
        '≤ 5 phút',
        'Đối chiếu đúng người – đúng thẻ; không từ chối người bệnh dùng thẻ điện tử',
      ),
      st(
        'Xác định trường hợp hưởng',
        'Khám đúng nơi đăng ký ban đầu, có giấy chuyển cơ sở, cấp cứu, hẹn tái khám hoặc thay đổi nơi lưu trú.',
        'Bộ phận BHYT',
        '≤ 5 phút',
        'Kiểm tra hiệu lực giấy chuyển cơ sở và giấy hẹn khám lại',
      ),
      st(
        'Khám & chỉ định trong phạm vi hưởng',
        'Bác sĩ ưu tiên thuốc, dịch vụ trong danh mục BHYT; dịch vụ ngoài danh mục được thông báo trước.',
        'Bác sĩ',
        'Trong lượt khám',
        'Người bệnh đồng ý trước với mọi khoản tự chi trả',
      ),
      st(
        'Tính chi phí & phần cùng chi trả',
        'Hệ thống tách phần quỹ BHYT thanh toán, phần cùng chi trả và phần ngoài phạm vi hưởng.',
        'Thu ngân · HIS',
        '≤ 5 phút',
        'Bảng kê chi phí hiện trên app; người bệnh xác nhận',
      ),
      st(
        'Thanh toán phần người bệnh chi trả',
        'Thanh toán tại quầy; nhận hóa đơn điện tử.',
        'Thu ngân',
        '≤ 5 phút',
        'Không thu trùng các khoản quỹ BHYT đã thanh toán',
      ),
      st(
        'Gửi dữ liệu giám định BHYT',
        'Hệ thống xuất dữ liệu chi phí theo chuẩn XML, ký số và gửi cổng giám định của cơ quan BHXH.',
        'Bộ phận BHYT · HIS',
        'Trong ngày',
        'Sai lệch dữ liệu được rà soát, điều chỉnh trước khi quyết toán',
      ),
      st(
        'Lưu hồ sơ & hỗ trợ quyền lợi',
        'Bảng kê, hóa đơn lưu trên app; tổng đài giải đáp thắc mắc về quyền lợi BHYT.',
        'Tổng đài · Bộ phận BHYT',
        'Khi có yêu cầu',
        'Thắc mắc, khiếu nại được ghi nhận và phản hồi',
      ),
    ],
    bullets: [
      'Được thông báo trước mọi chi phí ngoài phạm vi hưởng',
      'Được dùng căn cước gắn chip, VNeID hoặc VssID thay thẻ giấy',
      'Được xem bảng kê chi phí chi tiết trên app',
      'Được hướng dẫn thanh toán trực tiếp khi cơ sở thiếu thuốc, thiết bị y tế thuộc phạm vi hưởng',
    ],
    meta: {
      code: 'HD-03',
      version: 'v1.0',
      audience:
        'Người tham gia BHYT khám tại chi nhánh D-CARE đã ký hợp đồng khám, chữa bệnh BHYT',
      duration: '≤ 10 phút thủ tục',
      scope: 'Chi nhánh có hợp đồng BHYT',
      icon: 'id',
      bookingMode: 'clinic',
      kpis: [
        kpi('≤ 5 phút', 'Tra cứu thẻ và hoàn tất tiếp đón BHYT'),
        kpi('100%', 'Bảng kê chi phí được người bệnh xác nhận'),
        kpi('Trong ngày', 'Dữ liệu chi phí gửi cổng giám định BHYT'),
        kpi('0', 'Khoản thu trùng với phần quỹ BHYT đã thanh toán'),
      ],
      kpiTitle: 'Cam kết dịch vụ',
      kpiNote: GUIDE_NOTE,
      safetyTitle: 'Quyền lợi người bệnh',
      safetyNote:
        'Thắc mắc về quyền lợi BHYT: gọi tổng đài hoặc gửi yêu cầu qua Trung tâm hỗ trợ; bộ phận BHYT tại chi nhánh hỗ trợ trực tiếp.',
      notice: {
        title: 'Lưu ý về phạm vi thanh toán',
        text: 'Khám tại nhà, khám từ xa và khám y học gia đình: quỹ BHYT chỉ thanh toán khi văn bản hướng dẫn có hiệu lực. Bộ Y tế đang lấy ý kiến dự thảo thông tư về nội dung này. Trước thời điểm đó, D-CARE thông báo rõ chi phí người bệnh tự chi trả trước khi thực hiện dịch vụ.',
      },
      legal: [
        law(
          'Luật Bảo hiểm y tế sửa đổi số 51/2024/QH15',
          'Hiệu lực từ 01/7/2025: cấp chuyên môn, mức hưởng, phạm vi hưởng',
        ),
        law('Nghị định 188/2025/NĐ-CP', 'Quy định chi tiết Luật Bảo hiểm y tế'),
        law(
          'Thông tư 01/2025/TT-BYT (đã sửa đổi)',
          'Thủ tục khám, chữa bệnh BHYT, chuyển cơ sở',
        ),
        law(
          'QĐ 130/QĐ-BYT (sửa đổi, bổ sung)',
          'Chuẩn dữ liệu XML phục vụ giám định',
        ),
        law(
          'TT 22/2024/TT-BYT',
          'Thanh toán trực tiếp chi phí thuốc, thiết bị y tế',
        ),
      ],
      ctaTitle: 'Đặt lịch khám bằng bảo hiểm y tế',
    },
  },
];

const json = (v: unknown) => JSON.stringify(v);

export class SeedPolicyQualityGuides1783900000003 implements MigrationInterface {
  name = 'SeedPolicyQualityGuides1783900000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const c of CONTENTS) {
      await queryRunner.query(
        `INSERT INTO "his"."health_contents"
           ("kind","slug","title","summary","topic","tag","bullets","steps","meta","sort_order")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT ("slug") DO NOTHING`,
        [
          c.kind,
          c.slug,
          c.title,
          c.summary,
          c.topic ?? null,
          c.tag,
          json(c.bullets ?? []),
          json(c.steps ?? []),
          json(c.meta),
          c.sortOrder,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "his"."health_contents" WHERE "slug" = ANY($1)`,
      [CONTENTS.map((c) => c.slug)],
    );
  }
}
