import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';

/**
 * Provider-agnostic SMS OTP interface.
 * Supports Twilio Messages API and MSG91 OTP endpoint via env configuration.
 * Never logs OTP codes or returns them in API responses.
 */
export function createSmsProvider(envConfig) {
  function isConfigured() {
    return Boolean(envConfig.capabilities.sms);
  }

  function assertConfigured() {
    if (!isConfigured()) {
      throw AppError.serviceNotConfigured('SMS OTP service', envConfig.missing.sms);
    }
  }

  async function sendViaTwilio({ phone, code, expiresInMinutes }) {
    if (!envConfig.SMS_FROM) {
      throw AppError.serviceNotConfigured('SMS OTP service', ['SMS_FROM']);
    }
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      envConfig.SMS_ACCOUNT_ID
    )}/Messages.json`;
    const authHeader = Buffer.from(
      `${envConfig.SMS_ACCOUNT_ID}:${envConfig.SMS_AUTH_TOKEN}`
    ).toString('base64');
    const body = new URLSearchParams({
      To: phone,
      From: envConfig.SMS_FROM,
      Body: `Your CampusBites verification code is ${code}. It expires in ${expiresInMinutes} minutes.`,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      throw new AppError(
        502,
        'SMS_DELIVERY_FAILED',
        'Unable to deliver verification code right now. Please try again.'
      );
    }
    return { delivered: true, provider: 'twilio' };
  }

  async function sendViaMsg91({ phone, code, expiresInMinutes }) {
    if (!envConfig.SMS_VERIFICATION_SERVICE_ID) {
      throw AppError.serviceNotConfigured('SMS OTP service', ['SMS_VERIFICATION_SERVICE_ID']);
    }
    const digitsOnly = phone.replace(/\D/g, '');
    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: envConfig.SMS_AUTH_TOKEN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: envConfig.SMS_VERIFICATION_SERVICE_ID,
        mobile: digitsOnly,
        otp: code,
        otp_expiry: expiresInMinutes,
      }),
    });

    if (!response.ok) {
      throw new AppError(
        502,
        'SMS_DELIVERY_FAILED',
        'Unable to deliver verification code right now. Please try again.'
      );
    }
    return { delivered: true, provider: 'msg91' };
  }

  return {
    isConfigured,
    assertConfigured,
    async sendOtp({ phone, code, purpose, expiresInMinutes }) {
      assertConfigured();
      const providerKey = envConfig.SMS_PROVIDER.toLowerCase();

      try {
        let result;
        if (providerKey === 'twilio') {
          result = await sendViaTwilio({ phone, code, expiresInMinutes });
        } else if (providerKey === 'msg91') {
          result = await sendViaMsg91({ phone, code, expiresInMinutes });
        } else {
          throw new AppError(
            503,
            'SERVICE_NOT_CONFIGURED',
            'Configured SMS provider adapter is not supported.'
          );
        }

        logger.info('SMS OTP dispatched', { provider: result.provider, purpose });
        return result;
      } catch (err) {
        if (err instanceof AppError) throw err;
        logger.error('SMS OTP dispatch failed', {
          provider: providerKey,
          purpose,
          errorName: err?.name,
        });
        throw new AppError(
          502,
          'SMS_DELIVERY_FAILED',
          'Unable to deliver verification code right now. Please try again.'
        );
      }
    },
  };
}
