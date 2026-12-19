export class AppError extends Error {
  constructor(statusCode, code, message, details = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message, details = [], code = 'VALIDATION_ERROR') {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'You do not have permission to perform this action') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Requested resource was not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message, details = []) {
    return new AppError(409, 'CONFLICT', message, details);
  }

  static serviceNotConfigured(serviceName, missingKeys = []) {
    const details = missingKeys.map((field) => ({
      field,
      message: `${field} is not configured`,
    }));
    return new AppError(
      503,
      'SERVICE_NOT_CONFIGURED',
      `${serviceName} is not configured in this environment.`,
      details
    );
  }
}
