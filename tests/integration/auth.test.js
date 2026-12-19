import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createAuthRouter } from '../../server/routes/auth.routes.js';
import { createUserRouter } from '../../server/routes/user.routes.js';

function makeTestEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    isProduction: false,
    isDevelopment: false,
    isTest: true,
    JWT_ACCESS_SECRET: 'test-only-access-secret-value-not-used-in-prod-123456',
    JWT_REFRESH_SECRET: 'test-only-refresh-secret-value-not-used-in-prod-789012',
    JWT_ACCESS_EXPIRY: '15m',
    JWT_REFRESH_EXPIRY: '7d',
    CLIENT_URL: 'http://localhost:3000',
    APP_URL: 'http://localhost:3000',
    allowedOrigins: ['http://localhost:3000'],
    capabilities: { database: true, auth: true, smtp: true, sms: true },
    missing: { database: [], auth: [], smtp: [], sms: [] },
    ...overrides,
  };
}

function createInMemoryRepos() {
  let idSeq = 1;
  const nextId = () => `id_${idSeq++}`;

  const users = new Map();
  const sessions = new Map();
  const challenges = [];
  const resetTokens = new Map();

  const userRepo = {
    async findById(id) {
      return users.get(String(id)) || null;
    },
    async findByIdWithPassword(id) {
      return users.get(String(id)) || null;
    },
    async findByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return user;
      }
      return null;
    },
    async findByEmailWithPassword(email) {
      return this.findByEmail(email);
    },
    async findByPhone(phone) {
      for (const user of users.values()) {
        if (user.phone === phone) return user;
      }
      return null;
    },
    async create(data) {
      const _id = nextId();
      const doc = {
        _id,
        preferredDiet: 'all',
        assignedCanteenIds: [],
        isEmailVerified: false,
        isPhoneVerified: false,
        accountStatus: 'active',
        createdAt: new Date(),
        ...data,
      };
      users.set(_id, doc);
      return doc;
    },
    async updateById(id, patch) {
      const existing = users.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      users.set(String(id), updated);
      return updated;
    },
  };

  const refreshSessionRepo = {
    async create(data) {
      const _id = nextId();
      const doc = { _id, revokedAt: null, revokedReason: null, replacedByHash: null, ...data };
      sessions.set(_id, doc);
      return doc;
    },
    async findByTokenHash(tokenHash) {
      for (const session of sessions.values()) {
        if (session.tokenHash === tokenHash) return session;
      }
      return null;
    },
    async markRotated(id, nextTokenHash) {
      const doc = sessions.get(String(id));
      if (!doc || doc.revokedAt) return null;
      doc.revokedAt = new Date();
      doc.revokedReason = 'rotation';
      doc.replacedByHash = nextTokenHash;
      return doc;
    },
    async revokeById(id, reason) {
      const doc = sessions.get(String(id));
      if (doc && !doc.revokedAt) {
        doc.revokedAt = new Date();
        doc.revokedReason = reason;
      }
    },
    async revokeFamily(familyId, reason) {
      for (const doc of sessions.values()) {
        if (doc.familyId === familyId && !doc.revokedAt) {
          doc.revokedAt = new Date();
          doc.revokedReason = reason;
        }
      }
    },
    async revokeAllForUser(userId, reason) {
      for (const doc of sessions.values()) {
        if (String(doc.userId) === String(userId) && !doc.revokedAt) {
          doc.revokedAt = new Date();
          doc.revokedReason = reason;
        }
      }
    },
  };

  const challengeRepo = {
    async create(data) {
      const doc = {
        _id: nextId(),
        attempts: 0,
        consumedAt: null,
        createdAt: new Date(),
        ...data,
      };
      challenges.push(doc);
      return doc;
    },
    async findLatestByTargetAndPurpose(target, purpose) {
      const matches = challenges.filter((c) => c.target === target && c.purpose === purpose);
      return matches.length > 0 ? matches[matches.length - 1] : null;
    },
    async invalidateActive(target, purpose) {
      for (const doc of challenges) {
        if (doc.target === target && doc.purpose === purpose && !doc.consumedAt) {
          doc.consumedAt = new Date();
        }
      }
    },
    async incrementAttempts(id) {
      const doc = challenges.find((c) => c._id === String(id));
      if (doc) doc.attempts += 1;
      return doc || null;
    },
    async consume(id) {
      const doc = challenges.find((c) => c._id === String(id) && !c.consumedAt);
      if (!doc) return null;
      doc.consumedAt = new Date();
      return doc;
    },
  };

  const resetTokenRepo = {
    async create(data) {
      const _id = nextId();
      const doc = { _id, usedAt: null, createdAt: new Date(), ...data };
      resetTokens.set(_id, doc);
      return doc;
    },
    async findByTokenHash(tokenHash) {
      for (const doc of resetTokens.values()) {
        if (doc.tokenHash === tokenHash) return doc;
      }
      return null;
    },
    async findLatestForUser(userId) {
      const matches = [...resetTokens.values()].filter(
        (doc) => String(doc.userId) === String(userId)
      );
      if (matches.length === 0) return null;
      return matches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    },
    async invalidateActiveForUser(userId) {
      for (const doc of resetTokens.values()) {
        if (String(doc.userId) === String(userId) && !doc.usedAt) {
          doc.usedAt = new Date();
        }
      }
    },
    async consume(id) {
      const doc = resetTokens.get(String(id));
      if (!doc || doc.usedAt) return null;
      doc.usedAt = new Date();
      return doc;
    },
  };

  return {
    userRepo,
    refreshSessionRepo,
    challengeRepo,
    resetTokenRepo,
    _challenges: challenges,
    _sessions: sessions,
  };
}

function extractCookie(setCookieHeaders, name) {
  const match = (setCookieHeaders || []).find((cookie) => cookie.startsWith(`${name}=`));
  if (!match) return null;
  return match.split(';')[0];
}

function extractQueryParam(urlStr, param) {
  const url = new URL(urlStr);
  return url.searchParams.get(param);
}

describe('Phase 3 auth & session integration tests', () => {
  let app;
  let repos;
  let sentEmails;
  let sentOtps;

  beforeEach(() => {
    const envConfig = makeTestEnv();
    repos = createInMemoryRepos();
    sentEmails = [];
    sentOtps = [];

    const emailProvider = {
      isConfigured: () => true,
      assertConfigured: () => {},
      async sendVerificationEmail(payload) {
        sentEmails.push({ type: 'verify', ...payload });
        return { delivered: true };
      },
      async sendVerificationOtpEmail(payload) {
        sentEmails.push({ type: 'verify_otp', ...payload });
        return { delivered: true };
      },
      async sendPasswordResetEmail(payload) {
        sentEmails.push({ type: 'reset', ...payload });
        return { delivered: true };
      },
      async sendWelcomeEmail(payload) {
        sentEmails.push({ type: 'welcome', ...payload });
        return { delivered: true };
      },
      async sendSecurityNotificationEmail(payload) {
        sentEmails.push({ type: 'security', ...payload });
        return { delivered: true };
      },
    };

    const smsProvider = {
      isConfigured: () => true,
      assertConfigured: () => {},
      async sendOtp(payload) {
        sentOtps.push(payload);
        return { delivered: true };
      },
    };

    const allowGuard = (_req, _res, next) => next();

    const authRouter = createAuthRouter({
      envConfig,
      emailProvider,
      smsProvider,
      repos,
      requireDatabase: allowGuard,
      requireAuthConfig: allowGuard,
      disableRateLimit: true,
      hashRounds: 4,
    });

    const userRouter = createUserRouter({
      envConfig,
      emailProvider,
      repos,
      requireDatabase: allowGuard,
      requireAuthConfig: allowGuard,
      hashRounds: 4,
    });

    app = createApp({ authRouter, userRouter });
  });

  it('completes email signup -> blocks unverified login -> verifies with email OTP -> sends welcome -> logs in -> updates profile & optional phone -> blocks role escalation', async () => {
    // Reject role self-assignment on signup
    const escalated = await request(app).post('/api/v1/auth/register/email').send({
      name: 'Mallory',
      email: 'mallory@campus.edu',
      password: 'Password123',
      role: 'admin',
    });
    expect(escalated.status).toBe(400);

    // Register student
    const signup = await request(app).post('/api/v1/auth/register/email').send({
      name: 'Riya Patel',
      email: 'riya@campus.edu',
      password: 'Password123',
    });
    expect(signup.status).toBe(201);
    expect(signup.body.data.user.role).toBe('student');
    expect(signup.body.data.user.passwordHash).toBeUndefined();
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].type).toBe('verify_otp');
    expect(sentEmails[0].otpCode).toMatch(/^\d{6}$/);
    expect(sentEmails[0].verificationUrl).not.toContain(sentEmails[0].otpCode);

    // Block unverified login
    const unverifiedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'riya@campus.edu',
      password: 'Password123',
    });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Reject wrong OTP code
    const wrongOtp = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'riya@campus.edu',
      otp: sentEmails[0].otpCode === '000000' ? '111111' : '000000',
    });
    expect(wrongOtp.status).toBe(400);
    expect(wrongOtp.body.error.code).toBe('INVALID_OTP');

    // Verify email using emailed 6-digit OTP
    const verified = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'riya@campus.edu',
      otp: sentEmails[0].otpCode,
    });
    expect(verified.status).toBe(200);
    expect(verified.body.data.user.isEmailVerified).toBe(true);
    expect(sentEmails.some((e) => e.type === 'welcome')).toBe(true);

    // Login sets HttpOnly refresh cookie & returns access token
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'riya@campus.edu',
      password: 'Password123',
    });
    expect(login.status).toBe(200);
    const accessToken = login.body.data.accessToken;
    expect(accessToken).toBeTruthy();

    const setCookies = login.headers['set-cookie'];
    const refreshCookie = extractCookie(setCookies, 'cb_refresh');
    expect(refreshCookie).toBeTruthy();
    expect(setCookies.some((c) => c.startsWith('cb_refresh=') && /httponly/i.test(c))).toBe(true);

    // GET /users/me
    const me = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('riya@campus.edu');

    // PATCH /users/me allows safe fields including optional unverified phone
    const updated = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Riya P.', preferredDiet: 'veg', phone: '+919876543210' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.user.name).toBe('Riya P.');
    expect(updated.body.data.user.preferredDiet).toBe('veg');
    expect(updated.body.data.user.phone).toBe('+919876543210');
    expect(updated.body.data.user.isPhoneVerified).toBe(false);

    // PATCH /users/me blocks role escalation and verification flag tampering
    const badPatch = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'admin' });
    expect(badPatch.status).toBe(400);

    const badVerifyFlag = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ isPhoneVerified: true });
    expect(badVerifyFlag.status).toBe(400);

    // Change password triggers security notification and revokes active sessions
    const changed = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'Password123', newPassword: 'ChangedPass456' });
    expect(changed.status).toBe(200);
    expect(
      sentEmails.some((e) => e.type === 'security' && e.eventType === 'password_changed')
    ).toBe(true);
    expect(
      (await request(app).post('/api/v1/auth/refresh').set('Cookie', [refreshCookie])).status
    ).toBe(401);
  });

  it('rotates refresh tokens and revokes entire session family on token reuse', async () => {
    await request(app).post('/api/v1/auth/register/email').send({
      name: 'Arjun',
      email: 'arjun@campus.edu',
      password: 'Password123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ email: 'arjun@campus.edu', otp: sentEmails[0].otpCode });

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'arjun@campus.edu',
      password: 'Password123',
    });
    const cookie1 = extractCookie(login.headers['set-cookie'], 'cb_refresh');

    // Rotate once -> succeeds
    const refresh1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookie1]);
    expect(refresh1.status).toBe(200);
    const cookie2 = extractCookie(refresh1.headers['set-cookie'], 'cb_refresh');
    expect(cookie2).not.toBe(cookie1);

    // Replay old cookie1 -> triggers family reuse detection
    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookie1]);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REUSE_DETECTED');

    // Legitimate cookie2 is now also revoked
    const afterReuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookie2]);
    expect(afterReuse.status).toBe(401);
  });

  it('supports logout and logout-all session revocation with security notification', async () => {
    await request(app).post('/api/v1/auth/register/email').send({
      name: 'Kabir',
      email: 'kabir@campus.edu',
      password: 'Password123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ email: 'kabir@campus.edu', otp: sentEmails[0].otpCode });

    const loginA = await request(app).post('/api/v1/auth/login').send({
      email: 'kabir@campus.edu',
      password: 'Password123',
    });
    const loginB = await request(app).post('/api/v1/auth/login').send({
      email: 'kabir@campus.edu',
      password: 'Password123',
    });

    const cookieA = extractCookie(loginA.headers['set-cookie'], 'cb_refresh');
    const cookieB = extractCookie(loginB.headers['set-cookie'], 'cb_refresh');

    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${loginA.body.data.accessToken}`);
    expect(logoutAll.status).toBe(200);
    expect(sentEmails.some((e) => e.type === 'security' && e.eventType === 'logout_all')).toBe(
      true
    );

    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookieA])).status).toBe(
      401
    );
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookieB])).status).toBe(
      401
    );
  });

  it('handles forgot-password (anti-enumeration + silent cooldown) and reset-password revoking active sessions', async () => {
    const unknownReset = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'nobody@campus.edu',
    });
    expect(unknownReset.status).toBe(200);
    expect(sentEmails).toHaveLength(0);

    await request(app).post('/api/v1/auth/register/email').send({
      name: 'Neha',
      email: 'neha@campus.edu',
      password: 'Password123',
    });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ email: 'neha@campus.edu', otp: sentEmails[0].otpCode });

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'neha@campus.edu',
      password: 'Password123',
    });
    const oldCookie = extractCookie(login.headers['set-cookie'], 'cb_refresh');

    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'neha@campus.edu',
    });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.message).toBe(unknownReset.body.data.message);
    const resetEmailsAfterFirst = sentEmails.filter((e) => e.type === 'reset');
    expect(resetEmailsAfterFirst).toHaveLength(1);

    // Immediate second request returns identical message without sending duplicate email
    const forgotAgain = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'neha@campus.edu',
    });
    expect(forgotAgain.status).toBe(200);
    expect(forgotAgain.body.data.message).toBe(unknownReset.body.data.message);
    expect(sentEmails.filter((e) => e.type === 'reset')).toHaveLength(1);

    const resetToken = extractQueryParam(resetEmailsAfterFirst[0].resetUrl, 'token');
    const reset = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewPassword456',
    });
    expect(reset.status).toBe(200);
    expect(
      sentEmails.some((e) => e.type === 'security' && e.eventType === 'password_reset')
    ).toBe(true);

    // Old session revoked
    expect(
      (await request(app).post('/api/v1/auth/refresh').set('Cookie', [oldCookie])).status
    ).toBe(401);

    // Old password rejected, new password works
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'neha@campus.edu', password: 'Password123' })
      ).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'neha@campus.edu', password: 'NewPassword456' })
      ).status
    ).toBe(200);
  });

  it('enforces email OTP resend cooldown and 5-attempt lockout', async () => {
    await request(app).post('/api/v1/auth/register/email').send({
      name: 'Devika',
      email: 'devika@campus.edu',
      password: 'Password123',
    });
    expect(sentEmails).toHaveLength(1);

    // Immediate resend hits 60s cooldown
    const reqCooldown = await request(app).post('/api/v1/auth/resend-email-verification').send({
      email: 'devika@campus.edu',
    });
    expect(reqCooldown.status).toBe(429);
    expect(reqCooldown.body.error.code).toBe('RESEND_COOLDOWN');

    // Attempt lockout after 5 wrong OTP guesses
    const wrongCode = sentEmails[0].otpCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i += 1) {
      const bad = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'devika@campus.edu',
        otp: wrongCode,
      });
      expect(bad.status).toBe(400);
    }
    const locked = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'devika@campus.edu',
      otp: wrongCode,
    });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('OTP_LOCKED');
  });

  it('disables mobile SMS OTP endpoints by default for MVP', async () => {
    const reqOtp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: '+919876543210',
      purpose: 'phone_login',
    });
    expect(reqOtp.status).toBe(404);
    expect(sentOtps).toHaveLength(0);

    const verifyOtp = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: '+919876543210',
      code: '123456',
      purpose: 'phone_login',
    });
    expect(verifyOtp.status).toBe(404);
  });

  it('keeps SMS OTP endpoints extensible when explicitly enabled via ENABLE_SMS_AUTH', async () => {
    const envConfig = makeTestEnv({ ENABLE_SMS_AUTH: true });
    const smsRepos = createInMemoryRepos();
    const smsLog = [];
    const allowGuard = (_req, _res, next) => next();
    const smsAuthRouter = createAuthRouter({
      envConfig,
      enableSmsAuth: true,
      emailProvider: {
        isConfigured: () => true,
        assertConfigured: () => {},
      },
      smsProvider: {
        isConfigured: () => true,
        assertConfigured: () => {},
        async sendOtp(payload) {
          smsLog.push(payload);
          return { delivered: true };
        },
      },
      repos: smsRepos,
      requireDatabase: allowGuard,
      requireAuthConfig: allowGuard,
      disableRateLimit: true,
      hashRounds: 4,
    });
    const smsApp = createApp({ authRouter: smsAuthRouter });

    const req1 = await request(smsApp).post('/api/v1/auth/otp/request').send({
      phone: '+919876543210',
      purpose: 'phone_login',
    });
    expect(req1.status).toBe(200);
    expect(smsLog).toHaveLength(1);
  });

  it('rejects unconfigured database/auth services cleanly with 503', async () => {
    const unconfiguredApp = createApp();
    const res = await request(unconfiguredApp).post('/api/v1/auth/login').send({
      email: 'test@campus.edu',
      password: 'Password123',
    });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_NOT_CONFIGURED');
  });
});
