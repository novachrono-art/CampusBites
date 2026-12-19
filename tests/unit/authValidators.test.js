import { describe, it, expect } from 'vitest';
import {
  loginEmailSchema,
  otpRequestSchema,
  otpVerifySchema,
  registerEmailSchema,
  verifyEmailSchema,
} from '../../server/validators/auth.validator.js';
import {
  changePasswordSchema,
  updateProfileSchema,
} from '../../server/validators/user.validator.js';

describe('auth & user validators', () => {
  it('rejects role escalation fields in registration payload', () => {
    const result = registerEmailSchema.safeParse({
      name: 'Asha Student',
      email: 'asha@campus.edu',
      password: 'Password1',
      role: 'admin',
    });
    expect(result.success).toBe(false);
  });

  it('enforces password strength rules', () => {
    expect(
      registerEmailSchema.safeParse({
        name: 'Asha Student',
        email: 'asha@campus.edu',
        password: 'weak',
      }).success
    ).toBe(false);

    expect(
      registerEmailSchema.safeParse({
        name: 'Asha Student',
        email: 'asha@campus.edu',
        password: 'onlyletters',
      }).success
    ).toBe(false);

    expect(
      registerEmailSchema.safeParse({
        name: 'Asha Student',
        email: 'asha@campus.edu',
        password: 'Password123',
      }).success
    ).toBe(true);
  });

  it('validates 6-digit email verification OTPs', () => {
    expect(verifyEmailSchema.safeParse({ email: 'asha@campus.edu', otp: '12345' }).success).toBe(
      false
    );
    expect(verifyEmailSchema.safeParse({ email: 'asha@campus.edu', otp: 'abcdef' }).success).toBe(
      false
    );
    expect(verifyEmailSchema.safeParse({ email: 'asha@campus.edu', otp: '123456' }).success).toBe(
      true
    );
    expect(verifyEmailSchema.safeParse({ email: 'asha@campus.edu', token: 'a'.repeat(40) }).success).toBe(
      false
    );
  });

  it('validates E.164 phone numbers and optional profile phone field', () => {
    expect(otpRequestSchema.safeParse({ phone: '9876543210' }).success).toBe(false);
    expect(otpRequestSchema.safeParse({ phone: '+919876543210' }).success).toBe(true);
    expect(otpVerifySchema.safeParse({ phone: '+919876543210', code: '12345' }).success).toBe(
      false
    );
    expect(otpVerifySchema.safeParse({ phone: '+919876543210', code: '123456' }).success).toBe(
      true
    );
    expect(updateProfileSchema.safeParse({ phone: '' }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ phone: '+919876543210' }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ phone: '9876543210' }).success).toBe(false);
  });

  it('rejects disallowed profile fields such as role, isEmailVerified, and accountStatus', () => {
    expect(updateProfileSchema.safeParse({ role: 'admin' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ isEmailVerified: true }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ accountStatus: 'active' }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ avatarUrl: 'http://insecure.example.com/a.png' }).success
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({
        name: 'Asha K',
        preferredDiet: 'veg',
        avatarUrl: 'https://res.cloudinary.com/demo/image/upload/a.png',
      }).success
    ).toBe(true);
  });

  it('rejects unchanged passwords on password change', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password1',
        newPassword: 'Password1',
      }).success
    ).toBe(false);
  });

  it('normalizes email addresses to lowercase on login', () => {
    const result = loginEmailSchema.safeParse({
      email: '  ASHA@Campus.EDU ',
      password: 'Password1',
    });
    expect(result.success).toBe(true);
    expect(result.data.email).toBe('asha@campus.edu');
  });
});
