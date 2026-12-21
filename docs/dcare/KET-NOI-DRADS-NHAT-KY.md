# Nhật ký: kết nối D-CARE ↔ D-RADS

Hợp đồng API và bảng trao đổi dữ liệu: [KET-NOI-DRADS.md](./KET-NOI-DRADS.md)

Trạng thái: ✅ xong · 🟡 đang làm · ⬜ chưa làm

| # | Việc | Repo | Trạng thái |
|---|---|---|---|
| 1 | Hợp đồng API, bảng trao đổi dữ liệu | HIS-BE-DAO-CARE, Homecare_BE | ✅ |
| 2 | Migration D-RADS (đối tác, ánh xạ role, nối user/ca, mã mở, outbox) | Homecare_BE | ✅ |
| 3 | API đối tác D-RADS: read-sessions, cancel, get case | Homecare_BE | ✅ |
| 4 | Đổi mã mở lấy phiên D-RADS (`/api/partner-sso/exchange`) | Homecare_BE | ✅ |
| 5 | Job gửi sự kiện về đối tác (outbox, thử lại) | Homecare_BE | ✅ |
| 6 | Trang `/sso` và nút "Quay lại D-CARE" | HomeCare | ✅ |
| 7 | Migration D-CARE (5 bảng) | HIS-BE-DAO-CARE | ✅ |
| 8 | API [Đọc], webhook nhận sự kiện, cập nhật chỉ định | HIS-BE-DAO-CARE | ✅ |
| 9 | Nút [Đọc] trên Worklist, xem kết quả, màn cấu hình ánh xạ | HIS_FE | ✅ |
| 10 | Test đầu cuối trên Chrome thật | cả hai | 🟡 |

## Nhật ký

### 21/12/2026
- Đã pull mới cả 5 repo.
- Chốt thiết kế với user:
  - Coi D-CARE và D-RADS là 2 phần mềm riêng, mỗi bên giữ hệ thống tài khoản riêng.
  - Bác sĩ chỉ đăng nhập D-CARE. Bấm [Đọc] thì sang D-RADS; D-RADS tự tạo tài khoản lần đầu, không có mật khẩu.
  - Chỉ chức danh `DOCTOR` của D-CARE được dùng. Role 2 bên khác nhau, ánh xạ ở D-RADS.
  - Tạm bỏ qua gói D-RADS cho đối tác D-CARE.
  - Được chạy migration trên DB dev của cả 2 bên. D-RADS dùng `103.90.227.173:5432` (21 ca, 47 user); D-CARE dùng `103.90.227.173:5435`.
- Đã viết hợp đồng API v1 và bảng trao đổi dữ liệu.
- Đã khảo sát D-RADS:
  - `patient_diagnose` là ca; trạng thái gồm 1 NEW, 2 CONSULTATION, 3 IN_PROCESSING, 4 READ_DONE, 5 WAIT_VERIFY, 6 VERIFIED.
  - Role D-RADS: 1 Admin, 2 Doctor, 3 Receptionist.
  - Mã loại dịch vụ: `SACĐ` siêu âm, `XQTQ` X-quang, `MSCT` CT, `CMRI` MRI. Mã vùng chụp ví dụ `BUNG_SA`, `NGUC_XQ`.
  - Có sẵn mẫu tích hợp D-SONO (`api/dsono`). Kết quả lấy theo `DsonoService.getResult`.
  - D-RADS còn 1 migration chưa chạy từ trước (`20261123000001-audit-logs-add-export-action.js`), không thuộc việc này. Chỉ chạy migration của việc này bằng `--name`.
- Lưu ý bảo mật đã thấy: `POST /api/partners/verify-token-3rd` không kiểm tra đối tác gọi đến. Chưa sửa, vì không nằm trong luồng mới.

- **D-RADS (Homecare_BE, chưa commit):**
  - Migration `20261221000001-partner-his-integration.js`, chạy riêng bằng `npx sequelize-cli db:migrate --name …`. Đã kiểm tra: 5 bảng mới; `users.email` và `patient_diagnose.CCCD` cho phép trống. Migration audit cũ vẫn chưa chạy.
  - Module `src/modules/partner_integration`:
    - `PartnerHmacGuard` kiểm chữ ký HMAC trên đúng byte body (`bootstrap.ts` giữ `req.rawBody`).
    - `POST /api/partner/v1/read-sessions`: tạo ca + user bác sĩ không mật khẩu, gắn cơ sở của đối tác, cấp mã mở phiên 60 giây.
    - `GET /api/partner/v1/cases/:id`, `POST /api/partner/v1/cases/:id/cancel`.
    - `POST /api/partner-sso/exchange`: đổi mã lấy JWT giống `/auth/login`.
    - `PartnerOutboxService`: 20 giây một vòng, dò ca đổi trạng thái hoặc phiếu đã duyệt bị sửa, gửi sự kiện có ký, thử lại lũy thừa (tối đa 1 giờ, 20 lần).
  - Dùng lại `DsonoService.getResult` (đã export từ `DsonoModule`). Model `users`, `patient_diagnose` cho phép trống `email`, `CCCD`.
  - Unit test chữ ký: 6/6 đạt. `tsc` sạch. Lint các file mới sạch.
  - Đã `npm install` vì `node_modules` cũ thiếu gói sau khi pull. Đã trả lại `package-lock.json`.
- **Cấu hình dev D-RADS** (script `setup-partner.cjs` trong scratchpad, không in khóa):
  - Đối tác `DCARE` id **5**, cơ sở mới "D-CARE (đối tác HIS)" id **666**, ánh xạ role `DOCTOR → 2 (Doctor)`, miễn gói.
  - `webhook_url` = `http://localhost:5000/api/v1/integrations/drads/webhook`, `web_return_url` = `http://localhost:5173/admin/billing/orders`.
  - `.env` D-RADS thêm `PARTNER_WEB_URL=http://localhost:5175`. FE D-RADS chạy cổng 5175 (5173 là D-CARE, 5174 là app-dao-care). Lúc test đầu cuối đã dùng 5174, sau đó chuyển sang 5175.
  - `.env` D-CARE thêm `DRADS_API_URL`, `DRADS_PARTNER_ID`, `DRADS_API_SECRET`, `DRADS_WEBHOOK_SECRET`.
- **D-RADS FE (HomeCare, chưa commit):**
  - Trang `/sso` đổi mã rồi vào `/home/patients-diagnose/:caseId`.
  - Thanh "Mở từ D-CARE · kết quả đã duyệt tự gửi về D-CARE" và nút [Quay lại D-CARE]. Lưu theo tab, xóa khi đăng xuất.

- **D-CARE BE (HIS-BE-DAO-CARE):**
  - Migration `AddExternalIntegrations1784800000000`, chạy bằng `migration:run-named`: 5 bảng.
  - Module `src/modules/integration`:
    - [Đọc]: chỉ chức danh DOCTOR, dịch vụ IMAGING đã thu tiền, dịch vụ đã ánh xạ, kết nối đang bật cho chi nhánh.
    - Webhook có kiểm chữ ký trên `rawBody` (`main.ts` bật `rawBody`) và chống xử lý lặp. Xử lý lỗi thì bỏ đánh dấu đã nhận để lần gửi lại vẫn được xử lý.
    - Ghi kết quả qua `UpdateOrderItemUseCase` (billing export thêm), nên lượt khám tự chuyển trạng thái như khi nhập tay.
    - Job 60 giây gửi hủy còn treo và hỏi lại ca chưa có kết quả sau 10 phút.
    - Màn cấu hình: bật/tắt, chi nhánh, danh mục mã lấy qua API D-RADS, ánh xạ dịch vụ.
  - Test: 464/464 đạt (thêm 4 test chữ ký và định dạng kết quả).
- **D-RADS bổ sung:**
  - `GET /api/partner/v1/catalog`.
  - Mở phiên đọc thì ca MỚI tự sang ĐANG ĐỌC, gán bác sĩ (dùng `ChangeStatusUseCase` của D-RADS). Nếu không, màn đọc chỉ có nút EXIT.
  - Trang `/sso` vào thẳng D-FORM v3: kết quả gửi về lấy từ `doctor_use_formver3`.
  - Test 223/223 đạt. Build FE đạt.
- **D-CARE FE (HIS_FE):**
  - Worklist: nút [Đọc] (thành [Xem] khi đã duyệt), nhãn trạng thái D-RADS, số phiếu, popover "Xem kết quả", tự làm mới 15 giây.
  - Màn Cấu hình → Kết nối D-RADS. Lint file mới sạch, build đạt.
- **Cấu hình dev đã làm:**
  - D-CARE: bật kết nối DRADS cho mọi chi nhánh. Ánh xạ 32/35 dịch vụ IMAGING theo tên (3 dịch vụ nội soi để trống). Đã sửa tay "X-quang cột sống ngực" thành `COTSONG_XQ`.
  - D-RADS: mẫu in id 655 "D-CARE · Chẩn đoán hình ảnh" cho cơ sở 666. Thông tin lấy đúng từ bảng `his.organizations` của D-CARE dev.
- **Test đầu cuối (DB dev thật, Chrome thật cổng 9555):**
  - Gọi thẳng service [Đọc] của D-CARE bằng script, không giả token. Lý do: chưa có tài khoản nhân viên để đăng nhập portal.
  - Dùng bác sĩ E2E `E2EBS01` và chỉ định "X-quang ngực thẳng" `ORD261215-0029` (đã thu tiền, đang PENDING).
  - D-RADS tạo ca 179 với đúng tên, PID, SID `ORD261215-0029-1`, CCCD, X quang / Lồng ngực, và user 127 không email, không mật khẩu, role Doctor, cơ sở 666.
  - Mở link trên Chrome: vào thẳng màn đọc, đăng nhập là "BS. E2E Nguyễn Khám", có thanh "Quay lại D-CARE". Mở lại cùng link thì bị từ chối (mã dùng 1 lần).
  - Sự kiện "Đang đọc" về D-CARE: dòng chỉ định thành `IN_PROGRESS`.
  - Trên D-RADS bấm LƯU (ĐỌC) → ĐỌC XONG → DUYỆT. Sự kiện `case.result_ready` về D-CARE: dòng chỉ định `COMPLETED`, `result_notes` = kết luận, `performed_by` = bác sĩ E2E, `external_order_results` bản 1 có mô tả, kết luận và người đọc.
  - Lỗi gặp và đã sửa:
    - Thiếu CORS cho cổng FE của D-RADS.
    - FE gọi trùng tiền tố `/api/api`.
    - Ca MỚI không có nút đọc.
    - Cơ sở đối tác chưa có mẫu in.
    - `nest --watch` trên Windows để lại tiến trình cũ giữ cổng; nay chạy `node dist` thay cho watch.
  - **Đã dọn dữ liệu test:**
    - Chỉ định `0fd335fd…` trả về PENDING / NONE / không ghi chú / không người thực hiện, đúng như trước.
    - Xóa dòng `external_orders` và các sự kiện đã nhận.
    - Bên D-RADS: xóa mềm ca 179 và phiếu 106, đánh dấu hủy liên kết ca. Giữ user 127 (tài khoản D-RADS của bác sĩ E2E, sẽ dùng lại lần sau).
- **Chưa làm / cần user:**
  - Test giao diện D-CARE (nút [Đọc] trên Worklist, màn Kết nối D-RADS) bằng tài khoản bác sĩ và admin thật. Chưa có tài khoản nhân viên test.
  - Ảnh DICOM: bác sĩ tải lên trong màn đọc. Chưa nối máy chụp gửi thẳng vào D-RADS.
  - `partners.api_secret` và `webhook_secret` đang lưu dạng chữ thường trong DB D-RADS (cần để ký HMAC). Nên mã hóa bằng khóa máy chủ trước khi lên production.
