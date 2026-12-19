import { slugify } from '../models/helpers/validators.js';
import { AppError } from '../utils/AppError.js';
import {
  buildPaginationMeta,
  evaluateCanteenStatus,
  formatOpeningHoursLabel,
  normalizeWeeklySchedule,
} from '../utils/canteenHours.js';
import { paiseToInr } from '../utils/ratingMath.js';

function sanitizeCoverImage(coverImage) {
  if (!coverImage || typeof coverImage !== 'object') {
    return { url: undefined, storageRef: undefined };
  }
  const url =
    typeof coverImage.url === 'string' && coverImage.url.trim() ? coverImage.url.trim() : undefined;
  const storageRef =
    typeof coverImage.storageRef === 'string' && coverImage.storageRef.trim()
      ? coverImage.storageRef.trim()
      : undefined;
  return { url, storageRef };
}

function serializeManagerSummary(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email || null,
    phone: user.phone || null,
    role: user.role,
    accountStatus: user.accountStatus,
    assignedCanteenIds: Array.isArray(user.assignedCanteenIds)
      ? user.assignedCanteenIds.map((id) => String(id))
      : [],
  };
}

/**
 * Formats a canteen for public read endpoints (never exposes internal managerIds).
 */
export function serializePublicCanteen(doc, { dishCount, now = new Date() } = {}) {
  const statusInfo = evaluateCanteenStatus(doc, now);
  const openingHours = Array.isArray(doc.openingHours) ? doc.openingHours : [];
  const effectiveDishCount = typeof dishCount === 'number' ? dishCount : Number(doc.dishCount || 0);

  return {
    id: String(doc._id ?? doc.id),
    slug: doc.slug,
    name: doc.name,
    description: doc.description || '',
    campusLocation: doc.campusLocation,
    campusZone: doc.campusZone || '',
    coverImage: doc.coverImage?.url || null,
    coverImageStorageRef: undefined,
    openingHours,
    weeklySchedule: normalizeWeeklySchedule(openingHours),
    hoursLabel: formatOpeningHoursLabel(openingHours),
    manualStatus: doc.manualStatus || 'auto',
    statusNote: doc.statusNote || '',
    isOpen: statusInfo.isOpen,
    status: statusInfo.status,
    statusLabel: statusInfo.statusLabel,
    dishCount: effectiveDishCount,
    avgRating: Number(doc.avgRating || 0),
    totalReviews: Number(doc.totalReviews || 0),
    isActive: Boolean(doc.isActive),
  };
}

/**
 * Formats a canteen for manager/admin endpoints including assigned manager summaries.
 */
export function serializeManagedCanteen(doc, { dishCount, managers = [], now = new Date() } = {}) {
  const base = serializePublicCanteen(doc, { dishCount, now });
  return {
    ...base,
    coverImageMeta: {
      url: doc.coverImage?.url || '',
      storageRef: doc.coverImage?.storageRef || '',
    },
    managerIds: Array.isArray(doc.managerIds) ? doc.managerIds.map((id) => String(id)) : [],
    managers: managers.map(serializeManagerSummary),
    archivedAt: doc.archivedAt || null,
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}

function serializeDishForCanteen(dish, canteen, categoryById) {
  const category = categoryById.get(String(dish.categoryId));
  return {
    id: String(dish._id ?? dish.id),
    slug: dish.slug,
    canonicalKey: dish.canonicalKey || null,
    name: dish.name,
    description: dish.description || '',
    canteenId: String(canteen._id ?? canteen.id),
    canteenSlug: canteen.slug,
    canteenName: canteen.name,
    categoryId: String(dish.categoryId),
    categorySlug: category?.slug || '',
    categoryName: category?.name || 'Menu',
    pricePaise: dish.pricePaise,
    priceInr: dish.priceInr ?? paiseToInr(dish.pricePaise),
    portionLabel: dish.portionLabel || '',
    dietaryType: dish.dietaryType,
    imageUrl: dish.imageUrl || null,
    availability: dish.availability || 'available',
    tags: Array.isArray(dish.tags) ? dish.tags : [],
    averageRating: Number(dish.averageRating || 0),
    weightedRating: Number(dish.weightedRating || 0),
    ratingCount: Number(dish.ratingCount || 0),
  };
}

export function createCanteenService({
  canteenRepo,
  dishRepo,
  categoryRepo,
  userManagerRepo,
  clock = () => new Date(),
  auditLogger = null,
}) {
  async function assertValidManagerIds(managerIds = []) {
    const unique = [...new Set(managerIds.map((id) => String(id)))];
    if (unique.length === 0) return [];
    const found = await userManagerRepo.findActiveManagersByIds(unique);
    if (found.length !== unique.length) {
      throw AppError.badRequest(
        'One or more selected managers do not exist or do not have an active canteen manager role.'
      );
    }
    return unique;
  }

  async function hydrateManagersMap(canteens) {
    const allIds = new Set();
    for (const canteen of canteens) {
      for (const id of canteen.managerIds || []) {
        allIds.add(String(id));
      }
    }
    if (allIds.size === 0) return new Map();
    const users = await userManagerRepo.findUsersByIds(Array.from(allIds));
    return new Map(users.map((user) => [String(user._id ?? user.id), user]));
  }

  async function ensureUniqueSlug(desiredSlug, excludeId = null) {
    const existing = await canteenRepo.findBySlug(desiredSlug);
    if (existing && String(existing._id ?? existing.id) !== String(excludeId || '')) {
      throw AppError.conflict(`A canteen with slug "${desiredSlug}" already exists.`, [
        { field: 'slug', message: 'Slug is already in use' },
      ]);
    }
  }

  async function generateUniqueSlug(name) {
    const base = slugify(name);
    if (!base || base.length < 2) {
      throw AppError.badRequest('Unable to generate a valid slug from canteen name.', [
        { field: 'name', message: 'Include letters or numbers in the canteen name' },
      ]);
    }
    const existing = await canteenRepo.findBySlug(base);
    if (!existing) return base;
    for (let suffix = 2; suffix <= 50; suffix += 1) {
      const candidate = `${base}-${suffix}`;
      const match = await canteenRepo.findBySlug(candidate);
      if (!match) return candidate;
    }
    throw AppError.conflict('Please supply a unique slug for this canteen.');
  }

  async function buildCanteenCategorySummary(canteenId) {
    const counts = await dishRepo.getCategoryCountsForCanteen(canteenId);
    if (!counts.length) return { categories: [], categoryMap: new Map() };

    const categories = await categoryRepo.listByIds(counts.map((item) => item.categoryId));
    const countMap = new Map(counts.map((item) => [item.categoryId, item.count]));
    const categoryMap = new Map(categories.map((cat) => [String(cat._id ?? cat.id), cat]));

    const summary = categories.map((cat) => {
      const id = String(cat._id ?? cat.id);
      return {
        id,
        slug: cat.slug,
        name: cat.name,
        displayOrder: Number(cat.displayOrder || 0),
        dishCount: countMap.get(id) || 0,
      };
    });

    return { categories: summary, categoryMap };
  }

  // ---------------------------------------------------------------------------
  // Public discovery endpoints
  // ---------------------------------------------------------------------------

  async function listPublicCanteens({ q, campusZone, openNow, page = 1, limit = 20 }) {
    const now = clock();
    const zones = await canteenRepo.listDistinctZones({ isActive: true });

    let items;
    let total;

    if (openNow) {
      // Filter live schedule status in memory before paginating because open/closed depends on wall clock.
      const allActive = await canteenRepo.list({ q, campusZone, isActive: true });
      const matching = allActive.filter((canteen) => evaluateCanteenStatus(canteen, now).isOpen);
      total = matching.length;
      const start = (page - 1) * limit;
      items = matching.slice(start, start + limit);
    } else {
      const result = await canteenRepo.listPaginated({
        q,
        campusZone,
        isActive: true,
        page,
        limit,
      });
      items = result.items;
      total = result.total;
    }

    const dishCounts = await dishRepo.countActiveByCanteenIds(items.map((c) => c._id ?? c.id));

    const serialized = items.map((doc) =>
      serializePublicCanteen(doc, {
        dishCount: dishCounts.get(String(doc._id ?? doc.id)) ?? doc.dishCount ?? 0,
        now,
      })
    );

    return {
      items: serialized,
      meta: {
        ...buildPaginationMeta({ page, limit, total }),
        zones,
      },
    };
  }

  async function getPublicCanteenDetail(idOrSlug) {
    const now = clock();
    const canteen = await canteenRepo.findByIdOrSlug(idOrSlug);
    if (!canteen || !canteen.isActive) {
      throw AppError.notFound('Canteen was not found.');
    }

    const canteenId = String(canteen._id ?? canteen.id);
    const { categories, categoryMap } = await buildCanteenCategorySummary(canteenId);
    const { items: rawDishes, total } = await dishRepo.listActiveByCanteen({
      canteenId: canteen._id ?? canteen.id,
      page: 1,
      limit: 50,
    });

    const dishes = rawDishes.map((dish) => serializeDishForCanteen(dish, canteen, categoryMap));

    return {
      canteen: serializePublicCanteen(canteen, { dishCount: total, now }),
      categories,
      dishes,
      meta: buildPaginationMeta({ page: 1, limit: 50, total }),
    };
  }

  async function listPublicCanteenDishes(idOrSlug, query = {}) {
    const canteen = await canteenRepo.findByIdOrSlug(idOrSlug);
    if (!canteen || !canteen.isActive) {
      throw AppError.notFound('Canteen was not found.');
    }

    let categoryId;
    if (query.category && query.category !== 'all') {
      const cat = await categoryRepo.findBySlug(query.category);
      if (!cat) {
        return {
          items: [],
          meta: buildPaginationMeta({ page: query.page || 1, limit: query.limit || 20, total: 0 }),
        };
      }
      categoryId = cat._id ?? cat.id;
    }

    const { categoryMap } = await buildCanteenCategorySummary(canteen._id ?? canteen.id);
    const { items: rawDishes, total } = await dishRepo.listActiveByCanteen({
      canteenId: canteen._id ?? canteen.id,
      categoryId,
      dietaryType: query.dietaryType,
      availableOnly: query.availableOnly,
      q: query.q,
      sort: query.sort,
      page: query.page || 1,
      limit: query.limit || 20,
    });

    return {
      items: rawDishes.map((dish) => serializeDishForCanteen(dish, canteen, categoryMap)),
      meta: buildPaginationMeta({ page: query.page || 1, limit: query.limit || 20, total }),
    };
  }

  // ---------------------------------------------------------------------------
  // Manager endpoints (assigned canteens only; admin may view all)
  // ---------------------------------------------------------------------------

  async function listManagerCanteens(user, { q, campusZone, page = 1, limit = 20 }) {
    const now = clock();
    const filters = { q, campusZone, isActive: true, page, limit };

    if (user.role !== 'admin') {
      const assigned = Array.isArray(user.assignedCanteenIds) ? user.assignedCanteenIds : [];
      if (assigned.length === 0) {
        return {
          items: [],
          meta: buildPaginationMeta({ page, limit, total: 0 }),
        };
      }
      filters.ids = assigned;
    }

    const { items, total } = await canteenRepo.listPaginated(filters);
    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds(items.map((c) => c._id ?? c.id)),
      hydrateManagersMap(items),
    ]);

    return {
      items: items.map((doc) =>
        serializeManagedCanteen(doc, {
          dishCount: dishCounts.get(String(doc._id ?? doc.id)) ?? doc.dishCount ?? 0,
          managers: (doc.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
          now,
        })
      ),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function updateCanteenByManager(canteenId, patch) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }
    if (!existing.isActive) {
      throw new AppError(422, 'INVALID_STATE', 'Archived canteens cannot be edited by managers.');
    }

    const sanitized = { ...patch };
    if ('coverImage' in patch) {
      sanitized.coverImage = sanitizeCoverImage(patch.coverImage);
    }

    const updated = await canteenRepo.updateById(canteenId, sanitized);
    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds([updated._id ?? updated.id]),
      hydrateManagersMap([updated]),
    ]);

    return serializeManagedCanteen(updated, {
      dishCount: dishCounts.get(String(updated._id ?? updated.id)) ?? updated.dishCount ?? 0,
      managers: (updated.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  // ---------------------------------------------------------------------------
  // Admin endpoints (full lifecycle & manager assignment)
  // ---------------------------------------------------------------------------

  async function listAdminCanteens({ q, campusZone, status = 'all', page = 1, limit = 20 }) {
    const now = clock();
    const isActive = status === 'active' ? true : status === 'archived' ? false : undefined;
    const [zones, { items, total }] = await Promise.all([
      canteenRepo.listDistinctZones({}),
      canteenRepo.listPaginated({ q, campusZone, isActive, page, limit }),
    ]);

    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds(items.map((c) => c._id ?? c.id)),
      hydrateManagersMap(items),
    ]);

    return {
      items: items.map((doc) =>
        serializeManagedCanteen(doc, {
          dishCount: dishCounts.get(String(doc._id ?? doc.id)) ?? doc.dishCount ?? 0,
          managers: (doc.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
          now,
        })
      ),
      meta: {
        ...buildPaginationMeta({ page, limit, total }),
        zones,
      },
    };
  }

  async function createCanteen(input, actor = null) {
    const slug = input.slug ? input.slug.toLowerCase() : await generateUniqueSlug(input.name);
    if (input.slug) {
      await ensureUniqueSlug(slug);
    }

    const managerIds = input.managerIds ? await assertValidManagerIds(input.managerIds) : [];

    const created = await canteenRepo.create({
      name: input.name,
      slug,
      description: input.description || '',
      campusLocation: input.campusLocation,
      campusZone: input.campusZone || '',
      openingHours: input.openingHours || [],
      coverImage: sanitizeCoverImage(input.coverImage),
      manualStatus: input.manualStatus || 'auto',
      statusNote: input.statusNote || '',
      managerIds,
      isActive: true,
      archivedAt: null,
    });

    if (managerIds.length > 0) {
      await userManagerRepo.syncCanteenManagers(created._id ?? created.id, managerIds);
    }

    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'canteen.created',
      targetType: 'canteen',
      targetId: created._id ?? created.id,
      summary: `Canteen "${created.name}" created.`,
      metadata: { name: created.name, slug: created.slug, managerIds },
    });

    const managersMap = await hydrateManagersMap([created]);
    return serializeManagedCanteen(created, {
      dishCount: 0,
      managers: (created.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  async function updateCanteenByAdmin(canteenId, patch, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    const sanitized = { ...patch };
    if (patch.slug && patch.slug !== existing.slug) {
      await ensureUniqueSlug(patch.slug, canteenId);
    }
    if ('coverImage' in patch) {
      sanitized.coverImage = sanitizeCoverImage(patch.coverImage);
    }

    const updated = await canteenRepo.updateById(canteenId, sanitized);
    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds([updated._id ?? updated.id]),
      hydrateManagersMap([updated]),
    ]);

    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'canteen.updated',
      targetType: 'canteen',
      targetId: updated._id ?? updated.id,
      summary: `Canteen "${updated.name}" updated.`,
      metadata: { fields: Object.keys(patch) },
    });

    return serializeManagedCanteen(updated, {
      dishCount: dishCounts.get(String(updated._id ?? updated.id)) ?? updated.dishCount ?? 0,
      managers: (updated.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  async function archiveCanteen(canteenId, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    const updated = existing.isActive
      ? await canteenRepo.updateById(canteenId, { isActive: false, archivedAt: clock() })
      : existing;

    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds([updated._id ?? updated.id]),
      hydrateManagersMap([updated]),
    ]);

    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'canteen.archived',
      targetType: 'canteen',
      targetId: updated._id ?? updated.id,
      summary: `Canteen "${updated.name}" archived.`,
    });

    return serializeManagedCanteen(updated, {
      dishCount: dishCounts.get(String(updated._id ?? updated.id)) ?? updated.dishCount ?? 0,
      managers: (updated.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  async function restoreCanteen(canteenId, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    const updated = !existing.isActive
      ? await canteenRepo.updateById(canteenId, { isActive: true, archivedAt: null })
      : existing;

    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds([updated._id ?? updated.id]),
      hydrateManagersMap([updated]),
    ]);

    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'canteen.restored',
      targetType: 'canteen',
      targetId: updated._id ?? updated.id,
      summary: `Canteen "${updated.name}" restored.`,
    });

    return serializeManagedCanteen(updated, {
      dishCount: dishCounts.get(String(updated._id ?? updated.id)) ?? updated.dishCount ?? 0,
      managers: (updated.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  async function replaceCanteenManagers(canteenId, managerIds, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    const validIds = await assertValidManagerIds(managerIds);
    const previousIds = (existing.managerIds || []).map((id) => String(id));
    const updated = await canteenRepo.updateById(canteenId, { managerIds: validIds });
    await userManagerRepo.syncCanteenManagers(updated._id ?? updated.id, validIds);

    const [dishCounts, managersMap] = await Promise.all([
      dishRepo.countActiveByCanteenIds([updated._id ?? updated.id]),
      hydrateManagersMap([updated]),
    ]);

    await auditLogger?.({
      actorId: actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || '',
      action: 'canteen.managers_updated',
      targetType: 'canteen',
      targetId: updated._id ?? updated.id,
      summary: `Assigned managers updated for "${updated.name}".`,
      metadata: { previousManagerIds: previousIds, managerIds: validIds },
    });

    return serializeManagedCanteen(updated, {
      dishCount: dishCounts.get(String(updated._id ?? updated.id)) ?? updated.dishCount ?? 0,
      managers: (updated.managerIds || []).map((id) => managersMap.get(String(id))).filter(Boolean),
      now: clock(),
    });
  }

  async function addCanteenManager(canteenId, userId, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    await assertValidManagerIds([userId]);
    const currentIds = (existing.managerIds || []).map((id) => String(id));
    const nextIds = currentIds.includes(String(userId))
      ? currentIds
      : [...currentIds, String(userId)];

    return replaceCanteenManagers(canteenId, nextIds, actor);
  }

  async function removeCanteenManager(canteenId, userId, actor = null) {
    const existing = await canteenRepo.findById(canteenId);
    if (!existing) {
      throw AppError.notFound('Canteen was not found.');
    }

    const nextIds = (existing.managerIds || [])
      .map((id) => String(id))
      .filter((id) => id !== String(userId));

    return replaceCanteenManagers(canteenId, nextIds, actor);
  }

  async function listEligibleManagers({ q, page = 1, limit = 20 }) {
    const { items, total } = await userManagerRepo.listActiveManagersPaginated({
      q,
      page,
      limit,
    });
    return {
      items: items.map(serializeManagerSummary),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  return {
    listPublicCanteens,
    getPublicCanteenDetail,
    listPublicCanteenDishes,
    listManagerCanteens,
    updateCanteenByManager,
    listAdminCanteens,
    createCanteen,
    updateCanteenByAdmin,
    archiveCanteen,
    restoreCanteen,
    replaceCanteenManagers,
    addCanteenManager,
    removeCanteenManager,
    listEligibleManagers,
  };
}
