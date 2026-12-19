import nodemailer from 'nodemailer';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import {
  renderPasswordResetEmail,
  renderSecurityNotificationEmail,
  renderVerificationEmail,
  renderVerificationOtpEmail,
  renderWelcomeEmail,
} from './emailTemplates.js';

const DEFAULT_SMTP_PORT = 587;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_RETRY_DELAY_MS = 300;
const CONNECTION_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 15_000;

const TRANSIENT_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ECONNRESET',
  'ESOCKET',
  'ECONNECTION',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'EDNS',
  'EAI_AGAIN',
]);

const SOCKET_RESET_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ECONNRESET',
  'ESOCKET',
  'ECONNECTION',
  'ECONNREFUSED',
  'EPIPE',
]);

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isTransientSmtpError(err) {
  if (!err) return false;
  const code = typeof err.code === 'string' ? err.code.toUpperCase() : '';
  if (TRANSIENT_ERROR_CODES.has(code)) return true;

  const responseCode = Number(err.responseCode);
  if (Number.isInteger(responseCode) && responseCode >= 400 && responseCode < 500) {
    return true;
  }

  return false;
}

function shouldResetTransporter(err) {
  if (!err) return false;
  const code = typeof err.code === 'string' ? err.code.toUpperCase() : '';
  return SOCKET_RESET_ERROR_CODES.has(code);
}

function buildTransportOptions(envConfig) {
  const port = Number(envConfig.SMTP_PORT) || DEFAULT_SMTP_PORT;
  const useImplicitTls = port === 465;

  return {
    host: envConfig.SMTP_HOST,
    port,
    // Brevo transactional SMTP uses STARTTLS on port 587 (secure: false, requireTLS: true).
    // Implicit TLS (secure: true) is used only if explicitly configured on port 465.
    secure: useImplicitTls,
    requireTLS: !useImplicitTls,
    auth: {
      user: envConfig.SMTP_USER,
      pass: envConfig.SMTP_PASSWORD,
    },
    tls: {
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: GREETING_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
  };
}

function extractSafeSmtpDiagnostics(err, { port, template, attempts, isTransient }) {
  return {
    template,
    port,
    attempts,
    isTransient,
    errorName: err?.name || 'Error',
    errorCode: typeof err?.code === 'string' ? err.code : undefined,
    responseCode: Number.isInteger(Number(err?.responseCode))
      ? Number(err.responseCode)
      : undefined,
    command: typeof err?.command === 'string' ? err.command : undefined,
    syscall: typeof err?.syscall === 'string' ? err.syscall : undefined,
  };
}

export function createSmtpEmailProvider(
  envConfig,
  {
    createTransport = nodemailer.createTransport,
    sleep = defaultSleep,
    maxRetries = DEFAULT_MAX_RETRIES,
    baseRetryDelayMs = DEFAULT_BASE_RETRY_DELAY_MS,
  } = {}
) {
  let cachedTransporter = null;

  function isConfigured() {
    return Boolean(envConfig?.capabilities?.smtp);
  }

  function assertConfigured() {
    if (!isConfigured()) {
      throw AppError.serviceNotConfigured('Email delivery service', envConfig?.missing?.smtp || []);
    }
  }

  function resetTransporter() {
    if (cachedTransporter && typeof cachedTransporter.close === 'function') {
      try {
        cachedTransporter.close();
      } catch {
        // Ignore close errors on broken sockets.
      }
    }
    cachedTransporter = null;
  }

  function getTransporter() {
    if (!cachedTransporter) {
      cachedTransporter = createTransport(buildTransportOptions(envConfig));
    }
    return cachedTransporter;
  }

  async function verifyConnection() {
    assertConfigured();
    const port = Number(envConfig.SMTP_PORT) || DEFAULT_SMTP_PORT;
    try {
      const transporter = getTransporter();
      await transporter.verify();
      logger.info('SMTP transporter connection verified', {
        port,
        tlsMode: port === 465 ? 'implicit_tls' : 'starttls',
      });
      return {
        ok: true,
        port,
        tlsMode: port === 465 ? 'implicit_tls' : 'starttls',
      };
    } catch (err) {
      const isTransient = isTransientSmtpError(err);
      if (shouldResetTransporter(err)) {
        resetTransporter();
      }
      const diagnostics = extractSafeSmtpDiagnostics(err, {
        port,
        template: 'verify_connection',
        attempts: 1,
        isTransient,
      });
      logger.error('SMTP transporter verification failed', diagnostics);
      return {
        ok: false,
        ...diagnostics,
      };
    }
  }

  async function sendMail({ to, subject, text, html, template = 'transactional' }) {
    assertConfigured();
    const port = Number(envConfig.SMTP_PORT) || DEFAULT_SMTP_PORT;
    const totalAttempts = Math.max(1, Number(maxRetries) + 1);

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      try {
        const transporter = getTransporter();
        const info = await transporter.sendMail({
          from: envConfig.SMTP_FROM,
          to,
          subject,
          text,
          html,
        });

        logger.info('Transactional email dispatched', {
          template,
          messageId: info?.messageId || null,
          attempts: attempt,
        });

        return {
          delivered: true,
          messageId: info?.messageId || null,
          attempts: attempt,
        };
      } catch (err) {
        const transient = isTransientSmtpError(err);
        if (shouldResetTransporter(err)) {
          resetTransporter();
        }

        const diagnostics = extractSafeSmtpDiagnostics(err, {
          port,
          template,
          attempts: attempt,
          isTransient: transient,
        });

        if (transient && attempt < totalAttempts) {
          const backoffMs = baseRetryDelayMs * 2 ** (attempt - 1);
          const jitterMs = baseRetryDelayMs > 0 ? Math.floor(Math.random() * 100) : 0;
          logger.warn('Transient SMTP error; retrying email delivery', {
            ...diagnostics,
            nextRetryDelayMs: backoffMs + jitterMs,
          });
          await sleep(backoffMs + jitterMs);
          continue;
        }

        logger.error('SMTP email dispatch failed', diagnostics);
        break;
      }
    }

    throw new AppError(
      502,
      'EMAIL_DELIVERY_FAILED',
      'Unable to send email right now. Please try again shortly.'
    );
  }

  return {
    isConfigured,
    assertConfigured,
    verifyConnection,
    resetTransporter,
    async sendVerificationEmail({ to, name, verificationUrl, otpCode, expiresInMinutes = 60 }) {
      const rendered = renderVerificationEmail({
        name,
        verificationUrl,
        otpCode,
        expiresInMinutes,
      });
      return sendMail({
        to,
        ...rendered,
        template: otpCode ? 'email_verification_otp' : 'email_verification',
      });
    },
    async sendVerificationOtpEmail({ to, name, otpCode, verificationUrl, expiresInMinutes = 10 }) {
      const rendered = renderVerificationOtpEmail({
        name,
        otpCode,
        verificationUrl,
        expiresInMinutes,
      });
      return sendMail({ to, ...rendered, template: 'email_verification_otp' });
    },
    async sendPasswordResetEmail({ to, name, resetUrl, expiresInMinutes = 60 }) {
      const rendered = renderPasswordResetEmail({ name, resetUrl, expiresInMinutes });
      return sendMail({ to, ...rendered, template: 'password_reset' });
    },
    async sendWelcomeEmail({ to, name, appUrl }) {
      const rendered = renderWelcomeEmail({ name, appUrl });
      return sendMail({ to, ...rendered, template: 'welcome' });
    },
    async sendSecurityNotificationEmail({
      to,
      name,
      eventType,
      eventTitle,
      message,
      occurredAt,
      actionUrl,
      actionLabel,
    }) {
      const rendered = renderSecurityNotificationEmail({
        name,
        eventType,
        eventTitle,
        message,
        occurredAt,
        actionUrl,
        actionLabel,
      });
      return sendMail({ to, ...rendered, template: 'security_notification' });
    },
  };
}
