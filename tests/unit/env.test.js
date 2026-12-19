import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../server/config/env.js';

describe('server/config/env parseEnv', () => {
  it('defaults to development mode on port 3000 with all integrations unconfigured', () => {
    const parsed = parseEnv({});

    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.isDevelopment).toBe(true);
    expect(parsed.isProduction).toBe(false);
    expect(parsed.capabilities).toEqual({
      database: false,
      auth: false,
      cloudinary: false,
      smtp: false,
      sms: false,
      redis: false,
    });
    expect(parsed.missing.database).toEqual(['MONGODB_URI']);
    expect(parsed.missing.auth).toEqual(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']);
    expect(parsed.ENABLE_SMS_AUTH).toBe(false);
    expect(parsed.missing.sms).toEqual([]);
  });

  it('requires SMS env vars only when ENABLE_SMS_AUTH is explicitly true', () => {
    const enabled = parseEnv({ ENABLE_SMS_AUTH: 'true' });
    expect(enabled.ENABLE_SMS_AUTH).toBe(true);
    expect(enabled.capabilities.sms).toBe(false);
    expect(enabled.missing.sms).toEqual(['SMS_PROVIDER', 'SMS_ACCOUNT_ID', 'SMS_AUTH_TOKEN']);
  });

  it('honors explicit production PORT and detects configured capability groups', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/campusbites',
      JWT_ACCESS_SECRET: 'access-placeholder-value',
      JWT_REFRESH_SECRET: 'refresh-placeholder-value',
      CLIENT_URL: 'https://campusbites.example.edu',
    });

    expect(parsed.NODE_ENV).toBe('production');
    expect(parsed.PORT).toBe(8080);
    expect(parsed.isProduction).toBe(true);
    expect(parsed.capabilities.database).toBe(true);
    expect(parsed.capabilities.auth).toBe(true);
    expect(parsed.capabilities.cloudinary).toBe(false);
    expect(parsed.allowedOrigins).toEqual(['https://campusbites.example.edu']);
  });

  it('throws on invalid PORT without leaking secret values', () => {
    const sentinel = 'super-secret-value-never-leak';
    expect(() =>
      parseEnv({
        PORT: 'not-a-port',
        MONGODB_URI: sentinel,
      })
    ).toThrow(/PORT/);

    try {
      parseEnv({ PORT: 'not-a-port', MONGODB_URI: sentinel });
    } catch (err) {
      expect(err.message).not.toContain(sentinel);
    }
  });
});
