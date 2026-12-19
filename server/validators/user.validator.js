import { z } from 'zod';
import { E164_PHONE_REGEX, isValidHttpsUrl } from '../models/helpers/validators.js';
import { passwordSchema, preferredDietSchema } from './auth.validator.js';

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters.')
      .max(80, 'Name cannot exceed 80 characters.')
      .optional(),
    preferredDiet: preferredDietSchema.optional(),
    phone: z
      .union([z.literal(''), z.null(), z.string().trim().max(20)])
      .optional()
      .refine((value) => {
        if (value === undefined || value === null || value === '') return true;
        return E164_PHONE_REGEX.test(value);
      }, 'Enter a valid mobile number in international format (e.g., +919876543210).'),
    avatarUrl: z
      .union([z.literal(''), z.null(), z.string().trim().max(500)])
      .optional()
      .refine((value) => {
        if (value === undefined || value === null || value === '') return true;
        return isValidHttpsUrl(value);
      }, 'Avatar URL must use HTTPS.'),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.preferredDiet !== undefined ||
      data.phone !== undefined ||
      data.avatarUrl !== undefined,
    { message: 'Provide at least one profile field to update.' }
  );

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(72),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });
