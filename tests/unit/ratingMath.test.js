import { describe, expect, it } from 'vitest';
import {
  computeRatingStats,
  computeTrendingScore,
  inrToPaise,
  paiseToInr,
} from '../../server/utils/ratingMath.js';

describe('server/utils/ratingMath', () => {
  it('returns zero stats when ratingCount is 0', () => {
    expect(computeRatingStats(0, 0)).toEqual({
      ratingSum: 0,
      ratingCount: 0,
      averageRating: 0,
      weightedRating: 0,
    });
  });

  it('weights low review counts toward prior while rewarding high volume', () => {
    const singleFive = computeRatingStats(5, 1);
    const fiftyFives = computeRatingStats(250, 50);

    expect(singleFive.averageRating).toBe(5);
    expect(singleFive.weightedRating).toBe(4);
    expect(fiftyFives.averageRating).toBe(5);
    expect(fiftyFives.weightedRating).toBeGreaterThan(singleFive.weightedRating);
  });

  it('applies configurable prior weight (m) and platform-wide mean (C)', () => {
    // W = (v * R + m * C) / (v + m) = (2 * 5 + 10 * 3.5) / (2 + 10) = 45 / 12 = 3.75
    const result = computeRatingStats(10, 2, { priorWeight: 10, priorMean: 3.5 });
    expect(result.averageRating).toBe(5);
    expect(result.weightedRating).toBe(3.75);
  });

  it('computes time-decayed trending score from recent visible reviews only', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    const oneDayAgo = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);

    const fresh = computeTrendingScore(
      [{ rating: 5, createdAt: oneDayAgo, moderationStatus: 'visible' }],
      { now, windowDays: 30, halfLifeDays: 7 }
    );
    const older = computeTrendingScore(
      [{ rating: 5, createdAt: fourteenDaysAgo, moderationStatus: 'visible' }],
      { now, windowDays: 30, halfLifeDays: 7 }
    );
    const expiredAndHidden = computeTrendingScore(
      [
        { rating: 5, createdAt: fortyDaysAgo, moderationStatus: 'visible' },
        { rating: 5, createdAt: oneDayAgo, moderationStatus: 'hidden' },
        { rating: 5, createdAt: oneDayAgo, moderationStatus: 'removed' },
      ],
      { now, windowDays: 30, halfLifeDays: 7 }
    );

    expect(fresh.recentReviewCount).toBe(1);
    expect(older.recentReviewCount).toBe(1);
    expect(fresh.trendingScore).toBeGreaterThan(older.trendingScore);
    expect(expiredAndHidden).toEqual({ trendingScore: 0, recentReviewCount: 0 });
  });

  it('converts cleanly between integer paise and INR', () => {
    expect(paiseToInr(6500)).toBe(65);
    expect(paiseToInr(4550)).toBe(45.5);
    expect(inrToPaise(85)).toBe(8500);
    expect(inrToPaise(19.99)).toBe(1999);
    expect(() => inrToPaise(-5)).toThrow(RangeError);
  });
});
