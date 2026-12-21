import { formatResultNotes } from '../drads-integration.service';
import {
  signRequest,
  verifySignature,
} from '../../infrastructure/drads/drads-signature';
import { SIGNATURE_MAX_SKEW_MS } from '../../domain/integration.constants';

describe('Kết nối D-RADS', () => {
  describe('chữ ký webhook', () => {
    const secret = 'webhook-secret';
    const path = '/api/v1/integrations/drads/webhook';
    const body = Buffer.from('{"eventId":"e1"}');
    const now = 1_766_300_000_000;
    const ts = String(now);

    it('chấp nhận đúng chữ ký, từ chối body bị sửa', () => {
      const signature = signRequest(secret, ts, 'POST', path, body);
      expect(
        verifySignature({
          secret,
          timestamp: ts,
          signature,
          method: 'POST',
          path,
          body,
          now,
        }),
      ).toBe(true);
      expect(
        verifySignature({
          secret,
          timestamp: ts,
          signature,
          method: 'POST',
          path,
          body: Buffer.from('{"eventId":"e2"}'),
          now,
        }),
      ).toBe(false);
    });

    it('từ chối khi chưa cấu hình khoá hoặc lệch giờ', () => {
      const signature = signRequest(secret, ts, 'POST', path, body);
      expect(
        verifySignature({
          secret: undefined,
          timestamp: ts,
          signature,
          method: 'POST',
          path,
          body,
          now,
        }),
      ).toBe(false);
      expect(
        verifySignature({
          secret,
          timestamp: ts,
          signature,
          method: 'POST',
          path,
          body,
          now: now + SIGNATURE_MAX_SKEW_MS + 1,
        }),
      ).toBe(false);
    });
  });

  describe('formatResultNotes', () => {
    it('ghi kết luận, đề nghị và người đọc', () => {
      const notes = formatResultNotes({
        version: 2,
        findingsText: 'Gan nhiễm mỡ độ I',
        conclusion: 'Gan nhiễm mỡ độ I',
        recommendation: 'Tái khám sau 6 tháng',
        doctor: {
          fullName: 'Nguyễn Văn A',
          academicTitle: 'ThS.',
          degree: 'BS.',
          externalUserCode: 'NV001',
        },
        approvedAt: null,
      });
      expect(notes).toBe(
        'KẾT LUẬN: Gan nhiễm mỡ độ I\nĐỀ NGHỊ: Tái khám sau 6 tháng\n(D-RADS · ThS. BS. Nguyễn Văn A · bản 2)',
      );
    });

    it('bỏ dòng trống khi thiếu đề nghị / bác sĩ', () => {
      const notes = formatResultNotes({
        version: 1,
        findingsText: '',
        conclusion: 'Bình thường',
        recommendation: '',
        doctor: null,
        approvedAt: null,
      });
      expect(notes).toBe('KẾT LUẬN: Bình thường\n(D-RADS · bản 1)');
    });
  });
});
