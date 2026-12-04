import { formatPeriod, isValidPeriod, presetPeriod } from './reportPeriods.js';

describe('presetPeriod', () => {
  const today = new Date(2026, 2, 15); // 15 March 2026

  it('runs from the first of the month to today', () => {
    expect(presetPeriod('thisMonth', today)).toEqual({ from: '2026-03-01', to: '2026-03-15' });
  });

  it('covers the whole previous month, also across a year change', () => {
    expect(presetPeriod('lastMonth', today)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(presetPeriod('lastMonth', new Date(2026, 0, 10))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('starts the last 3 months on the first of the month two months back', () => {
    expect(presetPeriod('last3Months', today)).toEqual({ from: '2026-01-01', to: '2026-03-15' });
    expect(presetPeriod('last3Months', new Date(2026, 1, 3))).toEqual({ from: '2025-12-01', to: '2026-02-03' });
  });

  it('runs from 1 January to today', () => {
    expect(presetPeriod('thisYear', today)).toEqual({ from: '2026-01-01', to: '2026-03-15' });
  });
});

describe('isValidPeriod', () => {
  it('needs both dates, the end not before the start and at most a (leap) year', () => {
    expect(isValidPeriod({ from: '2026-03-01', to: '2026-03-01' })).toBe(true);
    expect(isValidPeriod({ from: '', to: '2026-03-01' })).toBe(false);
    expect(isValidPeriod({ from: '2026-03-02', to: '2026-03-01' })).toBe(false);
    expect(isValidPeriod({ from: '2025-03-01', to: '2026-03-01' })).toBe(true);
    expect(isValidPeriod({ from: '2023-03-02', to: '2024-03-01' })).toBe(true);
    expect(isValidPeriod({ from: '2023-03-01', to: '2024-03-01' })).toBe(false);
  });
});

describe('formatPeriod', () => {
  it('shows the year once within one year and both across a year change', () => {
    expect(formatPeriod('2026-11-01', '2026-11-30')).toBe('01.11. – 30.11.2026.');
    expect(formatPeriod('2025-12-01', '2026-01-31')).toBe('01.12.2025. – 31.01.2026.');
  });
});
