import { z } from 'zod';
import { USER_ROLES, ACCOUNT_STATUSES } from '../models/User.js';
import { AUDIT_TARGET_TYPES } from '../models/AuditLog.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Must be a valid resource identifier.');

const paginationFields = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export const adminUserIdParamsSchema = z.object({ userId: objectIdSchema }).strict();

export const listAdminUsersQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    role: z.enum(['all', ...USER_ROLES]).default('all'),
    status: z.enum(['all', ...ACCOUNT_STATUSES]).default('all'),
    ...paginationFields,
  })
  .strict();

export const updateAdminUserBodySchema = z
  .object({
    role: z.enum(USER_ROLES).optional(),
    accountStatus: z.enum(ACCOUNT_STATUSES).optional(),
    reason: z.string().trim().max(300, 'Reason cannot exceed 300 characters').optional(),
  })
  .strict()
  .refine((data) => data.role !== undefined || data.accountStatus !== undefined, {
    message: 'Provide a role or accountStatus to update.',
  });

export const listAuditLogsQuerySchema = z
  .object({
    action: z
      .string()
      .trim()
      .max(80)
      .transform((val) => val.toLowerCase())
      .optional(),
    targetType: z.enum(['all', ...AUDIT_TARGET_TYPES]).default('all'),
    actorId: objectIdSchema.optional(),
    ...paginationFields,
  })
  .strict();

export const platformAnalyticsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(20).default(5),
  })
  .strict();

export const provisionAdminInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'A valid email address is required'),
    password: z
      .string()
      .min(12, 'Admin password must be at least 12 characters')
      .max(128, 'Admin password cannot exceed 128 characters')
      .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
        message: 'Admin password must include both letters and numbers',
      }),
  })
  .strict();
