import { z } from 'zod';

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.');

const optionalPhoneSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || /^\+[1-9]\d{6,14}$/.test(val),
    'Include country code, e.g. +919876543210, or leave blank.'
  )
  .optional();

const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Password cannot exceed 72 characters.')
  .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
    message: 'Include at least one letter and one number.',
  });

export const loginEmailFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});

export const registerEmailFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const verifyEmailFormSchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code from your email.'),
});

export const forgotPasswordFormSchema = z.object({
  email: emailSchema,
});

export const resetPasswordFormSchema = z
  .object({
    token: z.string().trim().min(32, 'Reset token is missing or invalid.'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const profileFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(80, 'Name is too long.'),
  preferredDiet: z.enum(['all', 'veg', 'non_veg', 'egg']),
  phone: optionalPhoneSchema,
});

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
