import { slugify } from '../models/helpers/validators.js';
import { AppError } from '../utils/AppError.js';
import {
  buildPaginationMeta,
  evaluateCanteenStatus,
  formatOpeningHoursLabel,
} from '../utils/canteenHours.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  buildCanteenUploadFolder,
  buildOptimisedImageUrl,
  detectImageFormat,
  isAssetOwnedByCanteen,
} from '../utils/imageValidation.js';
import { paiseToInr } from '../utils/ratingMath.js';

function assertManagerOwnsCanteen(user, canteenId) {
  if (!user) {
    throw AppError.unauthorized('Authentication required.');
  }
  if (user.role === 'admin') return;
  if (user.role !== 'canteen_manager') {
    throw AppError.forbidden('You do not have permission to manage dishes.');
  }
  const assigned = Array.isArray(user.assignedCanteenIds)
    ? user.assignedCanteenIds.map((id) => String(id))
    : [];
  if (!assigned.includes(String(canteenId))) {
    throw AppError.forbidden('You are not assigned to manage dishes for this canteen.');
  }
}

function serializeCategory(cat) {
  return {
    id: String(cat._id ?? cat.id),
    name: cat.name,
    slug: cat.slug,
    description: cat.description || '',
    displayOrder: Number(cat.displayOrder || 0),
    isActive: Boolean(cat.isActive),
    archivedAt: cat.archivedAt || null,
  };
}

function serializeDish(dish, { canteen, category } = {}) {
  const imageUrl = dish.imageUrl || null;
  const pricePaise = Number(dish.pricePaise || 0);

  return {
    id: String(dish._id ?? dish.id),
    slug: dish.slug,
    canonicalKey: dish.canonicalKey || null,
    name: dish.name,
    description: dish.description || '',
    canteenId: String(dish.canteenId),
    canteenSlug: canteen?.slug || '',
    canteenName: canteen?.name || '',
    canteenZone: canteen?.campusZone || '',
    categoryId: String(dish.categoryId),
    categorySlug: category?.slug || '',
    categoryName: category?.name || 'Menu',
    pricePaise,
    priceInr: dish.priceInr ?? paiseToInr(pricePaise),
    portionLabel: dish.portionLabel || '',
    dietaryType: dish.dietaryType,
    availability: dish.availability || 'available',
    imageUrl,
    optimisedImageUrl: imageUrl
      ? buildOptimisedImageUrl(imageUrl, { width: 800, height: 600 })
      : null,
    thumbnailUrl: imageUrl ? buildOptimisedImageUrl(imageUrl, { width: 400, height: 300 }) : null,
    storageRef: dish.storageRef || '',
    tags: Array.isArray(dish.tags) ? dish.tags : [],
    ratingCount: Number(dish.ratingCount || 0),
    ratingSum: Number(dish.ratingSum || 0),
    averageRating: Number(dish.averageRating || 0),
    weightedRating: Number(dish.weightedRating || 0),
    trendingScore: Number(dish.trendingScore || 0),
    recentReviewCount: Number(dish.recentReviewCount || 0),
    ratingBreakdown: dish.ratingBreakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    favouriteCount: Number(dish.favouriteCount || 0),
    isActive: Boolean(dish.isActive),
    archivedAt: dish.archivedAt || null,
    createdAt: dish.createdAt || null,
    updatedAt: dish.updatedAt || null,
  };
}

export function createDishService({
  dishRepo,
  categoryRepo,
  canteenRefRepo,
  cloudinaryProvider,
  logger,
  clock = () => new Date(),
  auditLogger = null,
}) {
  async function hydrateRelations(dishes = []) {
    const canteenIds = [...new Set(dishes.map((d) => String(d.canteenId)).filter(Boolean))];
    const categoryIds = [...new Set(dishes.map((d) => String(d.categoryId)).filter(Boolean))];

    const [canteens, categories] = await Promise.all([
      canteenRefRepo.listByIds(canteenIds),
      categoryRepo.listByIds(categoryIds),
    ]);

    return {
      canteenMap: new Map(canteens.map((c) => [String(c._id ?? c.id), c])),
      categoryMap: new Map(categories.map((c) => [String(c._id ?? c.id), c])),
    };
  }

  async function ensureUniqueDishSlug(canteenId, desiredSlug, excludeDishId = null) {
    const existing = await dishRepo.findByCanteenAndSlug(canteenId, desiredSlug);
    if (existing && String(existing._id ?? existing.id) !== String(excludeDishId || '')) {
      throw AppError.conflict(`A dish with slug "${desiredSlug}" already exists in this canteen.`, [
        { field: 'slug', message: 'Slug is already used in this canteen' },
      ]);
    }
  }

  async function generateUniqueDishSlug(canteenId, name) {
    const base = slugify(name);
    if (!base || base.length < 2) {
      throw AppError.badRequest('Unable to generate a valid slug from dish name.', [
        { field: 'name', message: 'Include letters or numbers in the dish name' },
      ]);
    }
    if (!(await dishRepo.findByCanteenAndSlug(canteenId, base))) return base;
    for (let suffix = 2; suffix <= 50; suffix += 1) {
      const candidate = `${base}-${suffix}`;
      if (!(await dishRepo.findByCanteenAndSlug(canteenId, candidate))) return candidate;
    }
    throw AppError.conflict('Please supply a unique slug for this dish.');
  }

  async function tryDeleteReplacedAsset(oldStorageRef, canteenId) {
    if (!oldStorageRef || !cloudinaryProvider?.isConfigured?.()) return;
    if (!isAssetOwnedByCanteen(oldStorageRef, canteenId)) return;
    try {
      await cloudinaryProvider.deleteImage(oldStorageRef);
    } catch (err) {
      logger?.warn?.('Best-effort deletion of replaced dish image failed', {
        canteenId: String(canteenId),
        errorCode: err?.code,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Public Categories & Dish Discovery
  // ---------------------------------------------------------------------------

  async function listPublicCategories() {
    const categories = await categoryRepo.list({ includeArchived: false });
    return categories.map(serializeCategory);
  }

  async function listPublicDishes(query = {}) {
    const page = query.page || 1;
    const limit = query.limit || 20;

    const [categories, canteens] = await Promise.all([
      categoryRepo.list({ includeArchived: false }),
      canteenRefRepo.listActive(),
    ]);

    const activeCanteenIds = canteens.map((c) => c._id ?? c.id);
    const metaCategories = categories.map((c) => ({
      id: String(c._id ?? c.id),
      slug: c.slug,
      name: c.name,
    }));
    const metaCanteens = canteens.map((c) => ({
      id: String(c._id ?? c.id),
      slug: c.slug,
      name: c.name,
    }));

    const emptyResponse = () => ({
      items: [],
      meta: {
        ...buildPaginationMeta({ page, limit, total: 0 }),
        categories: metaCategories,
        canteens: metaCanteens,
      },
    });

    if (activeCanteenIds.length === 0) {
      return emptyResponse();
    }

    let canteenId = query.canteenId;
    if (!canteenId && query.canteen && query.canteen !== 'all') {
      const canteen = await canteenRefRepo.findByIdOrSlug(query.canteen);
      if (!canteen || !canteen.isActive) {
        return emptyResponse();
      }
      canteenId = canteen._id ?? canteen.id;
    }

    let categoryId;
    if (query.category && query.category !== 'all') {
      const category =
        (await categoryRepo.findBySlug(query.category)) ||
        (await categoryRepo.findById(query.category));
      if (!category || !category.isActive) {
        return emptyResponse();
      }
      categoryId = category._id ?? category.id;
    }

    const qLower = (query.q || '').trim().toLowerCase();
    const matchedCanteenIds = qLower
      ? canteens
          .filter((c) => `${c.name || ''} ${c.campusZone || ''}`.toLowerCase().includes(qLower))
          .map((c) => c._id ?? c.id)
      : [];
    const matchedCategoryIds = qLower
      ? categories
          .filter((c) => (c.name || '').toLowerCase().includes(qLower))
          .map((c) => c._id ?? c.id)
      : [];

    const availability = query.availableOnly ? 'available' : query.availability;
    const minPricePaise =
      query.minPriceInr !== undefined ? Math.round(query.minPriceInr * 100) : undefined;
    const maxPricePaise =
      query.maxPriceInr !== undefined ? Math.round(query.maxPriceInr * 100) : undefined;

    const { items, total } = await dishRepo.listPublicPaginated({
      q: query.q,
      canteenId,
      activeCanteenIds,
      categoryId,
      matchedCanteenIds,
      matchedCategoryIds,
      dietaryType: query.dietaryType,
      availability,
      minPricePaise,
      maxPricePaise,
      minRating: query.minRating,
      sort: query.sort,
      page,
      limit,
    });

    const { canteenMap, categoryMap } = await hydrateRelations(items);

    return {
      items: items.map((dish) => {
        const serialized = serializeDish(dish, {
          canteen: canteenMap.get(String(dish.canteenId)),
          category: categoryMap.get(String(dish.categoryId)),
        });
        // Never expose internal storage references on public endpoints.
        delete serialized.storageRef;
        return serialized;
      }),
      meta: {
        ...buildPaginationMeta({ page, limit, total }),
        categories: metaCategories,
        canteens: metaCanteens,
      },
    };
  }

  async function getDiscoveryHome({ limit = 4, maxBudgetInr = 80 } = {}) {
    const now = clock();
    const [categories, canteens] = await Promise.all([
      categoryRepo.list({ includeArchived: false }),
      canteenRefRepo.listActive(),
    ]);

    const activeCanteenIds = canteens.map((c) => c._id ?? c.id);
    const maxBudgetPaise = Math.round(maxBudgetInr * 100);
    const metaCategories = categories.map((c) => ({
      id: String(c._id ?? c.id),
      slug: c.slug,
      name: c.name,
    }));

    const serializedCanteens = canteens.slice(0, 4).map((c) => {
      const status = evaluateCanteenStatus(c, now);
      return {
        id: String(c._id ?? c.id),
        slug: c.slug,
        name: c.name,
        description: c.description || '',
        campusLocation: c.campusLocation || '',
        campusZone: c.campusZone || '',
        coverImage: c.coverImage?.url ? { url: c.coverImage.url } : null,
        hoursLabel: formatOpeningHoursLabel(c.openingHours),
        isOpen: status.isOpen,
        statusLabel: status.statusLabel,
        dishCount: Number(c.dishCount || 0),
      };
    });

    if (activeCanteenIds.length === 0) {
      return {
        popular: [],
        highlyRated: [],
        budgetFriendly: [],
        recentDishes: [],
        canteens: serializedCanteens,
        categories: metaCategories,
        maxBudgetInr,
        totals: { dishes: 0, canteens: canteens.length },
      };
    }

    const [popularRes, trendingRes, ratedRes, budgetRes, recentRes] = await Promise.all([
      dishRepo.listPublicPaginated({
        activeCanteenIds,
        minRatingCount: 1,
        sort: 'popular',
        page: 1,
        limit,
      }),
      dishRepo.listPublicPaginated({
        activeCanteenIds,
        minRecentReviewCount: 1,
        sort: 'trending',
        page: 1,
        limit,
      }),
      dishRepo.listPublicPaginated({
        activeCanteenIds,
        minRatingCount: 1,
        sort: 'rating',
        page: 1,
        limit,
      }),
      dishRepo.listPublicPaginated({
        activeCanteenIds,
        availability: 'available',
        maxPricePaise: maxBudgetPaise,
        sort: 'price_asc',
        page: 1,
        limit,
      }),
      dishRepo.listPublicPaginated({
        activeCanteenIds,
        sort: 'newest',
        page: 1,
        limit,
      }),
    ]);

    const canteenMap = new Map(canteens.map((c) => [String(c._id ?? c.id), c]));
    const categoryMap = new Map(categories.map((c) => [String(c._id ?? c.id), c]));

    const mapPublic = (items = []) =>
      items.map((dish) => {
        const serialized = serializeDish(dish, {
          canteen: canteenMap.get(String(dish.canteenId)),
          category: categoryMap.get(String(dish.categoryId)),
        });
        delete serialized.storageRef;
        return serialized;
      });

    return {
      popular: mapPublic(popularRes.items),
      trending: mapPublic(trendingRes.items),
      highlyRated: mapPublic(ratedRes.items),
      budgetFriendly: mapPublic(budgetRes.items),
      recentDishes: mapPublic(recentRes.items),
      canteens: serializedCanteens,
      categories: metaCategories,
      maxBudgetInr,
      totals: {
        dishes: recentRes.total,
        canteens: canteens.length,
      },
    };
  }

  async function listTopRatedDishes(query = {}) {
    const limit = query.limit || 12;
    const [categories, canteens] = await Promise.all([
      categoryRepo.list({ includeArchived: false }),
      canteenRefRepo.listActive(),
    ]);
    const activeCanteenIds = canteens.map((c) => c._id ?? c.id);
    if (activeCanteenIds.length === 0) return [];

    let canteenId;
    if (query.canteen && query.canteen !== 'all') {
      const canteen = await canteenRefRepo.findByIdOrSlug(query.canteen);
      if (!canteen || !canteen.isActive) return [];
      canteenId = canteen._id ?? canteen.id;
    }

    let categoryId;
    if (query.category && query.category !== 'all') {
      const category =
        (await categoryRepo.findBySlug(query.category)) ||
        (await categoryRepo.findById(query.category));
      if (!category || !category.isActive) return [];
      categoryId = category._id ?? category.id;
    }

    const { items } = await dishRepo.listPublicPaginated({
      canteenId,
      activeCanteenIds,
      categoryId,
      dietaryType: query.dietaryType,
      minRatingCount: 1,
      sort: 'rating',
      page: 1,
      limit,
    });

    const canteenMap = new Map(canteens.map((c) => [String(c._id ?? c.id), c]));
    const categoryMap = new Map(categories.map((c) => [String(c._id ?? c.id), c]));
    return items.map((dish) => {
      const serialized = serializeDish(dish, {
        canteen: canteenMap.get(String(dish.canteenId)),
        category: categoryMap.get(String(dish.categoryId)),
      });
      delete serialized.storageRef;
      return serialized;
    });
  }

  async function listTrendingDishes(query = {}) {
    const limit = query.limit || 12;
    const [categories, canteens] = await Promise.all([
      categoryRepo.list({ includeArchived: false }),
      canteenRefRepo.listActive(),
    ]);
    const activeCanteenIds = canteens.map((c) => c._id ?? c.id);
    if (activeCanteenIds.length === 0) return [];

    let canteenId;
    if (query.canteen && query.canteen !== 'all') {
      const canteen = await canteenRefRepo.findByIdOrSlug(query.canteen);
      if (!canteen || !canteen.isActive) return [];
      canteenId = canteen._id ?? canteen.id;
    }

    let categoryId;
    if (query.category && query.category !== 'all') {
      const category =
        (await categoryRepo.findBySlug(query.category)) ||
        (await categoryRepo.findById(query.category));
      if (!category || !category.isActive) return [];
      categoryId = category._id ?? category.id;
    }

    const { items } = await dishRepo.listPublicPaginated({
      canteenId,
      activeCanteenIds,
      categoryId,
      dietaryType: query.dietaryType,
      minRecentReviewCount: 1,
      sort: 'trending',
      page: 1,
      limit,
    });

    const canteenMap = new Map(canteens.map((c) => [String(c._id ?? c.id), c]));
    const categoryMap = new Map(categories.map((c) => [String(c._id ?? c.id), c]));
    return items.map((dish) => {
      const serialized = serializeDish(dish, {
        canteen: canteenMap.get(String(dish.canteenId)),
        category: categoryMap.get(String(dish.categoryId)),
      });
      delete serialized.storageRef;
      return serialized;
    });
  }

  async function getPublicDishDetail(dishId) {
    const dish = await dishRepo.findById(dishId);
    if (!dish || !dish.isActive) {
      throw AppError.notFound('Dish was not found.');
    }

    const [canteen, category, comparisonRaw] = await Promise.all([
      canteenRefRepo.findById(dish.canteenId),
      categoryRepo.findById(dish.categoryId),
      dishRepo.findComparisonsByCanonicalKey(dish.canonicalKey, dish._id ?? dish.id),
    ]);

    if (!canteen || !canteen.isActive) {
      throw AppError.notFound('Dish was not found.');
    }

    const compRelations = await hydrateRelations(comparisonRaw);
    const comparisons = comparisonRaw
      .filter((item) => compRelations.canteenMap.get(String(item.canteenId))?.isActive)
      .map((item) => {
        const serialized = serializeDish(item, {
          canteen: compRelations.canteenMap.get(String(item.canteenId)),
          category: compRelations.categoryMap.get(String(item.categoryId)),
        });
        delete serialized.storageRef;
        return serialized;
      });

    const serializedDish = serializeDish(dish, { canteen, category });
    delete serializedDish.storageRef;

    return {
      dish: serializedDish,
      comparisons,
    };
  }

  // ---------------------------------------------------------------------------
  // Admin Categories Management
  // ---------------------------------------------------------------------------

  async function listAllCategories() {
    const categories = await categoryRepo.list({ includeArchived: true });
    return categories.map(serializeCategory);
  }

  async function createCategory(input, actor = null) {
    const slug = input.slug ? input.slug.toLowerCase() : slugify(input.name);
    if (!slug || slug.length < 2) {
      throw AppError.badRequest('Unable to generate a valid category slug.');
    }
    const existing = await categoryRepo.findBySlug(slug);
    if (existing) {
      throw AppError.conflict(`A category with slug "${slug}" already exists.`, [
        { field: 'slug', message: 'Slug is already in use' },
      ]);
    }
    const created = await categoryRepo.create({
      name: input.name,
      slug,
      description: input.description || '',
      displayOrder: input.displayOrder ?? 0,
      isActive: true,
      archivedAt: null,
    });
    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'category.created',
      targetType: 'category',
      targetId: created._id ?? created.id,
      summary: `Category "${created.name}" created.`,
    });
    return serializeCategory(created);
  }

  async function updateCategory(categoryId, patch, actor = null) {
    const existing = await categoryRepo.findById(categoryId);
    if (!existing) {
      throw AppError.notFound('Category was not found.');
    }
    if (patch.slug && patch.slug !== existing.slug) {
      const conflict = await categoryRepo.findBySlug(patch.slug);
      if (conflict && String(conflict._id ?? conflict.id) !== String(categoryId)) {
        throw AppError.conflict(`A category with slug "${patch.slug}" already exists.`, [
          { field: 'slug', message: 'Slug is already in use' },
        ]);
      }
    }
    const updated = await categoryRepo.updateById(categoryId, patch);
    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: patch.isActive === false
        ? 'category.archived'
        : patch.isActive === true
          ? 'category.restored'
          : 'category.updated',
      targetType: 'category',
      targetId: updated._id ?? categoryId,
      summary: `Category "${updated.name}" updated.`,
      metadata: { fields: Object.keys(patch) },
    });
    return serializeCategory(updated);
  }

  // ---------------------------------------------------------------------------
  // Manager / Admin Dish CRUD (Strict canteen ownership enforced on every write)
  // ---------------------------------------------------------------------------

  async function listManagedDishesByCanteen(canteenId, query = {}, user) {
    assertManagerOwnsCanteen(user, canteenId);

    const canteen = await canteenRefRepo.findById(canteenId);
    if (!canteen) {
      throw AppError.notFound('Canteen was not found.');
    }

    let categoryId;
    if (query.category && query.category !== 'all') {
      const category =
        (await categoryRepo.findBySlug(query.category)) ||
        (await categoryRepo.findById(query.category));
      if (!category) {
        return {
          items: [],
          meta: buildPaginationMeta({
            page: query.page || 1,
            limit: query.limit || 20,
            total: 0,
          }),
        };
      }
      categoryId = category._id ?? category.id;
    }

    const isActive =
      query.status === 'active' ? true : query.status === 'archived' ? false : undefined;

    const [allCategories, { items, total }] = await Promise.all([
      categoryRepo.list({ includeArchived: true }),
      dishRepo.listManagedByCanteenPaginated({
        canteenId: canteen._id ?? canteen.id,
        categoryId,
        dietaryType: query.dietaryType,
        availability: query.availability,
        isActive,
        q: query.q,
        page: query.page || 1,
        limit: query.limit || 20,
      }),
    ]);

    const categoryMap = new Map(allCategories.map((c) => [String(c._id ?? c.id), c]));

    return {
      items: items.map((dish) =>
        serializeDish(dish, {
          canteen,
          category: categoryMap.get(String(dish.categoryId)),
        })
      ),
      meta: {
        ...buildPaginationMeta({ page: query.page || 1, limit: query.limit || 20, total }),
        canteen: {
          id: String(canteen._id ?? canteen.id),
          name: canteen.name,
          slug: canteen.slug,
          isActive: Boolean(canteen.isActive),
        },
        categories: allCategories.filter((c) => c.isActive).map(serializeCategory),
      },
    };
  }

  async function createDish(canteenId, input, user) {
    assertManagerOwnsCanteen(user, canteenId);

    const canteen = await canteenRefRepo.findById(canteenId);
    if (!canteen || !canteen.isActive) {
      throw AppError.notFound('Canteen was not found or is archived.');
    }

    const category = await categoryRepo.findById(input.categoryId);
    if (!category || !category.isActive) {
      throw AppError.badRequest('Selected food category does not exist or is archived.', [
        { field: 'categoryId', message: 'Select an active category' },
      ]);
    }

    if (input.storageRef && !isAssetOwnedByCanteen(input.storageRef, canteenId)) {
      throw AppError.forbidden('Image storage reference does not belong to this canteen.');
    }

    const slug = input.slug
      ? input.slug.toLowerCase()
      : await generateUniqueDishSlug(canteenId, input.name);
    if (input.slug) {
      await ensureUniqueDishSlug(canteenId, slug);
    }

    const created = await dishRepo.create({
      canteenId: canteen._id ?? canteen.id,
      categoryId: category._id ?? category.id,
      name: input.name,
      slug,
      canonicalKey: input.canonicalKey || undefined,
      description: input.description || '',
      pricePaise: input.pricePaise,
      portionLabel: input.portionLabel || '',
      dietaryType: input.dietaryType,
      availability: input.availability || 'available',
      imageUrl: input.imageUrl || undefined,
      storageRef: input.storageRef || undefined,
      tags: input.tags || [],
      isActive: true,
      archivedAt: null,
      updatedBy: user.id,
    });

    await canteenRefRepo.syncDishCount(canteen._id ?? canteen.id);

    return serializeDish(created, { canteen, category });
  }

  async function updateDish(dishId, patch, user) {
    const existing = await dishRepo.findById(dishId);
    if (!existing) {
      throw AppError.notFound('Dish was not found.');
    }

    assertManagerOwnsCanteen(user, existing.canteenId);

    if (patch.categoryId) {
      const category = await categoryRepo.findById(patch.categoryId);
      if (!category || !category.isActive) {
        throw AppError.badRequest('Selected food category does not exist or is archived.', [
          { field: 'categoryId', message: 'Select an active category' },
        ]);
      }
    }

    if (patch.slug && patch.slug !== existing.slug) {
      await ensureUniqueDishSlug(existing.canteenId, patch.slug, dishId);
    }

    if (patch.storageRef && !isAssetOwnedByCanteen(patch.storageRef, existing.canteenId)) {
      throw AppError.forbidden('Image storage reference does not belong to this canteen.');
    }

    const sanitized = { ...patch, updatedBy: user.id };
    if ('imageUrl' in patch && !patch.imageUrl) {
      sanitized.imageUrl = undefined;
    }
    if ('storageRef' in patch && !patch.storageRef) {
      sanitized.storageRef = undefined;
    }
    if ('canonicalKey' in patch && !patch.canonicalKey) {
      sanitized.canonicalKey = undefined;
    }

    const previousStorageRef = existing.storageRef;
    const isReplacingOrClearingImage =
      ('storageRef' in patch && sanitized.storageRef !== previousStorageRef) ||
      ('imageUrl' in patch && !sanitized.imageUrl && previousStorageRef);

    const updated = await dishRepo.updateById(dishId, sanitized);

    if (isReplacingOrClearingImage && previousStorageRef) {
      await tryDeleteReplacedAsset(previousStorageRef, existing.canteenId);
    }

    const [canteen, category] = await Promise.all([
      canteenRefRepo.findById(updated.canteenId),
      categoryRepo.findById(updated.categoryId),
    ]);
    return serializeDish(updated, { canteen, category });
  }

  async function quickUpdateDishStatus(dishId, patch, user) {
    const existing = await dishRepo.findById(dishId);
    if (!existing) {
      throw AppError.notFound('Dish was not found.');
    }

    assertManagerOwnsCanteen(user, existing.canteenId);

    const updated = await dishRepo.updateById(dishId, {
      ...(patch.pricePaise !== undefined ? { pricePaise: patch.pricePaise } : {}),
      ...(patch.availability !== undefined ? { availability: patch.availability } : {}),
      updatedBy: user.id,
    });

    const [canteen, category] = await Promise.all([
      canteenRefRepo.findById(updated.canteenId),
      categoryRepo.findById(updated.categoryId),
    ]);
    return serializeDish(updated, { canteen, category });
  }

  async function archiveDish(dishId, user) {
    const existing = await dishRepo.findById(dishId);
    if (!existing) {
      throw AppError.notFound('Dish was not found.');
    }

    assertManagerOwnsCanteen(user, existing.canteenId);

    const updated = existing.isActive
      ? await dishRepo.updateById(dishId, {
          isActive: false,
          archivedAt: clock(),
          updatedBy: user.id,
        })
      : existing;

    await canteenRefRepo.syncDishCount(updated.canteenId);

    const [canteen, category] = await Promise.all([
      canteenRefRepo.findById(updated.canteenId),
      categoryRepo.findById(updated.categoryId),
    ]);
    return serializeDish(updated, { canteen, category });
  }

  async function restoreDish(dishId, user) {
    const existing = await dishRepo.findById(dishId);
    if (!existing) {
      throw AppError.notFound('Dish was not found.');
    }

    assertManagerOwnsCanteen(user, existing.canteenId);

    const updated = !existing.isActive
      ? await dishRepo.updateById(dishId, {
          isActive: true,
          archivedAt: null,
          updatedBy: user.id,
        })
      : existing;

    await canteenRefRepo.syncDishCount(updated.canteenId);

    const [canteen, category] = await Promise.all([
      canteenRefRepo.findById(updated.canteenId),
      categoryRepo.findById(updated.categoryId),
    ]);
    return serializeDish(updated, { canteen, category });
  }

  // ---------------------------------------------------------------------------
  // Authenticated Cloudinary Image Uploads & Deletion
  // ---------------------------------------------------------------------------

  async function uploadDishImage({ canteenId, file, user }) {
    assertManagerOwnsCanteen(user, canteenId);

    const canteen = await canteenRefRepo.findById(canteenId);
    if (!canteen) {
      throw AppError.notFound('Canteen was not found.');
    }

    cloudinaryProvider.assertConfigured();

    if (!file || !Buffer.isBuffer(file.buffer)) {
      throw AppError.badRequest('Please select an image file to upload.', [
        { field: 'image', message: 'Image file is required' },
      ]);
    }

    if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
      throw AppError.badRequest('Image file must be 5 MB or smaller.', [
        { field: 'image', message: 'Maximum file size is 5 MB' },
      ]);
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      throw AppError.badRequest('Only JPEG, PNG, and WebP images are supported.', [
        { field: 'image', message: 'Unsupported image format' },
      ]);
    }

    const detectedFormat = detectImageFormat(file.buffer);
    if (!detectedFormat) {
      throw AppError.badRequest('File content does not match a valid JPEG, PNG, or WebP image.', [
        { field: 'image', message: 'Invalid image file signature' },
      ]);
    }

    const folder = buildCanteenUploadFolder(canteenId);
    return cloudinaryProvider.uploadImage({
      buffer: file.buffer,
      mimeType: file.mimetype,
      folder,
      format: detectedFormat,
    });
  }

  async function deleteDishImage({ canteenId, storageRef, user }) {
    assertManagerOwnsCanteen(user, canteenId);

    if (!isAssetOwnedByCanteen(storageRef, canteenId)) {
      throw AppError.forbidden('You can only delete images belonging to this canteen.');
    }

    cloudinaryProvider.assertConfigured();
    return cloudinaryProvider.deleteImage(storageRef);
  }

  return {
    listPublicCategories,
    listPublicDishes,
    getDiscoveryHome,
    listTopRatedDishes,
    listTrendingDishes,
    getPublicDishDetail,
    listAllCategories,
    createCategory,
    updateCategory,
    listManagedDishesByCanteen,
    createDish,
    updateDish,
    quickUpdateDishStatus,
    archiveDish,
    restoreDish,
    uploadDishImage,
    deleteDishImage,
  };
}
