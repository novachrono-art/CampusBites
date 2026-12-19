import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((val) => {
    if (typeof val !== 'string') return '';
    return val.trim();
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  MONGODB_URI: optionalString,

  JWT_ACCESS_SECRET: optionalString,
  JWT_REFRESH_SECRET: optionalString,
  JWT_ACCESS_EXPIRY: z.string().trim().min(1).default('15m'),
  JWT_REFRESH_EXPIRY: z.string().trim().min(1).default('7d'),

  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,

  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: optionalString,
  SMTP_PASSWORD: optionalString,
  SMTP_FROM: optionalString,

  ENABLE_SMS_AUTH: z
    .preprocess((val) => {
      if (typeof val === 'boolean') return val;
      if (typeof val === 'string') {
        const normalized = val.trim().toLowerCase();
        return normalized === 'true' || normalized === '1' || normalized === 'yes';
      }
      return false;
    }, z.boolean())
    .default(false),
  SMS_PROVIDER: optionalString,
  SMS_ACCOUNT_ID: optionalString,
  SMS_AUTH_TOKEN: optionalString,
  SMS_FROM: optionalString,
  SMS_VERIFICATION_SERVICE_ID: optionalString,

  CLIENT_URL: optionalString,
  APP_URL: optionalString,
  REDIS_URL: optionalString,

  RATING_PRIOR_WEIGHT: z.coerce.number().min(1).max(100).default(5),
  TRENDING_WINDOW_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  TRENDING_HALF_LIFE_DAYS: z.coerce.number().min(1).max(90).default(7),
});

function getMissingVars(parsed, keys) {
  return keys.filter((key) => !parsed[key]);
}

/**
 * Pure environment parser & capability detector.
 * Never includes secret values in thrown errors or returned diagnostics.
 */
export function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse({
    NODE_ENV: rawEnv.NODE_ENV || 'development',
    PORT: rawEnv.PORT ? rawEnv.PORT : 3000,
    MONGODB_URI: rawEnv.MONGODB_URI,
    JWT_ACCESS_SECRET: rawEnv.JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET: rawEnv.JWT_REFRESH_SECRET,
    JWT_ACCESS_EXPIRY: rawEnv.JWT_ACCESS_EXPIRY || '15m',
    JWT_REFRESH_EXPIRY: rawEnv.JWT_REFRESH_EXPIRY || '7d',
    CLOUDINARY_CLOUD_NAME: rawEnv.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: rawEnv.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: rawEnv.CLOUDINARY_API_SECRET,
    SMTP_HOST: rawEnv.SMTP_HOST,
    SMTP_PORT: rawEnv.SMTP_PORT ? rawEnv.SMTP_PORT : 587,
    SMTP_USER: rawEnv.SMTP_USER,
    SMTP_PASSWORD: rawEnv.SMTP_PASSWORD,
    SMTP_FROM: rawEnv.SMTP_FROM,
    ENABLE_SMS_AUTH: rawEnv.ENABLE_SMS_AUTH,
    SMS_PROVIDER: rawEnv.SMS_PROVIDER,
    SMS_ACCOUNT_ID: rawEnv.SMS_ACCOUNT_ID,
    SMS_AUTH_TOKEN: rawEnv.SMS_AUTH_TOKEN,
    SMS_FROM: rawEnv.SMS_FROM,
    SMS_VERIFICATION_SERVICE_ID: rawEnv.SMS_VERIFICATION_SERVICE_ID,
    CLIENT_URL: rawEnv.CLIENT_URL,
    APP_URL: rawEnv.APP_URL,
    REDIS_URL: rawEnv.REDIS_URL,
    RATING_PRIOR_WEIGHT: rawEnv.RATING_PRIOR_WEIGHT ? rawEnv.RATING_PRIOR_WEIGHT : 5,
    TRENDING_WINDOW_DAYS: rawEnv.TRENDING_WINDOW_DAYS ? rawEnv.TRENDING_WINDOW_DAYS : 30,
    TRENDING_HALF_LIFE_DAYS: rawEnv.TRENDING_HALF_LIFE_DAYS ? rawEnv.TRENDING_HALF_LIFE_DAYS : 7,
  });

  if (!result.success) {
    const invalidFields = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'env',
      message: issue.message,
    }));
    const fieldNames = invalidFields.map((item) => item.field).join(', ');
    const error = new Error(`Invalid environment configuration for fields: ${fieldNames}`);
    error.code = 'INVALID_ENV';
    error.details = invalidFields;
    throw error;
  }

  const parsed = result.data;

  const missing = {
    database: getMissingVars(parsed, ['MONGODB_URI']),
    auth: getMissingVars(parsed, ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']),
    cloudinary: getMissingVars(parsed, [
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
    ]),
    smtp: getMissingVars(parsed, ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM']),
    // SMS/OTP auth is deferred for the current MVP; SMS env vars are only checked when explicitly enabled.
    sms: parsed.ENABLE_SMS_AUTH
      ? getMissingVars(parsed, ['SMS_PROVIDER', 'SMS_ACCOUNT_ID', 'SMS_AUTH_TOKEN'])
      : [],
    redis: getMissingVars(parsed, ['REDIS_URL']),
  };

  const capabilities = {
    database: missing.database.length === 0,
    auth: missing.auth.length === 0,
    cloudinary: missing.cloudinary.length === 0,
    smtp: missing.smtp.length === 0,
    sms: parsed.ENABLE_SMS_AUTH && missing.sms.length === 0,
    redis: missing.redis.length === 0,
  };

  return {
    ...parsed,
    isProduction: parsed.NODE_ENV === 'production',
    isDevelopment: parsed.NODE_ENV === 'development',
    isTest: parsed.NODE_ENV === 'test',
    allowedOrigins: [parsed.CLIENT_URL, parsed.APP_URL].filter(Boolean),
    capabilities,
    missing,
  };
}

export const env = parseEnv(process.env);
