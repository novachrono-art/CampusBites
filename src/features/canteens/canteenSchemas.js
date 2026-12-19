import { z } from 'zod';

export const DAY_SCHEDULE_ORDER = [
  { dayOfWeek: 1, label: 'Monday', short: 'Mon' },
  { dayOfWeek: 2, label: 'Tuesday', short: 'Tue' },
  { dayOfWeek: 3, label: 'Wednesday', short: 'Wed' },
  { dayOfWeek: 4, label: 'Thursday', short: 'Thu' },
  { dayOfWeek: 5, label: 'Friday', short: 'Fri' },
  { dayOfWeek: 6, label: 'Saturday', short: 'Sat' },
  { dayOfWeek: 0, label: 'Sunday', short: 'Sun' },
];

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidOptionalHttpsUrl(value) {
  if (!value || !String(value).trim()) return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildDefaultOpeningHours(existingHours = []) {
  const byDay = new Map();
  if (Array.isArray(existingHours)) {
    for (const entry of existingHours) {
      if (entry && Number.isInteger(entry.dayOfWeek)) {
        byDay.set(entry.dayOfWeek, entry);
      }
    }
  }

  return DAY_SCHEDULE_ORDER.map(({ dayOfWeek }) => {
    const found = byDay.get(dayOfWeek);
    if (found) {
      return {
        dayOfWeek,
        openTime: found.openTime || '08:00',
        closeTime: found.closeTime || '20:30',
        isClosed: Boolean(found.isClosed),
      };
    }
    return {
      dayOfWeek,
      openTime: '08:00',
      closeTime: '20:30',
      isClosed: dayOfWeek === 0,
    };
  });
}

const openingHourFormSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().regex(TIME_24H_REGEX, 'Use HH:MM format'),
  closeTime: z.string().regex(TIME_24H_REGEX, 'Use HH:MM format'),
  isClosed: z.boolean(),
});

export const adminCanteenFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Canteen name must be at least 2 characters.')
    .max(80, 'Canteen name cannot exceed 80 characters.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => !value || SLUG_REGEX.test(value), {
      message: 'Use lowercase letters, numbers, and hyphens only.',
    }),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters.'),
  campusLocation: z
    .string()
    .trim()
    .min(2, 'Campus location must be at least 2 characters.')
    .max(160, 'Campus location cannot exceed 160 characters.'),
  campusZone: z.string().trim().max(80, 'Campus zone cannot exceed 80 characters.'),
  coverImageUrl: z
    .string()
    .trim()
    .max(500, 'Image URL is too long.')
    .refine(isValidOptionalHttpsUrl, {
      message: 'Cover image URL must start with https://',
    }),
  manualStatus: z.enum(['auto', 'open', 'temporarily_closed']),
  statusNote: z.string().trim().max(200, 'Status note cannot exceed 200 characters.'),
  openingHours: z.array(openingHourFormSchema).length(7),
});

export const managerCanteenFormSchema = adminCanteenFormSchema.omit({
  name: true,
  slug: true,
});
