import {
  acceptsNewFamilies,
  branchLiveStatus,
  countFreeSlots,
  isOpenAt,
  normalizeVnPhone,
  quoteAmount,
  remainingSlots,
  retentionPercent,
  yearsOfExperience,
} from '../website.policies';
import { BRANCH_LIVE_STATUS } from '../../constants/website.constants';

describe('website policies', () => {
  it('lists only slots that start after now and end before closing', () => {
    expect(remainingSlots('08:00', '10:00', '08:40')).toEqual([
      '09:00',
      '09:30',
    ]);
    expect(remainingSlots('08:00', '10:00', '07:00')).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
    ]);
    expect(remainingSlots('bad', '10:00', '07:00')).toEqual([]);
  });

  it('counts a slot as free while bookings stay under the doctor count (at least 1)', () => {
    const slots = ['09:00', '09:30', '10:00'];
    expect(countFreeSlots(slots, { '09:00': 2, '09:30': 1 }, 2)).toBe(2);
    expect(countFreeSlots(slots, { '09:00': 1 }, 0)).toBe(2);
  });

  it('reports open, busy and closed with an estimated wait', () => {
    expect(isOpenAt('08:00', '20:00', '07:59')).toBe(false);
    expect(isOpenAt('08:00', '20:00', '08:00')).toBe(true);
    expect(branchLiveStatus(false, 9)).toEqual({
      status: BRANCH_LIVE_STATUS.CLOSED,
      estimatedWaitMinutes: 0,
    });
    expect(branchLiveStatus(true, 1).status).toBe(BRANCH_LIVE_STATUS.OPEN);
    const busy = branchLiveStatus(true, 5);
    expect(busy.status).toBe(BRANCH_LIVE_STATUS.BUSY);
    expect(busy.estimatedWaitMinutes).toBeGreaterThan(0);
  });

  it('computes experience years only for a sensible start year', () => {
    expect(yearsOfExperience(2010, 2026)).toBe(16);
    expect(yearsOfExperience(null, 2026)).toBeNull();
    expect(yearsOfExperience(2030, 2026)).toBeNull();
  });

  it('computes retention as share of patients with 2+ completed visits', () => {
    expect(retentionPercent([])).toBeNull();
    expect(retentionPercent([1, 2, 3, 1])).toBe(50);
  });

  it('accepts new families until capacity, unless switched off', () => {
    expect(acceptsNewFamilies(true, null, 999)).toBe(true);
    expect(acceptsNewFamilies(true, 200, 199)).toBe(true);
    expect(acceptsNewFamilies(true, 200, 200)).toBe(false);
    expect(acceptsNewFamilies(false, null, 0)).toBe(false);
  });

  it('quotes base price plus extra members, or null when unpriced', () => {
    expect(quoteAmount(null, 100, 1, 4)).toBeNull();
    expect(quoteAmount(1000, 200, 2, 4)).toBe(1400);
    expect(quoteAmount(1000, null, 1, 3)).toBe(1000);
  });

  it('normalises Vietnamese phone numbers', () => {
    expect(normalizeVnPhone('0912 345 678')).toBe('0912345678');
    expect(normalizeVnPhone('+84912345678')).toBe('0912345678');
    expect(normalizeVnPhone('12345')).toBeNull();
  });
});
