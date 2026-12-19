import { z } from 'zod';
import { EMAIL_REGEX, E164_PHONE_REGEX } from '../models/helpers/validators.js';
import { DIET_PREFERENCES } from '../models/User.js';

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Name cannot exceed 80 characters.');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long.')
  .regex(EMAIL_REGEX, 'Enter a valid email address.');

const phoneSchema = z
  .string()
  .trim()
  .regex(
    E164_PHONE_REGEX,
    'Enter a valid phone number in international format (e.g., +919876543210).'
  );

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password cannot exceed 72 characters.')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
    message: 'Password must include at least one letter and one number.',
  });

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be 6 digits.');

const verificationTokenSchema = z
  .string()
  .trim()
  .min(32, 'Verification token is invalid.')
  .max(128, 'Verification token is invalid.');

export const registerEmailSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    email: emailSchema,
    otp: otpCodeSchema,
  })
  .strict();

export const resendEmailVerificationSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const loginEmailSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required.').max(72, 'Password is invalid.'),
  })
  .strict();

export const otpRequestSchema = z
  .object({
    phone: phoneSchema,
    purpose: z.enum(['phone_login', 'phone_verify']).default('phone_login'),
  })
  .strict();

export const otpVerifySchema = z
  .object({
    phone: phoneSchema,
    code: otpCodeSchema,
    purpose: z.enum(['phone_login', 'phone_verify']).default('phone_login'),
    name: nameSchema.optional(),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: verificationTokenSchema,
    newPassword: passwordSchema,
  })
  .strict();

export const preferredDietSchema = z.enum(DIET_PREFERENCES);
