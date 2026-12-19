import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Must be a valid resource identifier.');

export const managerCanteenIdParamsSchema = z
  .object({
    canteenId: objectIdSchema,
  })
  .strict();

export const managerAnalyticsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(10).default(5),
    minReviews: z.coerce.number().int().min(1).max(50).default(3),
  })
  .strict();

export const managerReviewsQuerySchema = z
  .object({
    dishId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();
