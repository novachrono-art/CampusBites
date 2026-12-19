import mongoose from 'mongoose';
import { Canteen } from '../models/Canteen.js';
import { Category } from '../models/Category.js';
import { Dish } from '../models/Dish.js';
import { User } from '../models/User.js';
import { escapeRegex } from '../utils/canteenHours.js';

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value) && /^[0-9a-fA-F]{24}$/.test(String(value));
}

function buildCanteenFilter({ q, campusZone, isActive, ids } = {}) {
  const filter = {};
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  }
  if (Array.isArray(ids)) {
    filter._id = { $in: ids };
  }
  if (campusZone && campusZone !== 'all') {
    filter.campusZone = campusZone;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { campusLocation: rx }, { campusZone: rx }, { description: rx }];
  }
  return filter;
}

const DISH_SORT_MAP = {
  featured: { weightedRating: -1, ratingCount: -1, name: 1 },
  rating: { averageRating: -1, ratingCount: -1, name: 1 },
  price_asc: { pricePaise: 1, name: 1 },
  price_desc: { pricePaise: -1, name: 1 },
  name: { name: 1 },
};

export function createMongooseCanteenRepos() {
  const canteenRepo = {
    async list(filters = {}) {
      const filter = buildCanteenFilter(filters);
      const sort = filters.sort || { name: 1 };
      const docs = await Canteen.find(filter).sort(sort).lean();
      return docs;
    },

    async listPaginated({ page = 1, limit = 20, ...filters } = {}) {
      const filter = buildCanteenFilter(filters);
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Canteen.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
        Canteen.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listDistinctZones({ isActive } = {}) {
      const filter = typeof isActive === 'boolean' ? { isActive } : {};
      const zones = await Canteen.distinct('campusZone', filter);
      return zones.filter(Boolean).sort((a, b) => a.localeCompare(b));
    },

    async findById(id) {
      if (!isObjectId(id)) return null;
      return Canteen.findById(id).lean();
    },

    async findBySlug(slug) {
      return Canteen.findOne({ slug: String(slug).toLowerCase() }).lean();
    },

    async findByIdOrSlug(idOrSlug) {
      if (isObjectId(idOrSlug)) {
        const byId = await Canteen.findById(idOrSlug).lean();
        if (byId) return byId;
      }
      return Canteen.findOne({ slug: String(idOrSlug).toLowerCase() }).lean();
    },

    async create(data) {
      const doc = new Canteen(data);
      const saved = await doc.save();
      return saved.toObject();
    },

    async updateById(id, patch) {
      if (!isObjectId(id)) return null;
      const doc = await Canteen.findById(id);
      if (!doc) return null;

      Object.assign(doc, patch);
      const saved = await doc.save();
      return saved.toObject();
    },
  };

  const dishRepo = {
    async countActiveByCanteenIds(canteenIds = []) {
      if (!canteenIds.length) return new Map();
      const objectIds = canteenIds
        .filter((id) => isObjectId(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      if (!objectIds.length) return new Map();

      const rows = await Dish.aggregate([
        { $match: { canteenId: { $in: objectIds }, isActive: true } },
        { $group: { _id: '$canteenId', count: { $sum: 1 } } },
      ]);
      const map = new Map();
      for (const row of rows) {
        map.set(String(row._id), row.count);
      }
      return map;
    },

    async listActiveByCanteen({
      canteenId,
      categoryId,
      dietaryType,
      availableOnly,
      q,
      sort = 'featured',
      page = 1,
      limit = 20,
    }) {
      const filter = { canteenId, isActive: true };
      if (categoryId) filter.categoryId = categoryId;
      if (dietaryType) filter.dietaryType = dietaryType;
      if (availableOnly) filter.availability = 'available';
      if (q) {
        const rx = new RegExp(escapeRegex(q), 'i');
        filter.$or = [{ name: rx }, { description: rx }, { tags: rx }];
      }

      const skip = (page - 1) * limit;
      const sortSpec = DISH_SORT_MAP[sort] || DISH_SORT_MAP.featured;

      const [items, total] = await Promise.all([
        Dish.find(filter).sort(sortSpec).skip(skip).limit(limit).lean({ virtuals: true }),
        Dish.countDocuments(filter),
      ]);
      return { items, total };
    },

    async getCategoryCountsForCanteen(canteenId) {
      const objectId = isObjectId(canteenId) ? new mongoose.Types.ObjectId(canteenId) : canteenId;
      const rows = await Dish.aggregate([
        { $match: { canteenId: objectId, isActive: true } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      ]);
      return rows.map((row) => ({ categoryId: String(row._id), count: row.count }));
    },
  };

  const categoryRepo = {
    async listByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return Category.find({ _id: { $in: objectIds }, isActive: true })
        .sort({ displayOrder: 1, name: 1 })
        .lean();
    },

    async findBySlug(slug) {
      return Category.findOne({ slug: String(slug).toLowerCase(), isActive: true }).lean();
    },
  };

  const userManagerRepo = {
    async findUsersByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return User.find({ _id: { $in: objectIds } })
        .select('_id name email phone role accountStatus assignedCanteenIds')
        .lean();
    },

    async findActiveManagersByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return User.find({
        _id: { $in: objectIds },
        role: 'canteen_manager',
        accountStatus: 'active',
      })
        .select('_id name email phone role accountStatus assignedCanteenIds')
        .lean();
    },

    async listActiveManagersPaginated({ q, page = 1, limit = 20 } = {}) {
      const filter = { role: 'canteen_manager', accountStatus: 'active' };
      if (q) {
        const rx = new RegExp(escapeRegex(q), 'i');
        filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
      }
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        User.find(filter)
          .select('_id name email phone role accountStatus assignedCanteenIds')
          .sort({ name: 1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments(filter),
      ]);
      return { items, total };
    },

    async syncCanteenManagers(canteenId, nextManagerIds = []) {
      const targetId = new mongoose.Types.ObjectId(canteenId);
      const nextObjectIds = nextManagerIds.map((id) => new mongoose.Types.ObjectId(id));

      await Promise.all([
        User.updateMany(
          {
            assignedCanteenIds: targetId,
            _id: { $nin: nextObjectIds },
          },
          { $pull: { assignedCanteenIds: targetId } }
        ),
        nextObjectIds.length > 0
          ? User.updateMany(
              { _id: { $in: nextObjectIds } },
              { $addToSet: { assignedCanteenIds: targetId } }
            )
          : Promise.resolve(),
      ]);
    },
  };

  return {
    canteenRepo,
    dishRepo,
    categoryRepo,
    userManagerRepo,
  };
}
