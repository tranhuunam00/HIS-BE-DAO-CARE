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
| 11 | Chặng D-RADS ↔ D-SONO: mở một chạm, tự tạo hồ sơ D-SONO | Homecare_BE, HomeCare, DSONO | ✅ |
| 12 | Test đủ vòng D-CARE → D-RADS → D-SONO → D-RADS → D-CARE | 3 phần mềm | ✅ |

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

### 21/12/2026 (chiều): thêm D-SONO vào vòng
- Pull DSONO: repo thật nằm ở `D:/DSONO` (main `b2213e0`). `Desktop/HIS/DSONO` chỉ có vài tệp gốc và các worktree.
- User chọn làm đăng nhập một chạm cho chặng D-RADS → D-SONO. Bác sĩ D-CARE trước đó không vào được D-SONO: D-SONO đòi email, mật khẩu và Mã D-SONO bên D-RADS, cộng với hồ sơ bác sĩ trong DB D-SONO.
- **D-RADS (Homecare_BE):** migration `20261221000002-dsono-launch-codes.js` (đã chạy riêng). `DsonoSsoController` có 3 API: `launch` (JWT), `exchange` và `link-doctor` (khóa `x-dsono-secret`).
- **D-RADS FE:** nút D-SONO xin mã rồi mở `?sso=`, qua hàm `openDsonoWithSso`. Hàm cũ `openDsonoForCase` giữ nguyên, test cũ vẫn đạt.
- **D-SONO:**
  - BE: `POST /api/auth/sso` (công khai, giới hạn tần suất như đăng nhập). Tự tạo bác sĩ trong transaction rồi báo `link-doctor`; lỗi thì rollback.
  - FE: đọc `?sso=` (cả web và deep link), xóa khỏi URL, đăng nhập thay phiên cũ, kéo worklist toàn viện rồi mở thẳng ca. Lỗi thì hiện trên màn đăng nhập.
- **Môi trường local cho D-SONO:**
  - Docker Desktop không lên (engine không trả lời). Dùng Postgres 14 có sẵn trong WSL Ubuntu: DB `dsono_db`, user `dsono_user`, cổng 5432.
  - Chạy `docker/init-db.sql`, rồi migration 001–031. Migration cũ cần vài dữ liệu mẫu chỉ có trên production: nguồn `HIS_VNPT`/`HIS_VIETTEL`/`HIS_FPT`, bác sĩ `BS_NAM`, phòng `ROOM_01..03`. Script nằm trong scratchpad, chỉ dùng cho DB local.
  - `D:/DSONO/backend/.env` (gitignored): cổng 6001, `HOMECARE_API_URL=http://localhost:3001`, các khóa.
  - FE D-SONO chạy cổng 6002 bằng vite config tạm (repo trỏ proxy về 5000, trùng D-CARE). FE D-RADS chạy cổng 5175 với `VITE_DSONO_URL=http://localhost:6002`.
- **Test đủ vòng (Chrome thật, DB dev D-CARE và D-RADS, DB local D-SONO):**
  1. Thêm tạm 1 dòng "Siêu âm bụng tổng quát" (đã thu tiền) vào `ORD261215-0029`. [Đọc] → D-RADS ca 180 (SACĐ / BUNG_SA), ca tự sang Đang đọc với bác sĩ D-CARE.
  2. Link D-RADS → bấm D-SONO → D-SONO đã đăng nhập "BS. E2E Nguyễn Khám" không cần mật khẩu. D-SONO tự tạo bác sĩ `DS00006`, D-RADS ghi `dsono_doctor_code = DS00006`.
  3. D-SONO khám: chọn "Gan nhiễm mỡ" → Ký trả kết quả → "Đã ký số và gửi kết quả về cổng HIS thành công".
  4. D-RADS: ca 180 Đã duyệt, phiếu D-FORM v3 có kết luận "Hình ảnh gan nhiễm mỡ độ I.".
  5. D-CARE: dòng chỉ định COMPLETED, ghi chú kết quả có KẾT LUẬN và ĐỀ NGHỊ, người thực hiện là bác sĩ D-CARE, lưu bản 1 có đủ mô tả từ D-SONO.
  - Lỗi gặp và đã sửa: lần mở đầu D-SONO báo 404 vì ca chưa về worklist. Nay sau khi đăng nhập một chạm, D-SONO kéo worklist trước khi mở ca. Đã test lại với ca 181: mở thẳng màn khám, không lỗi.
  - Kiểm tra từ chối: thiếu khóa 401, mã sai 401, chưa đăng nhập 401, liên kết bác sĩ không phải đối tác 403, mã sai dạng 400, ghi đè mã 409.
  - Test: D-RADS BE 223/223, D-RADS FE (services) 11/11, D-SONO BE 324/324, D-SONO FE 74/74.
  - **Đã dọn:**
    - Xóa 2 dòng chỉ định tạm. `ORD261215-0029` còn 2 dòng như cũ, tổng tiền và trạng thái lượt khám không đổi.
    - Xóa sự kiện đã nhận liên quan.
    - D-RADS: xóa mềm ca 180, 181, phiếu 107 và sono_results 64; hủy liên kết ca.
    - Giữ tài khoản D-RADS user 127 và hồ sơ D-SONO `DS00006` của bác sĩ E2E để dùng lại.
    - DB D-SONO là DB local tạm, xóa được bất cứ lúc nào.

### 21/12/2026 (rà soát lại code đồng bộ)
- **D-CARE:**
  - `applyCaseState`: lỗi giữa chừng rồi gửi lại thì kết quả vẫn ghi được vào chỉ định (trước đây bị kẹt vì trùng bản kết quả).
  - Ngày sinh gửi sang D-RADS không còn lùi 1 ngày do múi giờ.
  - Job đối soát hỏi lại cả ca đã duyệt mà chưa nhận được kết quả.
- **D-RADS:**
  - Hủy ca từ đối tác: xóa mềm ca trong cùng transaction, ca rời worklist D-RADS và D-SONO. Ca đã duyệt vẫn trả 409.
  - Outbox: một ca lỗi không chặn các ca khác.
  - `GET /api/dsono/worklist` trả thêm `dob` (YYYY-MM-DD).
- **D-SONO:** bản vá `ket-noi-drads-tools/dsono-sua-loi-dong-bo.patch`, CHƯA áp vào `D:/DSONO`.
  - Giới tính "Khác" không bị ghi thành "Nam"; dùng ngày sinh đầy đủ.
  - Tự gửi lại kết quả đã ký nhưng D-RADS chưa nhận. Không ghi đè bản D-RADS đã duyệt với kết luận khác.
- Chưa test lại trên trình duyệt: D-CARE BE/FE và D-RADS BE chưa chạy.

### 21/12/2026 (chiều muộn): lượt test 3, bệnh nhân không CCCD, kèm soi UI
- Chạy đủ luồng trên Chrome hiện màn hình ở E2E Cơ sở Cầu Giấy, bằng tài khoản E2E riêng. Chi tiết và bảng đạt/chưa đạt xem mục 2 của `BAN-GIAO-KET-NOI-DRADS-DSONO.md`.
  - Lượt LK261221-0004: SA bụng (ca 186, qua D-SONO), XQ ngực (ca 187, duyệt trên D-RADS), SA tuyến giáp (ca 188, đã hủy).
- **Lỗi mới gặp và đã sửa:**
  - HIS_FE `417a556`:
    - Form bệnh nhân bắt buộc CCCD.
    - Điểm danh nháy "Sẵn sàng điểm danh".
    - Cảnh báo CCCD bị cắt; icon cảnh báo trên nút "Xem".
  - DSONO `cc2a83f`:
    - Header phiếu theo phòng của ca.
    - Ca đã ký hiện "Đã gửi HIS · Ký lại".
  - homecare_fe `e43a0ba`: ngày sinh đầy đủ, lưới thông tin ca thẳng cột.
  - app-dao-care `1db7996` (nhánh `fix/ket-qua-luong-3`): khung kết quả dịch vụ, nút 44px.
- **Hủy dòng CĐHA đã mở D-SONO:** D-CARE → D-RADS (xóa mềm, `cancelled_at`) → D-SONO `cancelled`. Mất khoảng 1–2 phút.
- **Test:**
  - homecare_fe vitest 212 đạt, 2 bỏ qua; build OK.
  - DSONO FE: vitest 81/81, tsc sạch, build OK.
  - HIS_FE build OK; app-dao-care build OK.
- **Khảo sát** cho bệnh nhân xem phiếu/ảnh D-RADS: `DE-XUAT-BENH-NHAN-XEM-PHIEU-DRADS.md` (chưa code).
- **Sự cố môi trường:**
  - DB D-CARE từ xa mất kết nối 2 lần, mỗi lần khoảng 10 phút.
  - Dev server vite bị tắt, đã bật lại.

### 21/12/2026 (tối): bệnh nhân xem phiếu PDF (phương án C) + dọn lỗi tồn
- **Phiếu PDF:**
  - D-RADS sinh PDF khi duyệt, lưu `partner_case_reports` theo phiên bản (Homecare_BE `4cfea62`).
  - `result_ready` kèm `attachments`; D-CARE tải về bucket MinIO **riêng tư** `his-dao-care-private`, ghi `external_order_attachments` (D-CARE `c767d10`).
  - App gọi `GET /visits/:id/services/:itemId/report-pdf` lấy link ký tạm 5 phút; nút "Xem phiếu kết quả" (app `521cc73`).
- **Header phiếu thật:**
  - D-CARE gửi cơ sở chỉ định (D-CARE `ed00376`).
  - D-RADS điền địa chỉ/SĐT phòng khám khi còn trống (Homecare_BE `1c19036`).
  - D-SONO nhận địa chỉ/SĐT, xóa giá trị mẫu (migration 034), ca cũ cũng cập nhật (DSONO `79bbdfb`, `ed90d56`).
  - "Thời gian thực hiện" = giờ ký.
- **Khác:**
  - Tách `App.tsx` D-SONO 1208 → 497 dòng (DSONO `1654574`).
  - Màn thu ngân gọn, hết cuộn ngang (HIS_FE `f12c2df`).
- **Test Chrome:**
  - Mở lại XQ 187 từ D-CARE → sửa đề nghị → duyệt lại.
  - SA 186 sửa + ký lại trên D-SONO.
  - Cả 2 sinh PDF v2, về D-CARE; bệnh nhân lượt 3 mở được trong app.
  - Bệnh nhân khác 403, URL bucket trần 403, link quá 5 phút 403 "Request has expired".
  - Ảnh + log: `test-screenshots/2026-12-21-xem-phieu/`.
- **MinIO:**
  - Server 103.90.227.173:9005 dùng chung với dự án khác (bucket `edu` cũng đọc công khai).
  - Bucket `his-dao-care` vẫn công khai (chưa đổi policy).
  - Ảnh triệu chứng, tệp chat, giấy ra viện đối tác vẫn lưu ở bucket công khai: chờ quyết định chuyển sang bucket riêng tư.
