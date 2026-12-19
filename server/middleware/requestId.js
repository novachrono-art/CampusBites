import crypto from 'node:crypto';

export function requestIdMiddleware(req, res, next) {
  const incomingId = req.get('X-Request-Id');
  const safeId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId)
      ? incomingId
      : `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  req.id = safeId;
  res.setHeader('X-Request-Id', safeId);
  next();
}
