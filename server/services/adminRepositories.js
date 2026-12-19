import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { Canteen } from '../models/Canteen.js';
import { Category } from '../models/Category.js';
import { Dish } from '../models/Dish.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { escapeRegex } from '../utils/canteenHours.js';

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value) && /^[0-9a-fA-F]{24}$/.test(String(value));
}

function buildUserFilter({ q, role = 'all', status = 'all' } = {}) {
  const filter = {};
  if (role && role !== 'all') filter.role = role;
  if (status && status !== 'all') filter.accountStatus = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  return filter;
}

export function createMongooseAdminRepos() {
  const adminUserRepo = {
    async listPaginated({ q, role, status, page = 1, limit = 20 } = {}) {
      const filter = buildUserFilter({ q, role, status });
      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        User.find(filter)
          .select(
            '_id name email phone role accountStatus isEmailVerified isPhoneVerified assignedCanteenIds lastLoginAt createdAt updatedAt'
          )
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments(filter),
      ]);
      return { items, total };
    },

    async findById(id) {
      if (!isObjectId(id)) return null;
      return User.findById(id)
        .select(
          '_id name email phone role accountStatus isEmailVerified isPhoneVerified assignedCanteenIds lastLoginAt createdAt updatedAt'
        )
        .lean();
    },

    async findByEmail(email) {
      return User.findOne({ email: String(email).toLowerCase() }).lean();
    },

    async updateById(id, patch) {
      if (!isObjectId(id)) return null;
      return User.findByIdAndUpdate(
        id,
        { $set: patch },
        { returnDocument: 'after', runValidators: true }
      )
        .select(
          '_id name email phone role accountStatus isEmailVerified isPhoneVerified assignedCanteenIds lastLoginAt createdAt updatedAt'
        )
        .lean();
    },

    async countActiveAdminsExcluding(excludeUserId) {
      const filter = { role: 'admin', accountStatus: 'active' };
      if (excludeUserId) filter._id = { $ne: excludeUserId };
      return User.countDocuments(filter);
    },

    async pullFromCanteenManagerIds(userId) {
      if (!isObjectId(userId)) return;
      await Canteen.updateMany({ managerIds: userId }, { $pull: { managerIds: userId } });
    },

    async revokeSessionsForUser(userId, reason = 'admin_action') {
      if (!isObjectId(userId)) return;
      await RefreshSession.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } }
      );
    },

    async create(data) {
      const doc = new User(data);
      const saved = await doc.save();
      return saved.toObject();
    },
  };

  const auditRepo = {
    async create(data) {
      const doc = new AuditLog(data);
      const saved = await doc.save();
      return saved.toObject();
    },

    async listPaginated({
      action,
      targetType = 'all',
      actorId,
      page = 1,
      limit = 20,
    } = {}) {
      const filter = {};
      if (action) filter.action = action;
      if (targetType && targetType !== 'all') filter.targetType = targetType;
      if (actorId && isObjectId(actorId)) filter.actorId = actorId;

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        AuditLog.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listDistinctActions() {
      const actions = await AuditLog.distinct('action');
      return actions.filter(Boolean).sort((a, b) => a.localeCompare(b));
    },
  };

  const analyticsRepo = {
    async getOverviewCounts() {
      const [
        totalUsers,
        activeUsers,
        suspendedUsers,
        studentCount,
        managerCount,
        adminCount,
        totalCanteens,
        activeCanteens,
        totalCategories,
        activeCategories,
        totalDishes,
        activeDishes,
        availableDishes,
        visibleReviews,
        flaggedReviews,
        hiddenOrRemovedReviews,
        recentReviews,
        auditEvents,
      ] = await Promise.all([
        User.countDocuments({}),
        User.countDocuments({ accountStatus: 'active' }),
        User.countDocuments({ accountStatus: 'suspended' }),
        User.countDocuments({ role: 'student' }),
        User.countDocuments({ role: 'canteen_manager' }),
        User.countDocuments({ role: 'admin', accountStatus: 'active' }),
        Canteen.countDocuments({}),
        Canteen.countDocuments({ isActive: true }),
        Category.countDocuments({}),
        Category.countDocuments({ isActive: true }),
        Dish.countDocuments({}),
        Dish.countDocuments({ isActive: true }),
        Dish.countDocuments({ isActive: true, availability: 'available' }),
        Review.countDocuments({ moderationStatus: 'visible' }),
        Review.countDocuments({ moderationStatus: 'flagged' }),
        Review.countDocuments({ moderationStatus: { $in: ['hidden', 'removed'] } }),
        Review.countDocuments({
          createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        }),
        AuditLog.countDocuments({}),
      ]);

      return {
        users: {
          total: totalUsers,
          active: activeUsers,
          suspended: suspendedUsers,
          students: studentCount,
          managers: managerCount,
          admins: adminCount,
        },
        canteens: { total: totalCanteens, active: activeCanteens },
        categories: { total: totalCategories, active: activeCategories },
        dishes: { total: totalDishes, active: activeDishes, available: availableDishes },
        reviews: {
          visible: visibleReviews,
          flagged: flaggedReviews,
          moderatedAway: hiddenOrRemovedReviews,
          last7Days: recentReviews,
        },
        auditEvents,
      };
    },

    async getAnalytics({ limit = 5 } = {}) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const [
        usersByRoleRows,
        usersByStatusRows,
        newUsersLast30Days,
        reviewsByStatusRows,
        reviewRatingRows,
        topCanteenRows,
        topDishRows,
        canteenRows,
        dishCountRows,
      ] = await Promise.all([
        User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]).exec(),
        User.aggregate([{ $group: { _id: '$accountStatus', count: { $sum: 1 } } }]).exec(),
        User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
        Review.aggregate([{ $group: { _id: '$moderationStatus', count: { $sum: 1 } } }]).exec(),
        Review.aggregate([
          { $match: { moderationStatus: 'visible' } },
          {
            $group: {
              _id: '$rating',
              count: { $sum: 1 },
            },
          },
        ]).exec(),
        Canteen.find({})
          .select('_id name slug campusZone isActive dishCount avgRating totalReviews')
          .sort({ totalReviews: -1, avgRating: -1, name: 1 })
          .limit(limit)
          .lean(),
        Dish.find({ isActive: true, ratingCount: { $gt: 0 } })
          .select('_id name slug canteenId pricePaise averageRating weightedRating ratingCount')
          .sort({ weightedRating: -1, ratingCount: -1, name: 1 })
          .limit(limit)
          .lean(),
        Canteen.find({}).select('_id name slug totalReviews').lean(),
        Dish.aggregate([
          { $match: { isActive: true } },
          { $group: { _id: '$canteenId', count: { $sum: 1 } } },
        ]).exec(),
      ]);

      const canteenMap = new Map(canteenRows.map((c) => [String(c._id), c]));
      const dishCountMap = new Map(dishCountRows.map((r) => [String(r._id), r.count]));

      const toCountMap = (rows) => Object.fromEntries(rows.map((r) => [r._id || 'unknown', r.count]));

      const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let ratingSum = 0;
      let ratingCount = 0;
      for (const row of reviewRatingRows) {
        const rating = Number(row._id);
        const count = Number(row.count || 0);
        if (rating >= 1 && rating <= 5) {
          ratingBreakdown[rating] = count;
          ratingSum += rating * count;
          ratingCount += count;
        }
      }

      return {
        users: {
          total: usersByRoleRows.reduce((sum, r) => sum + r.count, 0),
          byRole: {
            student: 0,
            canteen_manager: 0,
            admin: 0,
            ...toCountMap(usersByRoleRows),
          },
          byStatus: { active: 0, suspended: 0, deleted: 0, ...toCountMap(usersByStatusRows) },
          newLast30Days: newUsersLast30Days,
        },
        reviews: {
          byStatus: {
            visible: 0,
            flagged: 0,
            hidden: 0,
            removed: 0,
            ...toCountMap(reviewsByStatusRows),
          },
          visibleCount: ratingCount,
          averageRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 100) / 100 : null,
          ratingBreakdown,
        },
        topCanteens: topCanteenRows.map((c) => ({
          id: String(c._id),
          name: c.name,
          slug: c.slug,
          campusZone: c.campusZone || '',
          isActive: Boolean(c.isActive),
          dishCount: dishCountMap.get(String(c._id)) ?? Number(c.dishCount || 0),
          avgRating: Number(c.avgRating || 0),
          totalReviews: Number(c.totalReviews || 0),
        })),
        topDishes: topDishRows.map((d) => ({
          id: String(d._id),
          name: d.name,
          slug: d.slug,
          canteenId: String(d.canteenId),
          canteenName: canteenMap.get(String(d.canteenId))?.name || '',
          priceInr: Number(d.pricePaise || 0) / 100,
          averageRating: Number(d.averageRating || 0),
          weightedRating: Number(d.weightedRating || 0),
          ratingCount: Number(d.ratingCount || 0),
        })),
      };
    },
  };

  return {
    adminUserRepo,
    auditRepo,
    analyticsRepo,
  };
}
