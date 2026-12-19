import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/canteenHours.js';
import {
  BAYESIAN_PRIOR_MEAN,
  BAYESIAN_PRIOR_WEIGHT,
  DEFAULT_TRENDING_HALF_LIFE_DAYS,
  DEFAULT_TRENDING_WINDOW_DAYS,
  buildEmptyRatingBreakdown,
  computeRatingStats,
  computeTrendingScore,
} from '../utils/ratingMath.js';

function assertVerifiedStudentCanReview(user) {
  if (!user) {
    throw AppError.unauthorized('Sign in with a verified student account to rate dishes.');
  }
  if (user.role !== 'student') {
    throw AppError.forbidden(
      'Only verified student accounts can submit or modify dish ratings.'
    );
  }
  if (!user.isEmailVerified) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email address before submitting a dish rating or review.'
    );
  }
}

function assertAdmin(user) {
  if (!user) throw AppError.unauthorized('Authentication required.');
  if (user.role !== 'admin') {
    throw AppError.forbidden('Only administrators can moderate reviews or reconcile ratings.');
  }
}

function serializeReview(review, { author, dish, canteen } = {}) {
  return {
    id: String(review._id ?? review.id),
    dishId: String(review.dishId),
    dishName: dish?.name || undefined,
    dishSlug: dish?.slug || undefined,
    canteenId: String(review.canteenId),
    canteenName: canteen?.name || undefined,
    canteenSlug: canteen?.slug || undefined,
    userId: String(review.userId),
    authorName: author?.name || 'CampusBites Student',
    rating: Number(review.rating),
    comment: review.comment || '',
    moderationStatus: review.moderationStatus || 'visible',
    moderationReason: review.moderationReason || null,
    moderatedAt: review.moderatedAt || null,
    isEdited: Boolean(review.isEdited),
    editedAt: review.editedAt || null,
    createdAt: review.createdAt || null,
    updatedAt: review.updatedAt || null,
  };
}

function sanitizePublicReview(serialized) {
  // Never expose moderation internals or raw user IDs beyond owner checks on public feeds.
  const copy = { ...serialized };
  delete copy.moderationReason;
  delete copy.moderatedAt;
  return copy;
}

function computeAggregatesFromVisibleReviews(
  visibleReviews,
  { priorWeight, priorMean, now, windowDays, halfLifeDays }
) {
  const breakdown = buildEmptyRatingBreakdown();
  let ratingSum = 0;
  let ratingCount = 0;

  for (const row of visibleReviews) {
    if (row.moderationStatus && row.moderationStatus !== 'visible') continue;
    const rating = Number(row.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) continue;
    ratingSum += rating;
    ratingCount += 1;
    breakdown[rating] += 1;
  }

  const stats = computeRatingStats(ratingSum, ratingCount, { priorWeight, priorMean });
  const trending = computeTrendingScore(visibleReviews, { now, windowDays, halfLifeDays });

  return {
    ratingSum: stats.ratingSum,
    ratingCount: stats.ratingCount,
    averageRating: stats.averageRating,
    weightedRating: stats.weightedRating,
    ratingBreakdown: breakdown,
    trendingScore: trending.trendingScore,
    recentReviewCount: trending.recentReviewCount,
  };
}

function hasAggregateDrift(dish, expected) {
  const b = dish.ratingBreakdown || {};
  const eb = expected.ratingBreakdown;
  return (
    Number(dish.ratingSum || 0) !== expected.ratingSum ||
    Number(dish.ratingCount || 0) !== expected.ratingCount ||
    Math.abs(Number(dish.averageRating || 0) - expected.averageRating) > 0.001 ||
    Math.abs(Number(dish.weightedRating || 0) - expected.weightedRating) > 0.001 ||
    Math.abs(Number(dish.trendingScore || 0) - expected.trendingScore) > 0.001 ||
    Number(dish.recentReviewCount || 0) !== expected.recentReviewCount ||
    Number(b[1] || 0) !== eb[1] ||
    Number(b[2] || 0) !== eb[2] ||
    Number(b[3] || 0) !== eb[3] ||
    Number(b[4] || 0) !== eb[4] ||
    Number(b[5] || 0) !== eb[5]
  );
}

function isDuplicateKeyError(err) {
  return Number(err?.code) === 11000 || /duplicate key/i.test(String(err?.message || ''));
}

export function createReviewService({
  withTransaction,
  reviewRepo,
  dishAggRepo,
  canteenAggRepo,
  userSummaryRepo,
  priorWeight = BAYESIAN_PRIOR_WEIGHT,
  windowDays = DEFAULT_TRENDING_WINDOW_DAYS,
  halfLifeDays = DEFAULT_TRENDING_HALF_LIFE_DAYS,
  clock = () => new Date(),
  logger,
  auditLogger = null,
}) {
  async function getPlatformMean({ session = null } = {}) {
    const totals = await reviewRepo.getPlatformRatingTotals({ session });
    if (totals.ratingCount > 0) {
      return totals.ratingSum / totals.ratingCount;
    }
    return BAYESIAN_PRIOR_MEAN;
  }

  async function recomputeDishAndCanteen(dishId, canteenId, { session = null } = {}) {
    const [visibleReviews, platformMean] = await Promise.all([
      reviewRepo.listVisibleRatingsForDish(dishId, { session }),
      getPlatformMean({ session }),
    ]);

    const aggregates = computeAggregatesFromVisibleReviews(visibleReviews, {
      priorWeight,
      priorMean: platformMean,
      now: clock(),
      windowDays,
      halfLifeDays,
    });

    const updatedDish = await dishAggRepo.updateRatingAggregates(dishId, aggregates, { session });
    const canteenStats = await canteenAggRepo.syncRatingStats(canteenId, { session });

    return {
      aggregates: {
        ...aggregates,
        platformAverageRating: Math.round(platformMean * 100) / 100,
        priorWeight,
      },
      dish: updatedDish,
      canteenStats,
    };
  }

  async function listDishReviews(dishId, query = {}) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const sort = query.sort || 'newest';

    const dish = await dishAggRepo.findById(dishId);
    if (!dish || !dish.isActive) {
      throw AppError.notFound('Dish was not found.');
    }

    const canteen = await canteenAggRepo.findById(dish.canteenId);
    if (!canteen || !canteen.isActive) {
      throw AppError.notFound('Dish was not found.');
    }

    const [{ items, total }, platformMean] = await Promise.all([
      reviewRepo.listVisibleByDishPaginated({ dishId, sort, page, limit }),
      getPlatformMean(),
    ]);

    const authorIds = [...new Set(items.map((r) => String(r.userId)))];
    const authors = await userSummaryRepo.listPublicByIds(authorIds);
    const authorMap = new Map(authors.map((u) => [String(u._id ?? u.id), u]));

    const breakdown = dish.ratingBreakdown || buildEmptyRatingBreakdown();

    return {
      items: items.map((review) =>
        sanitizePublicReview(
          serializeReview(review, {
            author: authorMap.get(String(review.userId)),
          })
        )
      ),
      summary: {
        dishId: String(dish._id ?? dish.id),
        ratingSum: Number(dish.ratingSum || 0),
        ratingCount: Number(dish.ratingCount || 0),
        averageRating: Number(dish.averageRating || 0),
        weightedRating: Number(dish.weightedRating || 0),
        trendingScore: Number(dish.trendingScore || 0),
        recentReviewCount: Number(dish.recentReviewCount || 0),
        ratingBreakdown: {
          1: Number(breakdown[1] || 0),
          2: Number(breakdown[2] || 0),
          3: Number(breakdown[3] || 0),
          4: Number(breakdown[4] || 0),
          5: Number(breakdown[5] || 0),
        },
        platformAverageRating: Math.round(platformMean * 100) / 100,
        priorWeight,
      },
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function getMyReviewForDish(dishId, user) {
    if (!user) throw AppError.unauthorized('Authentication required.');
    const existing = await reviewRepo.findByUserAndDish(user.id, dishId);
    if (!existing) return null;
    return serializeReview(existing, { author: user });
  }

  async function listMyReviews(user, query = {}) {
    if (!user) throw AppError.unauthorized('Authentication required.');
    const page = query.page || 1;
    const limit = query.limit || 20;

    const { items, total } = await reviewRepo.listByUserPaginated({
      userId: user.id,
      page,
      limit,
    });

    const dishIds = [...new Set(items.map((r) => String(r.dishId)))];
    const canteenIds = [...new Set(items.map((r) => String(r.canteenId)))];
    const [dishes, canteens] = await Promise.all([
      dishAggRepo.listByIds(dishIds),
      canteenAggRepo.listByIds(canteenIds),
    ]);
    const dishMap = new Map(dishes.map((d) => [String(d._id ?? d.id), d]));
    const canteenMap = new Map(canteens.map((c) => [String(c._id ?? c.id), c]));

    return {
      items: items.map((review) =>
        serializeReview(review, {
          author: user,
          dish: dishMap.get(String(review.dishId)),
          canteen: canteenMap.get(String(review.canteenId)),
        })
      ),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function createReview(dishId, input, user) {
    assertVerifiedStudentCanReview(user);

    try {
      return await withTransaction(async (session) => {
        const dish = await dishAggRepo.findById(dishId, { session });
        if (!dish || !dish.isActive) {
          throw AppError.notFound('Dish was not found or is archived.');
        }
        const canteen = await canteenAggRepo.findById(dish.canteenId, { session });
        if (!canteen || !canteen.isActive) {
          throw AppError.notFound('Canteen is currently unavailable.');
        }

        const duplicate = await reviewRepo.findByUserAndDish(user.id, dishId, { session });
        if (duplicate) {
          throw AppError.conflict(
            'You have already reviewed this dish. You can edit your existing review instead.'
          );
        }

        const created = await reviewRepo.create(
          {
            userId: user.id,
            dishId: dish._id ?? dish.id,
            canteenId: dish.canteenId,
            rating: input.rating,
            comment: input.comment || '',
            moderationStatus: 'visible',
          },
          { session }
        );

        const { aggregates } = await recomputeDishAndCanteen(dish._id ?? dish.id, dish.canteenId, {
          session,
        });

        return {
          review: sanitizePublicReview(serializeReview(created, { author: user })),
          summary: aggregates,
        };
      });
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw AppError.conflict(
          'You have already reviewed this dish. You can edit your existing review instead.'
        );
      }
      throw err;
    }
  }

  async function updateReview(reviewId, patch, user) {
    assertVerifiedStudentCanReview(user);

    return withTransaction(async (session) => {
      const existing = await reviewRepo.findById(reviewId, { session });
      if (!existing) {
        throw AppError.notFound('Review was not found.');
      }
      if (String(existing.userId) !== String(user.id)) {
        throw AppError.forbidden('You can only edit your own reviews.');
      }
      if (existing.moderationStatus === 'removed' || existing.moderationStatus === 'hidden') {
        throw new AppError(
          422,
          'INVALID_STATE',
          'This review has been moderated and cannot be edited.'
        );
      }

      const updatePayload = {
        ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
        ...(patch.comment !== undefined ? { comment: patch.comment } : {}),
        isEdited: true,
        editedAt: clock(),
      };

      const updated = await reviewRepo.updateById(reviewId, updatePayload, { session });
      const { aggregates } = await recomputeDishAndCanteen(existing.dishId, existing.canteenId, {
        session,
      });

      return {
        review: sanitizePublicReview(serializeReview(updated, { author: user })),
        summary: aggregates,
      };
    });
  }

  async function deleteReview(reviewId, user) {
    if (!user) throw AppError.unauthorized('Authentication required.');
    if (user.role !== 'student') {
      throw AppError.forbidden('Only the student who wrote this review can delete it.');
    }

    return withTransaction(async (session) => {
      const existing = await reviewRepo.findById(reviewId, { session });
      if (!existing) {
        throw AppError.notFound('Review was not found.');
      }
      if (String(existing.userId) !== String(user.id)) {
        throw AppError.forbidden('You can only delete your own reviews.');
      }

      await reviewRepo.deleteById(reviewId, { session });
      const { aggregates } = await recomputeDishAndCanteen(existing.dishId, existing.canteenId, {
        session,
      });

      return {
        deletedId: String(reviewId),
        summary: aggregates,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Admin Moderation & Reconciliation
  // ---------------------------------------------------------------------------

  async function listModerationQueue(query = {}, user) {
    assertAdmin(user);
    const page = query.page || 1;
    const limit = query.limit || 20;
    const status = query.status || 'flagged';

    const { items, total } = await reviewRepo.listForModerationPaginated({ status, page, limit });
    const authorIds = [...new Set(items.map((r) => String(r.userId)))];
    const dishIds = [...new Set(items.map((r) => String(r.dishId)))];
    const canteenIds = [...new Set(items.map((r) => String(r.canteenId)))];

    const [authors, dishes, canteens] = await Promise.all([
      userSummaryRepo.listPublicByIds(authorIds),
      dishAggRepo.listByIds(dishIds),
      canteenAggRepo.listByIds(canteenIds),
    ]);
    const authorMap = new Map(authors.map((u) => [String(u._id ?? u.id), u]));
    const dishMap = new Map(dishes.map((d) => [String(d._id ?? d.id), d]));
    const canteenMap = new Map(canteens.map((c) => [String(c._id ?? c.id), c]));

    return {
      items: items.map((r) =>
        serializeReview(r, {
          author: authorMap.get(String(r.userId)),
          dish: dishMap.get(String(r.dishId)),
          canteen: canteenMap.get(String(r.canteenId)),
        })
      ),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  async function moderateReview(reviewId, { moderationStatus, moderationReason }, adminUser) {
    assertAdmin(adminUser);

    return withTransaction(async (session) => {
      const existing = await reviewRepo.findById(reviewId, { session });
      if (!existing) {
        throw AppError.notFound('Review was not found.');
      }

      const previousStatus = existing.moderationStatus;
      const updated = await reviewRepo.updateById(
        reviewId,
        {
          moderationStatus,
          moderationReason: moderationReason ?? existing.moderationReason ?? undefined,
          moderatedBy: adminUser.id,
          moderatedAt: clock(),
        },
        { session }
      );

      const { aggregates } = await recomputeDishAndCanteen(existing.dishId, existing.canteenId, {
        session,
      });

      const [author] = await userSummaryRepo.listPublicByIds([existing.userId]);

      await auditLogger?.({
        actorId: adminUser.id,
        actorRole: adminUser.role,
        actorName: adminUser.name || '',
        action: 'review.moderated',
        targetType: 'review',
        targetId: existing._id ?? existing.id,
        summary: `Review moderation status changed from ${previousStatus} to ${moderationStatus}.`,
        metadata: {
          from: { moderationStatus: previousStatus },
          to: { moderationStatus },
          moderationReason: moderationReason || '',
          dishId: String(existing.dishId),
          canteenId: String(existing.canteenId),
          authorUserId: String(existing.userId),
          rating: Number(existing.rating),
        },
      });

      return {
        review: serializeReview(updated, { author }),
        summary: aggregates,
      };
    });
  }

  /**
   * Recomputes authoritative dish rating & trending aggregates directly from visible reviews.
   * When dryRun is true, reports drift without modifying any documents.
   */
  async function reconcileRatings({ dishId = null, dryRun = false } = {}, adminUser = null) {
    if (adminUser) assertAdmin(adminUser);

    const dishes = await dishAggRepo.listAllForReconcile({ dishId });
    if (dishId && dishes.length === 0) {
      throw AppError.notFound('Dish was not found.');
    }

    const platformMean = await getPlatformMean();
    const now = clock();
    const drifted = [];
    const canteenIdsToSync = new Set();

    for (const dish of dishes) {
      const id = dish._id ?? dish.id;
      const visibleReviews = await reviewRepo.listVisibleRatingsForDish(id);
      const expected = computeAggregatesFromVisibleReviews(visibleReviews, {
        priorWeight,
        priorMean: platformMean,
        now,
        windowDays,
        halfLifeDays,
      });

      if (hasAggregateDrift(dish, expected)) {
        drifted.push({
          dishId: String(id),
          name: dish.name,
          before: {
            ratingSum: Number(dish.ratingSum || 0),
            ratingCount: Number(dish.ratingCount || 0),
            averageRating: Number(dish.averageRating || 0),
            weightedRating: Number(dish.weightedRating || 0),
            trendingScore: Number(dish.trendingScore || 0),
            recentReviewCount: Number(dish.recentReviewCount || 0),
          },
          after: expected,
        });

        if (!dryRun) {
          await dishAggRepo.updateRatingAggregates(id, expected);
          canteenIdsToSync.add(String(dish.canteenId));
        }
      }
    }

    if (!dryRun) {
      for (const canteenId of canteenIdsToSync) {
        await canteenAggRepo.syncRatingStats(canteenId);
      }
    }

    if (adminUser) {
      await auditLogger?.({
        actorId: adminUser.id,
        actorRole: adminUser.role,
        actorName: adminUser.name || '',
        action: 'ratings.reconciled',
        targetType: 'rating',
        targetId: dishId || 'platform',
        summary: dryRun
          ? `Rating reconciliation dry run scanned ${dishes.length} dishes.`
          : `Rating reconciliation repaired ${dryRun ? 0 : drifted.length} of ${dishes.length} dishes.`,
        metadata: {
          dryRun,
          scannedCount: dishes.length,
          driftedCount: drifted.length,
          repairedCount: dryRun ? 0 : drifted.length,
          dishId: dishId || null,
        },
      });
    }

    logger?.info?.('Rating aggregate reconciliation finished', {
      scannedCount: dishes.length,
      driftedCount: drifted.length,
      repairedCount: dryRun ? 0 : drifted.length,
      dryRun,
    });

    return {
      dryRun,
      scannedCount: dishes.length,
      driftedCount: drifted.length,
      repairedCount: dryRun ? 0 : drifted.length,
      platformAverageRating: Math.round(platformMean * 100) / 100,
      priorWeight,
      drifted,
    };
  }

  return {
    listDishReviews,
    getMyReviewForDish,
    listMyReviews,
    createReview,
    updateReview,
    deleteReview,
    listModerationQueue,
    moderateReview,
    reconcileRatings,
  };
}
