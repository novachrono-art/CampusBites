# Database Design — CampusBites (MongoDB Atlas + Mongoose)

This document strictly mirrors the Mongoose models implemented under `server/models/` (Phase 2). Future schema changes must update both code and this document together.

## 1. Design Principles

- **Primary Database:** MongoDB Atlas only (Mongoose ODM).
- **Integer Paise Pricing:** Dishes store `pricePaise` as an integer (`100`–`1,000,000`, i.e., `₹1`–`₹10,000`) to avoid floating-point rounding bugs; a `priceInr` virtual exposes rupees (`pricePaise / 100`).
- **Denormalized Rating Aggregates:** Dishes store `ratingSum`, `ratingCount`, `averageRating`, `weightedRating` (Bayesian-smoothed with prior `m = 3.8`, weight `C = 5`), `ratingBreakdown`, and `favouriteCount` for fast indexed reads.
- **Referential Validation:** MongoDB does not enforce foreign keys natively; `server/models/helpers/referentialChecks.js` validates `ObjectId` format and referenced active documents before writes.
- **Safe Serialization:** Sensitive fields (`passwordHash`, `tokenHash`, `replacedByHash`, `codeHash`) use `select: false` and explicit `toJSON` transforms.
- **Timestamps:** Collections enable Mongoose `{ timestamps: true }` (`Favourite` uses immutable `createdAt` only).

## 2. Entity Relationship Overview

```text
User 1 ────────── * RefreshSession
User 1 ────────── * VerificationChallenge
User 1 ────────── * PasswordResetToken
User * ────────── * Canteen              (User.assignedCanteenIds <-> Canteen.managerIds)
User 1 ────────── * Review
User 1 ────────── * Favourite
Canteen 1 ─────── * Dish
Category 1 ────── * Dish
Dish 1 ────────── * Review
Dish 1 ────────── * Favourite
```

*(Note: Optional future collections `ReviewReport` and `PriceHistory` remain planned and are not implemented yet. `AuditLog` is implemented in Phase 11.)*

## 3. Archival & Deletion Policy

| Collection | Policy | Fields / Mechanism |
| --- | --- | --- |
| `User` | Soft delete / anonymise | `accountStatus: 'deleted'`, `deletedAt` |
| `Canteen` | Soft archive | `isActive: false`, `archivedAt` (auto-synced on save) |
| `Category` | Soft archive | `isActive: false`, `archivedAt` (auto-synced on save) |
| `Dish` | Soft archive | `isActive: false`, `archivedAt` (auto-synced on save) |
| `Review` | Soft moderation | `moderationStatus: 'removed' \| 'hidden'`, `moderatedBy`, `moderatedAt`, `moderationReason` |
| `Favourite` | Hard delete allowed | Idempotent user bookmark toggle |
| `RefreshSession` | Revoke + MongoDB TTL | `revokedAt`/`revokedReason` + TTL index on `expiresAt` (`expireAfterSeconds: 0`) |
| `VerificationChallenge` | Consume + MongoDB TTL | `consumedAt` + max attempts + TTL index on `expiresAt` (`expireAfterSeconds: 0`) |
| `PasswordResetToken` | Mark used + MongoDB TTL | `usedAt` + TTL index on `expiresAt` (`expireAfterSeconds: 0`) |

## 4. Implemented Collections & Indexes (`server/models/`)

### 4.1 `users` (`User.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `name` | String | Required, trim, 2–80 chars |
| `email` | String | Optional (email or phone required), lowercase, trimmed, regex validated |
| `phone` | String | Optional (email or phone required), E.164 format (`/^\+[1-9]\d{6,14}$/`) |
| `passwordHash` | String | Optional (OTP-only accounts), `select: false`, stripped from `toJSON`/`toObject` |
| `role` | String | Enum: `student` \| `canteen_manager` \| `admin`, default `student` |
| `isEmailVerified` | Boolean | Default `false` |
| `isPhoneVerified` | Boolean | Default `false` |
| `accountStatus` | String | Enum: `active` \| `suspended` \| `deleted`, default `active` |
| `assignedCanteenIds` | [ObjectId] | Ref `Canteen`; cleared automatically if `role !== 'canteen_manager'` |
| `preferredDiet` | String | Enum: `all` \| `veg` \| `non_veg` \| `egg`, default `all` |
| `avatarUrl` | String | Optional HTTPS-only URL |
| `lastLoginAt` | Date | Default `null` |
| `deletedAt` | Date | Default `null` |

**Indexes:**
- `uniq_user_email_partial`: `{ email: 1 }`, `unique: true`, `partialFilterExpression: { email: { $type: 'string' } }`
- `uniq_user_phone_partial`: `{ phone: 1 }`, `unique: true`, `partialFilterExpression: { phone: { $type: 'string' } }`
- `idx_user_role_status`: `{ role: 1, accountStatus: 1 }`
- `idx_user_assigned_canteens`: `{ assignedCanteenIds: 1 }`

---

### 4.2 `canteens` (`Canteen.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `name` | String | Required, trim, 2–80 chars |
| `slug` | String | Required, lowercase kebab-case |
| `description` | String | Trim, max 500 chars |
| `campusLocation` | String | Required, trim, 2–160 chars |
| `campusZone` | String | Trim, max 80 chars |
| `openingHours` | Array | `[{ dayOfWeek: 0..6, openTime: 'HH:MM', closeTime: 'HH:MM', isClosed: Boolean }]` (unique days) |
| `coverImage` | Object | `{ url: String (HTTPS), storageRef: String }` |
| `managerIds` | [ObjectId] | Ref `User`, deduplicated |
| `manualStatus` | String | Enum: `auto` \| `open` \| `temporarily_closed`, default `auto` |
| `statusNote` | String | Max 200 chars |
| `dishCount` | Number | Default `0`, min `0` |
| `avgRating` | Number | Default `0`, `0..5` |
| `totalReviews` | Number | Default `0`, min `0` |
| `isActive` | Boolean | Default `true` |
| `archivedAt` | Date | Default `null` (auto-synced with `isActive`) |

**Indexes:**
- `uniq_canteen_slug`: `{ slug: 1 }`, `unique: true`
- `idx_canteen_active_zone`: `{ isActive: 1, campusZone: 1, name: 1 }`
- `idx_canteen_managers`: `{ managerIds: 1 }`
- `txt_canteen_search`: text index `{ name: 'text', campusLocation: 'text', description: 'text' }` (weights `10 / 5 / 1`)

**Phase 5 Operational Notes:**
- `Canteen.managerIds` and `User.assignedCanteenIds` are kept bidirectionally synchronized via `userManagerRepo.syncCanteenManagers(canteenId, nextManagerIds)` whenever managers are assigned, replaced, or removed.
- Soft-archiving sets `isActive: false` and `archivedAt: <Date>`; archived canteens are excluded from public discovery endpoints while remaining visible and restorable via `/api/v1/admin/canteens`.
- Live open/closed status is evaluated dynamically in `server/utils/canteenHours.js` (`manualStatus` overrides take precedence over `openingHours`, including overnight windows).

---

### 4.3 `categories` (`Category.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `name` | String | Required, trim, 2–40 chars |
| `slug` | String | Required, lowercase kebab-case |
| `description` | String | Max 200 chars |
| `displayOrder` | Number | Integer, default `0`, min `0` |
| `isActive` | Boolean | Default `true` |
| `archivedAt` | Date | Default `null` (auto-synced with `isActive`) |

**Indexes:**
- `uniq_category_slug`: `{ slug: 1 }`, `unique: true`
- `idx_category_active_order`: `{ isActive: 1, displayOrder: 1, name: 1 }`

---

### 4.4 `dishes` (`Dish.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `canteenId` | ObjectId | Ref `Canteen`, required |
| `categoryId` | ObjectId | Ref `Category`, required |
| `name` | String | Required, trim, 2–100 chars |
| `slug` | String | Required, lowercase kebab-case |
| `canonicalKey` | String | Optional lowercase kebab-case key for cross-canteen price comparison |
| `description` | String | Max 600 chars |
| `pricePaise` | Number | Required integer, `100`–`1,000,000` (virtual `priceInr` = `pricePaise / 100`) |
| `portionLabel` | String | Max 40 chars |
| `dietaryType` | String | Enum: `veg` \| `non_veg` \| `egg`, required |
| `imageUrl` | String | Optional HTTPS-only URL |
| `storageRef` | String | Optional storage reference (e.g., Cloudinary publicId), max 256 chars |
| `availability` | String | Enum: `available` \| `sold_out` \| `seasonal`, default `available` |
| `tags` | [String] | Deduplicated lowercase strings, max 8 |
| `ratingSum` | Number | Integer >= 0; validated against `[ratingCount, ratingCount * 5]` |
| `ratingCount` | Number | Integer >= 0 |
| `averageRating` | Number | Auto-computed on validate (`0..5`, 2-decimal precision) |
| `weightedRating` | Number | Bayesian weighted rating `W = (v * R + m * C) / (v + m)` using platform-wide `C` and configurable `m` (`RATING_PRIOR_WEIGHT`, default `5`) |
| `trendingScore` | Number | Time-decayed recent review activity score (`>= 0`, 3-decimal precision) |
| `recentReviewCount` | Number | Integer count of visible reviews within rolling `TRENDING_WINDOW_DAYS` (default `30`) |
| `ratingBreakdown` | Object | `{ 1, 2, 3, 4, 5 }` counts |
| `favouriteCount` | Number | Integer >= 0 |
| `isActive` | Boolean | Default `true` |
| `archivedAt` | Date | Default `null` (auto-synced with `isActive`) |
| `updatedBy` | ObjectId | Ref `User`, default `null` |

**Indexes:**
- `uniq_dish_canteen_slug`: `{ canteenId: 1, slug: 1 }`, `unique: true`
- `idx_dish_browse_filter_price`: `{ isActive: 1, availability: 1, dietaryType: 1, categoryId: 1, pricePaise: 1 }`
- `idx_dish_canteen_cat`: `{ isActive: 1, canteenId: 1, categoryId: 1 }`
- `idx_dish_price_compare`: `{ isActive: 1, canonicalKey: 1, pricePaise: 1 }`, partial `{ canonicalKey: { $type: 'string' } }`
- `idx_dish_weighted_rating`: `{ isActive: 1, weightedRating: -1, ratingCount: -1 }`
- `idx_dish_trending`: `{ isActive: 1, trendingScore: -1, recentReviewCount: -1, weightedRating: -1 }`
- `idx_dish_avg_rating`: `{ isActive: 1, averageRating: -1, ratingCount: -1 }`
- `idx_dish_popular`: `{ isActive: 1, ratingCount: -1, weightedRating: -1 }`
- `idx_dish_newest`: `{ isActive: 1, createdAt: -1 }`
- `idx_dish_budget_price`: `{ isActive: 1, pricePaise: 1, weightedRating: -1 }`
- `txt_dish_search`: text index `{ name: 'text', description: 'text', tags: 'text' }` (weights `10 / 5 / 1`)

**Phase 6 & 7 Operational Notes:**
- Creating, archiving, or restoring a dish triggers `canteenRefRepo.syncDishCount(canteenId)` to keep `Canteen.dishCount` accurate against active dishes.
- `storageRef` holds Cloudinary `public_id` values scoped strictly under `campusbites/canteens/<canteenId>/`; public API serializers strip `storageRef`.
- Replaced dish images trigger best-effort deletion of the previous Cloudinary asset when it belongs to the same canteen folder.
- Cloudinary delivery URLs are transformed on output via `buildOptimisedImageUrl()` (`f_auto,q_auto,c_fill,w_<n>`) without mutating the underlying asset.
- Public discovery queries scope dishes strictly to active canteens, support dish/canteen/category search via escaped regex + matched active IDs, and enforce `ratingCount > 0` for `minRating`, `popular`, and `highlyRated` so unreviewed dishes are never presented with fabricated popularity or ratings.

---

### 4.5 `reviews` (`Review.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `userId` | ObjectId | Ref `User`, required |
| `dishId` | ObjectId | Ref `Dish`, required |
| `canteenId` | ObjectId | Ref `Canteen`, required |
| `rating` | Number | Required integer `1..5` |
| `comment` | String | Trim, max 1,000 chars |
| `moderationStatus` | String | Enum: `visible` \| `flagged` \| `hidden` \| `removed`, default `visible` |
| `moderationReason` | String | Optional, max 300 chars |
| `moderatedBy` | ObjectId | Ref `User`, default `null` |
| `moderatedAt` | Date | Default `null` |
| `isEdited` / `editedAt` | Boolean / Date | Tracks student edits |

**Indexes:**
- `uniq_review_user_dish`: `{ userId: 1, dishId: 1 }`, `unique: true`
- `idx_review_dish_status_date`: `{ dishId: 1, moderationStatus: 1, createdAt: -1 }`
- `idx_review_canteen_status_date`: `{ canteenId: 1, moderationStatus: 1, createdAt: -1 }`
- `idx_review_user_date`: `{ userId: 1, createdAt: -1 }`
- `idx_review_mod_queue`: `{ moderationStatus: 1, createdAt: -1 }`

---

### 4.6 `favourites` (`Favourite.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `userId` | ObjectId | Ref `User`, required |
| `dishId` | ObjectId | Ref `Dish`, required |
| `createdAt` | Date | Immutable timestamp (`updatedAt: false`) |

**Indexes:**
- `uniq_favourite_user_dish`: `{ userId: 1, dishId: 1 }`, `unique: true`
- `idx_favourite_user_date`: `{ userId: 1, createdAt: -1 }`
- `idx_favourite_dish`: `{ dishId: 1 }`

---

### 4.7 `auditlogs` (`AuditLog.js`)

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `actorId` | ObjectId | Ref `User`, nullable (`null` for system/CLI actions) |
| `actorRole` | String | Max 40, default `system` |
| `actorName` | String | Max 80 |
| `action` | String | Required, lowercase, max 80 (e.g. `user.role_changed`, `user.suspended`, `review.moderated`) |
| `targetType` | String | Required, enum: `user` \| `review` \| `canteen` \| `category` \| `rating` \| `system` |
| `targetId` | String | Max 120 |
| `summary` | String | Max 300 |
| `metadata` | Mixed | Structured before/after snapshot and optional reason (never secrets or password hashes) |
| `requestId` | String | Max 120 |
| `createdAt` | Date | Immutable timestamp (`updatedAt: false`) |

**Indexes:**
- `idx_audit_created`: `{ createdAt: -1, _id: -1 }`
- `idx_audit_action_created`: `{ action: 1, createdAt: -1 }`
- `idx_audit_target_created`: `{ targetType: 1, targetId: 1, createdAt: -1 }`
- `idx_audit_actor_created`: `{ actorId: 1, createdAt: -1 }`

### 4.8 `refreshsessions` (`RefreshSession.js`)

- Fields: `userId`, `tokenHash` (`select: false`), `familyId`, `replacedByHash` (`select: false`), `revokedAt`, `revokedReason`, `expiresAt`, `userAgent`, `ipHash`, timestamps.
- Indexes: `uniq_refresh_token_hash` (unique), `idx_refresh_user_active`, `idx_refresh_family`, `ttl_refresh_session_expiry` (`expireAfterSeconds: 0`).

### 4.9 `verificationchallenges` (`VerificationChallenge.js`)

- Fields: `userId` (optional), `channel` (`email` | `sms`), `purpose` (`email_verify` | `phone_verify` | `phone_login`), `target` (validated against channel format), `codeHash` (`select: false`), `attempts`, `maxAttempts` (`1..10`, default `5`), `consumedAt`, `expiresAt`, timestamps.
- Indexes: `idx_challenge_target_purpose`, `idx_challenge_user_purpose`, `ttl_verification_challenge_expiry` (`expireAfterSeconds: 0`).

### 4.10 `passwordresettokens` (`PasswordResetToken.js`)

- Fields: `userId`, `tokenHash` (`select: false`), `usedAt`, `expiresAt`, `requestedIpHash`, timestamps.
- Indexes: `uniq_reset_token_hash` (unique), `idx_reset_user_unused`, `ttl_password_reset_expiry` (`expireAfterSeconds: 0`).

## 5. Rating & Trending Math (`server/utils/ratingMath.js`)

### Bayesian Weighted Rating (Top-Rated Ranking)
```text
W = (v * R + m * C) / (v + m)

R = dish average rating (ratingSum / ratingCount)
v = dish rating count
m = configurable prior weight (RATING_PRIOR_WEIGHT, default 5)
C = platform-wide average rating across all visible reviews
    (falls back to 3.8 only when the platform has zero ratings)
```

### Trending Score (Recent Activity Ranking)
```text
For each visible review i with age_i <= TRENDING_WINDOW_DAYS (default 30):
  decay_i   = 0.5 ^ (age_i / TRENDING_HALF_LIFE_DAYS)   // default half-life: 7 days
  quality_i = 0.6 + 0.4 * (rating_i / 5)                // 0.68 (1★) to 1.00 (5★)
  trendingScore = round_3(sum(quality_i * decay_i))
```

**Limitations:**
- Tracks legitimate review activity only (no page-view/click telemetry yet).
- Decay updates on writes or reconciliation runs (`POST /api/v1/admin/ratings/reconcile` or `node server/scripts/reconcileRatings.js`), not on a background cron.
- Small-campus review bursts can move a dish quickly, mitigated by verified-student-only access, one-review-per-user uniqueness (`uniq_review_user_dish`), and admin moderation.

### Reconciliation
- Run `node server/scripts/reconcileRatings.js --dry-run` (or `POST /api/v1/admin/ratings/reconcile` with `{ "dryRun": true }`) to inspect aggregate drift.
- Omit `--dry-run` to repair `ratingSum`, `ratingCount`, `averageRating`, `weightedRating`, `ratingBreakdown`, `recentReviewCount`, `trendingScore`, and parent `Canteen.avgRating` / `totalReviews` directly from authoritative `visible` reviews.

## 6. Development-Only Seed Script

- Location: `server/seeds/devSeed.js` + `server/seeds/devSeedData.js` (6 categories, 4 fictional canteens, 18 fictional dishes with integer paise prices and cross-canteen `canonicalKey` values).
- Safety gates: **refuses to run** if `NODE_ENV === 'production'`, if `--confirm-dev-seed` is omitted, or if `MONGODB_URI` is blank.
- Manual local command (after setting a **development** `MONGODB_URI`):
  ```bash
  node server/seeds/devSeed.js --confirm-dev-seed
  ```
- Uses idempotent `findOneAndUpdate(..., { $setOnInsert }, { upsert: true })` so re-running never duplicates documents.
