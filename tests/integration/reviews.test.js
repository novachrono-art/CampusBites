import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createDishRouters } from '../../server/routes/dish.routes.js';
import { createReviewRouters } from '../../server/routes/review.routes.js';

const CANTEEN_ID = '507f1f77bcf86cd799439011';
const CATEGORY_ID = '507f1f77bcf86cd799439022';
const DISH_A_ID = '507f1f77bcf86cd799439031';
const DISH_B_ID = '507f1f77bcf86cd799439032';
const DISH_C_ID = '507f1f77bcf86cd799439033';

const STUDENT_1_ID = '507f1f77bcf86cd799439101';
const STUDENT_2_ID = '507f1f77bcf86cd799439102';
const STUDENT_3_ID = '507f1f77bcf86cd799439103';
const UNVERIFIED_ID = '507f1f77bcf86cd799439104';
const MANAGER_ID = '507f1f77bcf86cd799439105';
const ADMIN_ID = '507f1f77bcf86cd799439106';

const TEST_ENV = {
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'test-phase8-access-secret-key-for-vitest-123456',
  JWT_REFRESH_SECRET: 'test-phase8-refresh-secret-key-for-vitest-789012',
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

function createObjectIdGenerator() {
  let seq = 1;
  return () => `507f1f77bcf86cd79943${String(seq++).padStart(4, '0')}`;
}

function createInMemoryState(now) {
  const nextId = createObjectIdGenerator();
  const users = new Map([
    [
      STUDENT_1_ID,
      {
        _id: STUDENT_1_ID,
        name: 'Asha',
        email: 'asha@campus.edu',
        role: 'student',
        isEmailVerified: true,
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      STUDENT_2_ID,
      {
        _id: STUDENT_2_ID,
        name: 'Rohan',
        email: 'rohan@campus.edu',
        role: 'student',
        isEmailVerified: true,
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      STUDENT_3_ID,
      {
        _id: STUDENT_3_ID,
        name: 'Maya',
        email: 'maya@campus.edu',
        role: 'student',
        isEmailVerified: true,
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      UNVERIFIED_ID,
      {
        _id: UNVERIFIED_ID,
        name: 'Unverified Student',
        email: 'new@campus.edu',
        role: 'student',
        isEmailVerified: false,
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      MANAGER_ID,
      {
        _id: MANAGER_ID,
        name: 'Canteen Manager',
        email: 'mgr@campus.edu',
        role: 'canteen_manager',
        isEmailVerified: true,
        accountStatus: 'active',
        assignedCanteenIds: [CANTEEN_ID],
      },
    ],
    [
      ADMIN_ID,
      {
        _id: ADMIN_ID,
        name: 'Admin User',
        email: 'admin@campus.edu',
        role: 'admin',
        isEmailVerified: true,
        accountStatus: 'active',
        assignedCanteenIds: [],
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
        campusZone: 'Central',
        campusLocation: 'Main Lawn',
        openingHours: [],
        avgRating: 0,
        totalReviews: 0,
        dishCount: 3,
        isActive: true,
      },
    ],
  ]);

  const categories = new Map([
    [
      CATEGORY_ID,
      {
        _id: CATEGORY_ID,
        name: 'South Indian',
        slug: 'south-indian',
        displayOrder: 1,
        isActive: true,
      },
    ],
  ]);

  const makeDish = (id, name, slug, pricePaise) => ({
    _id: id,
    canteenId: CANTEEN_ID,
    categoryId: CATEGORY_ID,
    name,
    slug,
    description: `${name} description`,
    pricePaise,
    priceInr: pricePaise / 100,
    dietaryType: 'veg',
    availability: 'available',
    tags: [],
    ratingSum: 0,
    ratingCount: 0,
    averageRating: 0,
    weightedRating: 0,
    trendingScore: 0,
    recentReviewCount: 0,
    ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    favouriteCount: 0,
    isActive: true,
    createdAt: now,
  });

  const dishes = new Map([
    [DISH_A_ID, makeDish(DISH_A_ID, 'Masala Dosa', 'masala-dosa', 6000)],
    [DISH_B_ID, makeDish(DISH_B_ID, 'Idli Sambar', 'idli-sambar', 4000)],
    [DISH_C_ID, makeDish(DISH_C_ID, 'Plain Uttapam', 'plain-uttapam', 5500)],
  ]);

  const reviews = new Map();
  let queue = Promise.resolve();
  // Serializes in-memory mutations just like a MongoDB transaction + unique index.
  const withTransaction = async (fn) => {
    const run = queue.then(() => fn(null));
    queue = run.catch(() => {});
    return run;
  };

  const reviewRepos = {
    withTransaction,
    reviewRepo: {
      async findById(id) {
        return reviews.get(String(id)) || null;
      },
      async findByUserAndDish(userId, dishId) {
        for (const r of reviews.values()) {
          if (String(r.userId) === String(userId) && String(r.dishId) === String(dishId)) {
            return r;
          }
        }
        return null;
      },
      async create(data) {
        for (const r of reviews.values()) {
          if (
            String(r.userId) === String(data.userId) &&
            String(r.dishId) === String(data.dishId)
          ) {
            const dup = new Error('E11000 duplicate key error on uniq_review_user_dish');
            dup.code = 11000;
            throw dup;
          }
        }
        const _id = nextId();
        const doc = {
          _id,
          isEdited: false,
          editedAt: null,
          moderatedAt: null,
          moderatedBy: null,
          moderationReason: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        reviews.set(_id, doc);
        return { ...doc };
      },
      async updateById(id, patch) {
        const existing = reviews.get(String(id));
        if (!existing) return null;
        const next = { ...existing, ...patch, updatedAt: now };
        reviews.set(String(id), next);
        return { ...next };
      },
      async deleteById(id) {
        const existing = reviews.get(String(id));
        if (!existing) return null;
        reviews.delete(String(id));
        return existing;
      },
      async listVisibleByDishPaginated({ dishId, sort, page, limit }) {
        const rows = [...reviews.values()].filter(
          (r) => String(r.dishId) === String(dishId) && r.moderationStatus === 'visible'
        );
        rows.sort((a, b) => {
          if (sort === 'highest') return b.rating - a.rating;
          if (sort === 'lowest') return a.rating - b.rating;
          if (sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
          return new Date(b.createdAt) - new Date(a.createdAt);
        });
        const start = (page - 1) * limit;
        return { items: rows.slice(start, start + limit), total: rows.length };
      },
      async listByUserPaginated({ userId, page, limit }) {
        const rows = [...reviews.values()].filter((r) => String(r.userId) === String(userId));
        const start = (page - 1) * limit;
        return { items: rows.slice(start, start + limit), total: rows.length };
      },
      async listForModerationPaginated({ status, page, limit }) {
        const rows = [...reviews.values()].filter(
          (r) => status === 'all' || r.moderationStatus === status
        );
        const start = (page - 1) * limit;
        return { items: rows.slice(start, start + limit), total: rows.length };
      },
      async listVisibleRatingsForDish(dishId) {
        return [...reviews.values()].filter(
          (r) => String(r.dishId) === String(dishId) && r.moderationStatus === 'visible'
        );
      },
      async getPlatformRatingTotals() {
        const visible = [...reviews.values()].filter((r) => r.moderationStatus === 'visible');
        return {
          ratingSum: visible.reduce((sum, r) => sum + r.rating, 0),
          ratingCount: visible.length,
        };
      },
    },
    dishAggRepo: {
      async findById(id) {
        return dishes.get(String(id)) || null;
      },
      async listByIds(ids) {
        return ids.map((id) => dishes.get(String(id))).filter(Boolean);
      },
      async listAllForReconcile({ dishId }) {
        if (dishId) {
          const single = dishes.get(String(dishId));
          return single ? [single] : [];
        }
        return [...dishes.values()];
      },
      async updateRatingAggregates(dishId, stats) {
        const existing = dishes.get(String(dishId));
        const updated = { ...existing, ...stats };
        dishes.set(String(dishId), updated);
        return updated;
      },
    },
    canteenAggRepo: {
      async findById(id) {
        return canteens.get(String(id)) || null;
      },
      async listByIds(ids) {
        return ids.map((id) => canteens.get(String(id))).filter(Boolean);
      },
      async syncRatingStats(canteenId) {
        const rows = [...dishes.values()].filter(
          (d) => String(d.canteenId) === String(canteenId) && d.isActive
        );
        const totalSum = rows.reduce((s, d) => s + Number(d.ratingSum || 0), 0);
        const totalReviews = rows.reduce((s, d) => s + Number(d.ratingCount || 0), 0);
        const avgRating = totalReviews > 0 ? Math.round((totalSum / totalReviews) * 100) / 100 : 0;
        const c = canteens.get(String(canteenId));
        canteens.set(String(canteenId), { ...c, avgRating, totalReviews });
        return { avgRating, totalReviews };
      },
    },
    userSummaryRepo: {
      async listPublicByIds(ids) {
        return ids
          .map((id) => users.get(String(id)))
          .filter(Boolean)
          .map((u) => ({ _id: u._id, name: u.name }));
      },
    },
  };

  const dishRepos = {
    categoryRepo: {
      async list() {
        return [...categories.values()].filter((c) => c.isActive);
      },
      async listByIds(ids) {
        return ids.map((id) => categories.get(String(id))).filter(Boolean);
      },
      async findById(id) {
        return categories.get(String(id)) || null;
      },
      async findBySlug(slug) {
        return [...categories.values()].find((c) => c.slug === slug) || null;
      },
    },
    canteenRefRepo: {
      async listActive() {
        return [...canteens.values()].filter((c) => c.isActive);
      },
      async listByIds(ids) {
        return ids.map((id) => canteens.get(String(id))).filter(Boolean);
      },
      async findById(id) {
        return canteens.get(String(id)) || null;
      },
      async findByIdOrSlug(val) {
        return canteens.get(String(val)) || [...canteens.values()].find((c) => c.slug === val) || null;
      },
      async syncDishCount() {},
    },
    dishRepo: {
      async findById(id) {
        return dishes.get(String(id)) || null;
      },
      async findComparisonsByCanonicalKey() {
        return [];
      },
      async listPublicPaginated({ minRatingCount, minRecentReviewCount, sort, page, limit }) {
        let rows = [...dishes.values()].filter((d) => d.isActive);
        if (minRatingCount) rows = rows.filter((d) => d.ratingCount >= minRatingCount);
        if (minRecentReviewCount) {
          rows = rows.filter((d) => d.recentReviewCount >= minRecentReviewCount);
        }
        rows.sort((a, b) => {
          if (sort === 'trending') {
            return b.trendingScore - a.trendingScore || b.recentReviewCount - a.recentReviewCount;
          }
          if (sort === 'rating') {
            return b.weightedRating - a.weightedRating || b.ratingCount - a.ratingCount;
          }
          return 0;
        });
        const start = (page - 1) * limit;
        return { items: rows.slice(start, start + limit), total: rows.length };
      },
    },
  };

  return { users, canteens, dishes, reviews, reviewRepos, dishRepos };
}

describe('Phase 8: Ratings, Reviews & Popularity Ranking API', () => {
  let app;
  let state;
  let now;

  beforeEach(() => {
    now = new Date('2026-12-19T12:00:00Z');
    state = createInMemoryState(now);
    const allowDb = (_req, _res, next) => next();
    const findUserById = async (id) => state.users.get(String(id)) || null;

    const reviewRouters = createReviewRouters({
      envConfig: TEST_ENV,
      repos: state.reviewRepos,
      requireDatabase: allowDb,
      findUserById,
      disableRateLimit: true,
      clock: () => now,
    });
    const dishRouters = createDishRouters({
      envConfig: TEST_ENV,
      repos: state.dishRepos,
      requireDatabase: allowDb,
      findUserById,
      clock: () => now,
    });

    app = createApp({
      ...reviewRouters,
      ...dishRouters,
    });
  });

  it('allows only verified students to submit reviews and blocks managers, admins, unverified users, and guests', async () => {
    const guest = await request(app).post(`/api/v1/dishes/${DISH_A_ID}/reviews`).send({ rating: 5 });
    expect(guest.status).toBe(401);

    const unverified = await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(UNVERIFIED_ID))}`)
      .send({ rating: 5 });
    expect(unverified.status).toBe(403);
    expect(unverified.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const manager = await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_ID))}`)
      .send({ rating: 5 });
    expect(manager.status).toBe(403);

    const admin = await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(ADMIN_ID))}`)
      .send({ rating: 5 });
    expect(admin.status).toBe(403);

    // Managers also cannot alter student rating fields via dish edit endpoint
    const managerTamper = await request(app)
      .patch(`/api/v1/manager/dishes/${DISH_A_ID}`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_ID))}`)
      .send({ averageRating: 5, ratingCount: 99 });
    expect(managerTamper.status).toBe(400);

    const student = await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(STUDENT_1_ID))}`)
      .send({ rating: 5, comment: 'Crisp masala dosa!' });
    expect(student.status).toBe(201);
    expect(student.body.data.summary.ratingSum).toBe(5);
    expect(student.body.data.summary.ratingCount).toBe(1);
    expect(student.body.data.summary.averageRating).toBe(5);
    expect(student.body.data.summary.ratingBreakdown[5]).toBe(1);
  });

  it('prevents duplicate reviews under concurrent submissions by the same user', async () => {
    const token = signToken(state.users.get(STUDENT_1_ID));
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
        .set('Authorization', `Bearer ${token}`)
        .send({ rating: 5 }),
      request(app)
        .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
        .set('Authorization', `Bearer ${token}`)
        .send({ rating: 4 }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const dish = state.dishes.get(DISH_A_ID);
    expect(dish.ratingCount).toBe(1);
    expect(state.canteens.get(CANTEEN_ID).totalReviews).toBe(1);
  });

  it('keeps exact aggregates across concurrent multi-user submissions, edits, and deletions', async () => {
    const tokens = [
      signToken(state.users.get(STUDENT_1_ID)),
      signToken(state.users.get(STUDENT_2_ID)),
      signToken(state.users.get(STUDENT_3_ID)),
    ];

    const responses = await Promise.all([
      request(app)
        .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .send({ rating: 5, comment: 'Excellent' }),
      request(app)
        .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
        .set('Authorization', `Bearer ${tokens[1]}`)
        .send({ rating: 4, comment: 'Very good' }),
      request(app)
        .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
        .set('Authorization', `Bearer ${tokens[2]}`)
        .send({ rating: 3, comment: 'Good' }),
    ]);
    expect(responses.every((r) => r.status === 201)).toBe(true);

    const dish = state.dishes.get(DISH_A_ID);
    expect(dish.ratingSum).toBe(12);
    expect(dish.ratingCount).toBe(3);
    expect(dish.averageRating).toBe(4);
    expect(dish.ratingBreakdown).toEqual({ 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 });
    expect(state.canteens.get(CANTEEN_ID)).toMatchObject({ avgRating: 4, totalReviews: 3 });

    // Other student cannot edit student 1's review
    const student1ReviewId = responses[0].body.data.review.id;
    const crossEdit = await request(app)
      .patch(`/api/v1/reviews/${student1ReviewId}`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .send({ rating: 1 });
    expect(crossEdit.status).toBe(403);

    // Owner edits rating 5 -> 2
    const edited = await request(app)
      .patch(`/api/v1/reviews/${student1ReviewId}`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ rating: 2, comment: 'Updated after second visit' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.review.isEdited).toBe(true);
    expect(edited.body.data.summary.ratingSum).toBe(9);
    expect(edited.body.data.summary.ratingCount).toBe(3);
    expect(edited.body.data.summary.averageRating).toBe(3);

    // Owner deletes review
    const deleted = await request(app)
      .delete(`/api/v1/reviews/${student1ReviewId}`)
      .set('Authorization', `Bearer ${tokens[0]}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.summary.ratingSum).toBe(7);
    expect(deleted.body.data.summary.ratingCount).toBe(2);
    expect(deleted.body.data.summary.averageRating).toBe(3.5);
    expect(state.canteens.get(CANTEEN_ID)).toMatchObject({ avgRating: 3.5, totalReviews: 2 });

    // Public list hides author email
    const list = await request(app).get(`/api/v1/dishes/${DISH_A_ID}/reviews`);
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(2);
    expect(list.body.data.items[0].email).toBeUndefined();
    expect(list.body.data.summary.ratingCount).toBe(2);
  });

  it('supports admin moderation and rating aggregate reconciliation', async () => {
    const studentToken = signToken(state.users.get(STUDENT_1_ID));
    const managerToken = signToken(state.users.get(MANAGER_ID));
    const adminToken = signToken(state.users.get(ADMIN_ID));

    const created = await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ rating: 5, comment: 'Spam link example' });
    const reviewId = created.body.data.review.id;

    // Non-admins blocked from moderation
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/reviews/${reviewId}/moderate`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ moderationStatus: 'hidden' })
      ).status
    ).toBe(403);

    // Admin hides review -> excluded from dish & canteen aggregates
    const hidden = await request(app)
      .patch(`/api/v1/admin/reviews/${reviewId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ moderationStatus: 'hidden', moderationReason: 'Spam' });
    expect(hidden.status).toBe(200);
    expect(hidden.body.data.summary.ratingCount).toBe(0);
    expect(hidden.body.data.summary.averageRating).toBe(0);
    expect(state.canteens.get(CANTEEN_ID)).toMatchObject({ avgRating: 0, totalReviews: 0 });

    // Simulate drifted aggregates directly on dish document
    state.dishes.set(DISH_A_ID, {
      ...state.dishes.get(DISH_A_ID),
      ratingSum: 99,
      ratingCount: 25,
      averageRating: 3.96,
      weightedRating: 3.9,
    });

    // Dry run reports drift without modifying
    const dryRun = await request(app)
      .post('/api/v1/admin/ratings/reconcile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dryRun: true });
    expect(dryRun.status).toBe(200);
    expect(dryRun.body.data.driftedCount).toBe(1);
    expect(dryRun.body.data.repairedCount).toBe(0);
    expect(state.dishes.get(DISH_A_ID).ratingCount).toBe(25);

    // Live reconcile repairs drift back to 0
    const repaired = await request(app)
      .post('/api/v1/admin/ratings/reconcile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dryRun: false });
    expect(repaired.status).toBe(200);
    expect(repaired.body.data.repairedCount).toBe(1);
    expect(state.dishes.get(DISH_A_ID).ratingCount).toBe(0);
    expect(state.dishes.get(DISH_A_ID).ratingSum).toBe(0);
  });

  it('ranks top-rated by Bayesian weighted score and trending by recent visible reviews', async () => {
    // Dish A: 3 reviews (5, 5, 4 => avg 4.67)
    // Dish B: 1 review (5 => avg 5.00)
    // Dish C: 2 reviews (2, 2 => avg 2.00) so platform-wide C = 3.83 (realistic campus spread)
    // Under Bayesian W = (v*R + m*C)/(v+m) with m=5, C=3.833:
    //   Dish A: (14 + 5*3.833)/8 = 4.146  >  Dish B: (5 + 5*3.833)/6 = 4.028  >  Dish C: 3.309
    const tokens = [
      signToken(state.users.get(STUDENT_1_ID)),
      signToken(state.users.get(STUDENT_2_ID)),
      signToken(state.users.get(STUDENT_3_ID)),
    ];

    await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ rating: 5 });
    await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .send({ rating: 5 });
    await request(app)
      .post(`/api/v1/dishes/${DISH_A_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[2]}`)
      .send({ rating: 4 });

    await request(app)
      .post(`/api/v1/dishes/${DISH_B_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ rating: 5 });

    await request(app)
      .post(`/api/v1/dishes/${DISH_C_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[0]}`)
      .send({ rating: 2 });
    await request(app)
      .post(`/api/v1/dishes/${DISH_C_ID}/reviews`)
      .set('Authorization', `Bearer ${tokens[1]}`)
      .send({ rating: 2 });

    // Reconcile once so all dishes share the final platform-wide C before ranking check
    await request(app)
      .post('/api/v1/admin/ratings/reconcile')
      .set('Authorization', `Bearer ${signToken(state.users.get(ADMIN_ID))}`)
      .send({ dryRun: false });

    const topRated = await request(app).get('/api/v1/dishes/top-rated');
    expect(topRated.status).toBe(200);
    expect(topRated.body.data.map((d) => d.id)).toEqual([DISH_A_ID, DISH_B_ID, DISH_C_ID]);
    expect(topRated.body.data[0].weightedRating).toBeGreaterThan(
      topRated.body.data[1].weightedRating
    );

    const trending = await request(app).get('/api/v1/dishes/trending');
    expect(trending.status).toBe(200);
    expect(trending.body.data.map((d) => d.id)).toEqual([DISH_A_ID, DISH_C_ID, DISH_B_ID]);
    expect(trending.body.data[0].trendingScore).toBeGreaterThan(
      trending.body.data[1].trendingScore
    );
  });
});
