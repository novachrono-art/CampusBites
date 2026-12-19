import { z } from 'zod';
import { REVIEW_MODERATION_STATUSES } from '../models/Review.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Must be a valid resource identifier.');

export const reviewDishParamsSchema = z
  .object({
    dishId: objectIdSchema,
  })
  .strict();

export const reviewIdParamsSchema = z
  .object({
    reviewId: objectIdSchema,
  })
  .strict();

export const listDishReviewsQuerySchema = z
  .object({
    sort: z.enum(['newest', 'oldest', 'highest', 'lowest']).default('newest'),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();

export const listMyReviewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const createReviewBodySchema = z
  .object({
    rating: z
      .number({ required_error: 'Rating is required.' })
      .int('Rating must be a whole number between 1 and 5.')
      .min(1, 'Rating must be between 1 and 5 stars.')
      .max(5, 'Rating must be between 1 and 5 stars.'),
    comment: z
      .string()
      .trim()
      .max(1000, 'Review cannot exceed 1,000 characters.')
      .default(''),
  })
  .strict();

export const updateReviewBodySchema = z
  .object({
    rating: z
      .number()
      .int('Rating must be a whole number between 1 and 5.')
      .min(1, 'Rating must be between 1 and 5 stars.')
      .max(5, 'Rating must be between 1 and 5 stars.')
      .optional(),
    comment: z
      .string()
      .trim()
      .max(1000, 'Review cannot exceed 1,000 characters.')
      .optional(),
  })
  .strict()
  .refine((data) => data.rating !== undefined || data.comment !== undefined, {
    message: 'Provide a rating or review comment to update.',
  });

export const moderateReviewBodySchema = z
  .object({
    moderationStatus: z.enum(REVIEW_MODERATION_STATUSES),
    moderationReason: z
      .string()
      .trim()
      .max(300, 'Moderation reason cannot exceed 300 characters.')
      .optional(),
  })
  .strict();

export const adminModerationQueueQuerySchema = z
  .object({
    status: z.enum(['all', ...REVIEW_MODERATION_STATUSES]).default('flagged'),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const reconcileRatingsBodySchema = z
  .object({
    dishId: objectIdSchema.optional(),
    dryRun: z.boolean().default(false),
  })
  .strict();

export const rankingListQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(24).default(12),
    canteen: z.string().trim().max(80).optional(),
    category: z.string().trim().max(80).optional(),
    dietaryType: z.enum(['veg', 'non_veg', 'egg']).optional(),
  })
  .strict();
