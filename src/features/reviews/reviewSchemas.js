import { z } from 'zod';

export const reviewFormSchema = z.object({
  rating: z
    .number({ invalid_type_error: 'Select a star rating from 1 to 5.' })
    .int('Select a whole-star rating from 1 to 5.')
    .min(1, 'Select a star rating from 1 to 5.')
    .max(5, 'Select a star rating from 1 to 5.'),
  comment: z
    .string()
    .trim()
    .max(1000, 'Review cannot exceed 1,000 characters.')
    .optional()
    .default(''),
});

export const moderationFormSchema = z.object({
  moderationStatus: z.enum(['visible', 'flagged', 'hidden', 'removed']),
  moderationReason: z
    .string()
    .trim()
    .max(300, 'Reason cannot exceed 300 characters.')
    .optional()
    .default(''),
});
