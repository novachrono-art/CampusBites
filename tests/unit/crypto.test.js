import { describe, it, expect } from 'vitest';
import {
  generateFamilyId,
  generateNumericOtp,
  generateOpaqueToken,
  hashPassword,
  hmacSha256Hex,
  safeEqualHex,
  sha256Hex,
  verifyPassword,
} from '../../server/utils/crypto.js';
import { parseDurationToMs } from '../../server/utils/duration.js';

describe('crypto utilities', () => {
  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('Campus123', 4);
    expect(hash).not.toBe('Campus123');
    expect(await verifyPassword('Campus123', hash)).toBe(true);
    expect(await verifyPassword('WrongPass1', hash)).toBe(false);
  });

  it('generates opaque tokens, family IDs, and 6-digit numeric OTPs', () => {
    const token = generateOpaqueToken(32);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(generateFamilyId()).toMatch(/^[0-9a-f-]{36}$/);
    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('computes SHA-256, HMAC-SHA-256, and constant-time equality checks', () => {
    const digest = sha256Hex('secret-token');
    expect(digest).toHaveLength(64);
    expect(safeEqualHex(digest, sha256Hex('secret-token'))).toBe(true);
    expect(safeEqualHex(digest, sha256Hex('other-token'))).toBe(false);
    expect(safeEqualHex(digest, 'short')).toBe(false);

    const mac = hmacSha256Hex('+919876543210:phone_login:123456', 'test-secret');
    expect(mac).toHaveLength(64);
    expect(() => hmacSha256Hex('data', '')).toThrow();
  });

  it('parses duration strings into milliseconds', () => {
    expect(parseDurationToMs('15m')).toBe(15 * 60 * 1000);
    expect(parseDurationToMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
    expect(parseDurationToMs('30s')).toBe(30 * 1000);
    expect(parseDurationToMs('2h')).toBe(2 * 60 * 60 * 1000);
    expect(parseDurationToMs('invalid', 5000)).toBe(5000);
  });
});
