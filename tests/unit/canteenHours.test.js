import { describe, it, expect } from 'vitest';
import {
  buildPaginationMeta,
  escapeRegex,
  evaluateCanteenStatus,
  formatOpeningHoursLabel,
  formatTime12h,
  normalizeWeeklySchedule,
} from '../../server/utils/canteenHours.js';

describe('canteenHours utilities', () => {
  it('formats 24-hour times to 12-hour labels', () => {
    expect(formatTime12h('08:00')).toBe('8:00 AM');
    expect(formatTime12h('12:30')).toBe('12:30 PM');
    expect(formatTime12h('00:15')).toBe('12:15 AM');
    expect(formatTime12h('20:45')).toBe('8:45 PM');
  });

  it('evaluates regular daytime schedule accurately', () => {
    const canteen = {
      manualStatus: 'auto',
      openingHours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:30', isClosed: false }],
    };

    const mondayMorning = new Date(2026, 0, 5, 10, 0); // Monday 10:00 AM
    const mondayLate = new Date(2026, 0, 5, 21, 0); // Monday 9:00 PM

    expect(evaluateCanteenStatus(canteen, mondayMorning).isOpen).toBe(true);
    expect(evaluateCanteenStatus(canteen, mondayLate).isOpen).toBe(false);
  });

  it('supports overnight schedules across midnight', () => {
    const nightCanteen = {
      manualStatus: 'auto',
      openingHours: [
        { dayOfWeek: 0, openTime: '17:00', closeTime: '01:30', isClosed: false },
        { dayOfWeek: 1, openTime: '17:00', closeTime: '01:30', isClosed: false },
      ],
    };

    const monday1AM = new Date(2026, 0, 5, 1, 0); // Spillover from Sunday night
    const monday2AM = new Date(2026, 0, 5, 2, 0); // Closed after 1:30 AM
    const monday6PM = new Date(2026, 0, 5, 18, 0); // Open Monday evening

    expect(evaluateCanteenStatus(nightCanteen, monday1AM).isOpen).toBe(true);
    expect(evaluateCanteenStatus(nightCanteen, monday2AM).isOpen).toBe(false);
    expect(evaluateCanteenStatus(nightCanteen, monday6PM).isOpen).toBe(true);
  });

  it('honors manualStatus overrides ahead of weekly hours', () => {
    const hours = [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:00', isClosed: false }];
    const monday10AM = new Date(2026, 0, 5, 10, 0);
    const sunday2AM = new Date(2026, 0, 4, 2, 0);

    expect(
      evaluateCanteenStatus({ manualStatus: 'temporarily_closed', openingHours: hours }, monday10AM)
    ).toMatchObject({ isOpen: false, status: 'temporarily_closed', manualOverride: true });

    expect(
      evaluateCanteenStatus({ manualStatus: 'open', openingHours: hours }, sunday2AM)
    ).toMatchObject({ isOpen: true, status: 'open', manualOverride: true });
  });

  it('formats Mon-Sat and Daily opening hour labels cleanly', () => {
    const daily = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      openTime: '07:00',
      closeTime: '21:00',
      isClosed: false,
    }));
    const monSat = [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      openTime: '08:00',
      closeTime: '20:30',
      isClosed: false,
    }));

    expect(formatOpeningHoursLabel(daily)).toBe('Daily, 7:00 AM – 9:00 PM');
    expect(formatOpeningHoursLabel(monSat)).toBe('Mon–Sat, 8:00 AM – 8:30 PM');
  });

  it('normalizes weekly schedule in Monday-Sunday display order', () => {
    const schedule = normalizeWeeklySchedule([
      { dayOfWeek: 1, openTime: '09:00', closeTime: '18:00', isClosed: false },
    ]);
    expect(schedule).toHaveLength(7);
    expect(schedule[0]).toMatchObject({ dayLabel: 'Monday', isClosed: false });
    expect(schedule[6]).toMatchObject({ dayLabel: 'Sunday', isClosed: true, hoursLabel: 'Closed' });
  });

  it('escapes regex metacharacters and builds safe pagination meta', () => {
    expect(escapeRegex('Block C (East)+?')).toBe('Block C \\(East\\)\\+\\?');
    expect(buildPaginationMeta({ page: 2, limit: 10, total: 25 })).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
  });
});
