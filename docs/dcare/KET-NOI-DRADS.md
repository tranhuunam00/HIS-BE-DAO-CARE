# Kết nối D-CARE ↔ D-RADS: hợp đồng API và bảng trao đổi dữ liệu

Phiên bản hợp đồng: **v1** · lập 21/12/2026 · nhật ký làm việc: [KET-NOI-DRADS-NHAT-KY.md](./KET-NOI-DRADS-NHAT-KY.md)

Bản sao của tài liệu này nằm ở `Homecare_BE/docs/integration/KET-NOI-DCARE.md`. Sửa một bên thì sửa cả hai.

## 0. Nguyên tắc

- D-CARE (HIS, repo `HIS-BE-DAO-CARE`, `HIS_FE`) và D-RADS (đọc kết quả CĐHA, repo `Homecare_BE`, `HomeCare`) là **2 phần mềm riêng**.
  - Chỉ nói chuyện qua API trong tài liệu này. Không đọc DB của nhau.
  - Mỗi bên có tài khoản, role, DB và lịch deploy riêng.
- D-RADS làm API chung cho **mọi HIS đối tác** (bảng `partners`). D-CARE chỉ là một đối tác trong đó.
- Ánh xạ bằng **mã** (code), không bằng id nội bộ của bên kia.
- Bên này hỏng, bên kia vẫn chạy.
  - D-RADS hỏng: D-CARE vẫn nhập kết quả tay như cũ.
  - D-CARE hỏng: D-RADS vẫn đọc và duyệt ca, sự kiện xếp hàng gửi lại sau.
- Chưa tính gói và hạn mức D-RADS cho đối tác D-CARE (cờ `skip_package_check`).

## 1. Luồng nghiệp vụ

```
D-CARE (bác sĩ đã đăng nhập D-CARE)                 D-RADS
1. Worklist: dòng CĐHA đã thu tiền, bấm [Đọc]
2. D-CARE BE ── POST /api/partner/v1/read-sessions ─►  3. Tạo/cập nhật ca theo mã chỉ định
                                                         Tạo/cập nhật tài khoản bác sĩ theo mã NV
                                                         Ca MỚI -> ĐANG ĐỌC, gán bác sĩ này
                                                         (qua use case đổi trạng thái của D-RADS)
                                                         Trả mã mở 1 lần (60 giây)
4. Mở tab: {DRADS_WEB}/sso?code=…  ─────────────────►  5. Đổi mã lấy phiên D-RADS, vào màn đọc D-FORM v3
                                                         /home/form-drad-v3/use/patient-diagnose/{caseId}
                                                       6. Bác sĩ đọc, duyệt
7. Nhận sự kiện, cập nhật dòng chỉ định  ◄─ POST {webhook D-CARE} ─  (job gửi sự kiện, tự thử lại)
8. Portal cập nhật, hiện kết luận
```

- Chỉ nhân viên D-CARE có chức danh `DOCTOR` mới thấy và dùng được nút [Đọc].
- D-RADS quyết định role bên mình qua bảng `partner_role_mappings`. Tài khoản tạo qua đối tác **không bao giờ** là ADMIN.
- Chỉ đọc được dòng chỉ định **đã thu tiền**. Giữ quy tắc cũ của D-CARE: chưa thu tiền thì không được thực hiện và không được trả kết quả.

## 2. Bảo mật

| Chiều | Header | Khóa |
|---|---|---|
| D-CARE → D-RADS | `X-Partner-Id`, `X-Timestamp`, `X-Signature` | `partners.api_secret` bên D-RADS = `DRADS_API_SECRET` bên D-CARE |
| D-RADS → D-CARE | `X-Drads-Event-Id`, `X-Timestamp`, `X-Signature` | `partners.webhook_secret` bên D-RADS = `DRADS_WEBHOOK_SECRET` bên D-CARE |

- `X-Signature` = hex của `HMAC-SHA256(secret, "{timestamp}.{METHOD}.{path}.{sha256hex(body)}")`. Body rỗng thì băm chuỗi rỗng.
- `X-Timestamp` là mili giây Unix. Lệch quá 5 phút thì từ chối.
- So chữ ký bằng phép so thời gian hằng (`timingSafeEqual`).
- Mã mở (`code`) dài 32 byte ngẫu nhiên. D-RADS chỉ lưu bản băm SHA-256. Mã dùng được 1 lần, hạn 60 giây.
- Không bao giờ gửi mật khẩu qua lại.

## 3. Bảng trao đổi dữ liệu: ai gửi gì

### 3.1. D-CARE → D-RADS: mở phiên đọc / tạo ca (`POST /api/partner/v1/read-sessions`)

| Trường gửi | Lấy từ (D-CARE) | Ghi vào (D-RADS) | Bắt buộc | Ghi chú |
|---|---|---|---|---|
| `order.externalOrderId` | `order_items.id` | `partner_case_links.external_order_id` | ✔ | Khóa chống trùng: cùng đối tác + mã này thì luôn ra cùng một ca |
| `order.accessionNo` | `orders.order_code` + số thứ tự dòng (cấp 1 lần, lưu ở `external_orders.accession_no`; dòng mới bỏ qua mọi số đã cấp) | `patient_diagnose.SID` | ✔ | Mã in trên phiếu. D-RADS chặn trùng trong cùng đối tác: `409 DUPLICATE_ACCESSION_NO` |
| `order.serviceCode` | `services.code` | (chỉ để đối soát) | ✔ | |
| `order.serviceName` | `services.name` | (chỉ để đối soát) | ✔ | |
| `order.templateServiceCode` | `integration_mappings` (SERVICE) | `patient_diagnose.id_template_service` (tra theo `template_services.code`) | ✔ | Ví dụ `SACĐ`, `XQTQ`, `MSCT`, `CMRI` |
| `order.examPartCode` | `integration_mappings.extra.examPartCode` | `patient_diagnose.id_exam_part` (tra theo `exam_parts.code`) | ✔ | Ví dụ `BUNG_SA`, `NGUC_XQ` |
| `order.indication` | `patient_visits.reason` + chẩn đoán (`medical_records.assessment`) | `patient_diagnose.Indication` | | Chỉ định lâm sàng |
| `order.orderedAt` | `order_items.created_at` | (đối soát) | ✔ | ISO 8601 |
| `patient.externalPatientId` | `patients.patient_code` | `patient_diagnose.PID` | ✔ | |
| `patient.fullName` | `patients.full_name` | `patient_diagnose.name` | ✔ | |
| `patient.gender` | `patients.gender` (`MALE`/`FEMALE`/`OTHER`) | `patient_diagnose.gender` (`Nam`/`Nữ`/`Khác`) | ✔ | D-RADS tự đổi nhãn |
| `patient.dob` | `patients.dob` | `patient_diagnose.dob`, `birth_year` | | |
| `patient.nationalId` | `patients.cccd` | `patient_diagnose.CCCD` | | Có thì gửi, không có thì để trống. Không gửi giá trị giả. D-RADS vẫn tạo ca khi thiếu; D-CARE hiện cảnh báo "chưa có CCCD" (không chặn). |
| `patient.phone` | `patients.phone` | `patient_diagnose.phoneNumber` | | Hiển thị trên ca đọc. Tối đa 20 ký tự. |
| `staff.externalUserCode` | `staff.staff_code` | `partner_user_links.external_user_code` | ✔ | Khóa nối tài khoản |
| `staff.fullName` | `staff.full_name` | `doctors.full_name` | ✔ | |
| `staff.role` | `staff.title` | `partner_role_mappings.external_role` → role D-RADS | ✔ | Hiện chỉ cho `DOCTOR` |
| `staff.academicTitle`, `staff.degree` | `staff.academic_title`, `staff.degree` | `doctors.academic_title`, `doctors.degree` | | Hiển thị trên phiếu kết quả |
| `facility.name` | `branches.name` (chi nhánh của lượt khám) | (đối soát) | | Cơ sở chỉ định |
| `facility.address` | `branches.address_detail`, `district`, `province` (ghép, bỏ phần trống) | `clinics.address` của phòng khám đối tác, **chỉ khi đang trống** | | Header phiếu D-RADS/D-SONO in địa chỉ thật. Tối đa 500 ký tự |
| `facility.phone` | `branches.hotline` | `clinics.phone_number`, **chỉ khi đang trống** | | Tối đa 50 ký tự |

Giới hạn hiện tại: mọi chi nhánh D-CARE dùng chung một phòng khám D-RADS (`partners.default_clinic_id`), nên header phiếu theo phòng khám đó (lấy cơ sở gửi đầu tiên; sửa tay ở D-RADS nếu cần).

**Không gửi:** địa chỉ, email bệnh nhân, tiền sử, giá dịch vụ, thông tin thanh toán.

**D-RADS trả về:**

| Trường | Ý nghĩa |
|---|---|
| `caseId` | Id ca bên D-RADS |
| `status`, `statusLabel` | Trạng thái hiện tại của ca |
| `launchUrl` | `{DRADS_WEB}/sso?code=…`: D-CARE mở tab này |
| `expiresAt` | Hạn của mã mở |

### 3.2. D-CARE → D-RADS: hủy ca (`POST /api/partner/v1/cases/{externalOrderId}/cancel`)

| Trường | Ghi chú |
|---|---|
| `reason` | Lý do hủy, ví dụ "Hủy chỉ định" hoặc "Hoàn tiền" |

Ca đã duyệt (`VERIFIED`) thì không hủy được: trả `409` kèm mã `CASE_ALREADY_VERIFIED`.

### 3.3. D-CARE → D-RADS: hỏi lại trạng thái (`GET /api/partner/v1/cases/{externalOrderId}`)

Dùng cho job đối soát. Trả về giống `data` của sự kiện ở mục 3.4.

### 3.3a. D-CARE → D-RADS: tải phiếu kết quả PDF (`GET /api/partner/v1/cases/{externalOrderId}/report.pdf?version=N`)

- Ký HMAC như mọi API đối tác; **chữ ký tính trên path không kèm query** (`/api/partner/v1/cases/{externalOrderId}/report.pdf`).
- Trả bytes `application/pdf` (không bọc JSON), header `X-Content-SHA256`. Bỏ `version` = bản mới nhất.
- Chỉ tải được ca của chính đối tác; chưa có phiếu / sai phiên bản: `404 REPORT_NOT_FOUND`.
- D-RADS sinh phiếu khi ca được duyệt, mỗi phiên bản kết quả một tệp (bảng `partner_case_reports`); nội dung giống kết quả chữ (ca siêu âm lấy từ D-SONO), header theo phòng khám (tên, địa chỉ, SĐT).

### 3.3b. D-CARE → D-RADS: danh mục mã (`GET /api/partner/v1/catalog`)

Trả `{ templateServices: [{ code, name, examParts: [{ code, name }] }] }`. Màn "Kết nối D-RADS" của D-CARE dùng danh mục này để chọn ánh xạ. Chỉ có mã và tên, không có dữ liệu ca.

### 3.4. D-RADS → D-CARE: sự kiện (`POST {partners.webhook_url}`)

| Trường | Ghi chú |
|---|---|
| `eventId` | Duy nhất. D-CARE dùng để bỏ qua sự kiện bị gửi lặp |
| `type` | `case.status_changed` · `case.result_ready` · `case.cancelled` |
| `occurredAt` | ISO 8601 |
| `data.externalOrderId` | Mã chỉ định D-CARE đã gửi |
| `data.caseId` | Id ca D-RADS |
| `data.status` | `NEW` · `CONSULTATION` · `IN_PROCESSING` · `READ_DONE` · `WAIT_VERIFY` · `VERIFIED` · `CANCELLED` |
| `data.statusLabel` | Nhãn tiếng Việt |
| `data.result` | Chỉ có khi `case.result_ready`, xem bảng dưới |

`data.result`:

| Trường | Lấy từ (D-RADS) | Ghi vào (D-CARE) |
|---|---|---|
| `version` | Tăng mỗi lần kết quả đổi sau khi duyệt | `external_order_results.version` |
| `findingsText` | `doctor_use_formver3.imageDescription` (đổi sang văn bản) | `external_order_results.findings_text` |
| `conclusion` | `doctor_use_formver3.imagingDiagnosisSummary` | `external_order_results.conclusion`, `order_items.result_notes` |
| `recommendation` | `doctor_use_formver3.recommendation` | `external_order_results.recommendation` |
| `doctor.fullName`, `doctor.academicTitle`, `doctor.degree` | `doctors` | `external_order_results.reader` (jsonb) |
| `doctor.externalUserCode` | `partner_user_links.external_user_code` | `order_items.performed_by_id` (tra lại `staff`) |
| `approvedAt` | thời điểm duyệt | `external_order_results.approved_at` |
| `attachments[]` | `partner_case_reports` (phiếu PDF của đúng `version`) | `external_order_attachments` + tệp ở bucket MinIO **riêng tư** |

`data.result.attachments[]` (rỗng nếu D-RADS chưa sinh được phiếu; bản cũ không có trường này):

| Trường | Ghi chú |
|---|---|
| `kind` | `REPORT_PDF` |
| `version` | Trùng `data.result.version` |
| `contentType` | `application/pdf` |
| `sha256`, `byteSize` | D-CARE kiểm tệp tải về phải khớp, không khớp thì báo lỗi để D-RADS gửi lại |
| `path` | Đường dẫn tải ở mục 3.3a (có `?version=N`) |

D-CARE xử lý từng loại sự kiện:

| Sự kiện | Việc D-CARE làm |
|---|---|
| `IN_PROCESSING` trở lên | `order_items.status = IN_PROGRESS` (nếu đang `PENDING`) |
| `case.result_ready` | `order_items.status = COMPLETED`, `result_status = COMPLETED`, `result_notes = kết luận`; lượt khám tự chuyển trạng thái như khi nhập tay. Có `attachments` thì tải phiếu PDF (mục 3.3a) vào bucket riêng tư, ghi `external_order_attachments`; tải lỗi thì trả lỗi để D-RADS gửi lại (phiên bản chỉ được chốt khi tải xong) |
| `case.cancelled` | Chỉ ghi nhận vào `external_orders`, không tự hủy chỉ định bên D-CARE |

## 4. Bảng dữ liệu mỗi bên

### D-RADS (`Homecare_BE`, migration Sequelize)

| Bảng | Mới/sửa | Cột chính |
|---|---|---|
| `partners` | sửa | `code`, `api_secret`, `webhook_url`, `webhook_secret`, `default_clinic_id`, `skip_package_check`, `web_return_url` |
| `partner_role_mappings` | mới | `partner_id`, `external_role`, `id_role`, unique (`partner_id`, `external_role`) |
| `partner_user_links` | mới | `partner_id`, `external_user_code`, `user_id`, `last_login_at`, unique (`partner_id`, `external_user_code`) |
| `partner_case_links` | mới | `partner_id`, `external_order_id`, `patient_diagnose_id`, `last_sent_status`, `last_result_hash`, `result_version`, `cancelled_at`, unique (`partner_id`, `external_order_id`) |
| `sso_launch_codes` | mới | `code_hash`, `partner_id`, `user_id`, `patient_diagnose_id`, `expires_at`, `used_at` |
| `partner_case_reports` | mới | `case_link_id`, `version`, `content_type`, `sha256`, `byte_size`, `content` (bytea), unique (`case_link_id`, `version`) |
| `partner_outbox` | mới | `event_id`, `partner_id`, `type`, `payload`, `attempts`, `next_retry_at`, `delivered_at`, `last_error` |
| `users.email`, `patient_diagnose.CCCD` | bỏ bắt buộc | Chỉ để trống được với dữ liệu từ đối tác |

### D-CARE (`HIS-BE-DAO-CARE`, schema `his`, migration TypeORM)

| Bảng | Cột chính |
|---|---|
| `integration_systems` | `code` (`DRADS`), `name`, `api_url`, `web_url`, `is_enabled`, `enabled_branch_ids` (khóa bí mật để ở `.env`) |
| `integration_mappings` | `system_code`, `entity_type` (`SERVICE`), `local_id`, `external_code`, `extra` (jsonb), unique (`system_code`, `entity_type`, `local_id`) |
| `external_orders` | `system_code`, `order_item_id`, `external_case_id`, `accession_no`, `external_status`, `last_launched_by_staff_id`, `result_version`, `last_error`, `cancel_pending`, unique (`system_code`, `order_item_id`) |
| `external_order_results` | `external_order_id`, `version`, `findings_text`, `conclusion`, `recommendation`, `reader` (jsonb), `approved_at`, `raw` (jsonb), unique (`external_order_id`, `version`) |
| `integration_inbound_events` | `event_id` (unique), `system_code`, `type`, `received_at`, `payload` |
| `external_order_attachments` | `external_order_id`, `result_version`, `kind`, `content_type`, `sha256`, `byte_size`, `storage_key` (khoá trong bucket riêng tư, không phải URL), unique (`external_order_id`, `result_version`, `kind`) |

## 4b. API nội bộ D-CARE (portal)

| API | Quyền | Ghi chú |
|---|---|---|
| `POST /api/v1/integrations/drads/order-items/{id}/read-session` | `order:write` + chức danh `DOCTOR` | Trả `launchUrl` để mở tab D-RADS |
| `GET /api/v1/integrations/drads/order-items?ids=…&branchId=…` | `order:read` | `{ enabled, items: [{ orderItemId, accessionNo, externalStatus, result, lastError }] }` |
| `POST /api/v1/integrations/drads/webhook` | chữ ký HMAC | D-RADS gọi về |
| `GET /api/v1/visits/{visitId}/services` | `visit:read`; bệnh nhân chỉ lượt khám của mình | Mỗi dòng có `hasReportPdf` |
| `GET /api/v1/visits/{visitId}/services/{itemId}/report-pdf` | `visit:read`; bệnh nhân chỉ lượt khám của mình (403 nếu không phải) | `{ url, version, expiresAt }`: link MinIO ký tạm **5 phút**; mỗi lần mở gọi lại để kiểm quyền. App 5174: nút "Xem phiếu kết quả" |
| `GET/PUT /api/v1/integrations/drads/config`, `GET config/catalog`, `GET/PUT/DELETE config/service-mappings/{serviceId}` | `org:read` / `org:write` | Màn "Kết nối D-RADS" |

## 5. Biến môi trường

| Bên | Biến |
|---|---|
| D-CARE | `DRADS_API_URL`, `DRADS_PARTNER_ID`, `DRADS_API_SECRET`, `DRADS_WEBHOOK_SECRET`, `MINIO_PRIVATE_BUCKET_NAME` (bucket riêng tư cho phiếu PDF, mặc định `<MINIO_BUCKET_NAME>-private`; tự tạo, không gắn policy công khai) |
| D-RADS | `PARTNER_WEB_URL` (địa chỉ web D-RADS để tạo `launchUrl`), `PARTNER_OUTBOX_INTERVAL_MS` (mặc định 20000) |

## 5b. Các bước đưa một HIS đối tác vào D-RADS

1. **D-RADS:**
   - Tạo cơ sở cho đối tác. Ví dụ dev: "D-CARE (đối tác HIS)", id 666.
   - Tạo **mẫu in** cho cơ sở đó: tên, địa chỉ, điện thoại lấy từ thông tin của đối tác. Thiếu mẫu in thì màn đọc không lưu được kết quả.
   - Tạo bản ghi `partners`: `code`, `api_secret`, `webhook_url`, `webhook_secret`, `web_return_url`, `default_clinic_id`, `skip_package_check`.
   - Thêm `partner_role_mappings` (ví dụ `DOCTOR → 2`).
   - Đặt `PARTNER_WEB_URL`, và đưa địa chỉ web vào `CORS_ORIGIN` nếu chạy khác cổng mặc định.
2. **D-CARE:**
   - Đặt 4 biến `DRADS_*` trong `.env`.
   - Vào Cấu hình → Kết nối D-RADS: bật kết nối, chọn chi nhánh, ánh xạ dịch vụ CĐHA. Nội soi không đọc trên D-RADS nên để trống.

## 5c. Chặng D-RADS ↔ D-SONO (siêu âm): mở một chạm

D-SONO đăng nhập bằng tài khoản D-RADS. Bác sĩ D-CARE có tài khoản D-RADS do đối tác tạo: không email, không mật khẩu, không Mã D-SONO. Vì vậy chặng này cũng dùng mã mở dùng 1 lần.

```
D-RADS (bác sĩ đang đăng nhập)                         D-SONO
1. Bấm [D-SONO] trên ca ─ POST /api/dsono-sso/launch ─► (D-RADS cấp mã 1 lần, 60 giây, lưu bản băm)
2. Mở tab {D-SONO}?accessionNo=…&sso=<mã>  ──────────►  3. FE xoá ?sso khỏi URL, gọi POST /api/auth/sso
                                                        4. BE D-SONO ─ POST /api/dsono-sso/exchange (x-dsono-secret) ─► D-RADS
                                                           Chưa có hồ sơ D-SONO và canProvision = true:
                                                           tạo bác sĩ DSxxxxx (nguồn HOMECARE)
                                                           ─ POST /api/dsono-sso/link-doctor ─► D-RADS ghi dsono_doctor_code
                                                           (D-RADS từ chối -> huỷ hồ sơ vừa tạo)
                                                        5. Kéo worklist từ D-RADS rồi mở thẳng màn khám ca
                                                        6. Ký trả kết quả ─ /api/dsono/receive-result ─► D-RADS
D-RADS: ca -> Đã duyệt + phiếu D-FORM v3 ─► outbox ─► D-CARE (mục 3.4)
```

- `link-doctor` chỉ nhận tài khoản do HIS đối tác tạo và chưa có Mã D-SONO. Bác sĩ khác do quản trị viên gán. Mã phải đúng dạng `DS` + số. Không cho ghi đè mã đã gán.
- Bảng mới bên D-RADS: `dsono_launch_codes` (migration `20261221000002`).
- Biến môi trường: `DSONO_SHARED_SECRET` (trùng nhau ở Homecare_BE và D-SONO backend), `HOMECARE_API_URL` (D-SONO trỏ tới D-RADS), `VITE_DSONO_URL` (FE D-RADS trỏ tới D-SONO).

## 6. Mã lỗi

| HTTP | Mã | Khi nào |
|---|---|---|
| 401 | `INVALID_SIGNATURE` | Sai hoặc thiếu chữ ký, lệch giờ quá 5 phút |
| 403 | `ROLE_NOT_ALLOWED` | Role bên đối tác chưa được ánh xạ |
| 404 | `CASE_NOT_FOUND` | Không có ca theo `externalOrderId` |
| 409 | `CASE_ALREADY_VERIFIED` | Hủy ca đã duyệt |
| 409 | `DUPLICATE_ACCESSION_NO` | Mã phiếu đã dùng cho ca khác (khác `externalOrderId`) của cùng đối tác, chưa hủy |
| 422 | `UNKNOWN_TEMPLATE_SERVICE` / `UNKNOWN_EXAM_PART` | Mã dịch vụ hoặc vùng chụp không có bên D-RADS |
