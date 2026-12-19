import bcrypt from 'bcrypt';
import crypto from 'node:crypto';

const DEFAULT_BCRYPT_ROUNDS = 12;

export async function hashPassword(plainPassword, rounds = DEFAULT_BCRYPT_ROUNDS) {
  return bcrypt.hash(plainPassword, rounds);
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateFamilyId() {
  return crypto.randomUUID();
}

export function generateNumericOtp(digits = 6) {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function hmacSha256Hex(value, secret) {
  if (!secret) {
    throw new Error('HMAC secret is required');
  }
  return crypto.createHmac('sha256', secret).update(String(value)).digest('hex');
}

export function safeEqualHex(hexA, hexB) {
  if (typeof hexA !== 'string' || typeof hexB !== 'string') return false;
  if (hexA.length !== hexB.length || hexA.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
  } catch {
    return false;
  }
}

export function hashClientIp(ip, secret) {
  if (!ip || !secret) return '';
  return hmacSha256Hex(ip, secret).slice(0, 32);
}
