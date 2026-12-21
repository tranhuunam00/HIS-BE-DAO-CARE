# Bàn giao: kết nối D-CARE ↔ D-RADS ↔ D-SONO (21/12/2026)

Tài liệu cho agent làm tiếp. Các tài liệu liên quan:
- Hợp đồng API và bảng trao đổi dữ liệu: [KET-NOI-DRADS.md](./KET-NOI-DRADS.md). Bản sao ở `Homecare_BE/docs/integration/KET-NOI-DCARE.md`, sửa một bên thì sửa cả hai.
- Nhật ký chi tiết từng bước: [KET-NOI-DRADS-NHAT-KY.md](./KET-NOI-DRADS-NHAT-KY.md).
- Script test và cấu hình: [ket-noi-drads-tools/](./ket-noi-drads-tools/).

## 1. Nguyên tắc user đã chốt (bắt buộc giữ)

- **3 phần mềm riêng biệt:**
  - D-CARE (HIS): repo `HIS-BE-DAO-CARE`, `HIS_FE`.
  - D-RADS (đọc CĐHA, PACS): repo `Homecare_BE`, `HomeCare/homecare_fe`.
  - D-SONO (siêu âm): repo `D:/DSONO`, gồm `backend` và `frontend`.
- Chỉ nói chuyện qua API có khóa hoặc chữ ký. Không đọc DB của nhau. Ánh xạ bằng mã, không bằng id nội bộ của bên kia.
- **Mỗi bên giữ hệ thống tài khoản và role riêng.** Bác sĩ chỉ đăng nhập D-CARE. Sang D-RADS và D-SONO đều bằng mã dùng 1 lần, không có mật khẩu. Bên đích tự tạo tài khoản lần đầu.
- Chỉ chức danh `DOCTOR` của D-CARE được bấm [Đọc]. D-RADS ánh xạ role ở bảng `partner_role_mappings` và không bao giờ cấp ADMIN.
- Tạm bỏ qua gói và hạn mức D-RADS cho đối tác D-CARE (`partners.skip_package_check = true`).
- User cho phép chạy migration trên DB dev của D-CARE và D-RADS. Chỉ chạy đúng migration cần, theo tên:
  - D-CARE: `npm run migration:run-named -- <Tên>`.
  - D-RADS: `npx sequelize-cli db:migrate --name <file>`. D-RADS còn 1 migration cũ chưa chạy, `20261123000001-audit-logs-add-export-action.js`, không đụng vào.
- Không dùng tài khoản admin seed. Chưa có tài khoản nhân viên test để đăng nhập portal D-CARE.

## 2. Luồng đã chạy được (test thật ngày 21/12)

```
D-CARE Worklist [Đọc] ─(HMAC)─► D-RADS: tạo ca + user bác sĩ, ca MỚI -> ĐANG ĐỌC, cấp mã 1 lần
   └─ mở tab D-RADS /sso?code=… ─► vào thẳng màn đọc D-FORM v3
        ├─ (X-quang, CT, MRI) đọc → LƯU → ĐỌC XONG → DUYỆT trên D-RADS
        └─ (Siêu âm) bấm [D-SONO] ─► /api/dsono-sso/launch → tab D-SONO ?sso=…
              D-SONO đổi mã (x-dsono-secret), tự tạo bác sĩ DSxxxxx, báo link-doctor về D-RADS,
              kéo worklist, mở thẳng màn khám → Ký trả kết quả → /api/dsono/receive-result → D-RADS (Đã duyệt)
D-RADS outbox (20 giây) ─(HMAC)─► D-CARE webhook → dòng chỉ định IN_PROGRESS / COMPLETED + kết luận
```

Kết quả test (DB dev D-CARE `103.90.227.173:5435`, DB dev D-RADS `103.90.227.173:5432`, DB D-SONO local trong WSL, Chrome thật cổng 9555):

| Ca | Dịch vụ | Kết quả |
|---|---|---|
| D-RADS 179 | X-quang ngực thẳng | Đọc và duyệt trên D-RADS. D-CARE COMPLETED, kết luận "Chụp X quang ngực thẳng không thấy hình ảnh bất thường". |
| D-RADS 180 | Siêu âm bụng (dòng tạm) | Đủ vòng qua D-SONO. D-CARE COMPLETED, kết luận "Hình ảnh gan nhiễm mỡ độ I." kèm mô tả D-SONO. |
| D-RADS 181 | Siêu âm tuyến giáp (dòng tạm) | Kiểm tra lần mở D-SONO đầu tiên vào thẳng màn khám (đã sửa lỗi 404). |

- Kiểm tra từ chối đều đúng:
  - Không chữ ký hoặc sai khóa: 401.
  - Mã dùng lại hoặc hết hạn: 401.
  - Liên kết bác sĩ không phải đối tác: 403.
  - Mã D-SONO sai dạng: 400.
  - Ghi đè mã D-SONO đã có: 409.
- Test tự động:
  - D-CARE BE 464/464.
  - D-RADS BE 223/223.
  - D-RADS FE: services 11/11, build đạt.
  - D-SONO BE 324/324, D-SONO FE 74/74.
  - HIS_FE build đạt.
- **Dữ liệu test đã dọn:**
  - Chỉ định gốc `0fd335fd…` trả về PENDING. 2 dòng tạm đã xóa. Đơn `ORD261215-0029` còn 2 dòng như cũ.
  - D-RADS: ca 179, 180, 181 và các phiếu đã xóa mềm, liên kết ca đã hủy.
- **Giữ lại để dùng tiếp:**
  - Bác sĩ E2E `E2EBS01` (D-CARE) = user D-RADS 127, bác sĩ 98 = D-SONO `DS00006`.

### Lượt test 3 (21/12, chiều): bệnh nhân KHÔNG có CCCD, chạy trên Chrome hiện màn hình

Chi nhánh E2E Cơ sở Cầu Giấy. Tài khoản E2E riêng: `e2e.letan`, `e2e.ketoan`, `e2e.bsmoi`; không dùng admin seed.
Bệnh nhân BN-2026-0081 "E2E BỆNH NHÂN LUỒNG BA", lượt LK261221-0004, phiếu ORD261221-0004.
Ảnh nằm ở `test-screenshots/2026-12-21-full-luong-3/`; ảnh trước/sau của các sửa UI nằm ở `ui/`.

| Kiểm tra | Kết quả |
|---|---|
| Điểm danh bác sĩ | Đạt. Đã sửa thêm: hết nháy "Sẵn sàng điểm danh" trước khi tải xong |
| Tạo hồ sơ không CCCD | Lúc đầu chưa đạt (form bắt CCCD). Đã sửa: không bắt buộc |
| [Đọc] SA → D-RADS ca 186 | Đạt: không 503, có cảnh báo thiếu CCCD (icon và tooltip) |
| D-RADS hiện SĐT | Đạt |
| D-SONO (SSO) | Đạt: ngày sinh đủ 20/07/1990, không tự gán máy, ký xong gửi HIS |
| D-SONO header phiếu đúng cơ sở | Lúc đầu chưa đạt. Đã sửa: header theo phòng của ca |
| Mở lại ca đã ký | Đạt: hiện báo cáo. Đã sửa thêm nút thành "Đã gửi HIS · Ký lại" |
| [Đọc] XQ sau ca SA → ca 187 | Đạt: mở đúng ca XQ. Duyệt với mẫu "XQ ngực thẳng - viêm phế quản" |
| Worklist | Đạt: mặc định "Tất cả", "Làm mới" nhận ngay kết quả SA và XQ |
| Nhập KQ | Đạt: hộp tự đóng sau khi lưu |
| Hoàn thành khám | Đạt: lượt khám chuyển COMPLETED |
| Hủy dòng CĐHA đã mở D-SONO | Đạt: SA tuyến giáp, ca 188. D-CARE CANCELLED → D-RADS xóa mềm ca và đặt `cancelled_at` → D-SONO `cancelled`, mất khoảng 1–2 phút theo chu kỳ đồng bộ |
| App 5174 (390px, 768px) | Đạt: hiện kết quả khám, XQ, SA; ẩn dòng đã hủy; không cuộn ngang |

**Bảng trung gian sau test:**
- D-CARE `external_orders`:
  - `-2` (ca 186) và `-3` (ca 187): VERIFIED, mỗi ca 1 kết quả.
  - `-4` (ca 188): CANCELLED, `cancel_pending=false`.
- D-RADS:
  - `partner_case_links` 8, 9, 10; link 10 có `cancelled_at`.
  - Outbox 16–21 đều đã gửi.
- D-SONO:
  - Đơn 186: completed, báo cáo synced, `his_sync_logs` synced.
  - Đơn 188: cancelled.

**Sửa UI trong lượt này** (ảnh ở `ui/`):
1. Worklist: chữ "Chưa có CCCD" bị cắt chung với họ tên dài. Đã chuyển xuống đầu dòng mã lượt (01).
2. D-SONO: header phiếu in lấy sai cơ sở (02).
3. Worklist: nút "Xem" của ca đã duyệt vẫn còn icon cảnh báo CCCD, và có dấu "—" thừa. Đã bỏ cả hai (03).
4. App: khung kết quả dịch vụ bị bóp. Tên dịch vụ còn một chữ mỗi dòng, kết quả in đậm căn phải và mất xuống dòng. Đã xếp dọc và giữ xuống dòng (04).
5. App: nút icon và tab lọc cao 40–42px. Đã nâng lên 44px (05).
6. D-RADS: lưới thông tin ca lệch cột và chỉ hiện năm sinh. Đã đổi thành 4 cột đều nhau, hiện ngày sinh dd/mm/yyyy (06).
7. D-SONO: ca đã ký vẫn hiện nút "Ký trả kết quả" (07).

**Sự cố môi trường:**
- DB D-CARE từ xa (103.90.227.173:5435) hai lần mất kết nối khoảng 10 phút (EHOSTUNREACH, Connection terminated) rồi tự lên lại.
- Các dev server vite (5173, 5174, 5175, 6002) bị tắt giữa chừng. Đã bật lại.
- **Chưa soi được màn Bệnh án** vì DB chập chờn làm phiên đăng nhập bị đá ra.

**Dữ liệu của phiên khác:** lượt LK261221-0003 (W003, BN-2026-0080) do phiên khác tạo. Tôi không đụng vào.

## 3. Trạng thái code (CHƯA push, CHƯA merge main)

| Repo | Nhánh | Commit (mới nhất trước) | Ghi chú |
|---|---|---|---|
| HIS-BE-DAO-CARE | `feat/ket-noi-drads` | commit docs lượt 3, `e04f75f`, `7ebdb77`, `cc46510` | `docs/dcare/ket-noi-drads-tools/` CỐ Ý không commit: script có thông tin kết nối DB dev |
| HIS_FE | `feat/ket-noi-drads` | `417a556`, `ec270df`, `9b6a306` | — |
| Homecare_BE | `feat/ket-noi-drads` | `face441`, `e26827d` | — |
| HomeCare (homecare_fe) | `feat/ket-noi-drads` | `e43a0ba`, `f38e4d9`, `d3df6dc` | — |
| app-dao-care | `fix/ket-qua-luong-3` (tách từ `main` `dcbe0ba`) | `1db7996` | — |
| DSONO (`D:/DSONO`) | `feat/sso-tu-drads` | `cc2a83f`, `1f9ab5e` | Đã áp các sửa của bản vá `dsono-sua-loi-dong-bo.patch` |

- Lưu ý khi commit: chỉ chạy `eslint --fix` trên **file mình sửa**. Chạy cả thư mục sẽ format lại file khác (đã gặp và đã dọn ở `bootstrap.ts`, `main.ts`, `billing.module.ts`).
- Kiểm `git diff main` trước khi commit.
- Commit D-CARE theo quy ước `[be-agent-…]` / `[fe-agent-…]` và dòng `Co-Authored-By`.
- **Phải hỏi user trước khi push hoặc merge.**

## 4. Cấu hình môi trường đã làm

**D-CARE (DB dev):**
- Migration `AddExternalIntegrations1784800000000` (5 bảng `integration_*`, `external_order*`).
- Kết nối DRADS đang bật cho mọi chi nhánh.
- Ánh xạ 32/35 dịch vụ IMAGING (3 dịch vụ nội soi để trống).
- `.env` có `DRADS_API_URL=http://localhost:3001`, `DRADS_PARTNER_ID=5`, `DRADS_API_SECRET`, `DRADS_WEBHOOK_SECRET`.

**D-RADS (DB dev):**
- Migration `20261221000001-partner-his-integration`, `20261221000002-dsono-launch-codes`.
- Đối tác `DCARE` id 5 (webhook `http://localhost:5000/api/v1/integrations/drads/webhook`, trang quay lại `http://localhost:5173/admin/billing/orders`).
- Cơ sở 666 "D-CARE (đối tác HIS)", mẫu in 655, ánh xạ role `DOCTOR → 2`.
- `.env` có `PARTNER_WEB_URL=http://localhost:5175`, `CORS_ORIGIN` (thêm 5175), `DSONO_SHARED_SECRET`.

**D-SONO (local):**
- Docker Desktop không lên, nên dùng Postgres 14 trong WSL Ubuntu: DB `dsono_db`, user `dsono_user`, cổng 5432 (kết nối bằng `127.0.0.1`, không dùng `localhost` vì bị IPv6).
- Dựng lại DB: `ket-noi-drads-tools/db/dsono-db-reset.sh` và `dsono-db-prereq.sh` (chạy qua PowerShell, lệnh `wsl -d Ubuntu -u postgres -- bash /mnt/c/...`), rồi `DB_HOST=127.0.0.1 DB_PORT=5432 npx tsx src/scripts/run-migration.ts`.
- `D:/DSONO/backend/.env` (gitignored): `PORT=6001`, DB WSL, `HOMECARE_API_URL=http://localhost:3001`, `DSONO_SHARED_SECRET` (trùng D-RADS), `DSONO_AUTH_SECRET`.
- Lưu ý: migration D-SONO không chạy được trên DB trống nếu thiếu dữ liệu mẫu cũ (nguồn HIS_VNPT/VIETTEL/FPT, bác sĩ BS_NAM, phòng ROOM_01..03). Script prereq đã thêm phần này. Nên báo user để sửa migration cho chạy được trên DB mới.

**Cổng chạy local:**

| Dịch vụ | Cổng | Lệnh |
|---|---|---|
| D-CARE BE | 5000 | `npm run build && node dist/main.js` |
| D-CARE FE (HIS_FE) | 5173 | `npm run dev` |
| app-dao-care | 5174 | `npx vite --strictPort` (app bệnh nhân; mật khẩu app BN test lưu ở `test-screenshots/test-accounts.env`) |
| D-RADS BE | 3001 | `npm run build && node dist/src/main.js` |
| D-RADS FE | 5175 | `VITE_DSONO_URL=http://localhost:6002 npx vite --port 5175 --strictPort` |
| D-SONO BE | 6001 | `cd D:/DSONO/backend && npx tsx src/index.ts` |
| D-SONO FE | 6002 | `npx vite --config <ket-noi-drads-tools/db/dsono-vite.config.mjs>`. vite.config gốc proxy về 5000, trùng D-CARE, nên phải dùng config này. |

- **Không dùng `nest start --watch` trên Windows:** khi khởi động lại, tiến trình cũ vẫn giữ cổng và code mới không chạy. Sau mỗi lần sửa BE: dừng tiến trình theo cổng, build, chạy lại.
- Chrome test: `chrome.exe --remote-debugging-port=9555 --user-data-dir=<thư mục profile>`.
  - Script trong `ket-noi-drads-tools/chrome/` dùng `puppeteer-core` (`npm i puppeteer-core` trong một thư mục riêng rồi chạy từ đó).
  - Bấm nút bằng `element.click()` trong `evaluate`.
  - Phải bắt `dialog`: nút DUYỆT của D-RADS hiện `confirm()`, nếu không bắt thì puppeteer bị treo.

## 5. Cách test lại nhanh

1. Chạy đủ 5 dịch vụ ở mục 4.
2. Cần một dòng CĐHA đã thu tiền, đang PENDING. Nếu không có, thêm dòng tạm và nhớ xóa sau khi test.
3. Mở D-RADS bằng script, không giả token. Script gọi thẳng service của D-CARE vì chưa có tài khoản nhân viên để đăng nhập portal:
   `node ket-noi-drads-tools/db/open-read.cjs <user_id bác sĩ D-CARE> <order_item_id> <file nhận launchUrl>`
4. Chrome:
   - `chrome/sso2.cjs <file launchUrl> <ảnh>`: kiểm đăng nhập một chạm vào D-RADS.
   - `chrome/flow-dsono.cjs <file launchUrl> <caseId> <thư mục ảnh>`: chặng D-SONO.
   - `chrome/dsono-act.cjs <ảnh> "Ký trả kết quả"`: bấm nút trong D-SONO.
5. Kiểm DB:
   - D-CARE: `db/dcare-db.cjs`, xem `his.order_items`, `his.external_orders`, `his.external_order_results`.
   - D-RADS: `db/dbr.cjs`, xem `patient_diagnose`, `partner_outbox`.
   - D-SONO: `db/dsono-q.cjs`.
6. Dọn dữ liệu test như mục 2.

## 6. Việc còn lại / cần user quyết

1. **Push/merge:** chưa push, chưa merge repo nào. Phải hỏi user trước.
2. **D-SONO `frontend/src/App.tsx` khoảng 1203 dòng**, vượt giới hạn 500 dòng của skill.md. Chưa tách theo yêu cầu, cần một đợt refactor riêng.
3. **Bệnh nhân xem phiếu PDF / ảnh D-RADS:** xem đề xuất `DE-XUAT-BENH-NHAN-XEM-PHIEU-DRADS.md`. Khuyên dùng: D-RADS tạo PDF khi duyệt, D-CARE kéo bản sao về MinIO private, app xem qua API có kiểm quyền.
4. **Bảo mật MinIO D-CARE:** bucket `his-dao-care` đang để policy công khai đọc. Phải đóng trước khi lưu file y tế.
5. **UI còn thấy nhưng chưa sửa** (nhỏ, hoặc cần quyết định nghiệp vụ):
   - Màn thu ngân có khoảng trắng lớn.
   - Phiếu D-SONO: "Thời gian thực hiện" là giờ mở phiếu chứ không phải giờ khám; địa chỉ/ĐT ở header vẫn là giá trị mẫu của cơ sở 666.
   - D-RADS: ca SA chưa chọn mẫu vẫn hiện sẵn các dòng mô tả XQ phổi (mặc định cũ).
   - App: dòng "· Chủ hộ, 36 tuổi" bị xuống dòng khi tên dài.
   - Màn Bệnh án chưa soi (DB chập chờn).
6. **Lint:** HIS_FE và homecare_fe còn lỗi eslint có sẵn (react-hooks, biến không dùng) ở các file đã chạm. Đây không phải dòng tôi sửa.
7. Ảnh DICOM: bác sĩ vẫn tải lên trong màn đọc. Chưa nối máy chụp gửi thẳng vào D-RADS.
8. Trước production:
   - Mã hóa `partners.api_secret` / `webhook_secret`.
   - Đặt URL thật cho `PARTNER_WEB_URL`, `webhook_url`, `VITE_DSONO_URL`, `HOMECARE_API_URL`.
   - Tạo mẫu in cho cơ sở đối tác trên D-RADS production.
9. Lỗ hổng có sẵn, chưa sửa: `POST /api/partners/verify-token-3rd` của D-RADS không kiểm tra đối tác gọi đến.
10. Đăng nhập thường của D-SONO (email + mật khẩu) vẫn lỗi mở ca lần đầu khi ca chưa về worklist. Mới sửa ở đường đăng nhập một chạm.
