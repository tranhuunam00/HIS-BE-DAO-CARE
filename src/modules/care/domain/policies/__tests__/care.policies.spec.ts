import {
  assessMember,
  buildReferralCode,
  coci,
  consecutiveAbnormal,
  generateOtp,
  isAbnormal,
  isReferralClosed,
  isReferralLinkExpired,
  percent,
  shouldRaiseRedAlert,
  thresholdsOf,
  worstTier,
  nextReferralSeq,
  staffDisplayName,
} from '../care.policies';
import {
  ALERT_STATUS,
  REFERRAL_STATUS,
  RISK_TIER,
  VITAL_TYPE,
} from '../../constants/care.constants';

const NOW = new Date('2026-12-14T09:00:00');

describe('care.policies', () => {
  describe('isAbnormal', () => {
    const t = thresholdsOf(null);
    it('huyết áp vượt ngưỡng tâm thu hoặc tâm trương', () => {
      expect(
        isAbnormal(
          { type: VITAL_TYPE.BLOOD_PRESSURE, systolic: 165, diastolic: 85 },
          t,
        ),
      ).toBe(true);
      expect(
        isAbnormal(
          { type: VITAL_TYPE.BLOOD_PRESSURE, systolic: 130, diastolic: 92 },
          t,
        ),
      ).toBe(true);
      expect(
        isAbnormal(
          { type: VITAL_TYPE.BLOOD_PRESSURE, systolic: 120, diastolic: 80 },
          t,
        ),
      ).toBe(false);
    });
    it('dùng ngưỡng cá nhân của BSGĐ', () => {
      const personal = thresholdsOf({
        bpThresholdSys: 130,
        bpThresholdDia: 80,
        glucoseThreshold: 8,
      });
      expect(
        isAbnormal(
          { type: VITAL_TYPE.BLOOD_PRESSURE, systolic: 132, diastolic: 78 },
          personal,
        ),
      ).toBe(true);
      expect(
        isAbnormal({ type: VITAL_TYPE.GLUCOSE, value: 8.5 }, personal),
      ).toBe(true);
    });
    it('đường huyết, mạch, SpO2', () => {
      expect(isAbnormal({ type: VITAL_TYPE.GLUCOSE, value: 13.2 }, t)).toBe(
        true,
      );
      expect(isAbnormal({ type: VITAL_TYPE.GLUCOSE, value: 6.1 }, t)).toBe(
        false,
      );
      expect(isAbnormal({ type: VITAL_TYPE.PULSE, value: 130 }, t)).toBe(true);
      expect(isAbnormal({ type: VITAL_TYPE.PULSE, value: 70 }, t)).toBe(false);
      expect(isAbnormal({ type: VITAL_TYPE.SPO2, value: 91 }, t)).toBe(true);
      expect(isAbnormal({ type: VITAL_TYPE.WEIGHT, value: 90 }, t)).toBe(false);
    });
  });

  it('đếm vượt ngưỡng liên tiếp và phát cảnh báo đỏ ở lần thứ 2', () => {
    expect(
      consecutiveAbnormal([
        { isAbnormal: true },
        { isAbnormal: true },
        { isAbnormal: false },
      ]),
    ).toBe(2);
    expect(shouldRaiseRedAlert([{ isAbnormal: true }])).toBe(false);
    expect(
      shouldRaiseRedAlert([{ isAbnormal: true }, { isAbnormal: true }]),
    ).toBe(true);
    expect(
      shouldRaiseRedAlert([{ isAbnormal: false }, { isAbnormal: true }]),
    ).toBe(false);
  });

  describe('assessMember', () => {
    const base = { openAlerts: [], lastReadingAbnormal: false, now: NOW };
    it('cảnh báo đỏ đang mở → Đỏ', () => {
      const r = assessMember({
        ...base,
        openAlerts: [
          {
            level: RISK_TIER.RED,
            status: ALERT_STATUS.OPEN,
            message: 'HA 165/100',
          },
        ],
      });
      expect(r).toMatchObject({ tier: RISK_TIER.RED, reason: 'HA 165/100' });
    });
    it('cảnh báo đã xử lý không tính', () => {
      const r = assessMember({
        ...base,
        openAlerts: [
          { level: RISK_TIER.RED, status: ALERT_STATUS.RESOLVED, message: 'x' },
        ],
      });
      expect(r.tier).toBe(RISK_TIER.GREEN);
    });
    it('mới ra viện trong 30 ngày → Đỏ', () => {
      const r = assessMember({ ...base, dischargedAt: '2026-12-12' });
      expect(r.tier).toBe(RISK_TIER.RED);
      expect(r.recentDischarge).toBe(true);
      expect(r.reason).toContain('12/12');
    });
    it('quá hạn tái khám > 15 ngày → Vàng', () => {
      const r = assessMember({
        ...base,
        followUpDate: '2026-11-26',
        lastVisitAt: new Date('2026-11-01'),
      });
      expect(r.tier).toBe(RISK_TIER.YELLOW);
      expect(r.overdueDays).toBe(18);
    });
    it('đã tái khám sau hẹn → không quá hạn', () => {
      const r = assessMember({
        ...base,
        followUpDate: '2026-11-26',
        lastVisitAt: new Date('2026-11-27'),
      });
      expect(r.tier).toBe(RISK_TIER.GREEN);
    });
    it('vượt ngưỡng 1 lần → Vàng', () => {
      const r = assessMember({
        ...base,
        lastReadingAbnormal: true,
        lastAbnormalText: 'Huyết áp 150/95 mmHg',
      });
      expect(r.tier).toBe(RISK_TIER.YELLOW);
      expect(r.reason).toContain('150/95');
    });
    it('cảnh báo vàng đang mở', () => {
      const r = assessMember({
        ...base,
        openAlerts: [
          {
            level: RISK_TIER.YELLOW,
            status: ALERT_STATUS.CALLED,
            message: 'Trẻ quá hạn mũi VNNB',
          },
        ],
      });
      expect(r.reason).toBe('Trẻ quá hạn mũi VNNB');
    });
  });

  it('worstTier lấy mức cao nhất', () => {
    expect(worstTier([RISK_TIER.GREEN, RISK_TIER.YELLOW])).toBe(
      RISK_TIER.YELLOW,
    );
    expect(worstTier([RISK_TIER.YELLOW, RISK_TIER.RED])).toBe(RISK_TIER.RED);
    expect(worstTier([])).toBe(RISK_TIER.GREEN);
  });

  it('mã phiếu và OTP', () => {
    expect(buildReferralCode(new Date('2026-12-02'), 481)).toBe('CT-2612-0481');
    expect(generateOtp(() => 0.5)).toBe('555555');
    expect(generateOtp()).toMatch(/^\d{6}$/);
  });

  it('hết hạn liên kết và khép vòng', () => {
    expect(
      isReferralLinkExpired({ accessExpiresAt: new Date('2026-12-13') }, NOW),
    ).toBe(true);
    expect(
      isReferralLinkExpired({ accessExpiresAt: new Date('2026-12-15') }, NOW),
    ).toBe(false);
    expect(isReferralClosed({ status: REFERRAL_STATUS.REVIEWED })).toBe(true);
    expect(isReferralClosed({ status: REFERRAL_STATUS.COUNTER_REFERRED })).toBe(
      false,
    );
  });

  it('percent và COCI', () => {
    expect(percent(78, 100)).toBe(78);
    expect(percent(1, 0)).toBeNull();
    expect(coci([5])).toBe(1);
    expect(coci([1, 1])).toBe(0);
    expect(coci([1])).toBeNull();
  });
});

describe('staffDisplayName & nextReferralSeq', () => {
  it('không lặp danh xưng khi tên đã có', () => {
    expect(staffDisplayName('Lê Thị Mai', 'BS.')).toBe('BS. Lê Thị Mai');
    expect(staffDisplayName('BS. Trần Hữu Nam', 'BS.')).toBe(
      'BS. Trần Hữu Nam',
    );
    expect(staffDisplayName('ThS.BS. Nguyễn Thị Mai', 'BS.')).toBe(
      'ThS.BS. Nguyễn Thị Mai',
    );
    expect(staffDisplayName('Nguyễn Văn Hải', null)).toBe('Nguyễn Văn Hải');
  });
  it('số phiếu kế tiếp lấy theo số lớn nhất', () => {
    expect(nextReferralSeq([])).toBe(1);
    expect(
      nextReferralSeq(['CT-2612-0481', 'CT-2612-0005', 'CT-2612-0490']),
    ).toBe(491);
  });
});
