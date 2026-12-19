import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createManagerDashboardRouter } from '../../server/routes/managerDashboard.routes.js';

const CANTEEN_A_ID = '507f1f77bcf86cd799439011';
const CANTEEN_B_ID = '507f1f77bcf86cd799439012';
const MISSING_CANTEEN_ID = '507f1f77bcf86cd799439099';

const STUDENT_ID = '507f1f77bcf86cd799439101';
const MANAGER_A_ID = '507f1f77bcf86cd799439102';
const MANAGER_B_ID = '507f1f77bcf86cd799439103';
const ADMIN_ID = '507f1f77bcf86cd799439104';

const TEST_ENV = {
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'test-phase10-access-secret-key-for-vitest-123456',
  JWT_REFRESH_SECRET: 'test-phase10-refresh-secret-key-for-vitest-789012',
  capabilities: { database: true, auth: true, cloudinary: false, smtp: false, sms: false },
  missing: { database: [], auth: [], cloudinary: [], smtp: [], sms: [] },
};

function signToken(user) {
  return jwt.sign({ sub: user._id, role: user.role, type: 'access' }, TEST_ENV.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

function makeFixtureState() {
  const users = new Map([
    [
      STUDENT_ID,
      {
        _id: STUDENT_ID,
        name: 'Asha Student',
        email: 'asha-private@campus.edu',
        phone: '+919876543210',
        role: 'student',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      MANAGER_A_ID,
      {
        _id: MANAGER_A_ID,
        name: 'Manager A',
        email: 'mgr-a@campus.edu',
        role: 'canteen_manager',
        accountStatus: 'active',
        assignedCanteenIds: [CANTEEN_A_ID],
      },
    ],
    [
      MANAGER_B_ID,
      {
        _id: MANAGER_B_ID,
        name: 'Manager B',
        email: 'mgr-b@campus.edu',
        role: 'canteen_manager',
        accountStatus: 'active',
        assignedCanteenIds: [CANTEEN_B_ID],
      },
    ],
    [
      ADMIN_ID,
      {
        _id: ADMIN_ID,
        name: 'Admin User',
        email: 'admin@campus.edu',
        role: 'admin',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
  ]);

  const canteens = new Map([
    [
      CANTEEN_A_ID,
      {
        _id: CANTEEN_A_ID,
        name: 'Banyan Courtyard',
        slug: 'banyan-courtyard',
        campusLocation: 'Central Lawn',
        campusZone: 'Central',
        openingHours: [],
        manualStatus: 'open',
        isActive: true,
      },
    ],
    [
      CANTEEN_B_ID,
      {
        _id: CANTEEN_B_ID,
        name: 'North Hostel Cafe',
        slug: 'north-hostel-cafe',
        campusLocation: 'Block N',
        campusZone: 'North',
        openingHours: [],
        manualStatus: 'auto',
        isActive: true,
      },
    ],
  ]);

  const dishes = [
    {
      _id: '507f1f77bcf86cd799439201',
      canteenId: CANTEEN_A_ID,
      name: 'Masala Dosa',
      slug: 'masala-dosa',
      pricePaise: 6000,
      dietaryType: 'veg',
      availability: 'available',
      isActive: true,
      ratingCount: 4,
      ratingSum: 18,
      averageRating: 4.5,
      weightedRating: 4.111,
    },
    {
      _id: '507f1f77bcf86cd799439202',
      canteenId: CANTEEN_A_ID,
      name: 'Cold Coffee',
      slug: 'cold-coffee',
      pricePaise: 5000,
      dietaryType: 'veg',
      availability: 'sold_out',
      isActive: true,
      ratingCount: 1,
      ratingSum: 5,
      averageRating: 5,
      weightedRating: 4.0,
    },
    {
      _id: '507f1f77bcf86cd799439203',
      canteenId: CANTEEN_A_ID,
      name: 'Mango Lassi',
      slug: 'mango-lassi',
      pricePaise: 4500,
      dietaryType: 'veg',
      availability: 'seasonal',
      isActive: true,
      ratingCount: 3,
      ratingSum: 9,
      averageRating: 3.0,
      weightedRating: 3.5,
    },
    {
      _id: '507f1f77bcf86cd799439204',
      canteenId: CANTEEN_A_ID,
      name: 'Plain Idli',
      slug: 'plain-idli',
      pricePaise: 3500,
      dietaryType: 'veg',
      availability: 'available',
      isActive: true,
      ratingCount: 0,
      ratingSum: 0,
      averageRating: 0,
      weightedRating: 0,
    },
    {
      _id: '507f1f77bcf86cd799439205',
      canteenId: CANTEEN_A_ID,
      name: 'Old Archived Dish',
      slug: 'old-archived-dish',
      pricePaise: 2500,
      dietaryType: 'veg',
      availability: 'available',
      isActive: false,
      ratingCount: 0,
      ratingSum: 0,
      averageRating: 0,
      weightedRating: 0,
    },
  ];

  const reviews = [
    {
      _id: '507f1f77bcf86cd799439301',
      canteenId: CANTEEN_A_ID,
      dishId: '507f1f77bcf86cd799439201',
      userId: STUDENT_ID,
      rating: 5,
      comment: 'Crisp and hot!',
      moderationStatus: 'visible',
      isEdited: false,
      createdAt: new Date('2026-12-19T10:00:00Z'),
    },
    {
      _id: '507f1f77bcf86cd799439302',
      canteenId: CANTEEN_A_ID,
      dishId: '507f1f77bcf86cd799439203',
      userId: STUDENT_ID,
      rating: 3,
      comment: 'A bit too sweet',
      moderationStatus: 'visible',
      isEdited: false,
      createdAt: new Date('2026-12-19T09:00:00Z'),
    },
    {
      _id: '507f1f77bcf86cd799439303',
      canteenId: CANTEEN_A_ID,
      dishId: '507f1f77bcf86cd799439201',
      userId: STUDENT_ID,
      rating: 1,
      comment: 'Hidden spam review',
      moderationStatus: 'hidden',
      isEdited: false,
      createdAt: new Date('2026-12-19T08:00:00Z'),
    },
  ];

  const repos = {
    canteenRepo: {
      async findById(id) {
        return canteens.get(String(id)) || null;
      },
    },
    analyticsRepo: {
      async getDishSummary(canteenId) {
        const scoped = dishes.filter((d) => String(d.canteenId) === String(canteenId));
        const active = scoped.filter((d) => d.isActive);
        const soldOut = active.filter((d) => d.availability === 'sold_out').length;
        const seasonal = active.filter((d) => d.availability === 'seasonal').length;
        return {
          totalDishes: active.length,
          archivedDishes: scoped.length - active.length,
          availableDishes: active.filter((d) => d.availability === 'available').length,
          soldOutDishes: soldOut,
          seasonalDishes: seasonal,
          unavailableDishes: soldOut + seasonal,
          ratedDishes: active.filter((d) => d.ratingCount > 0).length,
          unratedDishes: active.filter((d) => d.ratingCount === 0).length,
        };
      },
      async getReviewSummary(canteenId) {
        const visible = reviews.filter(
          (r) => String(r.canteenId) === String(canteenId) && r.moderationStatus === 'visible'
        );
        const ratingSum = visible.reduce((sum, r) => sum + r.rating, 0);
        const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        for (const r of visible) breakdown[r.rating] += 1;
        return {
          totalReviews: visible.length,
          ratingSum,
          averageRating:
            visible.length > 0 ? Math.round((ratingSum / visible.length) * 100) / 100 : null,
          ratingBreakdown: breakdown,
        };
      },
      async getDishRankings(canteenId, { limit = 5, minReviews = 3 } = {}) {
        const rated = dishes
          .filter(
            (d) =>
              String(d.canteenId) === String(canteenId) && d.isActive && d.ratingCount > 0
          )
          .map((d) => ({ ...d, hasSufficientRatings: d.ratingCount >= minReviews }));

        const topRated = [...rated]
          .sort(
            (a, b) =>
              Number(b.hasSufficientRatings) - Number(a.hasSufficientRatings) ||
              b.weightedRating - a.weightedRating ||
              b.ratingCount - a.ratingCount
          )
          .slice(0, limit);
        const lowestRated = [...rated]
          .sort(
            (a, b) =>
              Number(b.hasSufficientRatings) - Number(a.hasSufficientRatings) ||
              a.averageRating - b.averageRating ||
              b.ratingCount - a.ratingCount
          )
          .slice(0, limit);
        const mostReviewed = [...rated]
          .sort((a, b) => b.ratingCount - a.ratingCount || b.weightedRating - a.weightedRating)
          .slice(0, limit);

        return {
          topRated,
          lowestRated,
          mostReviewed,
          insufficientRatingDishes: rated.filter((d) => !d.hasSufficientRatings).length,
        };
      },
      async listRecentReviewsPaginated(canteenId, { dishId, page = 1, limit = 10 } = {}) {
        let rows = reviews.filter(
          (r) => String(r.canteenId) === String(canteenId) && r.moderationStatus === 'visible'
        );
        if (dishId) rows = rows.filter((r) => String(r.dishId) === String(dishId));
        rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        const start = (page - 1) * limit;
        return {
          items: rows.slice(start, start + limit),
          total: rows.length,
          dishMap: new Map(dishes.map((d) => [String(d._id), d])),
          userMap: new Map([...users.values()].map((u) => [String(u._id), { _id: u._id, name: u.name }])),
        };
      },
    },
  };

  return { users, canteens, repos };
}

describe('Phase 10: Canteen Manager Dashboard API', () => {
  let app;
  let state;

  beforeEach(() => {
    state = makeFixtureState();
    const allowDb = (_req, _res, next) => next();
    const router = createManagerDashboardRouter({
      envConfig: TEST_ENV,
      repos: state.repos,
      requireDatabase: allowDb,
      findUserById: async (id) => state.users.get(String(id)) || null,
    });
    app = createApp({ managerDashboardRouter: router });
  });

  it('blocks guests, students, and managers of other canteens from viewing private analytics and reviews', async () => {
    expect((await request(app).get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/analytics`)).status).toBe(
      401
    );
    expect(
      (
        await request(app)
          .get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/analytics`)
          .set('Authorization', `Bearer ${signToken(state.users.get(STUDENT_ID))}`)
      ).status
    ).toBe(403);

    // Manager B is assigned to Canteen B, NOT Canteen A
    const crossAnalytics = await request(app)
      .get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/analytics`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_B_ID))}`);
    expect(crossAnalytics.status).toBe(403);

    const crossReviews = await request(app)
      .get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_B_ID))}`);
    expect(crossReviews.status).toBe(403);
  });

  it('returns accurate dish/review metrics, distinguishes insufficient ratings, and excludes hidden reviews', async () => {
    const res = await request(app)
      .get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/analytics?minReviews=3`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_A_ID))}`);

    expect(res.status).toBe(200);
    const { summary, rankings, canteen } = res.body.data;
    expect(canteen.name).toBe('Banyan Courtyard');
    expect(summary).toMatchObject({
      totalDishes: 4,
      archivedDishes: 1,
      availableDishes: 2,
      soldOutDishes: 1,
      seasonalDishes: 1,
      unavailableDishes: 2,
      ratedDishes: 3,
      unratedDishes: 1,
      totalReviews: 2, // hidden spam review excluded
      averageRating: 4, // (5 + 3) / 2
      insufficientRatingDishes: 1, // Cold Coffee has only 1 rating (< 3)
      minReviewsThreshold: 3,
    });

    // Masala Dosa (sufficient, 4 reviews) ranks above Cold Coffee (insufficient, 1 review)
    expect(rankings.topRated[0].name).toBe('Masala Dosa');
    expect(rankings.topRated[0].ratingStatus).toBe('sufficient');
    const coldCoffee = rankings.topRated.find((d) => d.name === 'Cold Coffee');
    expect(coldCoffee.ratingStatus).toBe('insufficient');
    expect(coldCoffee.hasSufficientRatings).toBe(false);

    // Lowest-rated puts Mango Lassi (sufficient, 3.0) first
    expect(rankings.lowestRated[0].name).toBe('Mango Lassi');
    // Most-reviewed puts Masala Dosa (4) first
    expect(rankings.mostReviewed[0].name).toBe('Masala Dosa');
  });

  it('returns honest null averageRating and empty rankings for canteens without reviews', async () => {
    const res = await request(app)
      .get(`/api/v1/manager/canteens/${CANTEEN_B_ID}/analytics`)
      .set('Authorization', `Bearer ${signToken(state.users.get(ADMIN_ID))}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalDishes).toBe(0);
    expect(res.body.data.summary.totalReviews).toBe(0);
    expect(res.body.data.summary.averageRating).toBeNull();
    expect(res.body.data.rankings.topRated).toEqual([]);
  });

  it('returns paginated visible student reviews without exposing private contact details', async () => {
    const res = await request(app)
      .get(`/api/v1/manager/canteens/${CANTEEN_A_ID}/reviews`)
      .set('Authorization', `Bearer ${signToken(state.users.get(MANAGER_A_ID))}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].dishName).toBe('Masala Dosa');
    expect(res.body.data[0].authorName).toBe('Asha Student');
    expect(res.body.data[0].email).toBeUndefined();
    expect(res.body.data[0].phone).toBeUndefined();
  });

  it('rejects invalid canteenId (400) and missing canteen (404)', async () => {
    const token = signToken(state.users.get(ADMIN_ID));
    expect(
      (
        await request(app)
          .get('/api/v1/manager/canteens/not-an-id/analytics')
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .get(`/api/v1/manager/canteens/${MISSING_CANTEEN_ID}/analytics`)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(404);
  });
});
