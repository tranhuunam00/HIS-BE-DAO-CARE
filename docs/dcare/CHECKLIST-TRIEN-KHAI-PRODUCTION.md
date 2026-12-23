# Checklist triển khai production – D-CARE, D-RADS, D-SONO

> Viết ngày 23/12/2026 cho đợt `feat/hoan-thien-tien-do`. Người viết chưa có quyền vào server production, nên đây là danh sách việc cho người triển khai tự làm và đánh dấu.
> Lưu ý: push lên `main` sẽ tự deploy cả 3 sản phẩm. Homecare_BE chạy `npm run db:migrate`, tức là chạy **mọi** migration đang chờ.

## 0. Trước khi merge

- [ ] Sao lưu DB của D-CARE (schema `his`) và D-RADS.
- [ ] Kiểm tra D-RADS production còn migration cũ nào chưa chạy: `npx sequelize-cli db:migrate:status`. Trên dev vẫn còn `20261123000001-audit-logs-add-export-action.js` chưa chạy. Production phải chạy được migration này, hoặc phải quyết định trước khi deploy.
- [ ] Tạo khóa mã hóa secret đối tác cho D-RADS (xem mục 2) và lưu vào kho bí mật. **Mất khóa này là mất secret đối tác.**

## 1. D-CARE (HIS-BE-DAO-CARE, HIS_FE, app-dao-care)

### 1.1. Migration mới (chạy theo thứ tự)

| Migration | Nội dung |
|---|---|
| `1785000000000-AddAppointmentVisitMode` | Cột hình thức khám trên lịch hẹn. Lịch hẹn cũ được điền lại theo tiền tố trong ghi chú. |
| `1785000000001-AddFollowUpAppointment` | Liên kết bệnh án với lịch tái khám tự tạo. |
| `1785000000002-AddOrderItemAttachments` | Tệp kết quả CLS (PDF/ảnh) của từng dịch vụ. |
| `1785000000003-PostVisitFollowUp` | Gọi hỏi thăm 48h, nhật ký nhắc thuốc, đánh giá theo lượt khám. |
| `1785000000004-TelehealthConsent` | Danh mục bệnh khám từ xa (17 mục gợi ý) và bản ghi đồng ý. |
| `1785000000005-HomeVisits` | Yêu cầu / chuyến đi tại nhà và kế hoạch chăm sóc nhiều buổi. |

- Migration **tự chạy khi deploy**: `docker-compose.prod.yml` đặt `DATABASE_MIGRATIONS_RUN=true`, container khởi động sẽ chạy mọi migration còn thiếu trong 1 transaction (lỗi thì rollback và container không lên).
- [ ] Kiểm tra sau khi chạy: `SELECT name FROM his.migrations WHERE name LIKE '%1785%'` trả đủ 6 dòng.
- Cả 6 migration đã chạy thật trên DB dev `dao_edu_db` ngày 23/12/2026, không lỗi.

### 1.2. Biến môi trường

| Biến | Việc cần làm |
|---|---|
| `POST_VISIT_JOB_DISABLED` | Để trống trên **đúng 1** cụm chạy tác vụ nền (nhắc thuốc, việc gọi 48h, mời đánh giá). Nhiều tiến trình cùng chạy vẫn an toàn vì DB chặn trùng, nhưng chỉ cần 1 tiến trình. Đặt `true` trên máy dev và các công cụ script. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Bắt buộc nếu muốn đẩy thông báo lên điện thoại (nhắc thuốc, lịch tại nhà, mời đánh giá). Thiếu biến này thì chỉ báo được khi app đang mở. |
| `TURN_URLS`, `TURN_SECRET` (hoặc `TURN_USERNAME`/`TURN_CREDENTIAL`), `TURN_HOST`, `TURN_TTL_SECONDS` | Gọi video qua 4G/NAT. Kiểm tra lại sau khi deploy. |
| `MINIO_PRIVATE_BUCKET_NAME` | Bucket riêng tư cho phiếu PDF D-RADS và tệp kết quả CLS. Mặc định `<MINIO_BUCKET_NAME>-private`, app tự tạo, không gắn policy công khai. |
| `DRADS_API_URL`, `DRADS_PARTNER_ID`, `DRADS_API_SECRET`, `DRADS_WEBHOOK_SECRET` | Trỏ về D-RADS production. Hai secret phải trùng với `partners.api_secret` / `webhook_secret` bên D-RADS. |
| `CORS_ORIGIN_WHITELIST` | Thêm domain thật của portal và website. |
| `DATABASE_MIGRATIONS_RUN` | Production: đã bật sẵn trong `docker-compose.prod.yml`. Máy dev: để trống (tránh ghi lên DB dùng chung). |

### 1.3. Việc trên giao diện sau khi deploy

- [ ] Quản trị viên vào **Khám từ xa & Chat → Danh mục bệnh khám từ xa** và rà 17 mục gợi ý theo quy định hiện hành. Từ bản này, người bệnh phải chọn 1 bệnh trong danh mục và đồng ý điều khoản trước khi gọi bác sĩ.
- [ ] Vào **Nội dung website → tab Hồ sơ công khai** và đặt **Sức chứa hộ** cho từng bác sĩ gia đình. Gán hộ vượt định mức sẽ bị chặn (mục 2.2).
- [ ] Kiểm tra CMS có đủ quy trình `SOP-KCB-02`, `SOP-DV-01`…`SOP-DV-05` (đang bật). Checklist của chuyến đi tại nhà lấy từ các bước của các quy trình này. Thiếu quy trình thì dùng 4 bước tối thiểu.
- [ ] Phân quyền: trang **Khám & dịch vụ tại nhà** mở cho bác sĩ, điều dưỡng, kỹ thuật viên, lễ tân và quản trị. Phân công đội cần quyền `visit:write`; lập kế hoạch nhiều buổi cần quyền `visit:exam`.

### 1.4. MinIO

- Bucket công khai `his-dao-care` **tạm thời giữ nguyên** theo quyết định ngày 23/12. Tệp y tế mới (phiếu PDF, kết quả CLS) đã nằm ở bucket riêng tư và chỉ mở qua link tạm 5 phút.

## 2. D-RADS (Homecare_BE, homecare_fe)

### 2.1. Mã hóa secret đối tác (mới)

1. [ ] Tạo khóa: `openssl rand -base64 32`, rồi đặt `PARTNER_SECRET_KEY=<khóa>` trong `.env` của Homecare_BE.
2. [ ] Deploy bản mới. Bản này vẫn đọc được secret bản rõ cũ, nên kết nối với D-CARE không bị gián đoạn.
3. [ ] Xem trước: `node scripts/encrypt-partner-secrets.js`
4. [ ] Mã hóa: `node scripts/encrypt-partner-secrets.js --apply`
5. [ ] Kiểm tra: `SELECT id, left(api_secret, 7), left(webhook_secret, 7) FROM partners` phải ra `enc:v1:`. Sau đó mở thử 1 ca từ D-CARE (bấm [Đọc]) và chờ webhook trả kết quả về.
6. [ ] Đối tác mới tạo sau này cũng phải chạy lại bước 4.

### 2.2. `POST /api/partners/verify-token-3rd` (luồng token kết nối cũ)

- Endpoint nhận 1 trong 2: chữ ký HMAC của đối tác (`X-Partner-Id`, `X-Timestamp`, `X-Signature` bằng `api_secret`; token phải thuộc đúng đối tác ký), hoặc JWT của người dùng D-RADS đã đăng nhập (nút **Kiểm tra kết nối** ở trang Đối tác). Khách không có cả hai bị 401.
- D-CARE và D-SONO **không** gọi endpoint này, nên luồng D-CARE ↔ D-RADS ↔ D-SONO chạy mặc định, không cần đặt thêm biến nào (đã test cả vòng ngày 23/12/2026).
- [ ] Chỉ khi có đối tác **bên ngoài** đang gọi endpoint này mà chưa ký được: tạm đặt `PARTNER_VERIFY_TOKEN_ALLOW_UNSIGNED=true` và hẹn ngày tắt.

### 2.3. URL và dữ liệu

- [ ] `PARTNER_WEB_URL`: domain web D-RADS thật, dùng để tạo link mở phiên đọc.
- [ ] `partners.webhook_url` của D-CARE: `https://<api D-CARE>/api/v1/integrations/drads/webhook`.
- [ ] `VITE_DSONO_URL` (homecare_fe): domain D-SONO thật.
- [ ] Tạo **mẫu in** cho cơ sở đối tác D-CARE trên D-RADS production. Thiếu mẫu in thì màn đọc không lưu được kết quả.
- [ ] `partner_role_mappings` cho D-CARE, ví dụ `DOCTOR → 2`.
- [ ] `PARTNER_OUTBOX_DISABLED`: để trống trên đúng 1 tiến trình.

## 3. D-SONO

- [ ] `HOMECARE_API_URL`: API D-RADS thật.
- [ ] `DSONO_SHARED_SECRET` trùng với secret D-RADS dùng cho cổng `api/dsono`. Đặt `DSONO_AUTH_SECRET` riêng, ngẫu nhiên.
- [ ] Sau khi deploy, kiểm tra: đăng nhập bằng email + mật khẩu, rồi mở 1 ca vừa tạo bên D-RADS mà chưa về worklist. Ca phải vào thẳng màn khám, không báo "không tìm thấy" (đã sửa ở bản này).

## 4. Kiểm tra sau triển khai (smoke test)

- [ ] Đặt lịch từ app với hình thức "Từ xa". Portal lọc theo hình thức khám phải thấy lịch đó.
- [ ] Hoàn tất bệnh án có ngày tái khám. Lịch tái khám phải tự xuất hiện.
- [ ] Tải tệp PDF kết quả cho 1 dịch vụ CLS. App mở được tệp, và link hết hạn sau 5 phút.
- [ ] Kết thúc 1 lượt khám. Trong vòng 5 phút, app nhận lời mời đánh giá, và trang **Gọi hỏi thăm sau khám** có việc với hạn +48h.
- [ ] App gửi yêu cầu tại nhà có tick 1 dấu hiệu cấp cứu. Màn hình phải hiện nút "Gọi 115", và portal thấy yêu cầu ở tab "Cấp cứu".
- [ ] Gửi yêu cầu tại nhà bình thường, phân công đội, rồi bấm Lên đường → Đã đến → tick checklist → Hoàn tất. App phải nhận thông báo ở mỗi bước.
- [ ] App gọi bác sĩ từ xa. App phải đòi chọn bệnh + đồng ý trước, và bác sĩ phải thấy "Lý do khám".
