import mongoose from 'mongoose';
import { Canteen } from '../models/Canteen.js';
import { Dish } from '../models/Dish.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value) && /^[0-9a-fA-F]{24}$/.test(String(value));
}

export function createMongooseManagerDashboardRepos() {
  const canteenRepo = {
    async findById(canteenId) {
      if (!isObjectId(canteenId)) return null;
      return Canteen.findById(canteenId).lean();
    },
  };

  const analyticsRepo = {
    async getDishSummary(canteenId) {
      const objectId = new mongoose.Types.ObjectId(String(canteenId));
      const rows = await Dish.aggregate([
        { $match: { canteenId: objectId } },
        {
          $group: {
            _id: null,
            totalDishes: { $sum: { $cond: ['$isActive', 1, 0] } },
            archivedDishes: { $sum: { $cond: ['$isActive', 0, 1] } },
            availableDishes: {
              $sum: {
                $cond: [
                  { $and: ['$isActive', { $eq: ['$availability', 'available'] }] },
                  1,
                  0,
                ],
              },
            },
            soldOutDishes: {
              $sum: {
                $cond: [
                  { $and: ['$isActive', { $eq: ['$availability', 'sold_out'] }] },
                  1,
                  0,
                ],
              },
            },
            seasonalDishes: {
              $sum: {
                $cond: [
                  { $and: ['$isActive', { $eq: ['$availability', 'seasonal'] }] },
                  1,
                  0,
                ],
              },
            },
            ratedDishes: {
              $sum: {
                $cond: [{ $and: ['$isActive', { $gt: ['$ratingCount', 0] }] }, 1, 0],
              },
            },
            unratedDishes: {
              $sum: {
                $cond: [{ $and: ['$isActive', { $eq: ['$ratingCount', 0] }] }, 1, 0],
              },
            },
          },
        },
      ]).exec();

      const r = rows[0] || {};
      const soldOut = Number(r.soldOutDishes || 0);
      const seasonal = Number(r.seasonalDishes || 0);
      return {
        totalDishes: Number(r.totalDishes || 0),
        archivedDishes: Number(r.archivedDishes || 0),
        availableDishes: Number(r.availableDishes || 0),
        soldOutDishes: soldOut,
        seasonalDishes: seasonal,
        unavailableDishes: soldOut + seasonal,
        ratedDishes: Number(r.ratedDishes || 0),
        unratedDishes: Number(r.unratedDishes || 0),
      };
    },

    async getReviewSummary(canteenId) {
      const objectId = new mongoose.Types.ObjectId(String(canteenId));
      const rows = await Review.aggregate([
        { $match: { canteenId: objectId, moderationStatus: 'visible' } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            ratingSum: { $sum: '$rating' },
            oneStar: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
            twoStar: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
            threeStar: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
            fourStar: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
            fiveStar: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
          },
        },
      ]).exec();

      const r = rows[0] || {};
      const totalReviews = Number(r.totalReviews || 0);
      const ratingSum = Number(r.ratingSum || 0);
      return {
        totalReviews,
        ratingSum,
        averageRating: totalReviews > 0 ? Math.round((ratingSum / totalReviews) * 100) / 100 : null,
        ratingBreakdown: {
          1: Number(r.oneStar || 0),
          2: Number(r.twoStar || 0),
          3: Number(r.threeStar || 0),
          4: Number(r.fourStar || 0),
          5: Number(r.fiveStar || 0),
        },
      };
    },

    async getDishRankings(canteenId, { limit = 5, minReviews = 3 } = {}) {
      const objectId = new mongoose.Types.ObjectId(String(canteenId));
      const projection = {
        _id: 1,
        name: 1,
        slug: 1,
        pricePaise: 1,
        availability: 1,
        dietaryType: 1,
        ratingCount: 1,
        ratingSum: 1,
        averageRating: 1,
        weightedRating: 1,
        imageUrl: 1,
        hasSufficientRatings: { $gte: ['$ratingCount', minReviews] },
      };

      const [result] = await Dish.aggregate([
        { $match: { canteenId: objectId, isActive: true, ratingCount: { $gt: 0 } } },
        {
          $facet: {
            topRated: [
              { $project: projection },
              {
                $sort: {
                  hasSufficientRatings: -1,
                  weightedRating: -1,
                  ratingCount: -1,
                  name: 1,
                },
              },
              { $limit: limit },
            ],
            lowestRated: [
              { $project: projection },
              {
                $sort: {
                  hasSufficientRatings: -1,
                  averageRating: 1,
                  ratingCount: -1,
                  name: 1,
                },
              },
              { $limit: limit },
            ],
            mostReviewed: [
              { $project: projection },
              { $sort: { ratingCount: -1, weightedRating: -1, name: 1 } },
              { $limit: limit },
            ],
            insufficientStats: [
              { $match: { ratingCount: { $lt: minReviews } } },
              { $count: 'count' },
            ],
          },
        },
      ]).exec();

      return {
        topRated: result?.topRated || [],
        lowestRated: result?.lowestRated || [],
        mostReviewed: result?.mostReviewed || [],
        insufficientRatingDishes: Number(result?.insufficientStats?.[0]?.count || 0),
      };
    },

    async listRecentReviewsPaginated(canteenId, { dishId, page = 1, limit = 10 } = {}) {
      const filter = {
        canteenId: new mongoose.Types.ObjectId(String(canteenId)),
        moderationStatus: 'visible',
      };
      if (dishId && isObjectId(dishId)) {
        filter.dishId = new mongoose.Types.ObjectId(String(dishId));
      }

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        Review.countDocuments(filter),
      ]);

      const dishIds = [...new Set(items.map((item) => String(item.dishId)))];
      const userIds = [...new Set(items.map((item) => String(item.userId)))];

      const [dishes, users] = await Promise.all([
        dishIds.length
          ? Dish.find({ _id: { $in: dishIds } }).select('_id name slug isActive').lean()
          : [],
        userIds.length
          ? User.find({ _id: { $in: userIds } }).select('_id name').lean()
          : [],
      ]);

      return {
        items,
        total,
        dishMap: new Map(dishes.map((d) => [String(d._id), d])),
        userMap: new Map(users.map((u) => [String(u._id), u])),
      };
    },
  };

  return {
    canteenRepo,
    analyticsRepo,
  };
}
