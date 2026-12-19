import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  User,
  Canteen,
  Category,
  Dish,
  Review,
  Favourite,
  RefreshSession,
  VerificationChallenge,
  PasswordResetToken,
} from '../../server/models/index.js';

function oid() {
  return new mongoose.Types.ObjectId();
}

function findIndex(schema, indexName) {
  return schema.indexes().find(([, opts]) => opts?.name === indexName);
}

describe('Mongoose schema validation & indexes', () => {
  it('User validates contact identifier, strips blank email/phone, hides passwordHash, and defines partial unique indexes', async () => {
    const missingContact = new User({ name: 'Asha Student' });
    await expect(missingContact.validate()).rejects.toThrow(/Either email or phone/);

    const emailOnly = new User({
      name: 'Rohan Sharma',
      email: '  ROHAN@CAMPUS.EDU.IN  ',
      phone: '   ',
      passwordHash: '$2b$12$abcdefghijklmnopqrstuvwxyz012345',
    });
    await emailOnly.validate();
    expect(emailOnly.email).toBe('rohan@campus.edu.in');
    expect(emailOnly.phone).toBeUndefined();
    expect(emailOnly.toJSON().passwordHash).toBeUndefined();

    const phoneOnly = new User({ name: 'Meera Patel', phone: '+919876543210' });
    await phoneOnly.validate();
    expect(phoneOnly.email).toBeUndefined();

    const badPhone = new User({ name: 'Bad Phone', phone: '9876543210' });
    await expect(badPhone.validate()).rejects.toThrow(/E\.164/);

    const badAvatar = new User({
      name: 'Bad Avatar',
      email: 'test@example.edu',
      avatarUrl: 'javascript:alert(1)',
    });
    await expect(badAvatar.validate()).rejects.toThrow(/HTTPS/);

    const [emailKeys, emailOpts] = findIndex(User.schema, 'uniq_user_email_partial');
    expect(emailKeys).toEqual({ email: 1 });
    expect(emailOpts.unique).toBe(true);
    expect(emailOpts.partialFilterExpression).toEqual({ email: { $type: 'string' } });

    const [phoneKeys, phoneOpts] = findIndex(User.schema, 'uniq_user_phone_partial');
    expect(phoneKeys).toEqual({ phone: 1 });
    expect(phoneOpts.unique).toBe(true);
    expect(phoneOpts.partialFilterExpression).toEqual({ phone: { $type: 'string' } });
  });

  it('User clears assignedCanteenIds when role is not canteen_manager', async () => {
    const student = new User({
      name: 'Student User',
      email: 'student@campus.edu',
      role: 'student',
      assignedCanteenIds: [oid()],
    });
    await student.validate();
    expect(student.assignedCanteenIds).toHaveLength(0);
  });

  it('Canteen validates openingHours, deduplicates managerIds, and defines search/manager indexes', async () => {
    const managerId = oid();
    const canteen = new Canteen({
      name: 'Central Canteen',
      slug: 'central-canteen',
      campusLocation: 'Main Block',
      managerIds: [managerId, managerId],
      openingHours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:00', isClosed: false }],
    });
    await canteen.validate();
    expect(canteen.managerIds).toHaveLength(1);

    const dupDay = new Canteen({
      name: 'Dup Day Canteen',
      slug: 'dup-day',
      campusLocation: 'Block B',
      openingHours: [
        { dayOfWeek: 1, openTime: '08:00', closeTime: '12:00' },
        { dayOfWeek: 1, openTime: '13:00', closeTime: '20:00' },
      ],
    });
    await expect(dupDay.validate()).rejects.toThrow(/duplicate dayOfWeek/);

    expect(findIndex(Canteen.schema, 'uniq_canteen_slug')?.[1].unique).toBe(true);
    expect(findIndex(Canteen.schema, 'txt_canteen_search')).toBeTruthy();
    expect(findIndex(Canteen.schema, 'idx_canteen_managers')).toBeTruthy();
  });

  it('Category validates slug format and defines unique slug index', async () => {
    const bad = new Category({ name: 'Bad Cat', slug: 'Bad Slug!' });
    await expect(bad.validate()).rejects.toThrow(/kebab-case/);

    const ok = new Category({ name: 'South Indian', slug: 'south-indian' });
    await ok.validate();
    expect(findIndex(Category.schema, 'uniq_category_slug')?.[1].unique).toBe(true);
  });

  it('Dish enforces integer paise, computes derived ratings, rejects bad ratingSum, and defines browse/search/compare indexes', async () => {
    const dish = new Dish({
      canteenId: oid(),
      categoryId: oid(),
      name: 'Masala Dosa',
      slug: 'masala-dosa',
      canonicalKey: 'masala-dosa',
      pricePaise: 6500,
      dietaryType: 'veg',
      ratingSum: 18,
      ratingCount: 4,
      tags: ['Crispy', 'crispy', 'breakfast'],
    });
    await dish.validate();
    expect(dish.tags).toEqual(['crispy', 'breakfast']);
    expect(dish.averageRating).toBe(4.5);
    expect(dish.weightedRating).toBeGreaterThan(4);
    expect(dish.toJSON().priceInr).toBe(65);

    const floatPaise = new Dish({
      canteenId: oid(),
      categoryId: oid(),
      name: 'Tea',
      slug: 'tea',
      pricePaise: 1550.5,
      dietaryType: 'veg',
    });
    await expect(floatPaise.validate()).rejects.toThrow(/integer/);

    const impossibleRating = new Dish({
      canteenId: oid(),
      categoryId: oid(),
      name: 'Idli',
      slug: 'idli',
      pricePaise: 3000,
      dietaryType: 'veg',
      ratingSum: 20,
      ratingCount: 2,
    });
    await expect(impossibleRating.validate()).rejects.toThrow(/ratingCount \* 5/);

    expect(findIndex(Dish.schema, 'uniq_dish_canteen_slug')?.[1].unique).toBe(true);
    expect(findIndex(Dish.schema, 'idx_dish_browse_filter_price')).toBeTruthy();
    expect(findIndex(Dish.schema, 'idx_dish_price_compare')).toBeTruthy();
    expect(findIndex(Dish.schema, 'idx_dish_weighted_rating')).toBeTruthy();
    expect(findIndex(Dish.schema, 'idx_dish_popular')).toBeTruthy();
    expect(findIndex(Dish.schema, 'idx_dish_newest')).toBeTruthy();
    expect(findIndex(Dish.schema, 'idx_dish_budget_price')).toBeTruthy();
    expect(findIndex(Dish.schema, 'txt_dish_search')).toBeTruthy();
  });

  it('Review enforces integer rating 1-5 and compound unique (userId, dishId) index', async () => {
    const valid = new Review({
      userId: oid(),
      dishId: oid(),
      canteenId: oid(),
      rating: 4,
      comment: 'Fresh and crisp.',
    });
    await valid.validate();

    const decimal = new Review({
      userId: oid(),
      dishId: oid(),
      canteenId: oid(),
      rating: 4.5,
    });
    await expect(decimal.validate()).rejects.toThrow(/integer between 1 and 5/);

    const [keys, opts] = findIndex(Review.schema, 'uniq_review_user_dish');
    expect(keys).toEqual({ userId: 1, dishId: 1 });
    expect(opts.unique).toBe(true);
  });

  it('Favourite enforces compound unique (userId, dishId) index and immutable createdAt only', () => {
    const [keys, opts] = findIndex(Favourite.schema, 'uniq_favourite_user_dish');
    expect(keys).toEqual({ userId: 1, dishId: 1 });
    expect(opts.unique).toBe(true);
    expect(Favourite.schema.options.timestamps).toEqual({ createdAt: true, updatedAt: false });
  });

  it('Auth collections define TTL expiry indexes and strip hashed secrets from JSON output', async () => {
    const hash = 'a'.repeat(64);
    const future = new Date(Date.now() + 60_000);

    const refresh = new RefreshSession({
      userId: oid(),
      tokenHash: hash,
      familyId: 'fam-123',
      expiresAt: future,
    });
    await refresh.validate();
    expect(refresh.toJSON().tokenHash).toBeUndefined();
    expect(
      findIndex(RefreshSession.schema, 'ttl_refresh_session_expiry')?.[1].expireAfterSeconds
    ).toBe(0);
    expect(findIndex(RefreshSession.schema, 'uniq_refresh_token_hash')?.[1].unique).toBe(true);

    const challenge = new VerificationChallenge({
      channel: 'sms',
      purpose: 'phone_login',
      target: '+919876543210',
      codeHash: hash,
      expiresAt: future,
    });
    await challenge.validate();
    expect(challenge.toJSON().codeHash).toBeUndefined();
    expect(
      findIndex(VerificationChallenge.schema, 'ttl_verification_challenge_expiry')?.[1]
        .expireAfterSeconds
    ).toBe(0);

    const badChallenge = new VerificationChallenge({
      channel: 'sms',
      purpose: 'phone_verify',
      target: 'not-a-phone@example.com',
      codeHash: hash,
      expiresAt: future,
    });
    await expect(badChallenge.validate()).rejects.toThrow(/E\.164/);

    const reset = new PasswordResetToken({
      userId: oid(),
      tokenHash: hash,
      expiresAt: future,
    });
    await reset.validate();
    expect(reset.toJSON().tokenHash).toBeUndefined();
    expect(
      findIndex(PasswordResetToken.schema, 'ttl_password_reset_expiry')?.[1].expireAfterSeconds
    ).toBe(0);
    expect(findIndex(PasswordResetToken.schema, 'uniq_reset_token_hash')?.[1].unique).toBe(true);
  });
});
