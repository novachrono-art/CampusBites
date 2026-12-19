import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { serializeUser } from './token.service.js';

export function createUserService({
  userRepo,
  refreshSessionRepo,
  emailProvider = null,
  envConfig = null,
  hashRounds = 12,
}) {
  async function getCurrentUser(userId) {
    const user = await userRepo.findById(userId);
    if (!user || user.accountStatus !== 'active') {
      throw AppError.unauthorized('Account could not be found.');
    }
    return serializeUser(user);
  }

  async function updateProfile(userId, payload) {
    // Explicit allowlist — role, verification flags, accountStatus, and canteen assignments are never mutable here.
    const patch = {};
    if (payload.name !== undefined) patch.name = payload.name;
    if (payload.preferredDiet !== undefined) patch.preferredDiet = payload.preferredDiet;
    if (payload.avatarUrl !== undefined) {
      patch.avatarUrl = payload.avatarUrl ? payload.avatarUrl : null;
    }
    if (payload.phone !== undefined) {
      const existingUser = await userRepo.findById(userId);
      if (!existingUser || existingUser.accountStatus !== 'active') {
        throw AppError.notFound('Account not found.');
      }
      const nextPhone = payload.phone ? payload.phone : null;
      if (nextPhone !== (existingUser.phone ?? null)) {
        if (nextPhone && typeof userRepo.findByPhone === 'function') {
          const other = await userRepo.findByPhone(nextPhone);
          if (other && String(other._id ?? other.id) !== String(userId)) {
            throw AppError.conflict('This mobile number is already linked to another account.', [
              { field: 'phone', message: 'Mobile number is already in use.' },
            ]);
          }
        }
        patch.phone = nextPhone;
        // Changing or clearing an optional phone number never marks it verified.
        patch.isPhoneVerified = false;
      }
    }

    const updated = await userRepo.updateById(userId, patch);
    if (!updated) {
      throw AppError.notFound('Account not found.');
    }
    return serializeUser(updated);
  }

  async function changePassword(userId, { currentPassword, newPassword }) {
    const user = await userRepo.findByIdWithPassword(userId);
    if (!user || user.accountStatus !== 'active') {
      throw AppError.unauthorized('Account could not be found.');
    }

    if (!user.passwordHash) {
      throw AppError.badRequest(
        'This account does not have a password set yet. Use password recovery to set one.',
        [],
        'NO_PASSWORD_SET'
      );
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw AppError.unauthorized('Current password is incorrect.');
    }

    const passwordHash = await hashPassword(newPassword, hashRounds);
    await userRepo.updateById(userId, { passwordHash });
    await refreshSessionRepo.revokeAllForUser(userId, 'password_reset');

    if (
      user.email &&
      emailProvider?.isConfigured?.() &&
      typeof emailProvider.sendSecurityNotificationEmail === 'function'
    ) {
      const baseUrl = (envConfig?.CLIENT_URL || envConfig?.APP_URL || '').replace(/\/+$/, '');
      try {
        await emailProvider.sendSecurityNotificationEmail({
          to: user.email,
          name: user.name,
          eventType: 'password_changed',
          occurredAt: new Date(),
          actionUrl: baseUrl ? `${baseUrl}/forgot-password` : '',
          actionLabel: 'Reset password',
        });
      } catch (err) {
        logger.warn('Best-effort security notification email failed', {
          template: 'security_notification_password_changed',
          errorCode: err?.code,
        });
      }
    }

    return {
      message: 'Password updated. All other sessions have been signed out.',
    };
  }

  return {
    getCurrentUser,
    updateProfile,
    changePassword,
  };
}
