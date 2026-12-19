import { z } from 'zod';
import { SLUG_REGEX, isValidHttpsUrl } from '../models/helpers/validators.js';
import {
  DIETARY_TYPES,
  DISH_AVAILABILITY_STATUSES,
  MAX_DISH_PRICE_PAISE,
  MIN_DISH_PRICE_PAISE,
} from '../models/Dish.js';

const idSchema = z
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

export const pricePaiseSchema = z
  .number({ invalid_type_error: 'Price must be a valid integer amount in paise' })
  .int('Price in paise must be a whole integer')
  .min(
    MIN_DISH_PRICE_PAISE,
    `Price must be at least ₹${MIN_DISH_PRICE_PAISE / 100} (${MIN_DISH_PRICE_PAISE} paise)`
  )
  .max(
    MAX_DISH_PRICE_PAISE,
    `Price cannot exceed ₹${MAX_DISH_PRICE_PAISE / 100} (${MAX_DISH_PRICE_PAISE} paise)`
  );

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500, 'Image URL is too long')
  .refine((value) => isValidHttpsUrl(value), {
    message: 'Image URL must use HTTPS (or be left blank)',
  });

const tagsArraySchema = z
  .array(z.string().trim().min(1).max(24))
  .max(8, 'Cannot have more than 8 tags');

export const dishIdParamsSchema = z.object({ dishId: idSchema }).strict();
export const categoryIdParamsSchema = z.object({ categoryId: idSchema }).strict();
export const canteenIdForDishesParamsSchema = z.object({ canteenId: idSchema }).strict();

export const listPublicDishesQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    canteen: z.string().trim().max(100).optional(),
    canteenId: z.string().trim().max(100).optional(),
    category: z.string().trim().max(80).optional(),
    dietaryType: z.enum(DIETARY_TYPES).optional(),
    availability: z.enum(DISH_AVAILABILITY_STATUSES).optional(),
    availableOnly: optionalBooleanQuery,
    minPriceInr: z.coerce.number().min(0).max(10000).optional(),
    maxPriceInr: z.coerce.number().min(0).max(10000).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sort: z
      .enum(['rating', 'trending', 'popular', 'price_asc', 'price_desc', 'newest'])
      .default('rating'),
    ...paginationFields,
  })
  .strict()
  .refine(
    (data) =>
      data.minPriceInr === undefined ||
      data.maxPriceInr === undefined ||
      data.minPriceInr <= data.maxPriceInr,
    {
      message: 'Minimum price cannot exceed maximum price',
      path: ['minPriceInr'],
    }
  );

export const discoveryHomeQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(12).default(4),
    maxBudgetInr: z.coerce.number().min(1).max(500).default(80),
  })
  .strict();

export const listManagedDishesQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(80).optional(),
    dietaryType: z.enum(DIETARY_TYPES).optional(),
    availability: z.enum(DISH_AVAILABILITY_STATUSES).optional(),
    status: z.enum(['all', 'active', 'archived']).default('all'),
    ...paginationFields,
  })
  .strict();

export const createDishBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Dish name must be at least 2 characters')
      .max(100, 'Dish name cannot exceed 100 characters'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
      .optional(),
    canonicalKey: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'canonicalKey must be lowercase kebab-case')
      .optional()
      .or(z.literal('')),
    categoryId: idSchema,
    description: z.string().trim().max(600, 'Description cannot exceed 600 characters').default(''),
    pricePaise: pricePaiseSchema,
    portionLabel: z
      .string()
      .trim()
      .max(40, 'Portion label cannot exceed 40 characters')
      .default(''),
    dietaryType: z.enum(DIETARY_TYPES),
    availability: z.enum(DISH_AVAILABILITY_STATUSES).default('available'),
    imageUrl: optionalHttpsUrl.optional().or(z.literal('')),
    storageRef: z.string().trim().max(256).optional().or(z.literal('')),
    tags: tagsArraySchema.default([]),
  })
  .strict();

export const updateDishBodySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
      .optional(),
    canonicalKey: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'canonicalKey must be lowercase kebab-case')
      .optional()
      .or(z.literal('')),
    categoryId: idSchema.optional(),
    description: z.string().trim().max(600).optional(),
    pricePaise: pricePaiseSchema.optional(),
    portionLabel: z.string().trim().max(40).optional(),
    dietaryType: z.enum(DIETARY_TYPES).optional(),
    availability: z.enum(DISH_AVAILABILITY_STATUSES).optional(),
    imageUrl: optionalHttpsUrl.optional().or(z.literal('')),
    storageRef: z.string().trim().max(256).optional().or(z.literal('')),
    tags: tagsArraySchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const quickDishStatusBodySchema = z
  .object({
    pricePaise: pricePaiseSchema.optional(),
    availability: z.enum(DISH_AVAILABILITY_STATUSES).optional(),
  })
  .strict()
  .refine((data) => data.pricePaise !== undefined || data.availability !== undefined, {
    message: 'Provide pricePaise or availability to update',
  });

export const createCategoryBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Category name must be at least 2 characters')
      .max(40, 'Category name cannot exceed 40 characters'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
      .optional(),
    description: z.string().trim().max(200).default(''),
    displayOrder: z.number().int().min(0).max(999).default(0),
  })
  .strict();

export const updateCategoryBodySchema = z
  .object({
    name: z.string().trim().min(2).max(40).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
      .optional(),
    description: z.string().trim().max(200).optional(),
    displayOrder: z.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const uploadImageBodySchema = z
  .object({
    canteenId: idSchema,
  })
  .strict();

export const deleteImageBodySchema = z
  .object({
    canteenId: idSchema,
    storageRef: z.string().trim().min(1, 'storageRef is required').max(256),
  })
  .strict();
