import mongoose from 'mongoose';
import { Canteen } from '../models/Canteen.js';
import { Dish } from '../models/Dish.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value) && /^[0-9a-fA-F]{24}$/.test(String(value));
}

function isTransactionUnsupportedError(err) {
  if (!err) return false;
  const code = Number(err.code);
  if (code === 20 || code === 263) return true;
  const msg = String(err.message || '');
  return (
    /Transaction numbers are only allowed on a replica set/i.test(msg) ||
    /does not support retryable writes|transactions are not supported/i.test(msg)
  );
}

const REVIEW_SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

export function createMongooseReviewRepos({ logger } = {}) {
  /**
   * Executes work inside a MongoDB transaction when supported (Atlas / replica set).
   * Falls back transparently to non-transactional execution on standalone dev instances.
   */
  async function withTransaction(fn) {
    let session = null;
    try {
      session = await mongoose.startSession();
    } catch (err) {
      if (isTransactionUnsupportedError(err)) {
        logger?.warn?.('MongoDB sessions unavailable; running rating mutation without transaction');
        return fn(null);
      }
      throw err;
    }

    try {
      let result;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err) {
      if (isTransactionUnsupportedError(err)) {
        logger?.warn?.(
          'MongoDB deployment does not support transactions; retrying rating mutation without transaction'
        );
        return fn(null);
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  const withSession = (query, session) => (session ? query.session(session) : query);

  const reviewRepo = {
    async findById(id, { session = null } = {}) {
      if (!isObjectId(id)) return null;
      return withSession(Review.findById(id), session).lean();
    },

    async findByUserAndDish(userId, dishId, { session = null } = {}) {
      if (!isObjectId(userId) || !isObjectId(dishId)) return null;
      return withSession(Review.findOne({ userId, dishId }), session).lean();
    },

    async create(data, { session = null } = {}) {
      const doc = new Review(data);
      const saved = await doc.save(session ? { session } : undefined);
      return saved.toObject();
    },

    async updateById(id, patch, { session = null } = {}) {
      if (!isObjectId(id)) return null;
      return withSession(
        Review.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after', runValidators: true }),
        session
      ).lean();
    },

    async deleteById(id, { session = null } = {}) {
      if (!isObjectId(id)) return null;
      return withSession(Review.findByIdAndDelete(id), session).lean();
    },

    async listVisibleByDishPaginated({ dishId, sort = 'newest', page = 1, limit = 10 }) {
      const filter = { dishId, moderationStatus: 'visible' };
      const sortSpec = REVIEW_SORT_MAP[sort] || REVIEW_SORT_MAP.newest;
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Review.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listByUserPaginated({ userId, page = 1, limit = 20 }) {
      const filter = { userId };
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listForModerationPaginated({ status = 'flagged', page = 1, limit = 20 }) {
      const filter = status && status !== 'all' ? { moderationStatus: status } : {};
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Review.find(filter).sort({ updatedAt: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listVisibleRatingsForDish(dishId, { session = null } = {}) {
      const match = { dishId: new mongoose.Types.ObjectId(String(dishId)), moderationStatus: 'visible' };
      return withSession(
        Review.find(match).select('rating createdAt updatedAt moderationStatus'),
        session
      ).lean();
    },

    async getPlatformRatingTotals({ session = null } = {}) {
      const agg = Review.aggregate([
        { $match: { moderationStatus: 'visible' } },
        {
          $group: {
            _id: null,
            ratingSum: { $sum: '$rating' },
            ratingCount: { $sum: 1 },
          },
        },
      ]);
      if (session) agg.session(session);
      const rows = await agg.exec();
      const row = rows[0] || { ratingSum: 0, ratingCount: 0 };
      return {
        ratingSum: Number(row.ratingSum || 0),
        ratingCount: Number(row.ratingCount || 0),
      };
    },
  };

  const dishAggRepo = {
    async findById(id, { session = null } = {}) {
      if (!isObjectId(id)) return null;
      return withSession(Dish.findById(id), session).lean({ virtuals: true });
    },

    async listByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return Dish.find({ _id: { $in: objectIds } })
        .select('_id name slug canteenId pricePaise isActive')
        .lean({ virtuals: true });
    },

    async listAllForReconcile({ dishId = null } = {}) {
      const filter = dishId ? { _id: dishId } : {};
      return Dish.find(filter)
        .select(
          '_id canteenId name ratingSum ratingCount averageRating weightedRating ratingBreakdown trendingScore recentReviewCount isActive'
        )
        .lean();
    },

    async updateRatingAggregates(dishId, stats, { session = null } = {}) {
      return withSession(
        Dish.findByIdAndUpdate(
          dishId,
          {
            $set: {
              ratingSum: stats.ratingSum,
              ratingCount: stats.ratingCount,
              averageRating: stats.averageRating,
              weightedRating: stats.weightedRating,
              ratingBreakdown: stats.ratingBreakdown,
              trendingScore: stats.trendingScore,
              recentReviewCount: stats.recentReviewCount,
            },
          },
          { returnDocument: 'after', runValidators: true }
        ),
        session
      ).lean({ virtuals: true });
    },
  };

  const canteenAggRepo = {
    async findById(id, { session = null } = {}) {
      if (!isObjectId(id)) return null;
      return withSession(Canteen.findById(id), session)
        .select('_id name slug isActive avgRating totalReviews')
        .lean();
    },

    async listByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      return Canteen.find({ _id: { $in: objectIds } })
        .select('_id name slug isActive avgRating totalReviews')
        .lean();
    },

    async syncRatingStats(canteenId, { session = null } = {}) {
      const agg = Dish.aggregate([
        {
          $match: {
            canteenId: new mongoose.Types.ObjectId(String(canteenId)),
            isActive: true,
          },
        },
        {
          $group: {
            _id: null,
            totalSum: { $sum: '$ratingSum' },
            totalReviews: { $sum: '$ratingCount' },
          },
        },
      ]);
      if (session) agg.session(session);
      const rows = await agg.exec();
      const totalSum = Number(rows[0]?.totalSum || 0);
      const totalReviews = Number(rows[0]?.totalReviews || 0);
      const avgRating = totalReviews > 0 ? Math.round((totalSum / totalReviews) * 100) / 100 : 0;

      await withSession(
        Canteen.updateOne({ _id: canteenId }, { $set: { avgRating, totalReviews } }),
        session
      );
      return { avgRating, totalReviews };
    },
  };

  const userSummaryRepo = {
    async listPublicByIds(ids = []) {
      const objectIds = ids.filter((id) => isObjectId(id));
      if (!objectIds.length) return [];
      // Strictly expose only public display name — never email, phone, or hashes.
      return User.find({ _id: { $in: objectIds } }).select('_id name').lean();
    },
  };

  return {
    withTransaction,
    reviewRepo,
    dishAggRepo,
    canteenAggRepo,
    userSummaryRepo,
  };
}
