import { logger as defaultLogger } from '../config/logger.js';

/**
 * Writes an audit trail entry for a sensitive administrative operation.
 * Audit write failures are logged without leaking secrets and never silently fake success.
 */
export function createAuditLogger({ auditRepo, logger = defaultLogger } = {}) {
  if (!auditRepo?.create) return null;

  return async function recordAudit(entry = {}) {
    const payload = {
      actorId: entry.actorId || null,
      actorRole: entry.actorRole || entry.actor?.role || 'system',
      actorName: entry.actorName || entry.actor?.name || '',
      action: String(entry.action || '').trim().toLowerCase(),
      targetType: entry.targetType || 'system',
      targetId: entry.targetId ? String(entry.targetId) : '',
      summary: entry.summary ? String(entry.summary).slice(0, 300) : '',
      metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {},
      requestId: entry.requestId || '',
    };

    if (!payload.action) return null;

    try {
      return await auditRepo.create(payload);
    } catch (err) {
      logger.warn?.('Failed to write audit log entry', {
        action: payload.action,
        targetType: payload.targetType,
        errorName: err?.name,
        errorCode: err?.code,
      });
      return null;
    }
  };
}

export function serializeAuditLog(doc) {
  return {
    id: String(doc._id ?? doc.id),
    actorId: doc.actorId ? String(doc.actorId) : null,
    actorRole: doc.actorRole || 'system',
    actorName: doc.actorName || '',
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId || '',
    summary: doc.summary || '',
    metadata: doc.metadata || {},
    requestId: doc.requestId || '',
    createdAt: doc.createdAt || null,
  };
}
