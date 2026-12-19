import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSmtpEmailProvider,
  isTransientSmtpError,
} from '../../server/services/providers/emailProvider.js';
import {
  renderPasswordResetEmail,
  renderSecurityNotificationEmail,
  renderVerificationEmail,
  renderVerificationOtpEmail,
  renderWelcomeEmail,
  sanitizeUrl,
} from '../../server/services/providers/emailTemplates.js';
import { redactValue } from '../../server/config/logger.js';

function makeSmtpEnv(overrides = {}) {
  return {
    SMTP_HOST: 'smtp-relay.brevo.com',
    SMTP_PORT: 587,
    SMTP_USER: 'brevo-login-user-sentinel',
    SMTP_PASSWORD: 'xsmtpsib-secret-password-sentinel',
    SMTP_FROM: 'CampusBites <no-reply@campusbites.edu>',
    capabilities: { smtp: true },
    missing: { smtp: [] },
    ...overrides,
  };
}

describe('Brevo SMTP email templates', () => {
  it('renders branded responsive HTML and text for all four transactional templates', () => {
    const otp = renderVerificationOtpEmail({
      name: 'Riya <script>alert(1)</script>',
      otpCode: '482910',
      verificationUrl: 'https://campusbites.edu/verify-email?token=abc',
      expiresInMinutes: 10,
    });
    expect(otp.subject).toMatch(/CampusBites/i);
    expect(otp.html).toContain('CampusBites');
    expect(otp.html).toContain('482910');
    expect(otp.html).toContain('#1B4332');
    expect(otp.html).toContain('@media only screen and (max-width: 600px)');
    expect(otp.html).not.toContain('<script>');
    expect(otp.html).toContain('&lt;script&gt;');
    expect(otp.text).toContain('482910');
    expect(otp.text).toContain('10 minutes');

    const linkOnly = renderVerificationEmail({
      name: 'Arjun',
      verificationUrl: 'https://campusbites.edu/verify-email?token=xyz',
      expiresInMinutes: 60,
    });
    expect(linkOnly.html).toContain('Verify email address');
    expect(linkOnly.html).toContain('https://campusbites.edu/verify-email?token=xyz');
    expect(linkOnly.text).toContain('https://campusbites.edu/verify-email?token=xyz');

    const reset = renderPasswordResetEmail({
      name: 'Neha',
      resetUrl: 'https://campusbites.edu/reset-password?token=reset123',
      expiresInMinutes: 60,
    });
    expect(reset.subject).toMatch(/reset/i);
    expect(reset.html).toContain('CampusBites');
    expect(reset.html).toContain('Reset password');
    expect(reset.html).toContain('reset123');
    expect(reset.text).toContain('60 minutes');

    const welcome = renderWelcomeEmail({
      name: 'Kabir',
      appUrl: 'https://campusbites.edu/explore',
    });
    expect(welcome.subject).toMatch(/Welcome to CampusBites/i);
    expect(welcome.html).toContain('Explore campus menus');
    expect(welcome.text).toContain('INR');
    expect(welcome.html).not.toMatch(/checkout|shopping cart|delivery tracking/i);

    const security = renderSecurityNotificationEmail({
      name: 'Devika',
      eventType: 'password_changed',
      occurredAt: new Date('2026-12-19T12:00:00Z'),
      actionUrl: 'https://campusbites.edu/forgot-password',
    });
    expect(security.subject).toMatch(/password was changed/i);
    expect(security.html).toContain('Password changed');
    expect(security.html).toContain('#C86D3B');
    expect(security.text).toContain('IST');
  });

  it('rejects non-http(s) URLs in templates', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeUrl('data:text/html,hi')).toBe('');
    expect(sanitizeUrl('https://campusbites.edu/verify')).toBe('https://campusbites.edu/verify');

    const rendered = renderPasswordResetEmail({
      name: 'Student',
      resetUrl: 'javascript:alert(1)',
      expiresInMinutes: 30,
    });
    expect(rendered.html).not.toContain('javascript:');
  });
});

describe('createSmtpEmailProvider (Brevo STARTTLS)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('configures Nodemailer with STARTTLS on port 587 and requires TLSv1.2+', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-1@brevo>' });
    const createTransport = vi.fn(() => ({ sendMail, close: vi.fn() }));
    const provider = createSmtpEmailProvider(makeSmtpEnv(), { createTransport });

    const res = await provider.sendVerificationOtpEmail({
      to: 'student@campus.edu',
      name: 'Asha',
      otpCode: '123456',
      expiresInMinutes: 10,
    });

    expect(res).toEqual({ delivered: true, messageId: '<msg-1@brevo>', attempts: 1 });
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp-relay.brevo.com',
        port: 587,
        secure: false,
        requireTLS: true,
        tls: { minVersion: 'TLSv1.2' },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
        auth: {
          user: 'brevo-login-user-sentinel',
          pass: 'xsmtpsib-secret-password-sentinel',
        },
      })
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'CampusBites <no-reply@campusbites.edu>',
        to: 'student@campus.edu',
      })
    );
  });

  it('retries transient SMTP errors safely and resets broken sockets', async () => {
    const transientErr = Object.assign(new Error('socket timeout'), {
      code: 'ETIMEDOUT',
      command: 'CONN',
    });
    const sendMail = vi
      .fn()
      .mockRejectedValueOnce(transientErr)
      .mockResolvedValueOnce({ messageId: '<msg-retry@brevo>' });
    const close = vi.fn();
    const createTransport = vi.fn(() => ({ sendMail, close }));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const errLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    const provider = createSmtpEmailProvider(makeSmtpEnv(), {
      createTransport,
      sleep,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    const result = await provider.sendWelcomeEmail({
      to: 'retry@campus.edu',
      name: 'Vikram',
      appUrl: 'https://campusbites.edu/explore',
    });

    expect(result).toEqual({ delivered: true, messageId: '<msg-retry@brevo>', attempts: 2 });
    expect(close).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(errLog).toHaveBeenCalledTimes(1);
    const logText = errLog.mock.calls[0][0];
    expect(logText).not.toContain('brevo-login-user-sentinel');
    expect(logText).not.toContain('xsmtpsib-secret-password-sentinel');
    expect(logText).not.toContain('retry@campus.edu');
  });

  it('does not retry permanent authentication errors and never leaks credentials or OTPs', async () => {
    const authErr = Object.assign(
      new Error('Invalid login for brevo-login-user-sentinel with xsmtpsib-secret-password-sentinel'),
      { code: 'EAUTH', responseCode: 535, command: 'AUTH PLAIN' }
    );
    const sendMail = vi.fn().mockRejectedValue(authErr);
    const createTransport = vi.fn(() => ({ sendMail, close: vi.fn() }));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const errLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    const provider = createSmtpEmailProvider(makeSmtpEnv(), {
      createTransport,
      sleep,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await expect(
      provider.sendVerificationOtpEmail({
        to: 'secret-user@campus.edu',
        name: 'Meera',
        otpCode: '998877',
        expiresInMinutes: 10,
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'EMAIL_DELIVERY_FAILED',
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();

    const logOutput = errLog.mock.calls.map((c) => c[0]).join('\n');
    expect(logOutput).not.toContain('brevo-login-user-sentinel');
    expect(logOutput).not.toContain('xsmtpsib-secret-password-sentinel');
    expect(logOutput).not.toContain('secret-user@campus.edu');
    expect(logOutput).not.toContain('998877');
    expect(logOutput).toContain('EAUTH');
    expect(logOutput).toContain('535');
  });

  it('fails safely with 503 SERVICE_NOT_CONFIGURED when SMTP vars are missing', async () => {
    const provider = createSmtpEmailProvider({
      capabilities: { smtp: false },
      missing: { smtp: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'] },
    });

    await expect(
      provider.sendWelcomeEmail({ to: 'a@campus.edu', name: 'Test' })
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'SERVICE_NOT_CONFIGURED',
    });
  });

  it('classifies transient vs permanent SMTP errors accurately', () => {
    expect(isTransientSmtpError({ code: 'ETIMEDOUT' })).toBe(true);
    expect(isTransientSmtpError({ code: 'ECONNRESET' })).toBe(true);
    expect(isTransientSmtpError({ responseCode: 421 })).toBe(true);
    expect(isTransientSmtpError({ responseCode: 451 })).toBe(true);
    expect(isTransientSmtpError({ code: 'EAUTH', responseCode: 535 })).toBe(false);
    expect(isTransientSmtpError({ responseCode: 550 })).toBe(false);
  });

  it('supports verifyConnection() with safe diagnostics', async () => {
    const verify = vi.fn().mockResolvedValue(true);
    const createTransport = vi.fn(() => ({ verify, close: vi.fn() }));
    const provider = createSmtpEmailProvider(makeSmtpEnv(), { createTransport });

    const ok = await provider.verifyConnection();
    expect(ok).toEqual({ ok: true, port: 587, tlsMode: 'starttls' });
  });

  it('redacts SMTP host/password/user/from/url keys in structured logger', () => {
    const redacted = redactValue({
      smtpHost: 'smtp-relay.brevo.com',
      smtp_user: 'user',
      smtpPassword: 'secret',
      smtpFrom: 'from@campus.edu',
      resetUrl: 'https://campus.edu/reset?token=123',
      verificationUrl: 'https://campus.edu/verify?token=456',
      recipient: 'student@campus.edu',
      safeTemplate: 'password_reset',
    });

    expect(redacted.smtpHost).toBe('[REDACTED]');
    expect(redacted.smtp_user).toBe('[REDACTED]');
    expect(redacted.smtpPassword).toBe('[REDACTED]');
    expect(redacted.smtpFrom).toBe('[REDACTED]');
    expect(redacted.resetUrl).toBe('[REDACTED]');
    expect(redacted.verificationUrl).toBe('[REDACTED]');
    expect(redacted.recipient).toBe('[REDACTED]');
    expect(redacted.safeTemplate).toBe('password_reset');
  });
});
