export function sendSuccess(res, data, statusCode = 200, meta) {
  const payload = {
    success: true,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

export function sendError(res, statusCode, code, message, details = [], requestId) {
  const error = {
    code,
    message,
    details,
  };
  if (requestId) {
    error.requestId = requestId;
  }
  return res.status(statusCode).json({
    success: false,
    error,
  });
}
