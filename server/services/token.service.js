import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { parseDurationToMs } from '../utils/duration.js';
import { generateFamilyId, generateOpaqueToken, hashClientIp, sha256Hex } from '../utils/crypto.js';

export function serializeUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email ?? null,
    phone: user.phone ?? null,
    role: user.role,
    isEmailVerified: Boolean(user.isEmailVerified),
    isPhoneVerified: Boolean(user.isPhoneVerified),
    accountStatus: user.accountStatus,
    assignedCanteenIds: Array.isArray(user.assignedCanteenIds)
      ? user.assignedCanteenIds.map((id) => String(id))
      : [],
    preferredDiet: user.preferredDiet || 'all',
    avatarUrl: user.avatarUrl ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
  };
}

export function createTokenService({ envConfig, refreshSessionRepo, userRepo }) {
  function signAccessToken(user) {
    const userId = String(user._id ?? user.id);
    const expiresIn = envConfig.JWT_ACCESS_EXPIRY || '15m';
    const token = jwt.sign(
      {
        sub: userId,
        role: user.role,
        type: 'access',
      },
      envConfig.JWT_ACCESS_SECRET,
      {
        algorithm: 'HS256',
        expiresIn,
      }
    );

    return {
      accessToken: token,
      expiresInSeconds: Math.floor(parseDurationToMs(expiresIn, 15 * 60 * 1000) / 1000),
    };
  }

  function getRefreshTtlMs() {
    return parseDurationToMs(envConfig.JWT_REFRESH_EXPIRY || '7d', 7 * 24 * 60 * 60 * 1000);
  }

  async function issueSession(user, { userAgent = '', ip = '' } = {}, existingFamilyId) {
    const userId = user._id ?? user.id;
    const rawRefreshToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawRefreshToken);
    const familyId = existingFamilyId || generateFamilyId();
    const expiresAt = new Date(Date.now() + getRefreshTtlMs());
    const ipHash = hashClientIp(ip, envConfig.JWT_REFRESH_SECRET);

    await refreshSessionRepo.create({
      userId,
      tokenHash,
      familyId,
      expiresAt,
      userAgent: String(userAgent || '').slice(0, 256),
      ipHash,
    });

    const access = signAccessToken(user);

    return {
      ...access,
      refreshToken: rawRefreshToken,
      refreshTokenHash: tokenHash,
      familyId,
      refreshExpiresAt: expiresAt,
      user: serializeUser(user),
    };
  }

  /**
   * Rotates a refresh token.
   * If a previously rotated/revoked token belonging to a family is reused,
   * the entire session family is revoked immediately to stop replay attacks.
   */
  async function rotateRefreshToken(rawRefreshToken, meta = {}) {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
      throw AppError.unauthorized('Refresh session is missing or invalid.');
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const existing = await refreshSessionRepo.findByTokenHash(tokenHash);

    if (!existing) {
      throw AppError.unauthorized('Refresh session is invalid or expired.');
    }

    if (existing.revokedAt) {
      if (existing.revokedReason === 'rotation' || existing.revokedReason === 'reuse_detected') {
        await refreshSessionRepo.revokeFamily(existing.familyId, 'reuse_detected');
        throw new AppError(
          401,
          'SESSION_REUSE_DETECTED',
          'Your session was revoked for security. Please sign in again.'
        );
      }
      throw AppError.unauthorized('Refresh session has been revoked. Please sign in again.');
    }

    if (new Date(existing.expiresAt).getTime() <= Date.now()) {
      throw AppError.unauthorized('Refresh session has expired. Please sign in again.');
    }

    const user = await userRepo.findById(existing.userId);
    if (!user || user.accountStatus !== 'active') {
      await refreshSessionRepo.revokeFamily(existing.familyId, 'suspended');
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'This account is not active.');
    }

    const nextSession = await issueSession(user, meta, existing.familyId);
    const rotated = await refreshSessionRepo.markRotated(
      existing._id ?? existing.id,
      nextSession.refreshTokenHash
    );

    // Concurrent rotation guard: if another request rotated this exact token simultaneously, treat as reuse.
    if (!rotated) {
      await refreshSessionRepo.revokeFamily(existing.familyId, 'reuse_detected');
      throw new AppError(
        401,
        'SESSION_REUSE_DETECTED',
        'Your session was revoked for security. Please sign in again.'
      );
    }

    return nextSession;
  }

  async function revokeByRefreshToken(rawRefreshToken, reason = 'logout') {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') return;
    const tokenHash = sha256Hex(rawRefreshToken);
    const existing = await refreshSessionRepo.findByTokenHash(tokenHash);
    if (!existing || existing.revokedAt) return;
    await refreshSessionRepo.revokeById(existing._id ?? existing.id, reason);
  }

  async function revokeAllForUser(userId, reason = 'logout_all') {
    await refreshSessionRepo.revokeAllForUser(userId, reason);
  }

  return {
    signAccessToken,
    issueSession,
    rotateRefreshToken,
    revokeByRefreshToken,
    revokeAllForUser,
  };
}
