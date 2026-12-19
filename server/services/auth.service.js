import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashClientIp,
  hashPassword,
  hmacSha256Hex,
  safeEqualHex,
  sha256Hex,
  verifyPassword,
} from '../utils/crypto.js';
import { createTokenService, serializeUser } from './token.service.js';

const EMAIL_VERIFY_TTL_MINUTES = 10;
const PASSWORD_RESET_TTL_MINUTES = 60;
const SMS_OTP_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

function getClientBaseUrl(envConfig, fallbackOrigin) {
  const configured = envConfig.CLIENT_URL || envConfig.APP_URL || fallbackOrigin || '';
  return configured.replace(/\/+$/, '');
}

function getRemainingCooldownSeconds(latestChallenge, cooldownSeconds = RESEND_COOLDOWN_SECONDS) {
  if (!latestChallenge?.createdAt) return 0;
  const elapsedMs = Date.now() - new Date(latestChallenge.createdAt).getTime();
  const remainingMs = cooldownSeconds * 1000 - elapsedMs;
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function createAuthService({
  envConfig,
  emailProvider,
  smsProvider,
  repos,
  hashRounds = 12,
}) {
  const { userRepo, refreshSessionRepo, challengeRepo, resetTokenRepo } = repos;
  const tokenService = createTokenService({ envConfig, refreshSessionRepo, userRepo });

  async function sendBestEffortEmail(template, fn) {
    if (!emailProvider?.isConfigured?.()) return;
    try {
      await fn();
    } catch (err) {
      logger.warn('Best-effort transactional email failed', {
        template,
        errorCode: err?.code,
      });
    }
  }

  async function issueEmailVerificationChallenge(user, fallbackOrigin) {
    emailProvider.assertConfigured();
    const otpCode = generateNumericOtp(6);
    const codeHash = hmacSha256Hex(
      `${user.email}:email_verify:${otpCode}`,
      envConfig.JWT_REFRESH_SECRET
    );
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MINUTES * 60 * 1000);

    await challengeRepo.invalidateActive(user.email, 'email_verify');
    await challengeRepo.create({
      userId: user._id ?? user.id,
      channel: 'email',
      purpose: 'email_verify',
      target: user.email,
      codeHash,
      maxAttempts: MAX_OTP_ATTEMPTS,
      expiresAt,
    });

    const baseUrl = getClientBaseUrl(envConfig, fallbackOrigin);
    // Keep the OTP out of URLs; only prefill email on the verification screen link.
    const verificationUrl = baseUrl
      ? `${baseUrl}/verify-email?email=${encodeURIComponent(user.email)}`
      : '';

    await emailProvider.sendVerificationOtpEmail({
      to: user.email,
      name: user.name,
      otpCode,
      verificationUrl,
      expiresInMinutes: EMAIL_VERIFY_TTL_MINUTES,
    });
  }

  async function registerWithEmail({ name, email, password }, { fallbackOrigin } = {}) {
    emailProvider.assertConfigured();

    const existing = await userRepo.findByEmail(email);
    if (existing) {
      throw AppError.conflict('An account with this email address already exists.', [
        { field: 'email', message: 'Email address is already registered.' },
      ]);
    }

    const passwordHash = await hashPassword(password, hashRounds);
    // Role is strictly assigned server-side as 'student'; client input can never elevate roles.
    const user = await userRepo.create({
      name,
      email,
      passwordHash,
      role: 'student',
      isEmailVerified: false,
      isPhoneVerified: false,
      accountStatus: 'active',
    });

    await issueEmailVerificationChallenge(user, fallbackOrigin);

    return {
      user: serializeUser(user),
      verificationRequired: true,
      message:
        'Account created. Enter the 6-digit verification code sent to your email before signing in.',
    };
  }

  async function verifyEmail({ email, otp }) {
    const challenge = await challengeRepo.findLatestByTargetAndPurpose(email, 'email_verify');
    if (!challenge || challenge.consumedAt) {
      throw AppError.badRequest(
        'Verification code is invalid or has already been used.',
        [],
        'INVALID_OTP'
      );
    }

    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      throw AppError.badRequest(
        'Verification code has expired. Please request a new code.',
        [],
        'OTP_EXPIRED'
      );
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new AppError(
        429,
        'OTP_LOCKED',
        'Too many incorrect attempts. Please request a new verification code.'
      );
    }

    const candidateHash = hmacSha256Hex(
      `${email}:email_verify:${otp}`,
      envConfig.JWT_REFRESH_SECRET
    );
    if (!safeEqualHex(candidateHash, challenge.codeHash)) {
      const updated = await challengeRepo.incrementAttempts(challenge._id ?? challenge.id);
      const remaining = Math.max(
        0,
        (updated?.maxAttempts ?? MAX_OTP_ATTEMPTS) - (updated?.attempts ?? challenge.attempts + 1)
      );
      if (remaining === 0) {
        await challengeRepo.consume(challenge._id ?? challenge.id);
        throw new AppError(
          429,
          'OTP_LOCKED',
          'Too many incorrect attempts. Please request a new verification code.'
        );
      }
      throw AppError.badRequest(
        `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        [],
        'INVALID_OTP'
      );
    }

    const consumed = await challengeRepo.consume(challenge._id ?? challenge.id);
    if (!consumed) {
      throw AppError.badRequest('Verification code has already been used.', [], 'INVALID_OTP');
    }

    const user = await userRepo.findByEmail(email);
    if (!user || user.accountStatus !== 'active') {
      throw AppError.notFound('Account not found.');
    }

    const updatedUser = await userRepo.updateById(user._id ?? user.id, {
      isEmailVerified: true,
    });

    if (typeof emailProvider.sendWelcomeEmail === 'function') {
      const baseUrl = getClientBaseUrl(envConfig);
      await sendBestEffortEmail('welcome', () =>
        emailProvider.sendWelcomeEmail({
          to: user.email,
          name: updatedUser?.name || user.name,
          appUrl: baseUrl ? `${baseUrl}/explore` : '',
        })
      );
    }

    return {
      user: serializeUser(updatedUser),
      message: 'Email address verified. You can now sign in.',
    };
  }

  async function resendEmailVerification({ email }, { fallbackOrigin } = {}) {
    emailProvider.assertConfigured();

    const user = await userRepo.findByEmail(email);
    // Anti-enumeration: return identical message when account is absent or already verified.
    if (!user || user.isEmailVerified || user.accountStatus !== 'active') {
      return {
        message:
          'If an unverified account exists for that email, a new verification code has been sent.',
        cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      };
    }

    const latest = await challengeRepo.findLatestByTargetAndPurpose(email, 'email_verify');
    const remaining = getRemainingCooldownSeconds(latest);
    if (remaining > 0) {
      throw new AppError(
        429,
        'RESEND_COOLDOWN',
        `Please wait ${remaining} seconds before requesting another verification code.`,
        [{ field: 'cooldownSeconds', message: String(remaining) }]
      );
    }

    await issueEmailVerificationChallenge(user, fallbackOrigin);

    return {
      message:
        'If an unverified account exists for that email, a new verification code has been sent.',
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }

  async function loginWithEmail({ email, password }, meta = {}) {
    const user = await userRepo.findByEmailWithPassword(email);
    if (!user || !user.passwordHash) {
      throw AppError.unauthorized('Invalid email or password.');
    }

    const matches = await verifyPassword(password, user.passwordHash);
    if (!matches) {
      throw AppError.unauthorized('Invalid email or password.');
    }

    if (user.accountStatus !== 'active') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'This account is not active.');
    }

    if (!user.isEmailVerified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before signing in.'
      );
    }

    const updated = await userRepo.updateById(user._id ?? user.id, {
      lastLoginAt: new Date(),
    });

    return tokenService.issueSession(updated || user, meta);
  }

  async function requestOtp({ phone, purpose = 'phone_login', currentUserId = null }) {
    if (!smsProvider) {
      throw AppError.notFound('Mobile authentication is not enabled.');
    }
    smsProvider.assertConfigured();

    if (purpose === 'phone_verify') {
      if (!currentUserId) {
        throw AppError.unauthorized('Sign in to verify a phone number.');
      }
      const existingOwner = await userRepo.findByPhone(phone);
      if (
        existingOwner &&
        String(existingOwner._id ?? existingOwner.id) !== String(currentUserId)
      ) {
        throw AppError.conflict('This phone number is already linked to another account.');
      }
    }

    const latest = await challengeRepo.findLatestByTargetAndPurpose(phone, purpose);
    const remaining = getRemainingCooldownSeconds(latest);
    if (remaining > 0) {
      throw new AppError(
        429,
        'RESEND_COOLDOWN',
        `Please wait ${remaining} seconds before requesting another verification code.`,
        [{ field: 'cooldownSeconds', message: String(remaining) }]
      );
    }

    const otpCode = generateNumericOtp(6);
    const codeHash = hmacSha256Hex(`${phone}:${purpose}:${otpCode}`, envConfig.JWT_REFRESH_SECRET);
    const expiresAt = new Date(Date.now() + SMS_OTP_TTL_MINUTES * 60 * 1000);

    await challengeRepo.invalidateActive(phone, purpose);
    await challengeRepo.create({
      userId: currentUserId || null,
      channel: 'sms',
      purpose,
      target: phone,
      codeHash,
      maxAttempts: MAX_OTP_ATTEMPTS,
      expiresAt,
    });

    await smsProvider.sendOtp({
      phone,
      code: otpCode,
      purpose,
      expiresInMinutes: SMS_OTP_TTL_MINUTES,
    });

    return {
      message: 'Verification code sent.',
      expiresInSeconds: SMS_OTP_TTL_MINUTES * 60,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }

  async function verifyOtp(
    { phone, code, purpose = 'phone_login', name, currentUserId = null },
    meta = {}
  ) {
    if (!smsProvider) {
      throw AppError.notFound('Mobile authentication is not enabled.');
    }
    const challenge = await challengeRepo.findLatestByTargetAndPurpose(phone, purpose);
    if (!challenge || challenge.consumedAt) {
      throw AppError.badRequest(
        'Verification code is invalid or expired. Please request a new code.',
        [],
        'INVALID_OTP'
      );
    }

    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      throw AppError.badRequest(
        'Verification code has expired. Please request a new code.',
        [],
        'OTP_EXPIRED'
      );
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new AppError(
        429,
        'OTP_LOCKED',
        'Too many incorrect attempts. Please request a new verification code.'
      );
    }

    const candidateHash = hmacSha256Hex(
      `${phone}:${purpose}:${code}`,
      envConfig.JWT_REFRESH_SECRET
    );
    if (!safeEqualHex(candidateHash, challenge.codeHash)) {
      const updated = await challengeRepo.incrementAttempts(challenge._id ?? challenge.id);
      const remaining = Math.max(
        0,
        (updated?.maxAttempts ?? MAX_OTP_ATTEMPTS) - (updated?.attempts ?? challenge.attempts + 1)
      );
      if (remaining === 0) {
        await challengeRepo.consume(challenge._id ?? challenge.id);
        throw new AppError(
          429,
          'OTP_LOCKED',
          'Too many incorrect attempts. Please request a new verification code.'
        );
      }
      throw AppError.badRequest(
        `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        [],
        'INVALID_OTP'
      );
    }

    const consumed = await challengeRepo.consume(challenge._id ?? challenge.id);
    if (!consumed) {
      throw AppError.badRequest('Verification code has already been used.', [], 'INVALID_OTP');
    }

    if (purpose === 'phone_verify') {
      if (!currentUserId) {
        throw AppError.unauthorized('Authentication required.');
      }
      const existingOwner = await userRepo.findByPhone(phone);
      if (
        existingOwner &&
        String(existingOwner._id ?? existingOwner.id) !== String(currentUserId)
      ) {
        throw AppError.conflict('This phone number is already linked to another account.');
      }
      const updatedUser = await userRepo.updateById(currentUserId, {
        phone,
        isPhoneVerified: true,
      });
      return {
        user: serializeUser(updatedUser),
        message: 'Phone number verified and linked to your account.',
      };
    }

    let user = await userRepo.findByPhone(phone);
    if (!user) {
      // Strictly assign student role on phone registration.
      user = await userRepo.create({
        name: name?.trim() || 'CampusBites Student',
        phone,
        role: 'student',
        isPhoneVerified: true,
        isEmailVerified: false,
        accountStatus: 'active',
        lastLoginAt: new Date(),
      });
    } else {
      if (user.accountStatus !== 'active') {
        throw new AppError(403, 'ACCOUNT_INACTIVE', 'This account is not active.');
      }
      user = await userRepo.updateById(user._id ?? user.id, {
        isPhoneVerified: true,
        lastLoginAt: new Date(),
      });
    }

    return tokenService.issueSession(user, meta);
  }

  async function refreshSession(rawRefreshToken, meta = {}) {
    return tokenService.rotateRefreshToken(rawRefreshToken, meta);
  }

  async function logout(rawRefreshToken) {
    await tokenService.revokeByRefreshToken(rawRefreshToken, 'logout');
    return { message: 'Signed out successfully.' };
  }

  async function logoutAll(userId) {
    await tokenService.revokeAllForUser(userId, 'logout_all');

    if (typeof emailProvider.sendSecurityNotificationEmail === 'function') {
      const user = await userRepo.findById(userId);
      if (user?.email) {
        const baseUrl = getClientBaseUrl(envConfig);
        await sendBestEffortEmail('security_notification_logout_all', () =>
          emailProvider.sendSecurityNotificationEmail({
            to: user.email,
            name: user.name,
            eventType: 'logout_all',
            occurredAt: new Date(),
            actionUrl: baseUrl ? `${baseUrl}/forgot-password` : '',
            actionLabel: 'Reset password',
          })
        );
      }
    }

    return { message: 'Signed out from all devices.' };
  }

  async function forgotPassword({ email }, { ip = '', fallbackOrigin } = {}) {
    emailProvider.assertConfigured();

    const user = await userRepo.findByEmail(email);
    // Anti-enumeration: always return the same generic success message.
    if (!user || user.accountStatus !== 'active') {
      return {
        message: 'If an account matches that email, a password reset link has been sent.',
      };
    }

    // Enforce silent per-account cooldown so repeated triggers do not spam emails
    // or reveal whether the email address is registered.
    if (typeof resetTokenRepo.findLatestForUser === 'function') {
      const latestReset = await resetTokenRepo.findLatestForUser(user._id ?? user.id);
      if (getRemainingCooldownSeconds(latestReset) > 0) {
        return {
          message: 'If an account matches that email, a password reset link has been sent.',
        };
      }
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
    const requestedIpHash = hashClientIp(ip, envConfig.JWT_REFRESH_SECRET);

    await resetTokenRepo.invalidateActiveForUser(user._id ?? user.id);
    await resetTokenRepo.create({
      userId: user._id ?? user.id,
      tokenHash,
      expiresAt,
      requestedIpHash,
    });

    const baseUrl = getClientBaseUrl(envConfig, fallbackOrigin);
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await emailProvider.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
    });

    return {
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  async function resetPassword({ token, newPassword }) {
    const tokenHash = sha256Hex(token);
    const record = await resetTokenRepo.findByTokenHash(tokenHash);

    if (!record || record.usedAt) {
      throw AppError.badRequest(
        'Reset link is invalid or has already been used.',
        [],
        'INVALID_TOKEN'
      );
    }

    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      throw AppError.badRequest(
        'Reset link has expired. Please request a new one.',
        [],
        'TOKEN_EXPIRED'
      );
    }

    const consumed = await resetTokenRepo.consume(record._id ?? record.id);
    if (!consumed) {
      throw AppError.badRequest('Reset link has already been used.', [], 'INVALID_TOKEN');
    }

    const user = await userRepo.findById(record.userId);
    if (!user || user.accountStatus !== 'active') {
      throw AppError.notFound('Account not found.');
    }

    const passwordHash = await hashPassword(newPassword, hashRounds);
    await userRepo.updateById(user._id ?? user.id, { passwordHash });
    await tokenService.revokeAllForUser(user._id ?? user.id, 'password_reset');

    if (user.email && typeof emailProvider.sendSecurityNotificationEmail === 'function') {
      const baseUrl = getClientBaseUrl(envConfig);
      await sendBestEffortEmail('security_notification_password_reset', () =>
        emailProvider.sendSecurityNotificationEmail({
          to: user.email,
          name: user.name,
          eventType: 'password_reset',
          occurredAt: new Date(),
          actionUrl: baseUrl ? `${baseUrl}/forgot-password` : '',
          actionLabel: 'Reset password',
        })
      );
    }

    return {
      message: 'Your password has been updated. Please sign in with your new password.',
    };
  }

  return {
    registerWithEmail,
    verifyEmail,
    resendEmailVerification,
    loginWithEmail,
    requestOtp,
    verifyOtp,
    refreshSession,
    logout,
    logoutAll,
    forgotPassword,
    resetPassword,
  };
}
