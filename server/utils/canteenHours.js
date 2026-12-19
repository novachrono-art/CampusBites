export const DAY_LABELS = Object.freeze([
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]);

export const SHORT_DAY_LABELS = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

/**
 * Escapes user search input before using it in a MongoDB regular expression
 * to prevent regex syntax errors and ReDoS backtracking.
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildPaginationMeta({ page, limit, total }) {
  const safeLimit = Math.max(1, Number(limit) || 20);
  const safeTotal = Math.max(0, Number(total) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeLimit));
  const safePage = Math.max(1, Number(page) || 1);
  return {
    page: safePage,
    limit: safeLimit,
    total: safeTotal,
    totalPages,
  };
}

function parseMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTime12h(hhmm) {
  const minutes = parseMinutes(hhmm);
  if (minutes === null) return hhmm || '';
  const hour24 = Math.floor(minutes / 60);
  const min = minutes % 60;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${suffix}`;
}

/**
 * Checks whether a single opening-hours entry covers the given minute-of-day.
 * Supports overnight shifts (e.g., 17:00 – 01:30).
 */
function isWithinWindow(entry, currentMinutes) {
  if (!entry || entry.isClosed) return false;
  const open = parseMinutes(entry.openTime);
  const close = parseMinutes(entry.closeTime);
  if (open === null || close === null) return false;
  if (open === close) return true; // 24-hour window
  if (close > open) {
    return currentMinutes >= open && currentMinutes < close;
  }
  // Overnight: open on current day from openTime until midnight
  return currentMinutes >= open;
}

function isWithinOvernightSpillover(prevDayEntry, currentMinutes) {
  if (!prevDayEntry || prevDayEntry.isClosed) return false;
  const open = parseMinutes(prevDayEntry.openTime);
  const close = parseMinutes(prevDayEntry.closeTime);
  if (open === null || close === null || close >= open) return false;
  return currentMinutes < close;
}

/**
 * Evaluates live open/closed status for a canteen using manual overrides first,
 * falling back to weekly openingHours evaluated at `now`.
 */
export function evaluateCanteenStatus(canteen, now = new Date()) {
  const manualStatus = canteen?.manualStatus || 'auto';

  if (manualStatus === 'temporarily_closed') {
    return {
      isOpen: false,
      status: 'temporarily_closed',
      statusLabel: 'Temporarily closed',
      manualOverride: true,
    };
  }

  if (manualStatus === 'open') {
    return {
      isOpen: true,
      status: 'open',
      statusLabel: 'Open now',
      manualOverride: true,
    };
  }

  const hours = Array.isArray(canteen?.openingHours) ? canteen.openingHours : [];
  if (hours.length === 0) {
    return {
      isOpen: false,
      status: 'hours_unavailable',
      statusLabel: 'Hours not set',
      manualOverride: false,
    };
  }

  const day = now.getDay();
  const prevDay = (day + 6) % 7;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const todayEntry = hours.find((entry) => entry.dayOfWeek === day);
  const prevEntry = hours.find((entry) => entry.dayOfWeek === prevDay);

  const openNow =
    isWithinWindow(todayEntry, currentMinutes) ||
    isWithinOvernightSpillover(prevEntry, currentMinutes);

  return {
    isOpen: openNow,
    status: openNow ? 'open' : 'closed',
    statusLabel: openNow ? 'Open now' : 'Closed',
    manualOverride: false,
  };
}

/**
 * Builds a concise human-readable hours summary such as "Mon–Sat, 8:00 AM – 8:30 PM"
 * or "Daily, 7:00 AM – 9:00 PM".
 */
export function formatOpeningHoursLabel(openingHours = []) {
  if (!Array.isArray(openingHours) || openingHours.length === 0) {
    return 'Hours not listed';
  }

  const openDays = openingHours
    .filter((entry) => entry && !entry.isClosed)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  if (openDays.length === 0) return 'Closed all week';

  const first = openDays[0];
  const allSame = openDays.every(
    (entry) => entry.openTime === first.openTime && entry.closeTime === first.closeTime
  );

  const timeRange = `${formatTime12h(first.openTime)} – ${formatTime12h(first.closeTime)}`;

  if (allSame && openDays.length === 7) {
    return `Daily, ${timeRange}`;
  }

  if (allSame) {
    const monToSat =
      openDays.length === 6 && openDays.map((d) => d.dayOfWeek).join(',') === '1,2,3,4,5,6';
    if (monToSat) return `Mon–Sat, ${timeRange}`;

    const monToFri =
      openDays.length === 5 && openDays.map((d) => d.dayOfWeek).join(',') === '1,2,3,4,5';
    if (monToFri) return `Mon–Fri, ${timeRange}`;

    const dayList = openDays.map((d) => SHORT_DAY_LABELS[d.dayOfWeek]).join(', ');
    return `${dayList}, ${timeRange}`;
  }

  const today = new Date().getDay();
  const todayEntry = openDays.find((entry) => entry.dayOfWeek === today) || first;
  return `${SHORT_DAY_LABELS[todayEntry.dayOfWeek]}, ${formatTime12h(todayEntry.openTime)} – ${formatTime12h(todayEntry.closeTime)}`;
}

/**
 * Returns a sorted 7-day schedule array (Monday–Sunday order) for canteen detail views.
 */
export function normalizeWeeklySchedule(openingHours = []) {
  const byDay = new Map();
  if (Array.isArray(openingHours)) {
    for (const entry of openingHours) {
      if (entry && Number.isInteger(entry.dayOfWeek)) {
        byDay.set(entry.dayOfWeek, entry);
      }
    }
  }

  const displayOrder = [1, 2, 3, 4, 5, 6, 0];
  return displayOrder.map((dayOfWeek) => {
    const entry = byDay.get(dayOfWeek);
    if (!entry || entry.isClosed) {
      return {
        dayOfWeek,
        dayLabel: DAY_LABELS[dayOfWeek],
        openTime: entry?.openTime || '08:00',
        closeTime: entry?.closeTime || '20:00',
        isClosed: true,
        hoursLabel: 'Closed',
      };
    }
    return {
      dayOfWeek,
      dayLabel: DAY_LABELS[dayOfWeek],
      openTime: entry.openTime,
      closeTime: entry.closeTime,
      isClosed: false,
      hoursLabel: `${formatTime12h(entry.openTime)} – ${formatTime12h(entry.closeTime)}`,
    };
  });
}
