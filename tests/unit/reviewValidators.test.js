import { describe, expect, it } from 'vitest';
import {
  createReviewBodySchema,
  listDishReviewsQuerySchema,
  moderateReviewBodySchema,
  reconcileRatingsBodySchema,
  updateReviewBodySchema,
} from '../../server/validators/review.validator.js';

describe('review validators', () => {
  it('enforces integer ratings 1..5 and comment max length 1000', () => {
    expect(createReviewBodySchema.safeParse({ rating: 0 }).success).toBe(false);
    expect(createReviewBodySchema.safeParse({ rating: 6 }).success).toBe(false);
    expect(createReviewBodySchema.safeParse({ rating: 3.5 }).success).toBe(false);
    expect(
      createReviewBodySchema.safeParse({ rating: 5, comment: 'a'.repeat(1001) }).success
    ).toBe(false);
    expect(
      createReviewBodySchema.safeParse({ rating: 4, comment: ' Crispy and fresh! ' })
    ).toEqual({
      success: true,
      data: { rating: 4, comment: 'Crispy and fresh!' },
    });
  });

  it('blocks mass assignment of ownership, moderation, and rating fields', () => {
    expect(
      createReviewBodySchema.safeParse({ rating: 5, userId: '507f1f77bcf86cd799439011' }).success
    ).toBe(false);
    expect(
      createReviewBodySchema.safeParse({ rating: 5, moderationStatus: 'visible' }).success
    ).toBe(false);
    expect(updateReviewBodySchema.safeParse({}).success).toBe(false);
    expect(updateReviewBodySchema.safeParse({ averageRating: 5 }).success).toBe(false);
  });

  it('validates moderation, pagination, and reconciliation schemas', () => {
    expect(
      moderateReviewBodySchema.safeParse({
        moderationStatus: 'hidden',
        moderationReason: 'Contains abusive language',
      }).success
    ).toBe(true);
    expect(
      moderateReviewBodySchema.safeParse({ moderationStatus: 'deleted' }).success
    ).toBe(false);
    expect(listDishReviewsQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(listDishReviewsQuerySchema.safeParse({ sort: 'highest', page: 2, limit: 20 }).success).toBe(
      true
    );
    expect(reconcileRatingsBodySchema.safeParse({ dryRun: true }).success).toBe(true);
  });
});
