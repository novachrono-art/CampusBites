import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/canteenHours.js';
import { serializeAuditLog } from './auditLog.service.js';

function serializeAdminUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email ?? null,
    phone: user.phone ?? null,
    role: user.role,
    accountStatus: user.accountStatus,
    isEmailVerified: Boolean(user.isEmailVerified),
    isPhoneVerified: Boolean(user.isPhoneVerified),
    assignedCanteenIds: Array.isArray(user.assignedCanteenIds)
      ? user.assignedCanteenIds.map((id) => String(id))
      : [],
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
}

function assertAdmin(user) {
  if (!user) throw AppError.unauthorized('Authentication required.');
  if (user.role !== 'admin') {
    throw AppError.forbidden('Only administrators can access this resource.');
  }
}

const STATUS_ACTION = {
  active: 'user.activated',
  suspended: 'user.suspended',
  deleted: 'user.deleted',
};

/**
 * Administrator console business logic.
 * All role changes, suspensions, and destructive actions enforce invariants
 * (last active administrator protection) and write audit trail entries.
 */
export function createAdminService({
  adminUserRepo,
  auditRepo,
  analyticsRepo,
  auditLogger = null,
  logger,
  clock = () => new Date(),
}) {
  async function recordAudit(entry) {
    if (auditLogger) return auditLogger(entry);
    if (!auditRepo?.create) return null;
    try {
      return await auditRepo.create({
        actorId: entry.actorId || null,
        actorRole: entry.actorRole || 'system',
        actorName: entry.actorName || '',
        action: String(entry.action || '').toLowerCase(),
        targetType: entry.targetType || 'system',
        targetId: entry.targetId ? String(entry.targetId) : '',
        summary: entry.summary || '',
        metadata: entry.metadata || {},
        requestId: entry.requestId || '',
      });
    } catch (err) {
      logger?.warn?.('Failed to write audit log entry', {
        action: entry.action,
        targetType: entry.targetType,
        errorName: err?.name,
      });
      return null;
    }
  }

  async function getOverview(actor) {
    assertAdmin(actor);
    if (!analyticsRepo?.getOverviewCounts) {
      throw AppError.serviceNotConfigured('Admin analytics');
    }
    return analyticsRepo.getOverviewCounts();
  }

  async function getAnalytics(actor, query = {}) {
    assertAdmin(actor);
    if (!analyticsRepo?.getAnalytics) {
      throw AppError.serviceNotConfigured('Admin analytics');
    }
    return analyticsRepo.getAnalytics({ limit: query.limit || 5 });
  }

  async function listUsers(actor, query = {}) {
    assertAdmin(actor);
    const page = query.page || 1;
    const limit = query.limit || 20;
    const { items, total } = await adminUserRepo.listPaginated({
      q: query.q,
      role: query.role || 'all',
      status: query.status || 'all',
      page,
      limit,
    });
    return {
      items: items.map(serializeAdminUser),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function getUser(actor, userId) {
    assertAdmin(actor);
    const user = await adminUserRepo.findById(userId);
    if (!user) {
      throw AppError.notFound('User was not found.');
    }
    return serializeAdminUser(user);
  }

  async function updateUser(actor, userId, patch, { requestId = '' } = {}) {
    assertAdmin(actor);

    const existing = await adminUserRepo.findById(userId);
    if (!existing) {
      throw AppError.notFound('User was not found.');
    }

    const nextRole = patch.role !== undefined ? patch.role : existing.role;
    const nextStatus = patch.accountStatus !== undefined ? patch.accountStatus : existing.accountStatus;
    const roleChanged = nextRole !== existing.role;
    const statusChanged = nextStatus !== existing.accountStatus;

    if (!roleChanged && !statusChanged) {
      return serializeAdminUser(existing);
    }

    const losesActiveAdmin =
      existing.role === 'admin' &&
      existing.accountStatus === 'active' &&
      (nextRole !== 'admin' || nextStatus !== 'active');

    if (losesActiveAdmin) {
      const remaining = await adminUserRepo.countActiveAdminsExcluding(userId);
      if (remaining < 1) {
        throw new AppError(
          422,
          'INVALID_STATE',
          'Cannot demote, suspend, or delete the last active administrator. Promote another active administrator first.'
        );
      }
    }

    const update = {};
    if (roleChanged) update.role = nextRole;
    if (statusChanged) update.accountStatus = nextStatus;
    if (nextStatus === 'deleted' && existing.accountStatus !== 'deleted') {
      update.deletedAt = clock();
    }
    if (nextStatus === 'active' && existing.accountStatus === 'deleted') {
      update.deletedAt = null;
    }
    if (roleChanged && nextRole !== 'canteen_manager') {
      update.assignedCanteenIds = [];
    }

    const updated = await adminUserRepo.updateById(userId, update);

    if (roleChanged && nextRole !== 'canteen_manager') {
      await adminUserRepo.pullFromCanteenManagerIds?.(userId);
    }

    if (statusChanged && nextStatus !== 'active') {
      await adminUserRepo.revokeSessionsForUser?.(
        userId,
        nextStatus === 'deleted' ? 'admin_deleted' : 'admin_suspended'
      );
    }

    if (statusChanged && STATUS_ACTION[nextStatus]) {
      await recordAudit({
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.name || '',
        action: STATUS_ACTION[nextStatus],
        targetType: 'user',
        targetId: existing._id ?? existing.id,
        summary: `Account status changed from ${existing.accountStatus} to ${nextStatus}.`,
        metadata: {
          from: { accountStatus: existing.accountStatus },
          to: { accountStatus: nextStatus },
          reason: patch.reason || '',
        },
        requestId,
      });
    }

    if (roleChanged) {
      await recordAudit({
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.name || '',
        action: 'user.role_changed',
        targetType: 'user',
        targetId: existing._id ?? existing.id,
        summary: `Role changed from ${existing.role} to ${nextRole}.`,
        metadata: {
          from: { role: existing.role },
          to: { role: nextRole },
          reason: patch.reason || '',
        },
        requestId,
      });
    }

    return serializeAdminUser(updated);
  }

  async function listAuditLogs(actor, query = {}) {
    assertAdmin(actor);
    const page = query.page || 1;
    const limit = query.limit || 20;
    const { items, total } = await auditRepo.listPaginated({
      action: query.action,
      targetType: query.targetType || 'all',
      actorId: query.actorId,
      page,
      limit,
    });
    const actions = auditRepo.listDistinctActions ? await auditRepo.listDistinctActions() : [];
    return {
      items: items.map(serializeAuditLog),
      meta: {
        ...buildPaginationMeta({ page, limit, total }),
        actions,
      },
    };
  }

  return {
    recordAudit,
    getOverview,
    getAnalytics,
    listUsers,
    getUser,
    updateUser,
    listAuditLogs,
  };
}
