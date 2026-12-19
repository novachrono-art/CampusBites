import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';

export function notFoundApiHandler(req, res) {
  return sendError(
    res,
    404,
    'NOT_FOUND',
    `API endpoint ${req.method} ${req.originalUrl.split('?')[0]} was not found.`,
    [],
    req.id
  );
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Operational AppError
  if (err instanceof AppError || err?.isOperational) {
    if (err.statusCode >= 500) {
      logger.error('Operational server error', {
        requestId: req.id,
        code: err.code,
        statusCode: err.statusCode,
        message: err.message,
      });
    }
    return sendError(res, err.statusCode, err.code, err.message, err.details || [], req.id);
  }

  // Malformed JSON request body
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Malformed JSON request body.', [], req.id);
  }

  // Multer multipart upload errors (file size, count, field)
  if (err?.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Image file must be 5 MB or smaller.'
        : err.code === 'LIMIT_FILE_COUNT'
          ? 'Upload only one image at a time.'
          : 'Invalid image upload request.';
    return sendError(res, 400, 'VALIDATION_ERROR', message, [{ field: 'image', message }], req.id);
  }

  // Zod validation error
  if (err?.name === 'ZodError' && Array.isArray(err.issues)) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed.', details, req.id);
  }

  // Mongoose invalid ObjectId cast error
  if (err?.name === 'CastError') {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      `Invalid identifier provided for field "${err.path || 'id'}".`,
      [],
      req.id
    );
  }

  // Mongoose schema validation error
  if (err?.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Database validation failed.', details, req.id);
  }

  // MongoDB duplicate key error
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return sendError(
      res,
      409,
      'CONFLICT',
      'A record with the provided unique value already exists.',
      fields.map((field) => ({ field, message: `${field} is already in use` })),
      req.id
    );
  }

  // Unknown unexpected error — never expose stack traces or internal details
  logger.error('Unhandled server error', {
    requestId: req.id,
    errorName: err?.name,
    errorCode: err?.code,
    message: env.isProduction ? 'Internal server error' : err?.message,
  });

  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'An unexpected server error occurred. Please try again later.',
    [],
    req.id
  );
}
