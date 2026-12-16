import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Nội dung khởi tạo cho website theo thiết kế "D-CARE – Website & Mobile App" (trang 1–13, 16–18).
 * Chỉ nạp nội dung biên soạn sẵn (chữ trong thiết kế, bài thư viện đã duyệt); KHÔNG nạp số liệu chưa có:
 * giá gói, số lượt tư vấn, tên lãnh đạo, số giấy phép để trống cho quản trị viên nhập ở D-CARE Pro.
 * Dùng ON CONFLICT DO NOTHING để không ghi đè nội dung đã được chỉnh sửa.
 */

const CHECK = '✓';

const PACKAGES = [
  {
    code: 'personal',
    name: 'Cá nhân',
    subtitle: 'Người trưởng thành, 1 hồ sơ',
    tag: 'Linh hoạt',
    badge: null,
    baseMembers: 1,
    maxMembers: 1,
    perks: [
      'Khám ban đầu không giới hạn lượt',
      'Hồ sơ sức khỏe điện tử trọn đời',
      'Tư vấn từ xa với bác sĩ của bạn',
    ],
    isFeatured: false,
    sortOrder: 1,
  },
  {
    code: 'family',
    name: 'Gia đình đa thế hệ',
    subtitle: 'Ông bà, bố mẹ, con nhỏ – tối đa 4 người',
    tag: null,
    badge: 'Phổ biến nhất',
    baseMembers: 1,
    maxMembers: 4,
    perks: [
      '1 bác sĩ + 1 điều dưỡng cho cả hộ',
      'Theo dõi chỉ số tại nhà, cảnh báo sớm',
      'Ưu tiên chuyển tuyến chuyên khoa',
    ],
    isFeatured: true,
    sortOrder: 2,
  },
  {
    code: 'elderly',
    name: 'Người cao tuổi',
    subtitle: 'Theo dõi bệnh mạn tính chủ động',
    tag: 'Chăm sóc tại nhà',
    badge: null,
    baseMembers: 1,
    maxMembers: 1,
    perks: [
      'Khám tại nhà định kỳ',
      'Quản lý bệnh mạn tính chủ động',
      'Nhắc thuốc & tái khám tự động',
    ],
    isFeatured: false,
    sortOrder: 3,
  },
];

/** [nhãn, cá nhân, gia đình, cao tuổi] – '' = không có (hiện "—"). */
const BENEFITS: Array<[string, string, string, string]> = [
  ['Số hồ sơ thành viên', '1', 'Tối đa 4', '1'],
  ['Bác sĩ gia đình phụ trách cố định', CHECK, CHECK, CHECK],
  ['Điều dưỡng điều phối', '', CHECK, CHECK],
  ['Tư vấn từ xa (chat / gọi / video)', CHECK, CHECK, CHECK],
  ['Khám / lấy mẫu xét nghiệm tại nhà', '', CHECK, CHECK],
  ['Theo dõi chỉ số & cảnh báo ngưỡng', CHECK, CHECK, 'Ưu tiên'],
  ['Sổ tiêm chủng & nhắc mũi tiếp theo', CHECK, 'Cả nhà', CHECK],
  ['Kế hoạch tầm soát cá nhân hóa', CHECK, CHECK, CHECK],
  ['Chuyển tuyến & theo dõi hồi chuyển', CHECK, CHECK, CHECK],
  ['Phục hồi chức năng tại nhà', '', 'Ưu đãi', CHECK],
];

type Block = string | { list: string[] };
interface Content {
  kind: string;
  slug: string;
  title: string;
  summary?: string;
  topic?: string;
  filterTopic?: string;
  tag?: string;
  months?: string;
  monthNumbers?: number[];
  bullets?: string[];
  body?: Block[];
  readingMinutes?: number;
  isFeatured?: boolean;
  showOnHome?: boolean;
  sortOrder: number;
}

const CONTENTS: Content[] = [
  // ── Bài viết tham khảo
  {
    kind: 'ARTICLE',
    slug: 'tang-huyet-ap-do-tai-nha',
    topic: 'Bệnh mạn tính',
    readingMinutes: 6,
    isFeatured: true,
    showOnHome: true,
    sortOrder: 1,
    title:
      'Tăng huyết áp: vì sao cần đo tại nhà và theo dõi cùng bác sĩ gia đình?',
    summary:
      'Huyết áp đo tại phòng khám chỉ là một thời điểm. Đo tại nhà đều đặn, ghi lại và chia sẻ với bác sĩ gia đình giúp phát hiện sớm tăng huyết áp ẩn giấu và điều chỉnh thuốc kịp thời.',
    body: [
      'Huyết áp thay đổi theo giờ trong ngày, theo cảm xúc và cả lúc ngồi trước bác sĩ. Một lần đo ở phòng khám có thể cao hơn hoặc thấp hơn huyết áp thật của bạn.',
      'Đo tại nhà đều đặn giúp bác sĩ thấy được xu hướng: thuốc có đủ liều không, chế độ ăn giảm muối có hiệu quả không, có cần điều chỉnh sớm không.',
      {
        list: [
          'Đo vào cùng giờ mỗi sáng và tối trong 7 ngày trước buổi tái khám.',
          'Mỗi lần đo 2 lần, cách nhau 1 phút, ghi cả hai kết quả.',
          'Huyết áp đo tại nhà từ 135/85 mmHg trở lên được xem là cao, nên báo bác sĩ.',
        ],
      },
      'Nếu huyết áp từ 180/110 mmHg trở lên kèm đau ngực, khó thở, yếu liệt hay nói khó, hãy gọi cấp cứu 115 ngay.',
    ],
  },
  {
    kind: 'ARTICLE',
    slug: 'bua-an-giam-muoi',
    topic: 'Dinh dưỡng',
    readingMinutes: 5,
    sortOrder: 2,
    title: 'Bữa ăn giảm muối cho cả nhà mà vẫn ngon miệng',
    body: [
      'Tổ chức Y tế Thế giới khuyến nghị người lớn ăn dưới 5 g muối mỗi ngày (khoảng một thìa cà phê), tính cả muối trong nước mắm, bột canh và thực phẩm chế biến sẵn.',
      {
        list: [
          'Nêm sau cùng và nếm trước khi thêm.',
          'Dùng chanh, tỏi, gừng, rau thơm để tăng vị thay cho muối.',
          'Pha loãng nước chấm, hạn chế chấm thêm khi đã nêm.',
          'Hạn chế dưa muối, xúc xích, mì gói, đồ hộp.',
        ],
      },
      'Vị giác quen dần với ít muối sau khoảng 2–3 tuần. Giảm từ từ để cả nhà dễ thích nghi.',
    ],
  },
  {
    kind: 'ARTICLE',
    slug: 'lich-tiem-chung-tre-duoi-6-tuoi',
    topic: 'Nhi khoa',
    readingMinutes: 4,
    sortOrder: 3,
    title: 'Lịch tiêm chủng cho trẻ dưới 6 tuổi cần nhớ',
    body: [
      'Chương trình Tiêm chủng mở rộng của Bộ Y tế cung cấp miễn phí các vắc xin cơ bản cho trẻ. Tiêm đúng lịch giúp trẻ có miễn dịch trước độ tuổi dễ mắc bệnh.',
      {
        list: [
          'Sơ sinh: Lao (BCG), Viêm gan B mũi sơ sinh trong 24 giờ đầu.',
          '2, 3, 4 tháng: vắc xin 5 trong 1 và bại liệt uống.',
          '9 tháng: Sởi mũi 1.',
          '12 tháng trở đi: Viêm não Nhật Bản 2 mũi cách 1–2 tuần, mũi 3 sau 1 năm.',
          '18 tháng: Sởi – Rubella và nhắc Bạch hầu – Ho gà – Uốn ván.',
        ],
      },
      'Lịch có thể khác nếu trẻ tiêm dịch vụ. Mang sổ tiêm chủng khi đi khám để bác sĩ tư vấn mũi tiếp theo.',
    ],
  },
  {
    kind: 'ARTICLE',
    slug: 'phong-nga-nguoi-cao-tuoi',
    topic: 'Người cao tuổi',
    readingMinutes: 5,
    sortOrder: 4,
    title: 'Phòng ngã cho người cao tuổi trong nhà',
    body: [
      'Ngã là nguyên nhân hàng đầu gây gãy xương hông ở người cao tuổi. Phần lớn các cú ngã xảy ra ngay trong nhà và có thể phòng tránh.',
      {
        list: [
          'Đủ ánh sáng ở hành lang, cầu thang, nhà vệ sinh; có đèn ngủ ban đêm.',
          'Lắp tay vịn trong nhà tắm, dùng thảm chống trơn.',
          'Dọn dây điện, thảm mép quăn trên lối đi.',
          'Đi dép vừa chân, đế chống trơn.',
          'Rà soát thuốc gây chóng mặt cùng bác sĩ gia đình.',
        ],
      },
      'Tập thăng bằng và sức cơ chân đều đặn giảm rõ nguy cơ ngã. Hỏi bác sĩ về bài tập phù hợp.',
    ],
  },
  {
    kind: 'ARTICLE',
    slug: 'tien-dai-thao-duong',
    topic: 'Chuyển hóa',
    filterTopic: 'Bệnh mạn tính',
    readingMinutes: 7,
    sortOrder: 5,
    title: 'Tiền đái tháo đường: dấu hiệu và cách đảo ngược',
    body: [
      'Tiền đái tháo đường là khi đường huyết cao hơn bình thường nhưng chưa tới ngưỡng đái tháo đường: đường huyết lúc đói 5,6–6,9 mmol/L hoặc HbA1c 5,7–6,4%.',
      'Phần lớn người mắc không có triệu chứng. Nên xét nghiệm nếu bạn thừa cân, ít vận động, có người thân mắc đái tháo đường hoặc từng bị đái tháo đường thai kỳ.',
      {
        list: [
          'Giảm 5–7% cân nặng nếu đang thừa cân.',
          'Vận động ít nhất 150 phút mỗi tuần, ví dụ đi bộ nhanh 30 phút, 5 ngày/tuần.',
          'Giảm cơm trắng, đồ ngọt, nước ngọt; tăng rau và đạm nạc.',
          'Kiểm tra đường huyết hoặc HbA1c mỗi năm.',
        ],
      },
      'Thay đổi lối sống sớm có thể đưa đường huyết về bình thường và giảm khoảng một nửa nguy cơ tiến triển thành đái tháo đường.',
    ],
  },
  // ── Cẩm nang theo mùa (tag = tên mùa; title = tên bài cẩm nang)
  {
    kind: 'SEASON',
    slug: 'mua-dong-phong-benh-ho-hap',
    tag: 'Mùa đông',
    months: 'Tháng 12 – 2',
    monthNumbers: [12, 1, 2],
    bullets: [
      'Viêm phổi, cúm ở trẻ nhỏ và người cao tuổi',
      'Đột quỵ, tăng huyết áp khi trời lạnh',
      'Giữ ấm, tiêm phòng cúm hằng năm',
    ],
    title: 'Phòng bệnh hô hấp cho trẻ khi giao mùa',
    readingMinutes: 4,
    showOnHome: true,
    sortOrder: 1,
    body: [
      'Thời tiết giao mùa làm tăng các bệnh viêm đường hô hấp, cúm và viêm phổi ở trẻ.',
      {
        list: [
          'Rửa tay bằng xà phòng trước khi ăn và sau khi ra ngoài.',
          'Giữ ấm cổ, ngực, bàn chân khi trời lạnh.',
          'Tiêm cúm hằng năm cho trẻ từ 6 tháng tuổi.',
          'Cho trẻ nghỉ học khi sốt, ho nhiều để tránh lây.',
        ],
      },
      'Đưa trẻ đi khám ngay khi thở nhanh, rút lõm lồng ngực, bỏ bú, li bì hoặc sốt cao không hạ.',
    ],
  },
  {
    kind: 'SEASON',
    slug: 'mua-xuan',
    tag: 'Mùa xuân',
    months: 'Tháng 2 – 4',
    monthNumbers: [3, 4],
    bullets: [
      'Cúm, sởi, thủy đậu',
      'Dị ứng phấn hoa, hen',
      'Vệ sinh tay, tiêm chủng đúng lịch',
    ],
    title: 'Cẩm nang mùa xuân',
    sortOrder: 2,
  },
  {
    kind: 'SEASON',
    slug: 'mua-he',
    tag: 'Mùa hè',
    months: 'Tháng 5 – 8',
    monthNumbers: [5, 6, 7, 8],
    bullets: [
      'Sốt xuất huyết, tay chân miệng',
      'Say nắng, mất nước',
      'Diệt lăng quăng, bù nước điện giải',
    ],
    title: 'Cẩm nang mùa hè',
    sortOrder: 3,
  },
  {
    kind: 'SEASON',
    slug: 'mua-thu',
    tag: 'Mùa thu',
    months: 'Tháng 9 – 11',
    monthNumbers: [9, 10, 11],
    bullets: [
      'Viêm đường hô hấp giao mùa',
      'Viêm mũi dị ứng',
      'Tăng sức đề kháng, ngủ đủ giấc',
    ],
    title: 'Cẩm nang mùa thu',
    sortOrder: 4,
  },
  // ── Infographic (bullets = 3 bước tóm tắt, body = hướng dẫn đầy đủ)
  {
    kind: 'INFOGRAPHIC',
    slug: 'do-huyet-ap-tai-nha',
    tag: 'Tim mạch',
    title: 'Đo huyết áp tại nhà đúng cách',
    showOnHome: true,
    sortOrder: 1,
    bullets: [
      'Ngồi nghỉ 5 phút, không cà phê, thuốc lá 30 phút trước',
      'Băng quấn ngang tim, tay đặt trên bàn',
      'Đo 2 lần cách 1 phút, ghi lại vào app',
    ],
    body: [
      {
        list: [
          'Không uống cà phê, hút thuốc, vận động mạnh 30 phút trước khi đo.',
          'Ngồi tựa lưng, nghỉ 5 phút, hai chân chạm sàn, không bắt chéo.',
          'Quấn băng đo ngang mức tim, sát da, trên khuỷu tay 2–3 cm.',
          'Không nói chuyện khi đo; đo 2 lần cách nhau 1 phút.',
          'Ghi lại kết quả và giờ đo, mang theo khi tái khám.',
        ],
      },
    ],
  },
  {
    kind: 'INFOGRAPHIC',
    slug: 'do-duong-huyet-mao-mach',
    tag: 'Chuyển hóa',
    title: 'Đo đường huyết mao mạch',
    sortOrder: 2,
    bullets: [
      'Rửa tay, lau khô đầu ngón',
      'Chích cạnh đầu ngón, bỏ giọt đầu',
      'Ghi chỉ số kèm thời điểm (đói / sau ăn)',
    ],
    body: [
      {
        list: [
          'Rửa tay bằng xà phòng, nước ấm; lau thật khô đầu ngón.',
          'Lắp que thử vào máy, kiểm tra hạn dùng của que.',
          'Chích cạnh đầu ngón tay, lau bỏ giọt máu đầu tiên.',
          'Nhỏ giọt thứ hai vào que, đọc kết quả.',
          'Ghi chỉ số kèm thời điểm: lúc đói, trước ăn hoặc 2 giờ sau ăn.',
        ],
      },
    ],
  },
  {
    kind: 'INFOGRAPHIC',
    slug: 'ha-sot-an-toan-cho-tre',
    tag: 'Nhi khoa',
    title: 'Hạ sốt an toàn cho trẻ',
    sortOrder: 3,
    bullets: [
      'Đo nhiệt độ, theo dõi dấu hiệu nguy hiểm',
      'Lau mát, mặc thoáng, bù đủ nước',
      'Dùng thuốc hạ sốt theo cân nặng và hướng dẫn bác sĩ',
    ],
    body: [
      {
        list: [
          'Đo nhiệt độ ở nách hoặc tai; sốt khi từ 38 °C trở lên.',
          'Cho trẻ mặc thoáng, lau mát bằng nước ấm, không dùng nước đá hay cồn.',
          'Cho trẻ uống nhiều nước, bú mẹ thường xuyên hơn.',
          'Paracetamol 10–15 mg/kg mỗi lần, cách nhau ít nhất 4–6 giờ.',
          'Đi khám ngay nếu trẻ dưới 3 tháng, co giật, li bì, khó thở, phát ban hoặc sốt quá 2 ngày.',
        ],
      },
    ],
  },
  {
    kind: 'INFOGRAPHIC',
    slug: 'nhan-biet-dot-quy-be-fast',
    tag: 'Cấp cứu',
    title: 'Nhận biết đột quỵ: B.E F.A.S.T',
    sortOrder: 4,
    bullets: [
      'Mất thăng bằng, mờ mắt đột ngột',
      'Méo mặt, yếu tay, nói khó',
      'Gọi cấp cứu 115 ngay – ghi nhớ giờ khởi phát',
    ],
    body: [
      {
        list: [
          'B (Balance): mất thăng bằng, chóng mặt đột ngột.',
          'E (Eyes): mờ mắt, mất thị lực một hoặc hai bên.',
          'F (Face): méo miệng, lệch mặt khi cười.',
          'A (Arm): yếu, tê một bên tay hoặc chân.',
          'S (Speech): nói khó, nói ngọng, không hiểu lời nói.',
          'T (Time): gọi 115 ngay, ghi nhớ giờ bắt đầu có triệu chứng.',
        ],
      },
    ],
  },
  {
    kind: 'INFOGRAPHIC',
    slug: 'cham-soc-vet-thuong-nho',
    tag: 'Sơ cứu',
    title: 'Chăm sóc vết thương nhỏ tại nhà',
    sortOrder: 5,
    bullets: [
      'Rửa sạch bằng nước muối sinh lý',
      'Sát khuẩn, băng gạc sạch',
      'Đi khám nếu sưng, nóng, chảy mủ',
    ],
    body: [
      {
        list: [
          'Rửa tay sạch trước khi chạm vào vết thương.',
          'Rửa vết thương bằng nước muối sinh lý hoặc nước sạch.',
          'Sát khuẩn quanh vết thương, đắp gạc vô khuẩn.',
          'Thay băng mỗi ngày hoặc khi băng ướt, bẩn.',
          'Đi khám nếu vết thương sâu, sưng nóng đỏ, chảy mủ hoặc chưa tiêm phòng uốn ván.',
        ],
      },
    ],
  },
  {
    kind: 'INFOGRAPHIC',
    slug: 'phong-nga-cao-tuoi-3-buoc',
    tag: 'Lão khoa',
    title: 'Phòng ngã cho người cao tuổi',
    sortOrder: 6,
    bullets: [
      'Đủ ánh sáng, bỏ vật cản lối đi',
      'Lắp tay vịn nhà tắm, thảm chống trơn',
      'Rà soát thuốc gây chóng mặt với BSGĐ',
    ],
    body: [
      {
        list: [
          'Đủ ánh sáng ở hành lang, cầu thang, nhà vệ sinh; có đèn ngủ ban đêm.',
          'Dọn dây điện, thảm mép quăn trên lối đi.',
          'Lắp tay vịn trong nhà tắm, dùng thảm chống trơn.',
          'Đi dép vừa chân, đế chống trơn.',
          'Rà soát thuốc gây chóng mặt, buồn ngủ cùng bác sĩ gia đình.',
        ],
      },
    ],
  },
  // ── Câu hỏi thường gặp (title = câu hỏi, summary = trả lời)
  {
    kind: 'FAQ',
    slug: 'faq-bac-si-gia-dinh-khac-gi',
    title: 'Bác sĩ gia đình khác gì khám dịch vụ thông thường?',
    summary:
      'Bác sĩ gia đình theo dõi cả nhà lâu dài, nắm bệnh sử từng thành viên, điều phối chuyển tuyến khi cần và nhận kết quả hồi chuyển để tiếp tục chăm sóc.',
    sortOrder: 1,
  },
  {
    kind: 'FAQ',
    slug: 'faq-can-tai-khoan-de-dat-lich',
    title: 'Tôi có cần tài khoản để đặt lịch không?',
    summary:
      'Không. Bạn chỉ cần họ tên và số điện thoại. Hồ sơ được tạo tự động theo số điện thoại; khi đăng nhập ứng dụng D-CARE bằng số này, lịch hẹn và hồ sơ hiện ngay trong tài khoản của bạn.',
    sortOrder: 2,
  },
  {
    kind: 'FAQ',
    slug: 'faq-phieu-chuyen-tuyen',
    title: 'Phiếu chuyển tuyến điện tử dùng thế nào?',
    summary:
      'Khi cần khám chuyên khoa, bác sĩ gia đình lập phiếu chuyển tuyến tóm tắt bệnh sử và xét nghiệm đã làm. Bạn đưa mã phiếu cho cơ sở tiếp nhận để không phải khám lại từ đầu; kết quả được gửi về bác sĩ gia đình để theo dõi tiếp.',
    sortOrder: 3,
  },
  {
    kind: 'FAQ',
    slug: 'faq-bao-ve-du-lieu',
    title: 'Dữ liệu sức khỏe của tôi được bảo vệ ra sao?',
    summary:
      'Dữ liệu cá nhân được xử lý theo Nghị định 13/2023/NĐ-CP. Bạn chỉ xem được hồ sơ của mình và người thân trong tài khoản; nhân viên y tế chỉ truy cập theo vai trò và chi nhánh được phân quyền, mọi thao tác đều được ghi nhật ký.',
    sortOrder: 4,
  },
  {
    kind: 'FAQ',
    slug: 'faq-thanh-toan-goi',
    title: 'Thanh toán gói thành viên bằng cách nào?',
    summary:
      'Sau khi bạn đăng ký gói trên website, điều dưỡng điều phối gọi lại xác nhận thành viên, bác sĩ phụ trách và hướng dẫn thanh toán. Gói được kích hoạt ngay khi thanh toán xong.',
    sortOrder: 5,
  },
  // ── Nhóm dịch vụ (trang Gói dịch vụ · Dịch vụ toàn diện)
  {
    kind: 'SERVICE_LINE',
    slug: 'dich-vu-nhi-khoa',
    tag: 'Nhi khoa',
    title: 'Khám trẻ em & theo dõi tăng trưởng',
    summary: 'Sốt, ho, tiêu chảy; dinh dưỡng và phát triển theo tuổi.',
    bullets: ['Phòng khám', 'Từ xa'],
    sortOrder: 1,
  },
  {
    kind: 'SERVICE_LINE',
    slug: 'dich-vu-man-tinh',
    tag: 'Trưởng thành · Mạn tính',
    title: 'Tăng huyết áp, đái tháo đường, mỡ máu',
    summary: 'Theo dõi chỉ số tại nhà, ngưỡng an toàn cá nhân hóa.',
    bullets: ['Phòng khám', 'Tại nhà', 'Từ xa'],
    sortOrder: 2,
  },
  {
    kind: 'SERVICE_LINE',
    slug: 'dich-vu-phuc-hoi',
    tag: 'Lão khoa · Phục hồi',
    title: 'Phục hồi chức năng & chăm sóc tại nhà',
    summary: 'Sau đột quỵ, chấn thương; theo dõi sau ra viện.',
    bullets: ['Tại nhà', 'Phòng khám'],
    sortOrder: 3,
  },
];

const SETTINGS: Record<string, unknown> = {
  contact: {
    hotline: '1900 89 89 89',
    email: 'info@bsgiadinh.vn',
    hours: '07:00 – 21:00 mỗi ngày',
    emergency: '115',
  },
  about: {
    mission: 'Vì một sức khỏe tốt hơn cho mọi người',
    missionText:
      'D-CARE là hệ thống phòng khám bác sĩ gia đình ứng dụng công nghệ – mỗi gia đình có một bác sĩ đồng hành, kết nối với mạng lưới y tế trên một nền tảng số thống nhất.',
    vision:
      'Trở thành hệ thống Bác sĩ gia đình ứng dụng công nghệ hàng đầu tại Việt Nam.',
    visionText:
      'Xây dựng mạng lưới chăm sóc sức khỏe cộng đồng rộng khắp, kết nối con người, cơ sở y tế và tri thức y khoa trên một nền tảng số thống nhất.',
    slogan: 'An tâm từng nhịp sống',
  },
  history: [
    {
      year: null,
      title: 'Thành lập D-CARE',
      text: 'Phòng khám bác sĩ gia đình đầu tiên đi vào hoạt động.',
      stage: null,
    },
    {
      year: null,
      title: 'Hồ sơ sức khỏe gia đình số',
      text: 'Ra mắt ứng dụng D-CARE: hồ sơ đa thành viên, nhắc lịch, khám từ xa.',
      stage: null,
    },
    {
      year: null,
      title: 'Mạng lưới chuyển tuyến',
      text: 'Liên kết bệnh viện tuyến trên, phiếu chuyển tuyến điện tử và hồi chuyển khép kín.',
      stage: 'Hiện tại',
    },
    {
      year: null,
      title: 'Mở rộng hệ thống toàn quốc',
      text: 'Nhân rộng mô hình, thêm chi nhánh mới trong vòng 30 phút cấu hình.',
      stage: 'Định hướng',
    },
  ],
  leaders: [],
  legal: {
    companyName: null,
    licenseNo: null,
    dataProtection: 'Nghị định 13/2023/NĐ-CP',
    interoperability: 'HL7 FHIR R4 · ICD-10',
  },
};

const json = (v: unknown) => JSON.stringify(v);

export class SeedWebsiteContent1783900000001 implements MigrationInterface {
  name = 'SeedWebsiteContent1783900000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const p of PACKAGES) {
      await queryRunner.query(
        `INSERT INTO "his"."membership_packages"
           ("code","name","subtitle","tag","badge","base_members","max_members","perks","is_featured","sort_order")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT ("code") DO NOTHING`,
        [
          p.code,
          p.name,
          p.subtitle,
          p.tag,
          p.badge,
          p.baseMembers,
          p.maxMembers,
          json(p.perks),
          p.isFeatured,
          p.sortOrder,
        ],
      );
    }

    const benefitCount = (await queryRunner.query(
      `SELECT COUNT(*) AS n FROM "his"."membership_benefits"`,
    )) as Array<{ n: string }>;
    if (Number(benefitCount[0]?.n ?? 0) === 0) {
      const rows = (await queryRunner.query(
        `SELECT id, code FROM "his"."membership_packages" WHERE code = ANY($1)`,
        [PACKAGES.map((p) => p.code)],
      )) as Array<{ id: string; code: string }>;
      const idOf = Object.fromEntries(rows.map((r) => [r.code, r.id]));
      for (const [
        i,
        [label, personal, family, elderly],
      ] of BENEFITS.entries()) {
        const values: Record<string, string> = {};
        if (personal) values[idOf.personal] = personal;
        if (family) values[idOf.family] = family;
        if (elderly) values[idOf.elderly] = elderly;
        await queryRunner.query(
          `INSERT INTO "his"."membership_benefits" ("label","values","sort_order") VALUES ($1,$2,$3)`,
          [label, json(values), i + 1],
        );
      }
    }

    for (const c of CONTENTS) {
      await queryRunner.query(
        `INSERT INTO "his"."health_contents"
           ("kind","slug","title","summary","topic","filter_topic","tag","months","month_numbers","bullets","body",
            "reading_minutes","is_featured","show_on_home","sort_order")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT ("slug") DO NOTHING`,
        [
          c.kind,
          c.slug,
          c.title,
          c.summary ?? null,
          c.topic ?? null,
          c.filterTopic ?? null,
          c.tag ?? null,
          c.months ?? null,
          json(c.monthNumbers ?? []),
          json(c.bullets ?? []),
          json(c.body ?? []),
          c.readingMinutes ?? null,
          c.isFeatured ?? false,
          c.showOnHome ?? false,
          c.sortOrder,
        ],
      );
    }

    for (const [key, value] of Object.entries(SETTINGS)) {
      await queryRunner.query(
        `INSERT INTO "his"."site_settings" ("key","value") VALUES ($1,$2) ON CONFLICT ("key") DO NOTHING`,
        [key, json(value)],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "his"."health_contents" WHERE "slug" = ANY($1)`,
      [CONTENTS.map((c) => c.slug)],
    );
    await queryRunner.query(`DELETE FROM "his"."membership_benefits"`);
    await queryRunner.query(
      `DELETE FROM "his"."membership_packages" WHERE "code" = ANY($1) AND NOT EXISTS (
      SELECT 1 FROM "his"."membership_registrations" r WHERE r.package_id = "his"."membership_packages".id)`,
      [PACKAGES.map((p) => p.code)],
    );
    await queryRunner.query(
      `DELETE FROM "his"."site_settings" WHERE "key" = ANY($1)`,
      [Object.keys(SETTINGS)],
    );
  }
}
