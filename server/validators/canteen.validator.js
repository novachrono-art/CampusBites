import { z } from 'zod';
import { SLUG_REGEX, TIME_24H_REGEX, isValidHttpsUrl } from '../models/helpers/validators.js';
import { CANTEEN_MANUAL_STATUSES } from '../models/Canteen.js';
import { DIETARY_TYPES } from '../models/Dish.js';

const idParamSchema = z
  .string()
  .trim()
  .min(1, 'Identifier is required')
  .max(100, 'Identifier is too long');

const paginationFields = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

const optionalBooleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1')
  .optional();

const httpsUrlSchema = z
  .string()
  .trim()
  .max(500, 'Image URL is too long')
  .refine((value) => isValidHttpsUrl(value), {
    message: 'Cover image URL must use HTTPS (or be left blank)',
  });

export const openingHourSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    openTime: z.string().trim().regex(TIME_24H_REGEX, 'openTime must use 24-hour HH:MM format'),
    closeTime: z.string().trim().regex(TIME_24H_REGEX, 'closeTime must use 24-hour HH:MM format'),
    isClosed: z.boolean().default(false),
  })
  .strict();

export const openingHoursArraySchema = z
  .array(openingHourSchema)
  .max(7, 'openingHours cannot contain more than 7 days')
  .refine((entries) => new Set(entries.map((entry) => entry.dayOfWeek)).size === entries.length, {
    message: 'openingHours cannot contain duplicate dayOfWeek entries',
  });

export const coverImageSchema = z
  .object({
    url: httpsUrlSchema.optional().or(z.literal('')),
    storageRef: z.string().trim().max(256).optional().or(z.literal('')),
  })
  .strict();

export const canteenIdParamsSchema = z
  .object({
    canteenId: idParamSchema,
  })
  .strict();

export const canteenIdOrSlugParamsSchema = z
  .object({
    idOrSlug: idParamSchema,
  })
  .strict();

export const canteenManagerParamsSchema = z
  .object({
    canteenId: idParamSchema,
    userId: idParamSchema,
  })
  .strict();

export const listPublicCanteensQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    campusZone: z.string().trim().max(80).optional(),
    openNow: optionalBooleanQuery,
    ...paginationFields,
  })
  .strict();

export const listCanteenDishesQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(80).optional(),
    dietaryType: z.enum(DIETARY_TYPES).optional(),
    availableOnly: optionalBooleanQuery,
    sort: z.enum(['featured', 'rating', 'price_asc', 'price_desc', 'name']).default('featured'),
    ...paginationFields,
  })
  .strict();

export const listAdminCanteensQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    campusZone: z.string().trim().max(80).optional(),
    status: z.enum(['all', 'active', 'archived']).default('all'),
    ...paginationFields,
  })
  .strict();

export const listManagerCanteensQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    campusZone: z.string().trim().max(80).optional(),
    ...paginationFields,
  })
  .strict();

export const listEligibleManagersQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    ...paginationFields,
  })
  .strict();

export const createCanteenBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Canteen name must be at least 2 characters')
      .max(80, 'Canteen name cannot exceed 80 characters'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case (letters, numbers, hyphens)')
      .optional(),
    description: z.string().trim().max(500).default(''),
    campusLocation: z
      .string()
      .trim()
      .min(2, 'Campus location must be at least 2 characters')
      .max(160, 'Campus location cannot exceed 160 characters'),
    campusZone: z.string().trim().max(80).default(''),
    openingHours: openingHoursArraySchema.default([]),
    coverImage: coverImageSchema.optional(),
    manualStatus: z.enum(CANTEEN_MANUAL_STATUSES).default('auto'),
    statusNote: z.string().trim().max(200).default(''),
    managerIds: z.array(idParamSchema).max(20).optional(),
  })
  .strict();

export const adminUpdateCanteenBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case (letters, numbers, hyphens)')
      .optional(),
    description: z.string().trim().max(500).optional(),
    campusLocation: z.string().trim().min(2).max(160).optional(),
    campusZone: z.string().trim().max(80).optional(),
    openingHours: openingHoursArraySchema.optional(),
    coverImage: coverImageSchema.optional(),
    manualStatus: z.enum(CANTEEN_MANUAL_STATUSES).optional(),
    statusNote: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

/**
 * Managers can edit operational details of their assigned canteens only.
 * Structural/ownership fields (name, slug, isActive, archivedAt, managerIds) are forbidden.
 */
export const managerUpdateCanteenBodySchema = z
  .object({
    description: z.string().trim().max(500).optional(),
    campusLocation: z.string().trim().min(2).max(160).optional(),
    campusZone: z.string().trim().max(80).optional(),
    openingHours: openingHoursArraySchema.optional(),
    coverImage: coverImageSchema.optional(),
    manualStatus: z.enum(CANTEEN_MANUAL_STATUSES).optional(),
    statusNote: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const replaceManagersBodySchema = z
  .object({
    managerIds: z.array(idParamSchema).max(20, 'A canteen cannot have more than 20 managers'),
  })
  .strict();

export const addManagerBodySchema = z
  .object({
    userId: idParamSchema,
  })
  .strict();
