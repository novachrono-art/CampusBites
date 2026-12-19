import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createAdminRouter } from '../../server/routes/admin.routes.js';
import { createAdminProvisionService } from '../../server/services/adminProvision.service.js';
import { createReviewService } from '../../server/services/review.service.js';

const ADMIN_1_ID = '507f1f77bcf86cd799439011';
const ADMIN_2_ID = '507f1f77bcf86cd799439012';
const MANAGER_ID = '507f1f77bcf86cd799439021';
const STUDENT_ID = '507f1f77bcf86cd799439031';
const STUDENT_2_ID = '507f1f77bcf86cd799439032';
const SUSPENDED_ID = '507f1f77bcf86cd799439033';
const CANTEEN_ID = '507f1f77bcf86cd799439041';
const REVIEW_ID = '507f1f77bcf86cd799439051';
const DISH_ID = '507f1f77bcf86cd799439061';

const TEST_ENV = {
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'test-phase11-access-secret-key-for-vitest-123456',
  JWT_REFRESH_SECRET: 'test-phase11-refresh-secret-key-for-vitest-789012',
  RATING_PRIOR_WEIGHT: 5,
  TRENDING_WINDOW_DAYS: 30,
  TRENDING_HALF_LIFE_DAYS: 7,
  capabilities: { database: true, auth: true, cloudinary: false, smtp: false, sms: false },
  missing: { database: [], auth: [], cloudinary: [], smtp: [], sms: [] },
};

function signToken(user) {
  return jwt.sign({ sub: user._id, role: user.role, type: 'access' }, TEST_ENV.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

function createState() {
  const now = new Date('2026-12-19T12:00:00Z');
  let seq = 1;
  const nextId = () => `507f1f77bcf86cd79945${String(seq++).padStart(4, '0')}`;

  const users = new Map([
    [
      ADMIN_1_ID,
      {
        _id: ADMIN_1_ID,
        name: 'Primary Admin',
        email: 'admin1@campus.edu',
        role: 'admin',
        accountStatus: 'active',
        isEmailVerified: true,
        assignedCanteenIds: [],
        createdAt: now,
      },
    ],
    [
      ADMIN_2_ID,
      {
        _id: ADMIN_2_ID,
        name: 'Second Admin',
        email: 'admin2@campus.edu',
        role: 'student',
        accountStatus: 'active',
        isEmailVerified: true,
        assignedCanteenIds: [],
        createdAt: now,
      },
    ],
    [
      MANAGER_ID,
      {
        _id: MANAGER_ID,
        name: 'Priya Manager',
        email: 'priya@campus.edu',
        role: 'canteen_manager',
        accountStatus: 'active',
        isEmailVerified: true,
        assignedCanteenIds: [CANTEEN_ID],
        createdAt: now,
      },
    ],
    [
      STUDENT_ID,
      {
        _id: STUDENT_ID,
        name: 'Asha Student',
        email: 'asha@campus.edu',
        role: 'student',
        accountStatus: 'active',
        isEmailVerified: true,
        assignedCanteenIds: [],
        createdAt: now,
      },
    ],
    [
      STUDENT_2_ID,
      {
        _id: STUDENT_2_ID,
        name: 'Rohan Student',
        email: 'rohan@campus.edu',
        role: 'student',
        accountStatus: 'active',
        isEmailVerified: true,
        assignedCanteenIds: [],
        createdAt: now,
      },
    ],
    [
      SUSPENDED_ID,
      {
        _id: SUSPENDED_ID,
        name: 'Suspended User',
        email: 'suspended@campus.edu',
        role: 'student',
        accountStatus: 'suspended',
        isEmailVerified: true,
        assignedCanteenIds: [],
        createdAt: now,
      },
    ],
  ]);

  const canteens = new Map([
    [
      CANTEEN_ID,
      {
        _id: CANTEEN_ID,
        name: 'Banyan Courtyard',
        slug: 'banyan-courtyard',
        managerIds: [MANAGER_ID],
        isActive: true,
      },
    ],
  ]);

  const auditLogs = [];
  const revokedSessions = [];

  const adminUserRepo = {
    async listPaginated({ q, role = 'all', status = 'all', page = 1, limit = 20 }) {
      let rows = [...users.values()];
      if (role !== 'all') rows = rows.filter((u) => u.role === role);
      if (status !== 'all') rows = rows.filter((u) => u.accountStatus === status);
      if (q) {
        const needle = q.toLowerCase();
        rows = rows.filter((u) =>
          `${u.name} ${u.email || ''}`.toLowerCase().includes(needle)
        );
      }
      const start = (page - 1) * limit;
      return { items: rows.slice(start, start + limit), total: rows.length };
    },
    async findById(id) {
      return users.get(String(id)) || null;
    },
    async findByEmail(email) {
      return [...users.values()].find((u) => u.email === email) || null;
    },
    async create(data) {
      const _id = nextId();
      const doc = { _id, createdAt: now, updatedAt: now, assignedCanteenIds: [], ...data };
      users.set(_id, doc);
      return { ...doc };
    },
    async updateById(id, patch) {
      const existing = users.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...patch, updatedAt: now };
      users.set(String(id), updated);
      return { ...updated };
    },
    async countActiveAdminsExcluding(excludeUserId) {
      return [...users.values()].filter(
        (u) => u.role === 'admin' && u.accountStatus === 'active' && String(u._id) !== String(excludeUserId)
      ).length;
    },
    async pullFromCanteenManagerIds(userId) {
      for (const canteen of canteens.values()) {
        canteen.managerIds = (canteen.managerIds || []).filter((id) => String(id) !== String(userId));
      }
    },
    async revokeSessionsForUser(userId, reason) {
      revokedSessions.push({ userId: String(userId), reason });
    },
  };

  const auditRepo = {
    async create(data) {
      const doc = { _id: nextId(), createdAt: new Date(), ...data };
      auditLogs.push(doc);
      return { ...doc };
    },
    async listPaginated({ action, targetType = 'all', actorId, page = 1, limit = 20 }) {
      let rows = [...auditLogs].reverse();
      if (action) rows = rows.filter((l) => l.action === action);
      if (targetType !== 'all') rows = rows.filter((l) => l.targetType === targetType);
      if (actorId) rows = rows.filter((l) => String(l.actorId) === String(actorId));
      const start = (page - 1) * limit;
      return { items: rows.slice(start, start + limit), total: rows.length };
    },
    async listDistinctActions() {
      return [...new Set(auditLogs.map((l) => l.action))].sort();
    },
  };

  const analyticsRepo = {
    async getOverviewCounts() {
      const all = [...users.values()];
      return {
        users: {
          total: all.length,
          active: all.filter((u) => u.accountStatus === 'active').length,
          suspended: all.filter((u) => u.accountStatus === 'suspended').length,
          students: all.filter((u) => u.role === 'student').length,
          managers: all.filter((u) => u.role === 'canteen_manager').length,
          admins: all.filter((u) => u.role === 'admin' && u.accountStatus === 'active').length,
        },
        canteens: { total: canteens.size, active: 1 },
        categories: { total: 2, active: 2 },
        dishes: { total: 5, active: 4, available: 3 },
        reviews: { visible: 3, flagged: 1, moderatedAway: 0, last7Days: 2 },
        auditEvents: auditLogs.length,
      };
    },
    async getAnalytics({ limit = 5 } = {}) {
      return {
        users: {
          total: users.size,
          byRole: { student: 3, canteen_manager: 1, admin: 1 },
          byStatus: { active: 5, suspended: 1, deleted: 0 },
          newLast30Days: 2,
        },
        reviews: {
          byStatus: { visible: 3, flagged: 1, hidden: 0, removed: 0 },
          visibleCount: 3,
          averageRating: 4.33,
          ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 },
        },
        topCanteens: [
          {
            id: CANTEEN_ID,
            name: 'Banyan Courtyard',
            slug: 'banyan-courtyard',
            campusZone: 'Central',
            isActive: true,
            dishCount: 4,
            avgRating: 4.33,
            totalReviews: 3,
          },
        ].slice(0, limit),
        topDishes: [],
      };
    },
  };

  return {
    now,
    users,
    canteens,
    auditLogs,
    revokedSessions,
    auditRepo,
    repos: { adminUserRepo, auditRepo, analyticsRepo },
  };
}

describe('Administrator Dashboard API', () => {
  let state;
  let app;

  beforeEach(() => {
    state = createState();
    const allowDb = (_req, _res, next) => next();

    const adminRouter = createAdminRouter({
      envConfig: TEST_ENV,
      repos: state.repos,
      requireDatabase: allowDb,
      findUserById: async (id) => state.users.get(String(id)) || null,
    });

    app = createApp({ adminRouter });
  });

  it('requires authenticated active administrator access for every admin endpoint', async () => {
    const guestRes = await request(app).get('/api/v1/admin/overview');
    expect(guestRes.status).toBe(401);

    const studentToken = signToken(state.users.get(STUDENT_ID));
    const managerToken = signToken(state.users.get(MANAGER_ID));
    const suspendedToken = signToken(state.users.get(SUSPENDED_ID));

    const endpoints = [
      ['get', '/api/v1/admin/overview'],
      ['get', '/api/v1/admin/analytics'],
      ['get', '/api/v1/admin/users'],
      ['get', `/api/v1/admin/users/${STUDENT_ID}`],
      ['patch', `/api/v1/admin/users/${STUDENT_ID}`],
      ['get', '/api/v1/admin/audit-logs'],
    ];

    for (const [method, path] of endpoints) {
      const studentReq = request(app)[method](path).set('Authorization', `Bearer ${studentToken}`);
      const managerReq = request(app)[method](path).set('Authorization', `Bearer ${managerToken}`);
      const suspendedReq = request(app)[method](path).set(
        'Authorization',
        `Bearer ${suspendedToken}`
      );

      if (method === 'patch') {
        studentReq.send({ role: 'admin' });
        managerReq.send({ role: 'admin' });
        suspendedReq.send({ role: 'admin' });
      }

      expect((await studentReq).status).toBe(403);
      expect((await managerReq).status).toBe(403);
      expect((await suspendedReq).status).toBe(403);
    }

    const adminToken = signToken(state.users.get(ADMIN_1_ID));
    expect(
      (await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${adminToken}`))
        .status
    ).toBe(200);
  });

  it('prevents privilege escalation and mass assignment on admin user updates', async () => {
    const managerToken = signToken(state.users.get(MANAGER_ID));
    const escalate = await request(app)
      .patch(`/api/v1/admin/users/${MANAGER_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ role: 'admin' });
    expect(escalate.status).toBe(403);
    expect(state.users.get(MANAGER_ID).role).toBe('canteen_manager');

    const adminToken = signToken(state.users.get(ADMIN_1_ID));
    const massAssign = await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'student', isEmailVerified: true, passwordHash: 'x'.repeat(60) });
    expect(massAssign.status).toBe(400);
    expect(massAssign.body.error.code).toBe('VALIDATION_ERROR');
    expect(state.users.get(STUDENT_ID).passwordHash).toBeUndefined();

    const emptyPatch = await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'no-op' });
    expect(emptyPatch.status).toBe(400);
  });

  it('lists, filters, and paginates users with private fields excluded', async () => {
    const adminToken = signToken(state.users.get(ADMIN_1_ID));

    const all = await request(app)
      .get('/api/v1/admin/users?limit=2&page=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta).toMatchObject({ page: 1, limit: 2, total: 6, totalPages: 3 });
    expect(all.body.data[0].passwordHash).toBeUndefined();

    const students = await request(app)
      .get('/api/v1/admin/users?role=student&status=active')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(students.body.data.every((u) => u.role === 'student' && u.accountStatus === 'active')).toBe(
      true
    );
    expect(students.body.meta.total).toBe(3);

    const search = await request(app)
      .get('/api/v1/admin/users?q=priya')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].id).toBe(MANAGER_ID);

    const missing = await request(app)
      .get('/api/v1/admin/users/507f1f77bcf86cd799439099')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });

  it('changes roles, suspends and reactivates accounts, revokes sessions, and writes audit logs', async () => {
    const adminToken = signToken(state.users.get(ADMIN_1_ID));

    const roleChange = await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_2_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'canteen_manager', reason: 'Promoted by campus office' });
    expect(roleChange.status).toBe(200);
    expect(roleChange.body.data.user.role).toBe('canteen_manager');

    const suspend = await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'suspended', reason: 'Abusive reviews' });
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.user.accountStatus).toBe('suspended');

    expect(state.revokedSessions).toEqual([
      { userId: STUDENT_ID, reason: 'admin_suspended' },
    ]);

    const reactivate = await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'active' });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.data.user.accountStatus).toBe('active');

    const actions = state.auditLogs.map((l) => l.action);
    expect(actions).toEqual(['user.role_changed', 'user.suspended', 'user.activated']);
    expect(state.auditLogs[0]).toMatchObject({
      actorId: ADMIN_1_ID,
      targetType: 'user',
      targetId: STUDENT_2_ID,
      action: 'user.role_changed',
    });
    expect(state.auditLogs[0].metadata.from.role).toBe('student');
    expect(state.auditLogs[0].metadata.to.role).toBe('canteen_manager');
    expect(state.auditLogs[1].metadata.reason).toBe('Abusive reviews');

    // Demoting a manager clears canteen assignments (bidirectional cleanup).
    const promoteManager = await request(app)
      .patch(`/api/v1/admin/users/${MANAGER_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'student' });
    expect(promoteManager.status).toBe(200);
    expect(promoteManager.body.data.user.assignedCanteenIds).toEqual([]);
    expect(state.canteens.get(CANTEEN_ID).managerIds).toEqual([]);
  });

  it('prevents demoting, suspending, or deleting the last active administrator', async () => {
    const adminToken = signToken(state.users.get(ADMIN_1_ID));

    for (const body of [
      { role: 'student' },
      { accountStatus: 'suspended' },
      { accountStatus: 'deleted' },
    ]) {
      const res = await request(app)
        .patch(`/api/v1/admin/users/${ADMIN_1_ID}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_STATE');
      expect(res.body.error.message).toMatch(/last active administrator/i);
    }
    expect(state.users.get(ADMIN_1_ID)).toMatchObject({ role: 'admin', accountStatus: 'active' });
    expect(state.auditLogs).toHaveLength(0);

    // Promote a second active admin, then demotion of the first is allowed.
    const promote = await request(app)
      .patch(`/api/v1/admin/users/${ADMIN_2_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'admin' });
    expect(promote.status).toBe(200);

    const demoteFirst = await request(app)
      .patch(`/api/v1/admin/users/${ADMIN_1_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'student' });
    expect(demoteFirst.status).toBe(200);

    // Now ADMIN_2 is the last active admin and is protected.
    const admin2Token = signToken(state.users.get(ADMIN_2_ID));
    const demoteLast = await request(app)
      .patch(`/api/v1/admin/users/${ADMIN_2_ID}`)
      .set('Authorization', `Bearer ${admin2Token}`)
      .send({ role: 'student' });
    expect(demoteLast.status).toBe(422);
  });

  it('returns platform overview and analytics', async () => {
    const adminToken = signToken(state.users.get(ADMIN_1_ID));

    const overview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.users.total).toBe(6);
    expect(overview.body.data.reviews.flagged).toBe(1);

    const analytics = await request(app)
      .get('/api/v1/admin/analytics?limit=3')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.users.byRole.admin).toBe(1);
    expect(analytics.body.data.reviews.ratingBreakdown[5]).toBe(2);
    expect(analytics.body.data.topCanteens[0].name).toBe('Banyan Courtyard');

    const invalidQuery = await request(app)
      .get('/api/v1/admin/analytics?limit=999')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidQuery.status).toBe(400);
  });

  it('lists audit logs with action/target filters and pagination', async () => {
    const adminToken = signToken(state.users.get(ADMIN_1_ID));

    await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'suspended' });
    await request(app)
      .patch(`/api/v1/admin/users/${STUDENT_2_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'canteen_manager' });
    await request(app)
      .patch(`/api/v1/admin/users/${MANAGER_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'student' });

    const filtered = await request(app)
      .get('/api/v1/admin/audit-logs?action=user.role_changed&limit=1&page=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].action).toBe('user.role_changed');
    expect(filtered.body.meta).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(filtered.body.meta.actions).toContain('user.suspended');

    const byTarget = await request(app)
      .get('/api/v1/admin/audit-logs?targetType=review')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byTarget.status).toBe(200);
    expect(byTarget.body.data).toHaveLength(0);

    const badActor = await request(app)
      .get('/api/v1/admin/audit-logs?actorId=not-an-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badActor.status).toBe(400);
  });
});

describe('Review moderation audit logging', () => {
  it('writes audit entries for moderation and rating reconciliation', async () => {
    const auditLogger = vi.fn().mockResolvedValue(null);
    const review = {
      _id: REVIEW_ID,
      userId: STUDENT_ID,
      dishId: DISH_ID,
      canteenId: CANTEEN_ID,
      rating: 5,
      comment: 'Spam',
      moderationStatus: 'visible',
      createdAt: new Date(),
    };
    const dish = {
      _id: DISH_ID,
      canteenId: CANTEEN_ID,
      name: 'Masala Dosa',
      ratingSum: 5,
      ratingCount: 1,
      averageRating: 5,
      weightedRating: 4,
      ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
      trendingScore: 1,
      recentReviewCount: 1,
    };
    const service = createReviewService({
      withTransaction: async (fn) => fn(null),
      reviewRepo: {
        async findById() {
          return review;
        },
        async updateById(_id, patch) {
          Object.assign(review, patch);
          return review;
        },
        async listVisibleRatingsForDish() {
          return review.moderationStatus === 'visible' ? [review] : [];
        },
        async getPlatformRatingTotals() {
          return { ratingSum: 0, ratingCount: 0 };
        },
      },
      dishAggRepo: {
        async findById() {
          return dish;
        },
        async listByIds(ids) {
          return ids.map(() => ({ _id: DISH_ID, name: 'Masala Dosa', slug: 'masala-dosa' }));
        },
        async listAllForReconcile() {
          return [dish];
        },
        async updateRatingAggregates(_id, stats) {
          Object.assign(dish, stats);
          return dish;
        },
      },
      canteenAggRepo: {
        async findById() {
          return { _id: CANTEEN_ID, name: 'Banyan Courtyard' };
        },
        async listByIds() {
          return [{ _id: CANTEEN_ID, name: 'Banyan Courtyard' }];
        },
        async syncRatingStats() {
          return { avgRating: 0, totalReviews: 0 };
        },
      },
      userSummaryRepo: {
        async listPublicByIds() {
          return [{ _id: STUDENT_ID, name: 'Asha Student' }];
        },
      },
      auditLogger,
    });

    const adminUser = { id: ADMIN_1_ID, role: 'admin', name: 'Primary Admin' };
    await service.moderateReview(
      REVIEW_ID,
      { moderationStatus: 'hidden', moderationReason: 'Spam' },
      adminUser
    );
    expect(auditLogger).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_1_ID,
        action: 'review.moderated',
        targetType: 'review',
        targetId: REVIEW_ID,
      })
    );
    const firstCall = auditLogger.mock.calls[0][0];
    expect(firstCall.metadata.from.moderationStatus).toBe('visible');
    expect(firstCall.metadata.to.moderationStatus).toBe('hidden');

    // Simulate aggregate drift so reconciliation repairs the dish.
    dish.ratingCount = 99;
    const reconcileReport = await service.reconcileRatings({ dryRun: false }, adminUser);
    expect(reconcileReport.repairedCount).toBe(1);
    expect(auditLogger).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_1_ID,
        action: 'ratings.reconciled',
        targetType: 'rating',
      })
    );
  });
});

describe('Administrator provisioning service', () => {
  function createProvisionFixture() {
    const users = new Map();
    const audits = [];
    let seq = 1;
    return {
      users,
      audits,
      adminUserRepo: {
        async findByEmail(email) {
          return [...users.values()].find((u) => u.email === email) || null;
        },
        async create(data) {
          const _id = `507f1f77bcf86cd79946${String(seq++).padStart(4, '0')}`;
          const doc = { _id, ...data };
          users.set(_id, doc);
          return doc;
        },
      },
      auditRepo: {
        async create(data) {
          audits.push(data);
          return data;
        },
      },
    };
  }

  it('rejects weak passwords and missing credentials without creating an account', async () => {
    const fixture = createProvisionFixture();
    const service = createAdminProvisionService({
      adminUserRepo: fixture.adminUserRepo,
      auditRepo: fixture.auditRepo,
      hashRounds: 4,
    });

    await expect(
      service.provisionInitialAdmin({ name: 'Admin', email: 'admin@campus.edu', password: 'short' })
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

    await expect(
      service.provisionInitialAdmin({
        name: 'Admin',
        email: 'admin@campus.edu',
        password: 'onlyletterspassword',
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      service.provisionInitialAdmin({ email: 'admin@campus.edu', password: 'Str0ngPassword!' })
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(fixture.users.size).toBe(0);
  });

  it('creates an active admin from supplied credentials with a hashed password and audit entry', async () => {
    const fixture = createProvisionFixture();
    const service = createAdminProvisionService({
      adminUserRepo: fixture.adminUserRepo,
      auditRepo: fixture.auditRepo,
      hashRounds: 4,
    });

    const result = await service.provisionInitialAdmin({
      name: 'Campus Admin',
      email: 'Admin@Campus.edu',
      password: 'Str0ngPassword!2026',
    });

    expect(result).toMatchObject({
      name: 'Campus Admin',
      email: 'admin@campus.edu',
      role: 'admin',
      accountStatus: 'active',
      isEmailVerified: true,
    });
    expect(result.password).toBeUndefined();
    expect(result.passwordHash).toBeUndefined();

    const stored = [...fixture.users.values()][0];
    expect(stored.passwordHash).toBeTruthy();
    expect(stored.passwordHash).not.toBe('Str0ngPassword!2026');
    expect(stored.role).toBe('admin');

    expect(fixture.audits).toHaveLength(1);
    expect(fixture.audits[0]).toMatchObject({
      action: 'admin.provisioned',
      targetType: 'user',
      actorRole: 'system',
    });

    await expect(
      service.provisionInitialAdmin({
        name: 'Duplicate Admin',
        email: 'admin@campus.edu',
        password: 'AnotherPassword123',
      })
    ).rejects.toMatchObject({ statusCode: 409, code: 'CONFLICT' });
  });
});
