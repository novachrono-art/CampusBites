import { describe, it, expect, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createCanteenRouters } from '../../server/routes/canteen.routes.js';

const TEST_SECRET = 'test-canteen-jwt-secret-key-not-used-in-prod-123456';

function makeEnv() {
  return {
    NODE_ENV: 'test',
    isProduction: false,
    isDevelopment: false,
    isTest: true,
    JWT_ACCESS_SECRET: TEST_SECRET,
    JWT_REFRESH_SECRET: 'test-refresh-secret-value-not-used-in-prod-789012',
    allowedOrigins: ['http://localhost:3000'],
    capabilities: { database: true, auth: true, smtp: false, sms: false },
    missing: { database: [], auth: [], smtp: [], sms: [] },
  };
}

function makeToken(user) {
  return jwt.sign({ sub: user._id, role: user.role, type: 'access' }, TEST_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

function createInMemoryCanteenRepos() {
  let seq = 1;
  const nextId = (prefix) => `${prefix}_${seq++}`;

  const users = new Map([
    [
      'admin_1',
      {
        _id: 'admin_1',
        name: 'Campus Admin',
        email: 'admin@campus.edu',
        role: 'admin',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      'mgr_1',
      {
        _id: 'mgr_1',
        name: 'Priya Manager',
        email: 'priya@campus.edu',
        role: 'canteen_manager',
        accountStatus: 'active',
        assignedCanteenIds: ['canteen_1'],
      },
    ],
    [
      'mgr_2',
      {
        _id: 'mgr_2',
        name: 'Rohan Manager',
        email: 'rohan@campus.edu',
        role: 'canteen_manager',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
    [
      'student_1',
      {
        _id: 'student_1',
        name: 'Asha Student',
        email: 'asha@campus.edu',
        role: 'student',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
  ]);

  const categories = new Map([
    [
      'cat_1',
      { _id: 'cat_1', slug: 'south-indian', name: 'South Indian', displayOrder: 1, isActive: true },
    ],
    [
      'cat_2',
      { _id: 'cat_2', slug: 'beverages', name: 'Beverages', displayOrder: 2, isActive: true },
    ],
  ]);

  const canteens = new Map([
    [
      'canteen_1',
      {
        _id: 'canteen_1',
        name: 'Banyan Courtyard Canteen',
        slug: 'banyan-courtyard-canteen',
        description: 'Central dining hall with South Indian breakfasts.',
        campusLocation: 'Central Lawn',
        campusZone: 'Central Campus',
        openingHours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:30', isClosed: false }],
        coverImage: { url: 'https://example.com/banyan.jpg' },
        managerIds: ['mgr_1'],
        manualStatus: 'auto',
        statusNote: '',
        dishCount: 2,
        avgRating: 4.5,
        totalReviews: 120,
        isActive: true,
        archivedAt: null,
      },
    ],
    [
      'canteen_2',
      {
        _id: 'canteen_2',
        name: 'Night Hostel Canteen',
        slug: 'night-hostel-canteen',
        description: 'Late-evening snacks and hot chai.',
        campusLocation: 'North Hostel Quad',
        campusZone: 'Hostel Zone',
        openingHours: [{ dayOfWeek: 1, openTime: '17:00', closeTime: '23:30', isClosed: false }],
        coverImage: {},
        managerIds: [],
        manualStatus: 'temporarily_closed',
        statusNote: 'Maintenance',
        dishCount: 1,
        avgRating: 4.2,
        totalReviews: 40,
        isActive: true,
        archivedAt: null,
      },
    ],
  ]);

  const dishes = [
    {
      _id: 'dish_1',
      canteenId: 'canteen_1',
      categoryId: 'cat_1',
      name: 'Masala Dosa',
      slug: 'masala-dosa',
      pricePaise: 6000,
      priceInr: 60,
      dietaryType: 'veg',
      availability: 'available',
      averageRating: 4.6,
      weightedRating: 4.5,
      ratingCount: 80,
      isActive: true,
    },
    {
      _id: 'dish_2',
      canteenId: 'canteen_1',
      categoryId: 'cat_2',
      name: 'Classic Cold Coffee',
      slug: 'classic-cold-coffee',
      pricePaise: 4500,
      priceInr: 45,
      dietaryType: 'veg',
      availability: 'available',
      averageRating: 4.3,
      weightedRating: 4.2,
      ratingCount: 40,
      isActive: true,
    },
    {
      _id: 'dish_3',
      canteenId: 'canteen_2',
      categoryId: 'cat_2',
      name: 'Masala Chai',
      slug: 'masala-chai',
      pricePaise: 2000,
      priceInr: 20,
      dietaryType: 'veg',
      availability: 'available',
      averageRating: 4.4,
      weightedRating: 4.2,
      ratingCount: 40,
      isActive: true,
    },
  ];

  function matchesCanteen(doc, { q, campusZone, isActive, ids } = {}) {
    if (typeof isActive === 'boolean' && doc.isActive !== isActive) return false;
    if (Array.isArray(ids) && !ids.includes(doc._id)) return false;
    if (campusZone && campusZone !== 'all' && doc.campusZone !== campusZone) return false;
    if (q) {
      const needle = q.toLowerCase();
      const hay =
        `${doc.name} ${doc.campusLocation} ${doc.campusZone} ${doc.description}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  }

  const canteenRepo = {
    async list(filters) {
      return Array.from(canteens.values())
        .filter((d) => matchesCanteen(d, filters))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async listPaginated({ page = 1, limit = 20, ...filters }) {
      const all = await this.list(filters);
      const start = (page - 1) * limit;
      return { items: all.slice(start, start + limit), total: all.length };
    },
    async listDistinctZones({ isActive } = {}) {
      const zones = new Set();
      for (const doc of canteens.values()) {
        if (typeof isActive === 'boolean' && doc.isActive !== isActive) continue;
        if (doc.campusZone) zones.add(doc.campusZone);
      }
      return Array.from(zones).sort();
    },
    async findById(id) {
      return canteens.get(String(id)) || null;
    },
    async findBySlug(slug) {
      for (const doc of canteens.values()) {
        if (doc.slug === String(slug).toLowerCase()) return doc;
      }
      return null;
    },
    async findByIdOrSlug(idOrSlug) {
      return (await this.findById(idOrSlug)) || (await this.findBySlug(idOrSlug));
    },
    async create(data) {
      const _id = nextId('canteen');
      const doc = { _id, ...data, createdAt: new Date(), updatedAt: new Date() };
      canteens.set(_id, doc);
      return doc;
    },
    async updateById(id, patch) {
      const existing = canteens.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      canteens.set(String(id), updated);
      return updated;
    },
  };

  const dishRepo = {
    async countActiveByCanteenIds(canteenIds = []) {
      const map = new Map();
      for (const id of canteenIds) {
        map.set(String(id), dishes.filter((d) => d.canteenId === String(id) && d.isActive).length);
      }
      return map;
    },
    async listActiveByCanteen({ canteenId, categoryId, dietaryType, q, page = 1, limit = 20 }) {
      const filtered = dishes.filter((d) => {
        if (d.canteenId !== String(canteenId) || !d.isActive) return false;
        if (categoryId && d.categoryId !== String(categoryId)) return false;
        if (dietaryType && d.dietaryType !== dietaryType) return false;
        if (q && !d.name.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      });
      const start = (page - 1) * limit;
      return { items: filtered.slice(start, start + limit), total: filtered.length };
    },
    async getCategoryCountsForCanteen(canteenId) {
      const counts = new Map();
      for (const d of dishes) {
        if (d.canteenId !== String(canteenId) || !d.isActive) continue;
        counts.set(d.categoryId, (counts.get(d.categoryId) || 0) + 1);
      }
      return Array.from(counts.entries()).map(([categoryId, count]) => ({ categoryId, count }));
    },
  };

  const categoryRepo = {
    async listByIds(ids = []) {
      return ids
        .map((id) => categories.get(String(id)))
        .filter((c) => c && c.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    },
    async findBySlug(slug) {
      for (const cat of categories.values()) {
        if (cat.slug === slug && cat.isActive) return cat;
      }
      return null;
    },
  };

  const userManagerRepo = {
    async findUsersByIds(ids = []) {
      return ids.map((id) => users.get(String(id))).filter(Boolean);
    },
    async findActiveManagersByIds(ids = []) {
      return ids
        .map((id) => users.get(String(id)))
        .filter((u) => u && u.role === 'canteen_manager' && u.accountStatus === 'active');
    },
    async listActiveManagersPaginated({ q, page = 1, limit = 20 }) {
      const list = Array.from(users.values()).filter((u) => {
        if (u.role !== 'canteen_manager' || u.accountStatus !== 'active') return false;
        if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      });
      const start = (page - 1) * limit;
      return { items: list.slice(start, start + limit), total: list.length };
    },
    async syncCanteenManagers(canteenId, nextManagerIds = []) {
      for (const user of users.values()) {
        const current = new Set(user.assignedCanteenIds || []);
        if (nextManagerIds.includes(user._id)) {
          current.add(String(canteenId));
        } else {
          current.delete(String(canteenId));
        }
        user.assignedCanteenIds = Array.from(current);
      }
    },
  };

  return {
    users,
    repos: { canteenRepo, dishRepo, categoryRepo, userManagerRepo },
  };
}

describe('Phase 5 canteen management API integration tests', () => {
  let app;
  let store;

  beforeEach(() => {
    store = createInMemoryCanteenRepos();
    const routers = createCanteenRouters({
      envConfig: makeEnv(),
      repos: store.repos,
      requireDatabase: (_req, _res, next) => next(),
      findUserById: async (id) => store.users.get(String(id)) || null,
      clock: () => new Date(2026, 0, 5, 10, 0), // Monday 10:00 AM
    });
    app = createApp(routers);
  });

  it('provides public canteen directory search, zone filter, openNow filter, and pagination', async () => {
    const all = await request(app).get('/api/v1/canteens?limit=1&page=1');
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(1);
    expect(all.body.meta).toMatchObject({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
      zones: ['Central Campus', 'Hostel Zone'],
    });
    // Public payload must never expose internal managerIds
    expect(all.body.data[0].managerIds).toBeUndefined();

    const search = await request(app).get('/api/v1/canteens?q=banyan');
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].slug).toBe('banyan-courtyard-canteen');

    const openOnly = await request(app).get('/api/v1/canteens?openNow=true');
    expect(openOnly.body.data).toHaveLength(1);
    expect(openOnly.body.data[0].isOpen).toBe(true);
  });

  it('returns canteen details, category navigation counts, and category-filtered dishes', async () => {
    const detail = await request(app).get('/api/v1/canteens/banyan-courtyard-canteen');
    expect(detail.status).toBe(200);
    expect(detail.body.data.canteen.name).toBe('Banyan Courtyard Canteen');
    expect(detail.body.data.canteen.weeklySchedule).toHaveLength(7);
    expect(detail.body.data.categories).toHaveLength(2);
    expect(detail.body.data.dishes).toHaveLength(2);

    const southIndian = await request(app).get(
      '/api/v1/canteens/banyan-courtyard-canteen/dishes?category=south-indian'
    );
    expect(southIndian.status).toBe(200);
    expect(southIndian.body.data).toHaveLength(1);
    expect(southIndian.body.data[0].name).toBe('Masala Dosa');
  });

  it('allows admin full CRUD lifecycle including archive and restore', async () => {
    const adminToken = makeToken(store.users.get('admin_1'));

    // Create canteen with auto-generated slug
    const created = await request(app)
      .post('/api/v1/admin/canteens')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Pavilion Juice Grill',
        campusLocation: 'Sports Complex, East Gate',
        campusZone: 'Sports Zone',
        description: 'Fresh juices and bowls.',
      });
    expect(created.status).toBe(201);
    const id = created.body.data.canteen.id;
    expect(created.body.data.canteen.slug).toBe('pavilion-juice-grill');

    // Duplicate slug rejected with 409
    const dup = await request(app)
      .post('/api/v1/admin/canteens')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Another Pavilion',
        slug: 'pavilion-juice-grill',
        campusLocation: 'West Gate',
      });
    expect(dup.status).toBe(409);

    // Update canteen
    const updated = await request(app)
      .patch(`/api/v1/admin/canteens/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ campusZone: 'Athletics Zone', manualStatus: 'open' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.canteen.campusZone).toBe('Athletics Zone');
    expect(updated.body.data.canteen.isOpen).toBe(true);

    // Archive hides from public endpoints
    const archived = await request(app)
      .post(`/api/v1/admin/canteens/${id}/archive`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archived.status).toBe(200);
    expect(archived.body.data.canteen.isActive).toBe(false);

    const publicAfterArchive = await request(app).get('/api/v1/canteens/pavilion-juice-grill');
    expect(publicAfterArchive.status).toBe(404);

    // Restore makes public again
    const restored = await request(app)
      .post(`/api/v1/admin/canteens/${id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(restored.status).toBe(200);
    expect(restored.body.data.canteen.isActive).toBe(true);
    expect((await request(app).get('/api/v1/canteens/pavilion-juice-grill')).status).toBe(200);
  });

  it('assigns and removes managers with bidirectional user sync and rejects non-managers', async () => {
    const adminToken = makeToken(store.users.get('admin_1'));

    // Reject assigning a student account
    const invalid = await request(app)
      .post('/api/v1/admin/canteens/canteen_2/managers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'student_1' });
    expect(invalid.status).toBe(400);

    // Assign mgr_2 to canteen_2
    const assigned = await request(app)
      .post('/api/v1/admin/canteens/canteen_2/managers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'mgr_2' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.canteen.managerIds).toContain('mgr_2');
    expect(store.users.get('mgr_2').assignedCanteenIds).toContain('canteen_2');

    // Remove mgr_2 from canteen_2
    const removed = await request(app)
      .delete('/api/v1/admin/canteens/canteen_2/managers/mgr_2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.canteen.managerIds).not.toContain('mgr_2');
    expect(store.users.get('mgr_2').assignedCanteenIds).not.toContain('canteen_2');

    // List eligible managers endpoint
    const managersList = await request(app)
      .get('/api/v1/admin/canteens/managers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(managersList.status).toBe(200);
    expect(managersList.body.data).toHaveLength(2);
  });

  it('enforces strict role and canteen ownership boundaries', async () => {
    const studentToken = makeToken(store.users.get('student_1'));
    const mgr1Token = makeToken(store.users.get('mgr_1'));

    // Guest unauthenticated -> 401
    expect((await request(app).get('/api/v1/manager/canteens')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/canteens')).status).toBe(401);

    // Student -> 403 on manager & admin routes
    expect(
      (
        await request(app)
          .get('/api/v1/manager/canteens')
          .set('Authorization', `Bearer ${studentToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/canteens')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({ name: 'Unauthorized', campusLocation: 'Nowhere' })
      ).status
    ).toBe(403);

    // Manager sees ONLY assigned canteen
    const mgrList = await request(app)
      .get('/api/v1/manager/canteens')
      .set('Authorization', `Bearer ${mgr1Token}`);
    expect(mgrList.status).toBe(200);
    expect(mgrList.body.data).toHaveLength(1);
    expect(mgrList.body.data[0].id).toBe('canteen_1');

    // Manager CAN edit assigned canteen
    const mgrOk = await request(app)
      .patch('/api/v1/manager/canteens/canteen_1')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({ description: 'Updated menu hours for exams.' });
    expect(mgrOk.status).toBe(200);
    expect(mgrOk.body.data.canteen.description).toBe('Updated menu hours for exams.');

    // Manager CANNOT edit unassigned canteen -> 403
    const mgrForbidden = await request(app)
      .patch('/api/v1/manager/canteens/canteen_2')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({ description: 'Should be blocked.' });
    expect(mgrForbidden.status).toBe(403);

    // Manager CANNOT archive or reassign managers -> 403/400
    expect(
      (
        await request(app)
          .post('/api/v1/admin/canteens/canteen_1/archive')
          .set('Authorization', `Bearer ${mgr1Token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch('/api/v1/manager/canteens/canteen_1')
          .set('Authorization', `Bearer ${mgr1Token}`)
          .send({ isActive: false })
      ).status
    ).toBe(400);
  });

  it('fails honestly with 503 when database is unconfigured', async () => {
    const unconfigured = createApp();
    expect((await request(unconfigured).get('/api/v1/canteens')).status).toBe(503);
    expect((await request(unconfigured).get('/api/v1/admin/canteens')).status).toBe(503);
  });
});
