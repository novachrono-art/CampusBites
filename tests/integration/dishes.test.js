import { describe, it, expect, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { createDishRouters } from '../../server/routes/dish.routes.js';
import { AppError } from '../../server/utils/AppError.js';
import { buildOptimisedImageUrl } from '../../server/utils/imageValidation.js';

const TEST_SECRET = 'test-dish-jwt-secret-key-not-used-in-prod-123456';
const VALID_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('0123456789abcdef', 'ascii'),
]);

function makeEnv({ cloudinaryConfigured = true } = {}) {
  return {
    NODE_ENV: 'test',
    isProduction: false,
    isDevelopment: false,
    isTest: true,
    JWT_ACCESS_SECRET: TEST_SECRET,
    JWT_REFRESH_SECRET: 'test-refresh-secret-value-not-used-in-prod-789012',
    allowedOrigins: ['http://localhost:3000'],
    capabilities: {
      database: true,
      auth: true,
      smtp: false,
      sms: false,
      cloudinary: cloudinaryConfigured,
    },
    missing: {
      database: [],
      auth: [],
      smtp: [],
      sms: [],
      cloudinary: cloudinaryConfigured
        ? []
        : ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'],
    },
  };
}

function makeToken(user) {
  return jwt.sign({ sub: user._id, role: user.role, type: 'access' }, TEST_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

function createFakeCloudinary({ configured = true } = {}) {
  const deletedRefs = [];
  const uploaded = [];
  return {
    deletedRefs,
    uploaded,
    isConfigured: () => configured,
    assertConfigured: () => {
      if (!configured) {
        throw AppError.serviceNotConfigured('Image storage service', [
          'CLOUDINARY_CLOUD_NAME',
          'CLOUDINARY_API_KEY',
          'CLOUDINARY_API_SECRET',
        ]);
      }
    },
    uploadImage: async ({ buffer, mimeType, folder }) => {
      if (!configured) {
        throw AppError.serviceNotConfigured('Image storage service', [
          'CLOUDINARY_CLOUD_NAME',
          'CLOUDINARY_API_KEY',
          'CLOUDINARY_API_SECRET',
        ]);
      }
      const storageRef = `${folder}/img_${uploaded.length + 1}`;
      const imageUrl = `https://res.cloudinary.com/demo/image/upload/v1/${storageRef}.png`;
      uploaded.push({ size: buffer.length, mimeType, folder, storageRef });
      return {
        imageUrl,
        optimisedUrl: buildOptimisedImageUrl(imageUrl, { width: 800, height: 600 }),
        thumbnailUrl: buildOptimisedImageUrl(imageUrl, { width: 400, height: 300 }),
        storageRef,
        bytes: buffer.length,
        format: 'png',
      };
    },
    deleteImage: async (storageRef) => {
      deletedRefs.push(storageRef);
      return { deleted: true };
    },
  };
}

function createInMemoryDishFixture() {
  let seq = 100;
  const nextId = (prefix) => `${prefix}_${seq++}`;

  const users = new Map([
    [
      'admin_1',
      {
        _id: 'admin_1',
        name: 'Campus Admin',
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
        role: 'canteen_manager',
        accountStatus: 'active',
        assignedCanteenIds: ['canteen_1'],
      },
    ],
    [
      'student_1',
      {
        _id: 'student_1',
        name: 'Asha Student',
        role: 'student',
        accountStatus: 'active',
        assignedCanteenIds: [],
      },
    ],
  ]);

  const categories = new Map([
    [
      'cat_1',
      {
        _id: 'cat_1',
        slug: 'south-indian',
        name: 'South Indian',
        description: '',
        displayOrder: 1,
        isActive: true,
      },
    ],
    [
      'cat_2',
      {
        _id: 'cat_2',
        slug: 'beverages',
        name: 'Beverages',
        description: '',
        displayOrder: 2,
        isActive: true,
      },
    ],
  ]);

  const canteens = new Map([
    [
      'canteen_1',
      {
        _id: 'canteen_1',
        name: 'Banyan Courtyard',
        slug: 'banyan-courtyard',
        campusZone: 'Central Campus',
        dishCount: 1,
        isActive: true,
      },
    ],
    [
      'canteen_2',
      {
        _id: 'canteen_2',
        name: 'Night Hostel Canteen',
        slug: 'night-hostel-canteen',
        campusZone: 'Hostel Zone',
        dishCount: 1,
        isActive: true,
      },
    ],
  ]);

  const dishes = new Map([
    [
      'dish_1',
      {
        _id: 'dish_1',
        canteenId: 'canteen_1',
        categoryId: 'cat_1',
        name: 'Masala Dosa',
        slug: 'masala-dosa',
        canonicalKey: 'masala-dosa',
        description: 'Crisp crepe with potato mash.',
        pricePaise: 6000,
        portionLabel: '1 Plate',
        dietaryType: 'veg',
        availability: 'available',
        imageUrl:
          'https://res.cloudinary.com/demo/image/upload/v1/campusbites/canteens/canteen_1/orig.png',
        storageRef: 'campusbites/canteens/canteen_1/orig',
        tags: ['breakfast'],
        ratingCount: 10,
        ratingSum: 45,
        averageRating: 4.5,
        weightedRating: 4.3,
        isActive: true,
        archivedAt: null,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ],
    [
      'dish_2',
      {
        _id: 'dish_2',
        canteenId: 'canteen_2',
        categoryId: 'cat_1',
        name: 'Masala Dosa Special',
        slug: 'masala-dosa-special',
        canonicalKey: 'masala-dosa',
        description: 'Hostel night version with extra ghee.',
        pricePaise: 7000,
        portionLabel: '1 Plate',
        dietaryType: 'veg',
        availability: 'available',
        imageUrl: null,
        storageRef: '',
        tags: ['late-night'],
        ratingCount: 4,
        ratingSum: 16,
        averageRating: 4.0,
        weightedRating: 3.9,
        isActive: true,
        archivedAt: null,
        createdAt: new Date('2026-01-02T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
    ],
  ]);

  const categoryRepo = {
    list: async ({ includeArchived = false } = {}) =>
      [...categories.values()]
        .filter((c) => includeArchived || c.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    listByIds: async (ids) => ids.map((id) => categories.get(String(id))).filter(Boolean),
    findById: async (id) => categories.get(String(id)) || null,
    findBySlug: async (slug) => [...categories.values()].find((c) => c.slug === slug) || null,
    create: async (doc) => {
      const created = { _id: nextId('cat'), ...doc };
      categories.set(created._id, created);
      return created;
    },
    updateById: async (id, patch) => {
      const existing = categories.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      categories.set(existing._id, updated);
      return updated;
    },
  };

  const canteenRefRepo = {
    listActive: async () => [...canteens.values()].filter((c) => c.isActive),
    listByIds: async (ids) => ids.map((id) => canteens.get(String(id))).filter(Boolean),
    findById: async (id) => canteens.get(String(id)) || null,
    findByIdOrSlug: async (val) =>
      canteens.get(String(val)) || [...canteens.values()].find((c) => c.slug === val) || null,
    syncDishCount: async (canteenId) => {
      const c = canteens.get(String(canteenId));
      if (!c) return;
      c.dishCount = [...dishes.values()].filter(
        (d) => String(d.canteenId) === String(canteenId) && d.isActive
      ).length;
    },
  };

  const dishRepo = {
    findById: async (id) => dishes.get(String(id)) || null,
    findByCanteenAndSlug: async (canteenId, slug) =>
      [...dishes.values()].find(
        (d) => String(d.canteenId) === String(canteenId) && d.slug === slug
      ) || null,
    listPublicPaginated: async ({
      q,
      canteenId,
      activeCanteenIds,
      categoryId,
      matchedCanteenIds = [],
      matchedCategoryIds = [],
      dietaryType,
      availability,
      minPricePaise,
      maxPricePaise,
      minRating,
      minRatingCount,
      sort,
      page,
      limit,
    }) => {
      let rows = [...dishes.values()].filter((d) => {
        if (!d.isActive) return false;
        if (canteenId && String(d.canteenId) !== String(canteenId)) return false;
        if (!canteenId && Array.isArray(activeCanteenIds) && !activeCanteenIds.includes(d.canteenId)) {
          return false;
        }
        const c = canteens.get(String(d.canteenId));
        if (!c || !c.isActive) return false;
        if (categoryId && String(d.categoryId) !== String(categoryId)) return false;
        if (dietaryType && d.dietaryType !== dietaryType) return false;
        if (availability && d.availability !== availability) return false;
        if (minPricePaise !== undefined && d.pricePaise < minPricePaise) return false;
        if (maxPricePaise !== undefined && d.pricePaise > maxPricePaise) return false;
        if (minRating !== undefined && minRating > 0) {
          if (d.ratingCount <= 0 || d.averageRating < minRating) return false;
        } else if (minRatingCount !== undefined && minRatingCount > 0) {
          if (d.ratingCount < minRatingCount) return false;
        }
        if (q) {
          const ql = q.toLowerCase();
          const textHit =
            d.name.toLowerCase().includes(ql) ||
            (d.description || '').toLowerCase().includes(ql) ||
            (d.tags || []).some((t) => t.toLowerCase().includes(ql));
          const canteenHit = matchedCanteenIds.includes(d.canteenId);
          const categoryHit = matchedCategoryIds.includes(d.categoryId);
          if (!textHit && !canteenHit && !categoryHit) return false;
        }
        return true;
      });
      if (sort === 'price_asc') rows.sort((a, b) => a.pricePaise - b.pricePaise);
      else if (sort === 'price_desc') rows.sort((a, b) => b.pricePaise - a.pricePaise);
      else if (sort === 'popular') rows.sort((a, b) => b.ratingCount - a.ratingCount);
      else if (sort === 'newest') rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      else rows.sort((a, b) => b.weightedRating - a.weightedRating);
      const total = rows.length;
      return { items: rows.slice((page - 1) * limit, page * limit), total };
    },
    listManagedByCanteenPaginated: async ({
      canteenId,
      categoryId,
      availability,
      isActive,
      q,
      page,
      limit,
    }) => {
      const rows = [...dishes.values()].filter((d) => {
        if (String(d.canteenId) !== String(canteenId)) return false;
        if (categoryId && String(d.categoryId) !== String(categoryId)) return false;
        if (availability && d.availability !== availability) return false;
        if (typeof isActive === 'boolean' && d.isActive !== isActive) return false;
        if (q && !d.name.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      });
      const total = rows.length;
      return { items: rows.slice((page - 1) * limit, page * limit), total };
    },
    findComparisonsByCanonicalKey: async (canonicalKey, excludeDishId) => {
      if (!canonicalKey) return [];
      return [...dishes.values()].filter(
        (d) =>
          d.isActive && d.canonicalKey === canonicalKey && String(d._id) !== String(excludeDishId)
      );
    },
    create: async (doc) => {
      const now = new Date();
      const created = {
        _id: nextId('dish'),
        ratingCount: 0,
        ratingSum: 0,
        averageRating: 0,
        weightedRating: 0,
        ...doc,
        createdAt: now,
        updatedAt: now,
      };
      dishes.set(created._id, created);
      return created;
    },
    updateById: async (id, patch) => {
      const existing = dishes.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      dishes.set(existing._id, updated);
      return updated;
    },
  };

  return { users, categories, canteens, dishes, repos: { categoryRepo, canteenRefRepo, dishRepo } };
}

function buildTestApp({ cloudinaryConfigured = true } = {}) {
  const fixture = createInMemoryDishFixture();
  const cloudinary = createFakeCloudinary({ configured: cloudinaryConfigured });
  const routers = createDishRouters({
    envConfig: makeEnv({ cloudinaryConfigured }),
    repos: fixture.repos,
    cloudinaryProvider: cloudinary,
    requireDatabase: (_req, _res, next) => next(),
    findUserById: async (id) => fixture.users.get(String(id)) || null,
  });
  const app = createApp(routers);
  return { app, fixture, cloudinary };
}

describe('Dish and Menu Management API', () => {
  let ctx;
  let adminToken;
  let mgrToken;
  let studentToken;

  beforeEach(() => {
    ctx = buildTestApp({ cloudinaryConfigured: true });
    adminToken = makeToken(ctx.fixture.users.get('admin_1'));
    mgrToken = makeToken(ctx.fixture.users.get('mgr_1'));
    studentToken = makeToken(ctx.fixture.users.get('student_1'));
  });

  it('serves public categories, dishes, and dish detail with cross-canteen comparison and strips storageRef', async () => {
    const catsRes = await request(ctx.app).get('/api/v1/categories');
    expect(catsRes.status).toBe(200);
    expect(catsRes.body.data).toHaveLength(2);

    const listRes = await request(ctx.app).get('/api/v1/dishes?sort=price_asc');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(2);
    expect(listRes.body.data[0].pricePaise).toBe(6000);
    expect(listRes.body.data[0].storageRef).toBeUndefined();
    expect(listRes.body.data[0].optimisedImageUrl).toContain('f_auto,q_auto,c_fill');

    const detailRes = await request(ctx.app).get('/api/v1/dishes/dish_1');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.dish.name).toBe('Masala Dosa');
    expect(detailRes.body.data.dish.storageRef).toBeUndefined();
    expect(detailRes.body.data.comparisons).toHaveLength(1);
    expect(detailRes.body.data.comparisons[0].id).toBe('dish_2');
  });

  it('allows admin category CRUD and blocks non-admins and duplicate slugs', async () => {
    const denied = await request(ctx.app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ name: 'Desserts' });
    expect(denied.status).toBe(403);

    const created = await request(ctx.app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Desserts', displayOrder: 5 });
    expect(created.status).toBe(201);
    expect(created.body.data.category.slug).toBe('desserts');

    const dup = await request(ctx.app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Desserts' });
    expect(dup.status).toBe(409);
  });

  it('lets assigned managers create, edit, quick-update, archive, and restore dishes while syncing dishCount', async () => {
    const createRes = await request(ctx.app)
      .post('/api/v1/manager/canteens/canteen_1/dishes')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        name: 'Cold Coffee',
        categoryId: 'cat_2',
        pricePaise: 5500,
        dietaryType: 'veg',
        portionLabel: '300 ml Glass',
      });
    expect(createRes.status).toBe(201);
    const dishId = createRes.body.data.dish.id;
    expect(ctx.fixture.canteens.get('canteen_1').dishCount).toBe(2);

    const quickRes = await request(ctx.app)
      .patch(`/api/v1/manager/dishes/${dishId}/quick-status`)
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ pricePaise: 6000, availability: 'sold_out' });
    expect(quickRes.status).toBe(200);
    expect(quickRes.body.data.dish.pricePaise).toBe(6000);
    expect(quickRes.body.data.dish.availability).toBe('sold_out');

    const archiveRes = await request(ctx.app)
      .post(`/api/v1/manager/dishes/${dishId}/archive`)
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.dish.isActive).toBe(false);
    expect(ctx.fixture.canteens.get('canteen_1').dishCount).toBe(1);

    const restoreRes = await request(ctx.app)
      .post(`/api/v1/manager/dishes/${dishId}/restore`)
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.dish.isActive).toBe(true);
    expect(ctx.fixture.canteens.get('canteen_1').dishCount).toBe(2);
  });

  it('enforces canteen ownership on reads, writes, and image deletes', async () => {
    const guestRes = await request(ctx.app).get('/api/v1/manager/canteens/canteen_1/dishes');
    expect(guestRes.status).toBe(401);

    const studentRes = await request(ctx.app)
      .post('/api/v1/manager/canteens/canteen_1/dishes')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: 'Tea', categoryId: 'cat_2', pricePaise: 1500, dietaryType: 'veg' });
    expect(studentRes.status).toBe(403);

    const otherList = await request(ctx.app)
      .get('/api/v1/manager/canteens/canteen_2/dishes')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(otherList.status).toBe(403);

    const otherEdit = await request(ctx.app)
      .patch('/api/v1/manager/dishes/dish_2')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ pricePaise: 1200 });
    expect(otherEdit.status).toBe(403);

    const otherQuick = await request(ctx.app)
      .patch('/api/v1/manager/dishes/dish_2/quick-status')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ availability: 'sold_out' });
    expect(otherQuick.status).toBe(403);

    const otherArchive = await request(ctx.app)
      .post('/api/v1/manager/dishes/dish_2/archive')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(otherArchive.status).toBe(403);

    const crossDelete = await request(ctx.app)
      .delete('/api/v1/uploads/image')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        canteenId: 'canteen_1',
        storageRef: 'campusbites/canteens/canteen_2/stolen_ref',
      });
    expect(crossDelete.status).toBe(403);
  });

  it('validates image uploads, replaces old Cloudinary assets, and blocks spoofed files', async () => {
    const uploadRes = await request(ctx.app)
      .post('/api/v1/uploads/image')
      .set('Authorization', `Bearer ${mgrToken}`)
      .field('canteenId', 'canteen_1')
      .attach('image', VALID_PNG, { filename: 'dosa.png', contentType: 'image/png' });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.optimisedUrl).toContain('f_auto,q_auto,c_fill');

    // Replace existing dish_1 image; previous Cloudinary ref should be deleted.
    const replaceRes = await request(ctx.app)
      .patch('/api/v1/manager/dishes/dish_1')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        imageUrl: uploadRes.body.data.optimisedUrl,
        storageRef: uploadRes.body.data.storageRef,
      });
    expect(replaceRes.status).toBe(200);
    expect(ctx.cloudinary.deletedRefs).toContain('campusbites/canteens/canteen_1/orig');

    // Spoofed file claiming to be PNG
    const spoofRes = await request(ctx.app)
      .post('/api/v1/uploads/image')
      .set('Authorization', `Bearer ${mgrToken}`)
      .field('canteenId', 'canteen_1')
      .attach('image', Buffer.from('not really a png file content'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofRes.status).toBe(400);
  });

  it('returns 503 SERVICE_NOT_CONFIGURED when Cloudinary credentials are missing', async () => {
    const unconf = buildTestApp({ cloudinaryConfigured: false });
    const token = makeToken(unconf.fixture.users.get('mgr_1'));
    const res = await request(unconf.app)
      .post('/api/v1/uploads/image')
      .set('Authorization', `Bearer ${token}`)
      .field('canteenId', 'canteen_1')
      .attach('image', VALID_PNG, { filename: 'dosa.png', contentType: 'image/png' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_NOT_CONFIGURED');
  });

  it('returns 503 SERVICE_NOT_CONFIGURED across dish routes when DB is unconfigured', async () => {
    const defaultApp = createApp();
    const res1 = await request(defaultApp).get('/api/v1/categories');
    const res2 = await request(defaultApp).get('/api/v1/dishes');
    const res3 = await request(defaultApp).get('/api/v1/dishes/home');
    const res4 = await request(defaultApp).get('/api/v1/manager/canteens/canteen_1/dishes');
    expect(res1.status).toBe(503);
    expect(res2.status).toBe(503);
    expect(res3.status).toBe(503);
    expect(res4.status).toBe(503);
  });

  it('supports search by dish, canteen, and category name, price/rating filters, sorting, and rejects bad params', async () => {
    // Search by canteen name
    const byCanteen = await request(ctx.app).get('/api/v1/dishes?q=Banyan');
    expect(byCanteen.status).toBe(200);
    expect(byCanteen.body.data).toHaveLength(1);
    expect(byCanteen.body.data[0].id).toBe('dish_1');

    // Search by category name
    const byCategory = await request(ctx.app).get('/api/v1/dishes?q=South%20Indian');
    expect(byCategory.status).toBe(200);
    expect(byCategory.body.data).toHaveLength(2);

    // Price range + minRating filter
    const filtered = await request(ctx.app).get(
      '/api/v1/dishes?minPriceInr=55&maxPriceInr=65&minRating=4.2'
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].id).toBe('dish_1');

    // Sort newest
    const newest = await request(ctx.app).get('/api/v1/dishes?sort=newest');
    expect(newest.status).toBe(200);
    expect(newest.body.data[0].id).toBe('dish_2');

    // Invalid price range -> 400
    const badRange = await request(ctx.app).get('/api/v1/dishes?minPriceInr=100&maxPriceInr=50');
    expect(badRange.status).toBe(400);

    // Archived canteen dish excluded
    ctx.fixture.canteens.get('canteen_2').isActive = false;
    const afterArchive = await request(ctx.app).get('/api/v1/dishes');
    expect(afterArchive.status).toBe(200);
    expect(afterArchive.body.data).toHaveLength(1);
    expect(afterArchive.body.data[0].id).toBe('dish_1');
  });

  it('returns real homepage discovery sections without fabricating popularity or ratings for unreviewed dishes', async () => {
    // Add an unreviewed budget dish
    await request(ctx.app)
      .post('/api/v1/manager/canteens/canteen_1/dishes')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        name: 'Cutting Chai',
        categoryId: 'cat_2',
        pricePaise: 1500,
        dietaryType: 'veg',
      });

    const homeRes = await request(ctx.app).get('/api/v1/dishes/home?limit=4&maxBudgetInr=80');
    expect(homeRes.status).toBe(200);
    const { popular, highlyRated, budgetFriendly, recentDishes, canteens } = homeRes.body.data;

    // Unreviewed Cutting Chai MUST appear in budgetFriendly and recentDishes, NOT popular/highlyRated
    expect(budgetFriendly[0].name).toBe('Cutting Chai');
    expect(recentDishes[0].name).toBe('Cutting Chai');
    expect(popular.some((d) => d.name === 'Cutting Chai')).toBe(false);
    expect(highlyRated.some((d) => d.name === 'Cutting Chai')).toBe(false);
    expect(popular[0].id).toBe('dish_1');
    expect(canteens.length).toBeGreaterThanOrEqual(1);
    expect(popular[0].storageRef).toBeUndefined();
  });
});
