import { describe, expect, it } from 'vitest';
import {
  getKolkataDate,
  getKolkataDateRange,
  getKolkataDayRange,
  getKolkataMonthRange,
} from '../utils/kolkataDate.js';

describe('Asia/Kolkata business date boundaries', () => {
  it('maps a Kolkata day to half-open UTC boundaries', () => {
    const { start, end } = getKolkataDayRange('2026-08-09');

    expect(start.toISOString()).toBe('2026-08-08T18:30:00.000Z');
    expect(end.toISOString()).toBe('2026-08-09T18:30:00.000Z');
    const firstIncludedInstant = new Date('2026-08-08T18:30:00.000Z');
    expect(firstIncludedInstant >= start && firstIncludedInstant < end).toBe(true);
    expect(new Date('2026-08-09T18:30:00.000Z') < end).toBe(false);
  });

  it('derives the Kolkata date across the prior UTC calendar day', () => {
    expect(getKolkataDate(new Date('2026-08-08T20:00:00.000Z'))).toBe('2026-08-09');
  });

  it('builds an inclusive business-date range with an exclusive next-day boundary', () => {
    const { start, end } = getKolkataDateRange('2026-01-31', '2026-02-02');
    expect(start.toISOString()).toBe('2026-01-30T18:30:00.000Z');
    expect(end.toISOString()).toBe('2026-02-02T18:30:00.000Z');
  });

  it.each([
    ['2024-02-15', '2024-01-31T18:30:00.000Z', '2024-02-29T18:30:00.000Z'],
    ['2025-02-15', '2025-01-31T18:30:00.000Z', '2025-02-28T18:30:00.000Z'],
    ['2026-12-20', '2026-11-30T18:30:00.000Z', '2026-12-31T18:30:00.000Z'],
  ])('handles month length and rollover for %s', (date, expectedStart, expectedEnd) => {
    const { start, end } = getKolkataMonthRange(date);
    expect(start.toISOString()).toBe(expectedStart);
    expect(end.toISOString()).toBe(expectedEnd);
  });

  it('rejects invalid business dates and reverse ranges', () => {
    expect(() => getKolkataDayRange('2025-02-29')).toThrow('Invalid business date');
    expect(() => getKolkataDateRange('2026-08-10', '2026-08-09')).toThrow(
      'End date must not precede start date'
    );
  });
});
