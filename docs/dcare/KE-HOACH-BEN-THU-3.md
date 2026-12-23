+# Kế hoạch tích hợp bên thứ ba

Lập ngày 23/12/2026. Tài liệu này liệt kê các module cần kết nối với dịch vụ bên ngoài (thanh toán, tin nhắn, hóa đơn, Bộ Y tế, BHYT, máy xét nghiệm…). Mỗi module ghi rõ: hiện có gì, cần làm gì, cần ai quyết định hoặc cung cấp gì, và ước lượng công.

Ước lượng tính bằng **ngày công của 1 lập trình viên**, chưa gồm thời gian chờ đối tác cấp tài khoản hay duyệt mẫu.

---

## 1. Quyết định

| #   | Quyết định | Trạng thái |
| --- | --- | --- |
| Q1  | **Gói A: tự xây HIS hay thuê HIS SaaS** (xem [YEU-CAU.md](./YEU-CAU.md) mục 1) | ✅ **Chốt 23/12/2026: tự xây HIS.** Toàn bộ liên thông pháp lý (nhóm C) do ta làm. |
| Q2  | **Chọn nhà cung cấp và ký hợp đồng** cho từng dịch vụ (cổng thanh toán, SMS/Zalo, hóa đơn điện tử, chữ ký số) | Chưa chốt. Không có tài khoản thật thì chỉ làm được đến môi trường thử (sandbox). |
| Q3  | **Các cơ sở có khám BHYT không?** | Chưa chốt. Nếu không, bỏ C3 (XML BHYT, 15–20 ngày công). |

---

## 2. Hiện trạng

| Dịch vụ                                                           | Đã có                                                                                | Còn thiếu                                                                                                                                                                                                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D-RADS / D-SONO (đọc ảnh)                                         | ✅ Chạy production: tạo ca, SSO, nhận kết quả qua webhook, outbox gửi lại            | DICOM (đã quyết định để sau)                                                                                                                                                                                                         |
| Firebase (thông báo đẩy)                                          | Backend gửi được (`fcm-push.service.ts`, bật khi có `FIREBASE_SERVICE_ACCOUNT_JSON`) | **App chưa bao giờ đăng ký token**: `registerPushToken` có trong `api.js` nhưng không nơi nào gọi; chưa cài plugin push, chưa có `google-services.json`. Vì vậy nhắc thuốc, lịch khám tại nhà, mời đánh giá chỉ tới khi app đang mở. |
| Email                                                             | Gmail OAuth (`mail.service.ts`): mã xác thực cho bệnh nhân                           | —                                                                                                                                                                                                                                    |
| Đăng nhập Google                                                  | ✅                                                                                   | —                                                                                                                                                                                                                                    |
| Video (TURN)                                                      | ✅ coturn trên VPS                                                                   | —                                                                                                                                                                                                                                    |
| MinIO (lưu file)                                                  | ✅ bucket public                                                                     | Quyết định tạm giữ (23/12/2026)                                                                                                                                                                                                      |
| Thanh toán                                                        | Thu ngân ghi nhận Tiền mặt / Chuyển khoản / Thẻ, **đối soát tay**                    | Cổng thanh toán, QR động, tự xác nhận đã nhận tiền                                                                                                                                                                                   |
| SMS / Zalo                                                        | Không có                                                                             | Quyết định 23/12/2026: chưa làm                                                                                                                                                                                                      |
| Hóa đơn điện tử, đơn thuốc quốc gia, ký số, BHYT, LIS/PACS, VNeID | Không có                                                                             | Làm theo lộ trình mục 3, 4                                                                                                                                                                                                           |

Khung dùng lại: bảng `integration_systems` (bật/tắt theo chi nhánh) và `integration_mappings` (mã nội bộ ↔ mã bên ngoài) đã có trong module `integration`, đang dùng cho D-RADS.

---

## 3. Lộ trình

### Giai đoạn 0 – Nền tảng tích hợp chung (4–5 ngày)

Làm một lần, mọi module sau dùng chung, rút kinh nghiệm từ kết nối D-RADS:

- **Cấu hình theo nhà cung cấp** trong `integration_systems`: thêm cột cấu hình (URL, mã đối tác, chế độ sandbox/thật) và **khóa bí mật được mã hóa** khi lưu DB (dùng lại cách của D-RADS: AES-256-GCM, khóa giải mã nằm trong biến môi trường, xem `partner-secret-crypto.ts` bên Homecare_BE).
- **Bảng nhật ký gọi ra/gọi vào** (`integration_logs`): request, response, mã lỗi, thời gian, để tra soát khi đối tác khiếu nại.
- **Outbox gửi lại** dùng chung (như D-RADS): lỗi mạng thì gửi lại có giãn cách, quá số lần thì báo admin.
- **Webhook vào**: kiểm chữ ký, chống gửi trùng (idempotency key).
- **Màn "Kết nối bên thứ ba"** trên portal admin: bật/tắt, nhập khóa, nút "Kiểm tra kết nối", xem nhật ký.

### Nhóm A – Làm được ngay, không phụ thuộc Q1, Q2

| #   | Module                                       | Việc cần làm                                                                                                                                                                                                              | Cần cung cấp                                                                                       | Công |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---- |
| A1  | **Thông báo đẩy trên điện thoại (Firebase)** | Cài `@capacitor/push-notifications`; xin quyền và gọi `registerPushToken` sau khi đăng nhập; xoá token khi đăng xuất; bấm thông báo mở đúng màn; thêm cấu hình iOS (APNs). Test trên máy thật: nhắc thuốc khi app đã tắt. | Project Firebase, `google-services.json` (Android), khóa APNs (iOS, cần tài khoản Apple Developer) | 3–4  |

**Nên làm A1 trước tiên**: tính năng nhắc uống thuốc, lịch khám tại nhà, mời đánh giá đã xong nhưng hiện chỉ hiện khi bệnh nhân đang mở app.

### Nhóm B – Cần hợp đồng với nhà cung cấp (Q2)

| #   | Module                                      | Việc cần làm                                                                                                                                                                                                                                           | Lựa chọn nhà cung cấp                                                                                       | Công         |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------ |
| B1  | **Thanh toán QR động + tự đối soát**        | Sinh QR VietQR theo đúng số tiền và mã lượt khám; nhận webhook ngân hàng báo có tiền → tự chuyển hóa đơn sang Đã thu; màn đối soát cuối ngày cho thu ngân. Dùng cho thu ngân tại quầy và thanh toán trên app (đặt lịch, gói thành viên, khám tại nhà). | PayOS, SePay, Casso (đọc giao dịch tài khoản ngân hàng, phí thấp) hoặc VNPay (cổng thẻ, phí theo giao dịch) | 6–8          |
| B2  | **Ví/cổng thẻ trên app** (nếu cần ngoài QR) | Thanh toán thẻ/ví ngay trong app, hoàn tiền khi huỷ lịch.                                                                                                                                                                                              | VNPay, MoMo                                                                                                 | 5–6 mỗi cổng |
| B3  | **SMS / Zalo ZNS** (mục 1.10)               | Xác nhận và nhắc lịch hẹn, OTP đặt lịch không cần tài khoản, gửi link kết quả. Ưu tiên Zalo ZNS (rẻ hơn), SMS khi không gửi được Zalo. Mẫu tin phải đăng ký và chờ duyệt trước.                                                                        | Zalo OA + ZNS; SMS brandname (eSMS, SpeedSMS, Viettel, VNPT)                                                | 5–6          |
| B4  | **Hóa đơn điện tử**                         | Xuất hóa đơn khi thu tiền, gửi email/app cho bệnh nhân, huỷ/điều chỉnh hóa đơn. Bắt buộc theo NĐ 123/2020.                                                                      | VNPT, Viettel S-Invoice, MISA meInvoice, BKAV                                                               | 6–8          |

### Nhóm C – Liên thông pháp lý của HIS (làm vì đã chọn tự xây HIS)

| #   | Module                    | Việc cần làm                                                                                                                                  | Đối tác / căn cứ                                   | Công  |
| --- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----- |
| C1  | **Đơn thuốc quốc gia**    | Gửi đơn thuốc sau khi bác sĩ ký lên cổng Đơn thuốc quốc gia, lưu mã đơn, in mã trên đơn; cần mã liên thông cơ sở và bác sĩ.                   | Cổng donthuocquocgia.vn (TT 27/2021, QĐ 808)       | 6–8   |
| C2  | **Ký số bệnh án**         | Hiện nút "Ký số & hoàn tất" chỉ khóa bệnh án, chưa ký số thật. Cần ký bằng chữ ký số của bác sĩ (USB token hoặc ký số từ xa), lưu file đã ký. | Viettel-CA, VNPT SmartCA, FPT-CA (TT 13/2025)      | 8–10  |
| C3  | **Xuất XML BHYT**         | Xuất dữ liệu khám chữa bệnh theo bảng XML 1–15 lên cổng giám định BHYT. Cần danh mục dịch vụ, thuốc theo mã BHYT.                             | Cổng giám định BHXH (QĐ 130/QĐ-BYT)                | 15–20 |
| C4  | **LIS – máy xét nghiệm**  | Gửi chỉ định xuống máy, nhận kết quả tự động về kết quả CLS (thay nhập tay).                                                                  | HL7 v2 / ASTM qua phần mềm trung gian của hãng máy | 10–15 |
| C5  | **PACS / DICOM**          | Lưu và xem ảnh DICOM (đã quyết định để sau; liên quan D-RADS, D-SONO).                                                                        | Orthanc (mã nguồn mở) hoặc PACS thuê, DICOMweb     | 10–15 |
| C6  | **VNeID / CCCD gắn chip** | Đọc CCCD tại quầy tiếp đón để điền hồ sơ; đăng nhập/định danh qua VNeID (cần cấp phép).                                                       | Đầu đọc CCCD; Trung tâm RAR – Bộ Công an           | 5–8   |

---

## 4. Thứ tự đề xuất

Ưu tiên việc bắt buộc theo pháp luật khi cơ sở thu tiền và kê đơn (hóa đơn, đơn thuốc quốc gia, ký số), sau đó tới việc giảm nhập tay (LIS), cuối cùng là phần đã quyết định để sau (PACS).

| Thứ tự | Việc | Công | Điều kiện bắt đầu |
| --- | --- | --- | --- |
| 1 | A1 Thông báo đẩy | 3–4 | Có project Firebase |
| 2 | Giai đoạn 0 nền tảng chung | 4–5 | — |
| 3 | B4 Hóa đơn điện tử | 6–8 | Chọn nhà cung cấp, có mã số thuế và tài khoản thử |
| 4 | C1 Đơn thuốc quốc gia | 6–8 | Mã liên thông cơ sở và bác sĩ trên cổng |
| 5 | B1 Thanh toán QR + đối soát | 6–8 | Chọn nhà cung cấp, có tài khoản sandbox |
| 6 | C2 Ký số bệnh án | 8–10 | Chọn nhà cung cấp chữ ký số, cấp chứng thư cho bác sĩ |
| 7 | C3 XML BHYT | 15–20 | Chỉ khi Q3 = có khám BHYT; có danh mục mã BHYT |
| 8 | C4 LIS – máy xét nghiệm | 10–15 | Danh sách máy và phần mềm trung gian của hãng |
| 9 | C6 Đọc CCCD tại quầy | 3–4 (riêng CCCD) | Mua đầu đọc; phần VNeID chờ cấp phép |
| 10 | B3 SMS / Zalo ZNS | 5–6 | Đổi quyết định 1.10; có Zalo OA, mẫu tin được duyệt |
| 11 | C5 PACS / DICOM | 10–15 | Đã quyết định để sau |

| Phạm vi | Công |
| --- | --- |
| Bắt buộc pháp lý + nền tảng (thứ tự 1–4 và 6) | khoảng **27–35 ngày công** |
| Toàn bộ thứ tự 1–11 (không tính B2) | khoảng **76–103 ngày công** |

## 5. Quy tắc chung cho mọi module

- Mỗi nhà cung cấp là một `system_code` trong `integration_systems`, **tắt mặc định**, bật theo chi nhánh.
- Khóa bí mật không ghi vào mã nguồn hay `docker-compose`; lưu mã hóa trong DB hoặc biến môi trường trên VPS.
- Luôn có chế độ sandbox và test tự động với dịch vụ giả lập (như các test D-RADS hiện có).
- Lỗi phía đối tác không được chặn nghiệp vụ chính: thu ngân vẫn thu được, bác sĩ vẫn kê đơn được; việc gửi đi nằm trong outbox và gửi lại sau.
- Ghi nhật ký mọi lần gọi để đối soát.
