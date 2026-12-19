import { z } from 'zod';

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function isValidOptionalHttpsUrl(value) {
  if (!value || !String(value).trim()) return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function inrStringToPaise(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return NaN;
  return Math.round(numeric * 100);
}

export function paiseToInrInput(paise) {
  const numeric = Number(paise);
  if (!Number.isFinite(numeric) || numeric <= 0) return '';
  return (numeric / 100).toFixed(numeric % 100 === 0 ? 0 : 2);
}

export const dishFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Dish name must be at least 2 characters.')
    .max(100, 'Dish name cannot exceed 100 characters.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => !value || SLUG_REGEX.test(value), {
      message: 'Use lowercase letters, numbers, and hyphens only.',
    }),
  canonicalKey: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => !value || SLUG_REGEX.test(value), {
      message: 'Use lowercase letters, numbers, and hyphens only.',
    }),
  categoryId: z.string().trim().min(1, 'Please select a category.'),
  description: z.string().trim().max(600, 'Description cannot exceed 600 characters.'),
  priceInr: z
    .string()
    .trim()
    .min(1, 'Price is required.')
    .refine((value) => /^\d+(?:\.\d{1,2})?$/.test(value), {
      message: 'Enter a valid rupee amount (up to 2 decimals).',
    })
    .refine(
      (value) => {
        const paise = inrStringToPaise(value);
        return Number.isInteger(paise) && paise >= 100 && paise <= 1_000_000;
      },
      { message: 'Price must be between ₹1 and ₹10,000.' }
    ),
  portionLabel: z.string().trim().max(40, 'Portion label cannot exceed 40 characters.'),
  dietaryType: z.enum(['veg', 'egg', 'non_veg']),
  availability: z.enum(['available', 'sold_out', 'seasonal']),
  tagsText: z.string().trim().max(240, 'Tags text is too long.'),
  imageUrl: z.string().trim().max(500, 'Image URL is too long.').refine(isValidOptionalHttpsUrl, {
    message: 'Image URL must start with https://',
  }),
});

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters.')
    .max(40, 'Category name cannot exceed 40 characters.'),
  description: z.string().trim().max(200, 'Description cannot exceed 200 characters.'),
  displayOrder: z.coerce
    .number({ invalid_type_error: 'Enter a whole number.' })
    .int('Enter a whole number.')
    .min(0, 'Must be 0 or greater.')
    .max(999, 'Must be 999 or less.'),
});
