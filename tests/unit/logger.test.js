import { describe, expect, it } from 'vitest';
import { redactValue } from '../../server/config/logger.js';

describe('server/config/logger redactValue', () => {
  it('redacts sensitive keys recursively while keeping safe operational fields', () => {
    const result = redactValue({
      requestId: 'req_abc123',
      statusCode: 200,
      errorCode: 'NOT_FOUND',
      password: 'plaintext-password',
      nested: {
        authorization: 'Bearer fake.jwt.token',
        mongodb_uri: 'mongodb+srv://secret',
        otpCode: '123456',
        verificationCode: '654321',
        safeField: 'visible',
      },
    });

    expect(result.requestId).toBe('req_abc123');
    expect(result.statusCode).toBe(200);
    expect(result.errorCode).toBe('NOT_FOUND');
    expect(result.password).toBe('[REDACTED]');
    expect(result.nested.authorization).toBe('[REDACTED]');
    expect(result.nested.mongodb_uri).toBe('[REDACTED]');
    expect(result.nested.otpCode).toBe('[REDACTED]');
    expect(result.nested.verificationCode).toBe('[REDACTED]');
    expect(result.nested.safeField).toBe('visible');
  });

  it('handles circular references safely', () => {
    const obj = { ok: true };
    obj.self = obj;
    const redacted = redactValue(obj);
    expect(redacted.ok).toBe(true);
    expect(redacted.self).toBe('[CIRCULAR]');
  });
});
