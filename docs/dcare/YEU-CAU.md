# Yêu cầu bổ sung theo thiết kế D-CARE

Nguồn: bản thiết kế **D-CARE – Website & Mobile App** ([file HTML](./D-CARE%20–%20Website%20&%20Mobile%20App.html), 38 màn: web, app, D-CARE Pro, sơ đồ liên kết dữ liệu, 7 luồng dữ liệu, 8 quy trình chuẩn QLCL).

Tài liệu này ghi lại **khoảng cách giữa thiết kế và hệ thống HIS-DAO-CARE hiện tại**, thứ tự ưu tiên, và thiết kế chi tiết của giai đoạn đang làm. Giao diện tính sau; tài liệu chỉ xét quy trình và luồng dữ liệu.

---

## 1. Bối cảnh kiến trúc (cần chốt với lãnh đạo)

Thiết kế chia 2 gói:

| Gói | Nội dung | Sở hữu |
|---|---|---|
| **Gói A** – phần mềm lõi y tế | HIS, EMR, LIS, RIS, PACS, kê đơn ĐT, nhà thuốc – 1 hệ thống cho 35 cơ sở | Thuê SaaS |
| **Gói B** – nền tảng D-CARE | Web, app, D-CARE Pro, MPI, hộ gia đình, gói thành viên, thư viện, tự sàng lọc, chỉ số tại nhà, chuyển tuyến | DAOGROUP sở hữu mã nguồn |

Hai gói trao đổi qua lớp tích hợp (FHIR R4, HL7 v2, DICOMweb).

HIS-DAO-CARE hiện đang làm phần **HIS của Gói A** (tiếp đón, hàng đợi, khám, chỉ định, thu ngân, nhân sự, lịch).
➡️ **Đã chốt 23/12/2026: tự xây Gói A (HIS)** thay vì thuê HIS SaaS như thiết kế ban đầu. Các mục Ưu tiên 4 do ta làm, lộ trình trong [KE-HOACH-BEN-THU-3.md](./KE-HOACH-BEN-THU-3.md).

---

## 2. Đối chiếu quy trình khám tại phòng khám (SOP-KCB-01)

Khung 8 bước của thiết kế **khớp** với máy trạng thái lượt khám hiện tại; chỉ có 1 điểm xung đột (thời điểm thu tiền).

| Bước thiết kế | Hệ thống hiện tại | Khoảng cách |
|---|---|---|
| 1. Đặt lịch | `BOOKED → CONFIRMED` | Hình thức khám, OTP, SMS/Zalo |
| 2. Check-in | `CHECKED_IN` → lượt khám `ADMITTED`, STT E/P/W | QR/CCCD |
| 3. Sinh hiệu & sàng lọc | Mạch, HA, nhiệt độ, cân nặng, chiều cao | **SpO₂** ✅ (GĐ1) |
| 4. Khám & tư vấn | `IN_CLINICAL_EXAM` | **Bệnh án SOAP + ICD-10** ✅ (GĐ1) |
| 5. Cận lâm sàng | `WAITING_SERVICE → IN_SERVICE → WAITING_RESULTS`, `result_notes` | File/ảnh kết quả, mã vạch, LIS/PACS |
| 6. Kết luận & kê đơn | `WAITING_CONCLUSION → IN_CONCLUSION` | **Đơn thuốc + kiểm tra dị ứng** ✅ (GĐ1); ký số, ĐTQG |
| 7. Thanh toán | Thu **trước** khi làm dịch vụ | ⚠️ Thiết kế thu **sau** khi khám |
| 8. Theo dõi sau khám | – | Nhắc thuốc, gọi hỏi thăm 48h, khảo sát |

**Quyết định mở – thu trước hay thu sau:** hiện chặn chuyển sang thực hiện dịch vụ khi còn dịch vụ chưa thu ([visit-status.policy.ts](../../src/common/domain/visit-status.policy.ts) `validateTransfer`). Đề xuất làm cấu hình theo chi nhánh `PAYMENT_TIMING = BEFORE_SERVICE | AFTER_VISIT`; chốt chặn "phải thu đủ trước khi kết thúc lượt khám" đã có sẵn.

---

## 3. Danh sách tính năng còn thiếu

Trạng thái: ✅ đã làm · 🚧 đang làm · ⬜ chưa làm · ❓ chờ quyết định

### Ưu tiên 1 – Vận hành khám tại phòng khám

| # | Tính năng | Trạng thái |
|---|---|---|
| 1.1 | Bệnh án điện tử SOAP gắn lượt khám, chẩn đoán ICD-10 (chính/phụ), lời dặn | ✅ GĐ1 (BE) |
| 1.2 | Tiền sử bản thân, tiền sử gia đình, dị ứng của bệnh nhân | ✅ GĐ1 (BE) |
| 1.3 | Đơn thuốc theo lượt khám, cảnh báo/chặn thuốc gây dị ứng | ✅ GĐ1 (BE) |
| 1.4 | Hoàn tất (khóa) bệnh án; bệnh nhân chỉ xem bản đã hoàn tất | ✅ GĐ1 (BE) |
| 1.5 | Hẹn tái khám khi kết luận | 🚧 GĐ1 lưu ngày/ghi chú hẹn; tự tạo lịch hẹn ⬜ |
| 1.6 | SpO₂ trong sinh hiệu | ✅ GĐ1 |
| 1.7 | Kết quả CLS dạng file/ảnh (MinIO) | ⬜ (đã có `result_notes` dạng chữ) |
| 1.8 | Cấu hình thu trước / thu sau | ❓ |
| 1.9 | Hình thức khám trên lịch hẹn (phòng khám / tại nhà / từ xa / dịch vụ tại nhà) | ⬜ |
| 1.10 | SMS/Zalo: xác nhận, nhắc lịch, OTP đặt lịch không cần tài khoản | ⬜ |
| 1.11 | Màn hình bác sĩ (HIS_FE): ghi SOAP, chẩn đoán, kê đơn, dị ứng | ✅ GĐ1 – Drawer "Bệnh án & đơn thuốc" ở trang Khám & chỉ định; SpO₂ ở Điều phối |

### Ưu tiên 2 – Mô hình bác sĩ gia đình

| # | Tính năng | Trạng thái |
|---|---|---|
| 2.1 | Hộ gia đình: thành viên, quan hệ, quyền toàn quyền / chỉ xem | ⬜ (app đang gom hồ sơ theo SĐT) |
| 2.2 | Gán BSGĐ + điều dưỡng điều phối cho hộ, định mức hộ/bác sĩ | ⬜ |
| 2.3 | API chỉ số tại nhà (app hiện chỉ lưu trên máy) | ⬜ |
| 2.4 | Ngưỡng cá nhân, cảnh báo đỏ, SLA gọi lại 15 phút | ⬜ |
| 2.5 | Bảng điều khiển hộ: Xanh/Vàng/Đỏ, mạn tính quá hạn tái khám | ⬜ |
| 2.6 | Theo dõi sau khám: nhắc thuốc theo đơn thật, việc gọi 48h, khảo sát hài lòng | ⬜ (cần 1.3) |
| 2.7 | Gói thành viên theo năm; dịch vụ trong gói không thu tiền | ⬜ |

### Ưu tiên 3 – Hình thức khám mới

| # | Tính năng | Trạng thái |
|---|---|---|
| 3.1 | Khám & 5 dịch vụ tại nhà: tiếp nhận, sàng lọc cấp cứu (→115), phân công đội, checklist, chuyến đi, kế hoạch chăm sóc nhiều buổi | ⬜ (cần 1.9) |
| 3.2 | Khám từ xa (video), danh mục bệnh được khám từ xa, đồng ý | ⬜ |
| 3.3 | Chuyển tuyến khép kín: phiếu, QR, cổng BS đối tác OTP 72h, hồi chuyển, rà soát | ⬜ (cần 1.1) |

### Ưu tiên 4 – Liên thông & pháp lý (tự xây, xem KE-HOACH-BEN-THU-3.md)

Đơn thuốc quốc gia (TT 27/2021, QĐ 808), ký số bệnh án (TT 13/2025), hóa đơn điện tử, XML BHYT (QĐ 130), VNPay/MoMo, LIS/PACS (HL7 v2, DICOMweb), VNeID, tự sàng lọc + CMS, tiêm chủng/tầm soát, báo cáo sự cố y khoa, chỉ tiêu chất lượng.

---

## 4. Giai đoạn 1 – Bệnh án điện tử, dị ứng, đơn thuốc (BE)

Module mới: `src/modules/clinical` (DDD 4 lớp như các module khác).

### 4.1 Dữ liệu

```
patients (+ medical_history text, family_history text)
patient_allergies        id, patient_id → patients, allergen, allergen_type (DRUG|FOOD|OTHER),
                         reaction, severity (MILD|MODERATE|SEVERE), note
medical_records          id, visit_id UNIQUE → patient_visits, patient_id, doctor_id → staff,
                         subjective, objective, assessment, plan, advice,
                         follow_up_date, follow_up_note,
                         status (DRAFT|FINALIZED), finalized_at, finalized_by_user_id
medical_record_diagnoses id, medical_record_id → medical_records (cascade), icd10_id → icd10_codes,
                         code, name (bản chụp lúc chẩn đoán), is_primary, note, sort_order
prescriptions            id, visit_id UNIQUE → patient_visits, patient_id, doctor_id, note
prescription_items       id, prescription_id (cascade), medication_id → medications,
                         medication_name, active_ingredient, concentration, unit (bản chụp),
                         quantity, dosage, days, route, note, allergy_override_reason, sort_order
patient_visits (+ spo2 integer)
```

Chẩn đoán và thuốc lưu **bản chụp** tên/mã tại thời điểm ghi, để bệnh án không đổi khi danh mục thay đổi.

### 4.2 API

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/patients/:patientId/clinical-profile` | `emr:read` | Tiền sử + dị ứng |
| PUT | `/patients/:patientId/clinical-profile` | `allergy:write` | Cập nhật tiền sử |
| POST | `/patients/:patientId/allergies` | `allergy:write` | Thêm dị ứng |
| PUT / DELETE | `/patients/:patientId/allergies/:id` | `allergy:write` | Sửa / xóa dị ứng |
| GET | `/patients/:patientId/medical-records` | `emr:read` | Lịch sử bệnh án (dòng thời gian) |
| GET | `/visits/:visitId/medical-record` | `emr:read` | Bệnh án + đơn thuốc của lượt khám |
| PUT | `/visits/:visitId/medical-record` | `emr:write` | Lưu nháp SOAP, chẩn đoán, lời dặn, hẹn tái khám |
| PUT | `/visits/:visitId/prescription` | `emr:write` | Lưu đơn thuốc (thay toàn bộ dòng thuốc) |
| POST | `/visits/:visitId/medical-record/finalize` | `emr:write` | Hoàn tất & khóa bệnh án + đơn |

`GET /visits` và `GET /visits/:id` tự điền `diagnosis`, `advice`, `prescriptions[{name, instruction, quantity}]` từ bệnh án **đã hoàn tất** (app bệnh nhân đang đọc các trường này).

### 4.3 Quy tắc nghiệp vụ

1. Chỉ ghi bệnh án/đơn khi lượt khám **chưa kết thúc/hủy** và bệnh án còn **DRAFT**.
2. Hoàn tất bắt buộc có **đúng 1 chẩn đoán chính**; sau khi hoàn tất bệnh án và đơn thuốc **chỉ đọc**.
3. **Kiểm tra dị ứng:** thuốc có tên hoặc hoạt chất trùng (không phân biệt hoa thường, dấu) với dị ứng loại `DRUG` → từ chối (409) kèm danh sách xung đột, trừ khi bác sĩ ghi `allergyOverrideReason`.
4. Tài khoản bệnh nhân chỉ xem hồ sơ của mình và chỉ bệnh án **FINALIZED**.
5. Mọi thao tác ghi (bệnh án, hoàn tất, đơn thuốc, dị ứng) ghi **audit log** module `CLINICAL`.

### 4.4 Quyền

| Quyền | Vai trò |
|---|---|
| `emr:read` | DOCTOR, NURSE, TECHNICIAN, PATIENT (chỉ hồ sơ mình) |
| `emr:write` | DOCTOR |
| `allergy:write` | DOCTOR, NURSE |

ADMIN có toàn quyền (PermissionsGuard).

### 4.5 Triển khai

- Migration: `1783500000000-AddClinicalRecords.ts` – **đã chạy trên DB dùng chung (15/12/2026)** cùng 3 migration đang chờ trước đó (`1783400000000…02`). Trước khi chạy đã bỏ CCCD trùng của BN-2026-0004 (trùng với BN-2026-0002).
- Đã test E2E qua trình duyệt: tiếp đón → sinh hiệu (SpO₂) → điều phối → tiếp nhận → bệnh án SOAP + ICD-10 → kê đơn, chặn thuốc trùng dị ứng (409) và ghi lý do → hoàn tất (khóa) → hoàn thành khám → `GET /visits/:id` trả chẩn đoán/đơn cho app.
- Quyết định mở cho GĐ sau: có **bắt buộc hoàn tất bệnh án trước khi kết thúc lượt khám** không (hiện chưa bắt buộc để không phá luồng CLS-only).
