import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/database.js';

const INTEGRATION_LABELS = {
  database: 'MongoDB Atlas',
  auth: 'JWT Authentication',
  cloudinary: 'Cloudinary Image Storage',
  smtp: 'Brevo SMTP Email Delivery',
  sms: 'SMS OTP Provider',
  redis: 'Redis Cache & Rate Limit Store',
};

const INTEGRATION_PHASES = {
  database: 'Phase 2',
  auth: 'Phase 4',
  cloudinary: 'Phase 6',
  smtp: 'Phase 4',
  sms: 'Phase 4',
  redis: 'Phase 8 (Optional)',
};

/**
 * Returns safe runtime health and integration readiness flags.
 * Never returns credential values, URIs, hosts, or secret material.
 */
export function getHealthSnapshot() {
  const database = getDatabaseStatus();

  const integrations = Object.keys(INTEGRATION_LABELS).map((key) => ({
    key,
    name: INTEGRATION_LABELS[key],
    requiredFrom: INTEGRATION_PHASES[key],
    enabled: key === 'sms' ? Boolean(env.ENABLE_SMS_AUTH) : true,
    configured: Boolean(env.capabilities[key]),
    connected: key === 'database' ? database.connected : undefined,
    missingEnv: env.missing[key],
  }));

  const status = database.connected ? 'ok' : 'degraded';

  return {
    status,
    service: 'CampusBites API',
    apiVersion: 'v1',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database,
    integrations,
  };
}
