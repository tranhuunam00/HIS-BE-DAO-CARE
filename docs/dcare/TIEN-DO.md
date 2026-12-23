# Tiến độ D-CARE: các mục chưa làm và nhật ký

Đối chiếu danh sách tính năng trong [YEU-CAU.md](./YEU-CAU.md) (lập ngày 15/12/2026) với code thực tế của 3 repo: `HIS-BE-DAO-CARE`, `HIS_FE`, `app-dao-care`. Kiểm tra ngày **18/12/2026**, cập nhật **23/12/2026**.

Trạng thái: ✅ đã làm · 🟡 làm một phần · ⬜ chưa làm · ❓ chờ quyết định

> Bảng trạng thái trong YEU-CAU.md đã cũ: nhiều mục ghi ⬜ ở đó nay đã làm (hộ gia đình, chỉ số tại nhà, cảnh báo đỏ, chuyển tuyến, khám từ xa). Bảng dưới đây là trạng thái mới nhất.

---

## 1. Tóm tắt: những gì còn phải làm

| # | Mục | Trạng thái | Còn thiếu |
|---|---|---|---|
| 1.5 | Hẹn tái khám | ✅ | Hoàn tất bệnh án có `follow_up_date` thì tự tạo lịch hẹn tái khám (23/12/2026). |
| 1.7 | Kết quả CLS dạng file/ảnh | ✅ | Đính kèm file/ảnh vào kết quả CLS (23/12/2026). File vẫn ở bucket MinIO public: tạm giữ như hiện tại. |
| 1.8 | Thu trước / thu sau | ❓ | Chưa có cấu hình `PAYMENT_TIMING` theo chi nhánh. Đang chờ quyết định. |
| 1.9 | Hình thức khám trên lịch hẹn | ✅ | Cột `visit_mode` trên `appointments`, portal lọc theo hình thức (23/12/2026). |
| 1.10 | SMS/Zalo, OTP đặt lịch | ❓ | Không có tích hợp SMS hay Zalo. Có đặt lịch khách (`is_guest`) nhưng không có OTP. | **Quyết định 23/12/2026: chưa làm.** |
| 2.2 | Định mức hộ/bác sĩ | ✅ | Dùng "Sức chứa hộ" và "Nhận gia đình mới" trên hồ sơ công khai bác sĩ; gán hộ cho bác sĩ đã đủ thì báo lỗi (23/12/2026). |
| 2.6 | Theo dõi sau khám | ✅ | Job 5 phút: tạo việc gọi hỏi thăm 48h (trang Gọi hỏi thăm), gửi khảo sát hài lòng sau khám, nhắc uống thuốc theo giờ qua thông báo đẩy (23/12/2026). |
| 2.7 | Gói thành viên | 🟡 | Có danh mục gói, đăng ký gói từ app/website, trang duyệt đăng ký. **Chưa có gói đang hiệu lực gắn vào bệnh nhân/hộ** và **thu ngân chưa miễn phí dịch vụ trong gói.** | **Quyết định 23/12/2026: chưa làm phần thu ngân.** |
| 3.1 | Khám & dịch vụ tại nhà | ✅ | Bản đầu (23/12/2026): bệnh nhân gửi yêu cầu trên app, sàng lọc dấu hiệu cấp cứu (→ gọi 115), phân công nhân viên, trạng thái chuyến đi, checklist theo SOP, kế hoạch chăm sóc nhiều buổi. |
| 3.2 | Khám từ xa | ✅ | Thêm danh mục bệnh được khám từ xa (17 mục, admin sửa được) và bước đồng ý trước khi gọi, hiệu lực 24h (23/12/2026). |
| 4 | Liên thông & pháp lý | ⬜ | Chưa làm: đơn thuốc quốc gia, ký số bệnh án, hóa đơn điện tử, XML BHYT (QĐ 130), VNPay/MoMo, LIS/PACS (HL7/DICOM/FHIR), VNeID, CMS tự sàng lọc, báo cáo sự cố y khoa, chỉ tiêu chất lượng. Đã chốt tự xây HIS (23/12/2026), lộ trình trong [KE-HOACH-BEN-THU-3.md](./KE-HOACH-BEN-THU-3.md). |

### Quyết định đang chờ lãnh đạo
1. ~~Tự xây Gói A (HIS lõi) hay thuê HIS ngoài~~ → **Đã chốt 23/12/2026: tự xây HIS.** Lộ trình mục 4: [KE-HOACH-BEN-THU-3.md](./KE-HOACH-BEN-THU-3.md).
2. Thu tiền **trước** hay **sau** khám (1.8).
3. Có bắt buộc hoàn tất bệnh án trước khi kết thúc lượt khám không.

---

## 2. Đối chiếu chi tiết

### Ưu tiên 1 – Vận hành khám tại phòng khám

| # | Tính năng | Trạng thái | Bằng chứng trong code |
|---|---|---|---|
| 1.1 | Bệnh án SOAP, ICD-10 | ✅ | `src/modules/clinical`, `PUT /visits/:visitId/medical-record` |
| 1.2 | Tiền sử, dị ứng | ✅ | `/patients/:patientId/clinical-profile`, `/allergies` |
| 1.3 | Đơn thuốc, chặn thuốc dị ứng | ✅ | `PUT /visits/:visitId/prescription` |
| 1.4 | Hoàn tất (khóa) bệnh án | ✅ | `POST /visits/:visitId/medical-record/finalize` |
| 1.5 | Hẹn tái khám | 🟡 | `follow_up_date` có; dùng trong `care.policies.ts` để báo quá hạn; không tạo lịch hẹn |
| 1.6 | SpO₂ | ✅ | `patient_visits.spo2` |
| 1.7 | Kết quả CLS file/ảnh | 🟡 | chỉ `result_notes` (billing) |
| 1.8 | Thu trước / thu sau | ❓ | không có `PAYMENT_TIMING` |
| 1.9 | Hình thức khám | 🟡 | app `Booking.jsx` ghép vào `notes`; bảng `appointments` không có cột này |
| 1.10 | SMS/Zalo/OTP | ⬜ | không có |
| 1.11 | Màn hình bác sĩ | ✅ | Drawer "Bệnh án & đơn thuốc" trên portal |

### Ưu tiên 2 – Bác sĩ gia đình

| # | Tính năng | Trạng thái | Bằng chứng trong code |
|---|---|---|---|
| 2.1 | Hộ gia đình, thành viên, quyền | ✅ | bảng `households`, `household_members` (`relation`, `access`); app `Household.jsx` |
| 2.2 | Gán BSGĐ + điều dưỡng | 🟡 | `primary_doctor_id`, `primary_nurse_id`; không có định mức |
| 2.3 | API chỉ số tại nhà | ✅ | `GET/POST /care/patients/:patientId/vitals`; app gửi lên server |
| 2.4 | Ngưỡng cá nhân, cảnh báo đỏ, SLA 15 phút | ✅ | `bp_threshold_*`, `glucose_threshold`; `care_alerts.sla_due_at`; `RED_ALERT_SLA_MINUTES = 15` |
| 2.5 | Bảng điều khiển Xanh/Vàng/Đỏ | ✅ | `GET /care/panel`, trang `CarePanelPage` |
| 2.6 | Theo dõi sau khám | 🟡 | `medication_intakes`; không có nhắc theo giờ, gọi 48h, khảo sát |
| 2.7 | Gói thành viên | 🟡 | `website/packages`, `membership_registrations`; không miễn phí trong thu ngân |

### Ưu tiên 3 – Hình thức khám mới

| # | Tính năng | Trạng thái | Bằng chứng trong code |
|---|---|---|---|
| 3.1 | Khám & dịch vụ tại nhà | ⬜ | không có bảng hay API |
| 3.2 | Khám từ xa (video) | 🟡 | `realtime` module: phiên gọi, WebRTC + TURN, chat + tệp, lịch sử, đánh giá; thiếu danh mục bệnh, consent |
| 3.3 | Chuyển tuyến khép kín | ✅ | bảng `referrals` (token, OTP, hạn 72h `REFERRAL_LINK_TTL_HOURS`, hồi chuyển `counter_*`, rà soát, nhắc); cổng đối tác `PartnerReferralPage` có QR |

### Ưu tiên 4 – Liên thông & pháp lý

| Tính năng | Trạng thái |
|---|---|
| Tiêm chủng, kết quả tầm soát | ✅ `vaccinations`, `screening_results` (app Prevention/Screening) |
| Tự sàng lọc | 🟡 app có công cụ sàng lọc lưu `screening_results`; chưa có CMS quản lý bộ câu hỏi |
| Đơn thuốc quốc gia, ký số, hóa đơn điện tử, XML BHYT, VNPay/MoMo, LIS/PACS, VNeID, báo cáo sự cố, chỉ tiêu chất lượng | ⬜ |

### Đã làm ngoài danh sách YEU-CAU
Nhà thuốc (kho, nhập, cấp phát FEFO), Khám doanh nghiệp (`corporate`), Hub quản trị (KPI, lương, chiến dịch CRM), quản trị nội dung website, hồ sơ nhân viên có duyệt thay đổi, xác thực 2 lớp, đăng nhập Google.

### Chưa đối chiếu được
Bản thiết kế `D-CARE – Website & Mobile App.html` (38 màn) là trang đóng gói, chỉ hiện khi chạy JavaScript, nên chưa trích được danh sách màn để đối chiếu từng màn. Bảng trên dựa trên YEU-CAU.md, vốn đã tổng hợp từ bản thiết kế này.

---

## 3. Đề xuất thứ tự làm tiếp

Đã làm xong 1.5, 1.7, 1.9, 2.2, 2.6, 3.1, 3.2 (23/12/2026). Còn lại, theo quyết định ngày 23/12/2026:

- **1.10 SMS/Zalo/OTP**: chưa làm.
- **2.7 Miễn phí dịch vụ trong gói khi thu ngân**: chưa làm.
- **Ảnh/file trên MinIO**: tạm giữ bucket public.
- **DICOM (D-RADS/D-SONO)**: để sau.
- **Mục 4 Liên thông & pháp lý**: đã chốt tự xây HIS, làm theo [KE-HOACH-BEN-THU-3.md](./KE-HOACH-BEN-THU-3.md).

Các bước đưa lên production: [CHECKLIST-TRIEN-KHAI-PRODUCTION.md](./CHECKLIST-TRIEN-KHAI-PRODUCTION.md).

Kế hoạch các module kết nối bên thứ ba (thông báo đẩy, thanh toán, SMS/Zalo, hóa đơn điện tử, đơn thuốc quốc gia, BHYT, LIS/PACS…): [KE-HOACH-BEN-THU-3.md](./KE-HOACH-BEN-THU-3.md).

---

## 4. Nhật ký thay đổi

### 18/12/2026
- **Sửa gọi video không nghe, không thấy nhau** giữa portal bác sĩ và app bệnh nhân.
  - Nguyên nhân: điện thoại dùng 5G sau CGNAT, máy chủ chỉ có STUN nên ICE thất bại sau khoảng 15 giây.
  - Dựng **coturn** trên VPS (`docker-compose.prod.yml`, profile `turn`, cổng 3478 và 49160–49359/udp).
  - Backend cấp tài khoản TURN tạm thời (HMAC, hạn 12 giờ) qua `GET /realtime/ice-servers`.
  - Portal và app: lọc cấu hình ICE lỗi, xếp hàng ICE đến sớm, xử lý glare, chỉ báo "đã kết nối" khi nối thật, báo lỗi khi kết nối thất bại.
  - Đã gọi thử thành công qua relay TURN. Tiếng mất lúc đầu là do micro trên điện thoại đang tắt. Hình bị giật là do sóng 5G yếu (mất khoảng 60% gói tin tới VPS).
  - Commit: BE `e0aa78c`, FE `7f0348b`, app `1b9736f`.
- **Chat và gửi tệp ngay trong cuộc gọi, lưu lịch sử theo từng cuộc gọi** (bác sĩ và bệnh nhân).
  - Backend:
    - Tin nhắn có loại `FILE`, tối đa 5 đính kèm http(s).
    - Gửi `staffId` của bác sĩ trong sự kiện vào phòng gọi.
    - Đếm tin nhắn và tệp cho mỗi cuộc gọi; thêm `GET /realtime/telehealth/sessions/:id/transcript`.
    - Ghi nhận bác sĩ nhận cuộc gọi.
  - Portal: cột chat cạnh video, gửi ảnh và tệp tối đa 5MB, nút "Xem lịch sử" trong mục Phòng Video.
  - App: khung chat dưới video, số tin chưa đọc trên nút; mục Thông báo & lịch sử → Cuộc gọi xem lại được tin nhắn và tệp.
  - Không đổi cấu trúc DB: tin nhắn gắn vào cuộc gọi theo khoảng thời gian gọi.
  - Kiểm tra: backend 460/460 test đạt.
  - Commit: BE `38f258c`, FE `76aeb4a`, app `79c1816`. Deploy BE và FE thành công.
- **App v8 (versionCode 8, 1.7)**: đã build AAB ký release `app-dao-care/dcare-v8-1.7.aab`. Bản v7 (1.6) đã lên Play trước đó.
