export const BAYESIAN_PRIOR_WEIGHT = 5;
export const BAYESIAN_PRIOR_MEAN = 3.8;
export const DEFAULT_TRENDING_WINDOW_DAYS = 30;
export const DEFAULT_TRENDING_HALF_LIFE_DAYS = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Computes average and Bayesian-weighted rating from authoritative sum and count.
 *
 * Formula:
 *   W = (v * R + m * C) / (v + m)
 *
 * Where:
 *   R = dish average rating (ratingSum / ratingCount)
 *   v = dish rating count
 *   m = configurable prior weight (defaults to BAYESIAN_PRIOR_WEIGHT = 5)
 *   C = platform-wide average rating (defaults to BAYESIAN_PRIOR_MEAN = 3.8 when platform has 0 ratings)
 */
export function computeRatingStats(
  ratingSum,
  ratingCount,
  { priorWeight = BAYESIAN_PRIOR_WEIGHT, priorMean = BAYESIAN_PRIOR_MEAN } = {}
) {
  const safeCount = Math.max(0, Math.floor(Number(ratingCount) || 0));
  const safeSum = Math.max(0, Math.floor(Number(ratingSum) || 0));
  const safeM = Number.isFinite(Number(priorWeight)) && Number(priorWeight) > 0
    ? Number(priorWeight)
    : BAYESIAN_PRIOR_WEIGHT;
  const safeC =
    Number.isFinite(Number(priorMean)) && Number(priorMean) > 0 && Number(priorMean) <= 5
      ? Number(priorMean)
      : BAYESIAN_PRIOR_MEAN;

  if (safeCount === 0) {
    return {
      ratingSum: 0,
      ratingCount: 0,
      averageRating: 0,
      weightedRating: 0,
    };
  }

  const rawAverage = safeSum / safeCount;
  const clampedAverage = Math.min(5, Math.max(0, rawAverage));
  const weighted = (safeCount * clampedAverage + safeM * safeC) / (safeCount + safeM);

  return {
    ratingSum: safeSum,
    ratingCount: safeCount,
    averageRating: Math.round(clampedAverage * 100) / 100,
    weightedRating: Math.round(weighted * 1000) / 1000,
  };
}

/**
 * Computes a separate time-decayed trending score based solely on recent
 * legitimate (visible) reviews within a rolling window.
 *
 * Formula (per visible review i with age_i <= windowDays):
 *   decay_i   = 0.5 ^ (age_i / halfLifeDays)
 *   quality_i = 0.6 + 0.4 * (rating_i / 5)     // 0.68 for 1★ up to 1.00 for 5★
 *   score     = sum(quality_i * decay_i)
 *
 * Limitations:
 *   - Measures recent review activity only (no click/view telemetry yet).
 *   - Scores decay naturally between writes; a periodic reconcile refreshes idle dishes.
 *   - Small-campus burst reviews can still move a dish quickly, mitigated by moderation
 *     and one-review-per-user uniqueness.
 */
export function computeTrendingScore(
  reviews = [],
  {
    now = new Date(),
    windowDays = DEFAULT_TRENDING_WINDOW_DAYS,
    halfLifeDays = DEFAULT_TRENDING_HALF_LIFE_DAYS,
  } = {}
) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const safeWindowDays = Math.max(1, Number(windowDays) || DEFAULT_TRENDING_WINDOW_DAYS);
  const safeHalfLife = Math.max(0.5, Number(halfLifeDays) || DEFAULT_TRENDING_HALF_LIFE_DAYS);

  let score = 0;
  let recentReviewCount = 0;

  for (const review of reviews) {
    if (!review) continue;
    if (review.moderationStatus && review.moderationStatus !== 'visible') continue;

    const rating = Number(review.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) continue;

    const timestampRaw = review.createdAt || review.updatedAt;
    if (!timestampRaw) continue;
    const createdMs =
      timestampRaw instanceof Date ? timestampRaw.getTime() : new Date(timestampRaw).getTime();
    if (!Number.isFinite(createdMs)) continue;

    const ageDays = Math.max(0, (nowMs - createdMs) / MS_PER_DAY);
    if (ageDays > safeWindowDays) continue;

    const decay = Math.pow(0.5, ageDays / safeHalfLife);
    const qualityFactor = 0.6 + 0.4 * (rating / 5);

    score += qualityFactor * decay;
    recentReviewCount += 1;
  }

  return {
    trendingScore: Math.round(score * 1000) / 1000,
    recentReviewCount,
  };
}

export function buildEmptyRatingBreakdown() {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

export function paiseToInr(pricePaise) {
  const value = Number(pricePaise);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value) / 100;
}

export function inrToPaise(priceInr) {
  const value = Number(priceInr);
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError('Price in INR must be a non-negative finite number');
  }
  return Math.round(value * 100);
}
