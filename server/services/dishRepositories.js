import mongoose from 'mongoose';
import { Canteen } from '../models/Canteen.js';
import { Category } from '../models/Category.js';
import { Dish } from '../models/Dish.js';
import { escapeRegex } from '../utils/canteenHours.js';

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value) && /^[0-9a-fA-F]{24}$/.test(String(value));
}

const PUBLIC_DISH_SORT_MAP = {
  rating: { weightedRating: -1, ratingCount: -1, averageRating: -1, name: 1 },
  trending: { trendingScore: -1, recentReviewCount: -1, weightedRating: -1, ratingCount: -1 },
  popular: { ratingCount: -1, weightedRating: -1, name: 1 },
  price_asc: { pricePaise: 1, weightedRating: -1 },
  price_desc: { pricePaise: -1, weightedRating: -1 },
  newest: { createdAt: -1 },
};

export function createMongooseDishRepos() {
  const categoryRepo = {
    async list({ includeArchived = false } = {}) {
      const filter = includeArchived ? {} : { isActive: true };
      return Category.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
    },

    async listByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return Category.find({ _id: { $in: objectIds } }).lean();
    },

    async findById(id) {
      if (!isObjectId(id)) return null;
      return Category.findById(id).lean();
    },

    async findBySlug(slug) {
      return Category.findOne({ slug: String(slug).toLowerCase() }).lean();
    },

    async create(data) {
      const doc = new Category(data);
      const saved = await doc.save();
      return saved.toObject();
    },

    async updateById(id, patch) {
      if (!isObjectId(id)) return null;
      const doc = await Category.findById(id);
      if (!doc) return null;
      Object.assign(doc, patch);
      const saved = await doc.save();
      return saved.toObject();
    },
  };

  const canteenRefRepo = {
    async listActive() {
      return Canteen.find({ isActive: true })
        .select(
          '_id name slug description campusZone campusLocation openingHours coverImage manualStatus statusNote dishCount avgRating totalReviews isActive'
        )
        .sort({ name: 1 })
        .lean();
    },

    async listByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return Canteen.find({ _id: { $in: objectIds } })
        .select('_id name slug campusZone campusLocation isActive')
        .lean();
    },

    async findById(id) {
      if (!isObjectId(id)) return null;
      return Canteen.findById(id).select('_id name slug campusZone campusLocation isActive').lean();
    },

    async findByIdOrSlug(idOrSlug) {
      if (isObjectId(idOrSlug)) {
        const byId = await Canteen.findById(idOrSlug)
          .select('_id name slug campusZone campusLocation isActive')
          .lean();
        if (byId) return byId;
      }
      return Canteen.findOne({ slug: String(idOrSlug).toLowerCase() })
        .select('_id name slug campusZone campusLocation isActive')
        .lean();
    },

    async syncDishCount(canteenId) {
      if (!isObjectId(canteenId)) return;
      const activeCount = await Dish.countDocuments({ canteenId, isActive: true });
      await Canteen.updateOne({ _id: canteenId }, { $set: { dishCount: activeCount } });
    },
  };

  const dishRepo = {
    async listPublicPaginated({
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
      minRecentReviewCount,
      sort = 'rating',
      page = 1,
      limit = 20,
    }) {
      const filter = { isActive: true };
      if (canteenId) {
        filter.canteenId = canteenId;
      } else if (Array.isArray(activeCanteenIds)) {
        filter.canteenId = { $in: activeCanteenIds };
      }
      if (categoryId) filter.categoryId = categoryId;
      if (dietaryType) filter.dietaryType = dietaryType;
      if (availability) filter.availability = availability;

      if (minPricePaise !== undefined || maxPricePaise !== undefined) {
        filter.pricePaise = {};
        if (minPricePaise !== undefined) filter.pricePaise.$gte = minPricePaise;
        if (maxPricePaise !== undefined) filter.pricePaise.$lte = maxPricePaise;
      }

      if (minRating !== undefined && minRating > 0) {
        filter.averageRating = { $gte: minRating };
        filter.ratingCount = { $gt: 0 };
      } else if (minRatingCount !== undefined && minRatingCount > 0) {
        filter.ratingCount = { $gte: minRatingCount };
      }

      if (minRecentReviewCount !== undefined && minRecentReviewCount > 0) {
        filter.recentReviewCount = { $gte: minRecentReviewCount };
      }

      if (q) {
        const rx = new RegExp(escapeRegex(q), 'i');
        const orClauses = [{ name: rx }, { description: rx }, { tags: rx }];
        if (matchedCanteenIds.length > 0) {
          orClauses.push({ canteenId: { $in: matchedCanteenIds } });
        }
        if (matchedCategoryIds.length > 0) {
          orClauses.push({ categoryId: { $in: matchedCategoryIds } });
        }
        filter.$or = orClauses;
      }

      const skip = (page - 1) * limit;
      const sortSpec = PUBLIC_DISH_SORT_MAP[sort] || PUBLIC_DISH_SORT_MAP.rating;

      const [items, total] = await Promise.all([
        Dish.find(filter).sort(sortSpec).skip(skip).limit(limit).lean({ virtuals: true }),
        Dish.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listManagedByCanteenPaginated({
      canteenId,
      categoryId,
      dietaryType,
      availability,
      isActive,
      q,
      page = 1,
      limit = 20,
    }) {
      const filter = { canteenId };
      if (typeof isActive === 'boolean') filter.isActive = isActive;
      if (categoryId) filter.categoryId = categoryId;
      if (dietaryType) filter.dietaryType = dietaryType;
      if (availability) filter.availability = availability;
      if (q) {
        const rx = new RegExp(escapeRegex(q), 'i');
        filter.$or = [{ name: rx }, { description: rx }, { tags: rx }];
      }

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Dish.find(filter)
          .sort({ isActive: -1, categoryId: 1, name: 1 })
          .skip(skip)
          .limit(limit)
          .lean({ virtuals: true }),
        Dish.countDocuments(filter),
      ]);
      return { items, total };
    },

    async findById(id) {
      if (!isObjectId(id)) return null;
      return Dish.findById(id).lean({ virtuals: true });
    },

    async findByCanteenAndSlug(canteenId, slug) {
      return Dish.findOne({ canteenId, slug: String(slug).toLowerCase() }).lean({ virtuals: true });
    },

    async findComparisonsByCanonicalKey(canonicalKey, excludeDishId) {
      if (!canonicalKey) return [];
      const filter = {
        canonicalKey,
        isActive: true,
      };
      if (excludeDishId) {
        filter._id = { $ne: excludeDishId };
      }
      return Dish.find(filter).sort({ pricePaise: 1 }).limit(10).lean({ virtuals: true });
    },

    async create(data) {
      const doc = new Dish(data);
      const saved = await doc.save();
      return saved.toObject({ virtuals: true });
    },

    async updateById(id, patch) {
      if (!isObjectId(id)) return null;
      const doc = await Dish.findById(id);
      if (!doc) return null;
      Object.assign(doc, patch);
      const saved = await doc.save();
      return saved.toObject({ virtuals: true });
    },
  };

  return {
    categoryRepo,
    canteenRefRepo,
    dishRepo,
  };
}
