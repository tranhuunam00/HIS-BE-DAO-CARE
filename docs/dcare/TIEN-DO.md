# Tiến độ D-CARE: các mục chưa làm và nhật ký

Đối chiếu danh sách tính năng trong [YEU-CAU.md](./YEU-CAU.md) (lập ngày 15/12/2026) với code thực tế của 3 repo: `HIS-BE-DAO-CARE`, `HIS_FE`, `app-dao-care`. Kiểm tra ngày **18/12/2026**.

Trạng thái: ✅ đã làm · 🟡 làm một phần · ⬜ chưa làm · ❓ chờ quyết định

> Bảng trạng thái trong YEU-CAU.md đã cũ: nhiều mục ghi ⬜ ở đó nay đã làm (hộ gia đình, chỉ số tại nhà, cảnh báo đỏ, chuyển tuyến, khám từ xa). Bảng dưới đây là trạng thái mới nhất.

---

## 1. Tóm tắt: những gì còn phải làm

| # | Mục | Trạng thái | Còn thiếu |
|---|---|---|---|
| 1.5 | Hẹn tái khám | 🟡 | Có lưu ngày/ghi chú hẹn trong bệnh án và bảng điều khiển báo quá hạn. **Chưa tự tạo lịch hẹn** khi kết luận. |
| 1.7 | Kết quả CLS dạng file/ảnh | 🟡 | Chỉ có `result_notes` dạng chữ trên dòng dịch vụ. File đính kèm mới có ở chuyển tuyến và chat. **Chưa đính kèm file/ảnh vào kết quả CLS.** |
| 1.8 | Thu trước / thu sau | ❓ | Chưa có cấu hình `PAYMENT_TIMING` theo chi nhánh. Đang chờ quyết định. |
| 1.9 | Hình thức khám trên lịch hẹn | 🟡 | App có chọn Phòng khám / Tại nhà / Phục hồi / Từ xa, nhưng chỉ ghi vào phần ghi chú (`[Tại nhà] …`). Bảng `appointments` **chưa có cột hình thức khám**, nên portal không lọc hay điều phối theo hình thức được. |
| 1.10 | SMS/Zalo, OTP đặt lịch | ⬜ | Không có tích hợp SMS hay Zalo. Có đặt lịch khách (`is_guest`) nhưng không có OTP. |
| 2.2 | Định mức hộ/bác sĩ | 🟡 | Đã gán BS gia đình và điều dưỡng cho hộ (`primary_doctor_id`, `primary_nurse_id`). **Chưa có định mức** số hộ trên mỗi bác sĩ. |
| 2.6 | Theo dõi sau khám | 🟡 | App có danh sách uống thuốc theo đơn thật (`medication_intakes`). Chưa có **thông báo nhắc uống thuốc theo giờ**, chưa có **việc gọi hỏi thăm 48h**, chưa có **khảo sát hài lòng** sau khám tại phòng khám (mới có đánh giá sau cuộc gọi video). |
| 2.7 | Gói thành viên | 🟡 | Có danh mục gói, đăng ký gói từ app/website, trang duyệt đăng ký. **Chưa có gói đang hiệu lực gắn vào bệnh nhân/hộ** và **thu ngân chưa miễn phí dịch vụ trong gói.** |
| 3.1 | Khám & dịch vụ tại nhà | ⬜ | Chưa có tiếp nhận yêu cầu tại nhà, sàng lọc cấp cứu (→115), phân công đội, checklist, chuyến đi, kế hoạch chăm sóc nhiều buổi. Cần làm 1.9 trước. |
| 3.2 | Khám từ xa | 🟡 | Đã có gọi video, chat, gửi tệp, lịch sử từng cuộc gọi, đánh giá. Chưa có **danh mục bệnh được khám từ xa** và **bước đồng ý (consent)** trước khi khám. |
| 4 | Liên thông & pháp lý | ⬜ | Chưa làm: đơn thuốc quốc gia, ký số bệnh án, hóa đơn điện tử, XML BHYT (QĐ 130), VNPay/MoMo, LIS/PACS (HL7/DICOM/FHIR), VNeID, CMS tự sàng lọc, báo cáo sự cố y khoa, chỉ tiêu chất lượng. Phụ thuộc quyết định Gói A. |

### Quyết định đang chờ lãnh đạo
1. Tự xây Gói A (HIS lõi) hay thuê HIS ngoài và tập trung Gói B. Ảnh hưởng toàn bộ mục 4.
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

1. **1.9 Hình thức khám** (thêm cột trên `appointments`, lọc trên portal). Đây là điều kiện để làm 3.1.
2. **1.5 Tự tạo lịch hẹn tái khám** từ `follow_up_date` khi hoàn tất bệnh án.
3. **1.7 File/ảnh kết quả CLS** (đã có sẵn `/upload` MinIO và mẫu đính kèm từ chat).
4. **2.7 Gói thành viên có hiệu lực + miễn phí dịch vụ trong gói** khi thu ngân.
5. **2.6 Theo dõi sau khám**: nhắc uống thuốc bằng thông báo đẩy (đã có FCM), việc gọi 48h, khảo sát.
6. **3.2 Bổ sung**: danh mục bệnh khám từ xa và bước đồng ý.
7. **3.1 Dịch vụ tại nhà**.
8. **1.10 SMS/Zalo/OTP**: cần chọn nhà cung cấp và có tài khoản.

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
