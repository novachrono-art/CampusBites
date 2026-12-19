const SENSITIVE_KEY_PATTERN =
  /(pass(word)?|secret|token|authorization|cookie|otp|verification[-_]?code|reset[-_]?code|verification[-_]?url|reset[-_]?url|action[-_]?url|api[-_]?key|mongodb[-_]?uri|redis[-_]?url|smtp[-_]?(user|pass(word)?|host|from)|recipient|credential)/i;

const REDACTED = '[REDACTED]';
const MAX_DEPTH = 6;

/**
 * Recursively clones log payloads while redacting sensitive field values.
 */
export function redactValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
    };
  }
  if (depth >= MAX_DEPTH) return '[MAX_DEPTH]';
  if (seen.has(value)) return '[CIRCULAR]';

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1, seen));
  }

  const output = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = REDACTED;
    } else {
      output[key] = redactValue(entry, depth + 1, seen);
    }
  }
  return output;
}

function writeLog(level, message, context = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: 'campusbites-api',
    message,
    ...redactValue(context),
  };

  const line = JSON.stringify(payload);
  if (level === 'error' || level === 'warn') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info(message, context) {
    writeLog('info', message, context);
  },
  warn(message, context) {
    writeLog('warn', message, context);
  },
  error(message, context) {
    writeLog('error', message, context);
  },
};
