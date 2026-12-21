# Đề xuất: bệnh nhân xem phiếu / ảnh kết quả D-RADS trên app D-CARE

Khảo sát ngày 21/12/2026. Tài liệu này chỉ khảo sát và đề xuất, chưa có code.

## 1. Hiện trạng

### D-RADS (Homecare_BE, homecare_fe)

- **Phiếu in.** Phiếu ver3 được dựng và in ngay trong trình duyệt (homecare_fe, `window.print`). Server không lưu PDF nào cho từng ca.
- **PDF đã ký.** `doctor_sign_files.signed_pdf_url` chỉ có khi ký số SmartCA. Local hiện có 0 dòng.
- **Mẫu in.** `doctor_print_template.pdf_url` là mẫu in của bác sĩ, không phải phiếu của từng ca.
- **Ảnh.**
  - Ảnh chèn vào phiếu nằm ở `image_doctor_use_form_ver3`.
  - DICOM và key-image nằm ở `/api/pacs/*` (`studies/:caseId`, `instances/:sop/web|thumbnail`, `key-images/:caseId/:file`).
  - Các API này đều cần JWT. Có kiểu link ký ngắn hạn `common/util/signed-url.ts`: HMAC, khóa 1 đường dẫn, mặc định 2 giờ.
- **API đối tác.**
  - `POST read-sessions`, `GET cases/:externalOrderId`, `POST cases/:id/cancel`, `POST exchange`.
  - Webhook `case.result_ready` chỉ gửi chữ: findings, conclusion, recommendation, doctor, approvedAt. Không có file và không có link.
- **Thư viện có sẵn:** `pdf-lib`, `minio`. Không có Chromium hay puppeteer để dựng PDF từ HTML.

### D-SONO

- `ultrasound_reports.pdf_url` đã có cột nhưng chưa được ghi (ca 186: null).
- Phiếu siêu âm in từ trình duyệt. Không có bảng ảnh riêng.

### D-CARE

- `his.external_order_results` lưu: version, findings_text, conclusion, recommendation, reader, approved_at, raw. Không có file.
- Kết luận được chép vào `order_items.result_notes`.
- App 5174 lấy kết quả qua `GET /visits/:id/services`. API này kiểm bệnh nhân là chủ lượt khám, nên chỉ hiện được chữ.
- Có `StorageService` (MinIO). **Lưu ý bảo mật:** bucket `his-dao-care` đang được đặt policy công khai (`s3:GetObject` cho `*`). Không được để phiếu hay ảnh y tế vào bucket này như hiện tại.

**Kết luận:** chưa bên nào có sẵn PDF phiếu của từng ca phía server. Phương án nào cũng cần thêm bước 0 bên dưới.

## 2. Bước 0 (chung cho mọi phương án): D-RADS tạo PDF phiếu đã duyệt

Khi ca chuyển sang VERIFIED, D-RADS dựng PDF từ nội dung phiếu và mẫu in của cơ sở:

- Dùng `pdf-lib`, dàn trang đơn giản: header cơ sở, thông tin BN, mô tả, kết luận, đề nghị, bác sĩ, tối đa 2–4 ảnh key-image.
- Hoặc thêm Chromium headless để in đúng y mẫu HTML. Cách này nặng hơn.
- Lưu vào MinIO riêng của D-RADS, kèm `version`.
- Với D-SONO: làm tương tự, ghi vào `ultrasound_reports.pdf_url`. Hoặc để D-RADS dựng thay, vì D-SONO đã đẩy kết quả về D-RADS.

**Công sức ước lượng:** 2–3 ngày (pdf-lib) hoặc 3–4 ngày (Chromium, giống hệt phiếu in).

## 3. Các phương án

### Phương án A: D-CARE kéo bản chụp về khi có kết quả *(khuyên dùng)*

**Luồng dữ liệu:**

1. Webhook `case.result_ready` gửi thêm `attachments`: `[{kind:'report_pdf'|'key_image', version, sha256}]`.
2. D-CARE nhận webhook, gọi API đối tác mới (ký HMAC như các API đối tác hiện có): `GET /partner/cases/:externalOrderId/attachments/:kind?version=` để tải file.
3. D-CARE lưu file vào MinIO **prefix riêng, không công khai**, ghi vào bảng mới `his.external_order_attachments` (external_order_id, version, kind, object_key, sha256).
4. App gọi `GET /visits/:id/services/:itemId/attachments`. D-CARE kiểm bệnh nhân là chủ lượt khám, rồi trả presigned URL 5–10 phút. Hoặc stream thẳng file.

**Bảo mật:**

- Token và HMAC của D-RADS chỉ nằm ở server D-CARE.
- Bệnh nhân chỉ lấy được file của lượt mình, vì dùng cùng cách kiểm như `/visits/:id/services`.
- Link hết hạn nhanh.
- Có lưu bản theo version để đối chiếu pháp lý. Khi bác sĩ sửa và duyệt lại, version mới thay bản cũ trên app.

**Ưu điểm:**

- D-RADS tắt hay đổi hạ tầng thì app vẫn xem được.
- 2 sản phẩm vẫn chỉ nối qua API, không dùng chung DB.

**Repo cần sửa:**

- Homecare_BE: bước 0, endpoint attachments, thêm vào payload webhook.
- HIS-BE-DAO-CARE: bảng, job tải, API cho app, tách bucket private.
- app-dao-care: nút "Xem phiếu PDF" và lưới ảnh nhỏ trong khung kết quả.
- HIS_FE (tùy chọn): nút tải PDF ở Worklist.

**Công sức:** khoảng 3–4 ngày, cộng bước 0.

### Phương án B: D-CARE xin link xem có hạn từ D-RADS mỗi lần bệnh nhân bấm

**Luồng dữ liệu:**

1. App bấm "Xem phiếu", gọi D-CARE `POST /visits/:id/services/:itemId/view-link` (có kiểm chủ lượt khám).
2. D-CARE gọi đối tác D-RADS `POST /partner/cases/:id/patient-view-link`.
3. D-RADS trả URL ký bằng `signed-url.ts` (TTL 15–30 phút, chỉ đọc, đúng 1 ca) tới một trang công khai mới của D-RADS: phiếu và ảnh key-image, có thể kèm viewer DICOM rút gọn.

**Bảo mật:**

- Không lộ JWT. Link chỉ mở 1 ca và tự hết hạn.
- Nhưng bệnh nhân truy cập thẳng domain D-RADS, nên phải mở D-RADS ra internet cho trang này và thêm chống dò link.

**Ưu điểm:** không phải sao lưu file sang D-CARE, và luôn hiện bản mới nhất.

**Nhược điểm:**

- D-RADS phải luôn chạy.
- Thêm một bề mặt công khai.
- Viewer DICOM nặng trên điện thoại.

**Repo cần sửa:**

- Homecare_BE: endpoint cấp link, trang/API công khai đọc theo chữ ký.
- homecare_fe: trang xem công khai, tối ưu cho mobile.
- HIS-BE-DAO-CARE: endpoint trung gian.
- app-dao-care: mở WebView hoặc trình duyệt.

**Công sức:** khoảng 3–5 ngày (gồm trang xem mobile), cộng bước 0 nếu muốn có PDF.

### Phương án C (tối giản): chỉ PDF, không ảnh hay DICOM

Giống phương án A nhưng chỉ gửi 1 file `report_pdf` (ảnh key-image đã nằm sẵn trong PDF):

- Bỏ API ảnh riêng và lưới ảnh trên app.
- **Công sức:** khoảng 2 ngày, cộng bước 0.
- Đây là bước 1 hợp lý trước khi làm đủ phương án A.

## 4. Khuyên dùng

Làm **C trước rồi mở rộng thành A**, theo thứ tự:

1. Bước 0: D-RADS tạo PDF khi duyệt.
2. D-CARE tải PDF về khi có webhook `result_ready` và lưu MinIO private.
3. App xem PDF qua API có kiểm quyền và presigned URL ngắn hạn.

Lý do:

- Giữ đúng nguyên tắc 2 sản phẩm độc lập, nối bằng API.
- Không đưa bệnh nhân vào domain D-RADS.
- Có bản lưu theo version.
- App vẫn xem được khi D-RADS bảo trì.

Ảnh DICOM đầy đủ (phương án B) chỉ nên làm khi có nhu cầu thật, vì trên điện thoại bệnh nhân ít khi cần.

**Việc phải làm trước khi đưa file y tế vào MinIO của D-CARE:** bỏ policy public-read của bucket, hoặc dùng bucket riêng private.
