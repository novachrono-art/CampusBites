# REST API Contracts — CampusBites (`/api/v1`)

All endpoints are versioned under `/api/v1` and return JSON using a consistent envelope. Keep this document synchronized with actual implemented routes.

> **Status:** `/api/v1/health`, `/api/v1/auth/*`, `/api/v1/users/me*`, `/api/v1/canteens*`, `/api/v1/manager/canteens*`, `/api/v1/manager/canteens/:canteenId/analytics`, `/api/v1/manager/canteens/:canteenId/reviews`, `/api/v1/admin/canteens*`, `/api/v1/categories`, `/api/v1/dishes`, `/api/v1/dishes/home`, `/api/v1/dishes/top-rated`, `/api/v1/dishes/trending`, `/api/v1/dishes/:dishId`, `/api/v1/dishes/:dishId/reviews*`, `/api/v1/reviews/*`, `/api/v1/admin/reviews*`, `/api/v1/admin/ratings/reconcile`, `/api/v1/manager/canteens/:canteenId/dishes`, `/api/v1/manager/dishes/*`, `/api/v1/uploads/image`, `/api/v1/admin/categories*`, `/api/v1/admin/overview`, `/api/v1/admin/analytics`, `/api/v1/admin/users*`, `/api/v1/admin/audit-logs`, and `/api/v1/*` JSON 404 fallback are **implemented** (Phases 1, 3, 5, 6, 7, 8, 10 & 11). All other endpoints below remain **planned specifications**.

## 1. Standard Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```
(`meta` is included on paginated list responses and optional on single-resource responses.)

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid query parameters",
    "details": [
      { "field": "maxPrice", "message": "Must be a positive number" }
    ],
    "requestId": "req_01j..."
  }
}
```

### Standard Error Codes
| HTTP Status | `error.code` | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Zod schema validation failed |
| 401 | `UNAUTHORIZED` | Missing/invalid/expired access token |
| 403 | `FORBIDDEN` | Insufficient role or unassigned canteen access |
| 404 | `NOT_FOUND` | Resource does not exist or is archived |
| 409 | `CONFLICT` | Duplicate email, phone, slug, or review |
| 422 | `INVALID_STATE` | Operation invalid in current entity state |
| 429 | `RATE_LIMITED` | Too many requests |
| 500 | `INTERNAL_ERROR` | Unexpected server error (safe generic message) |
| 503 | `SERVICE_NOT_CONFIGURED` | Required secret/external service missing |

## 2. Authentication Mechanism

- **Access Token:** JWT passed via `Authorization: Bearer <token>` (expiry `15m`). Kept in memory on the frontend (never `localStorage`).
- **Refresh Token:** Opaque cryptographically random token stored hashed in `RefreshToken` collection, sent via `HttpOnly`, `SameSite=Lax` (or `None; Secure` only if required cross-site; default same-origin `Lax`), `Path=/api/v1/auth` cookie (expiry `7d`).
- **CSRF Mitigation:** Because refresh cookie is scoped strictly to `/api/v1/auth` and access tokens use `Authorization` headers, standard CSRF risk is minimized; origin checks also enforced on refresh/logout.

## 3. System Health (Implemented — Phase 1)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | Public | Server liveness, uptime, database state, and safe boolean integration readiness + missing variable **names** only. Never exposes secrets. |

## 4. Public Discovery (Phase 2)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/categories` | Public | **Implemented (Phase 6)** — List active categories ordered by `displayOrder`. |
| GET | `/api/v1/canteens` | Public | **Implemented (Phase 5)** — Paginated active canteens (filters: `q`, `campusZone`, `openNow`, `page`, `limit`). Includes `meta.zones`. Never exposes `managerIds`. |
| GET | `/api/v1/canteens/:idOrSlug` | Public | **Implemented (Phase 5)** — Canteen details, live open/closed calculation, normalized 7-day `weeklySchedule`, menu `categories` summary, and active dishes (`limit` 50). |
| GET | `/api/v1/canteens/:idOrSlug/dishes` | Public | **Implemented (Phase 5)** — Paginated active dishes belonging to the selected canteen (filters: `q`, `category`, `dietaryType`, `availableOnly`, `sort`, `page`, `limit`). |
| GET | `/api/v1/dishes` | Public | **Implemented (Phases 6–7)** — Server-side search (dish name, description, tags, canteen name, category name), filtering (`canteen`, `canteenId`, `category`, `dietaryType`, `availability`, `availableOnly`, `minPriceInr`, `maxPriceInr`, `minRating`), sorting (`rating`\|`popular`\|`price_asc`\|`price_desc`\|`newest`\|`trending`), and bounded pagination (`limit` max 50). Rejects `minPriceInr > maxPriceInr` (`400`), excludes archived canteens, strips `storageRef`. |
| GET | `/api/v1/dishes/home` | Public | **Implemented (Phase 7)** — Homepage discovery feed returning bounded sections (`popular`, `highlyRated`, `budgetFriendly`, `recentDishes`, `canteens`, `categories`, `maxBudgetInr`, `totals`). Query: `limit` (1..12, default 4), `maxBudgetInr` (1..500, default 80). Requires `ratingCount > 0` for `popular` and `highlyRated`. |
| GET | `/api/v1/dishes/trending` | Public | **Implemented (Phase 8)** — Time-decayed trending dishes based on recent visible review activity (`recentReviewCount >= 1`, `limit` max 24). Filters: `canteen`, `category`, `dietaryType`. |
| GET | `/api/v1/dishes/top-rated` | Public | **Implemented (Phase 8)** — Highest-rated dishes ranked by Bayesian weighted score `W = (v*R + m*C)/(v+m)` (`ratingCount >= 1`, `limit` max 24). Filters: `canteen`, `category`, `dietaryType`. |
| GET | `/api/v1/dishes/compare` | Public | Compare similar dishes across canteens. Query: `canonicalKey` or `q`, `dietaryType`, `categoryId` |
| GET | `/api/v1/dishes/:dishId` | Public | **Implemented (Phase 6)** — Full dish detail, optimised imagery, canteen/category metadata, and `comparisons` across canteens matching `canonicalKey`. Strips `storageRef`. |
| GET | `/api/v1/dishes/:dishId/reviews` | Public | **Implemented (Phase 8)** — Paginated visible reviews (`sort`: `newest`\|`oldest`\|`highest`\|`lowest`, `page`, `limit`) + authoritative `summary` (`ratingSum`, `ratingCount`, `averageRating`, `weightedRating`, `ratingBreakdown`, `trendingScore`, `recentReviewCount`, `platformAverageRating`, `priorWeight`). Never exposes author emails/phones. |
| GET | `/api/v1/dishes/:dishId/reviews/me` | Auth | **Implemented (Phase 8)** — Current user's existing review on a dish (or `null`). |

## 5. Authentication & Profile (Implemented — Phase 3)

| Method | Path | Auth | Rate Limit | Description |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/auth/register/email` | Public | Strict | Register with `name`, `email`, `password` -> sends 6-digit email OTP via Brevo SMTP (10m expiry, HMAC-SHA-256 hashed) |
| POST | `/api/v1/auth/verify-email` | Public | Strict | Verify email with `{ email, otp }` (6-digit code, 5-attempt lockout); sends best-effort welcome email |
| POST | `/api/v1/auth/resend-email-verification` | Public | Strict (`emailResendRateLimiter`) | Resend 6-digit email OTP (60s cooldown, anti-enumeration) |
| POST | `/api/v1/auth/login` | Public | Strict | Login with `email` + `password` (blocks unverified email with `403 EMAIL_NOT_VERIFIED`) -> returns access token + sets refresh cookie |
| POST | `/api/v1/auth/otp/request` | Deferred / Disabled | N/A (`404`) | **Deferred (future release due to operational costs).** Not mounted while `ENABLE_SMS_AUTH=false` |
| POST | `/api/v1/auth/otp/verify` | Deferred / Disabled | N/A (`404`) | **Deferred (future release due to operational costs).** Not mounted while `ENABLE_SMS_AUTH=false` |
| POST | `/api/v1/auth/refresh` | Refresh Cookie | Moderate | Rotates refresh token and issues new access token |
| POST | `/api/v1/auth/logout` | Public/Cookie | Moderate | Revokes current refresh token and clears cookie |
| POST | `/api/v1/auth/logout-all` | Auth | Strict | Revokes all refresh tokens for current user + sends best-effort security notification email |
| POST | `/api/v1/auth/forgot-password` | Public | Very Strict | Sends reset link via Brevo SMTP (silent 60s cooldown, generic success to prevent enumeration) |
| POST | `/api/v1/auth/reset-password` | Public | Strict | Resets password using single-use token, revokes existing sessions + sends security notification email |
| GET | `/api/v1/users/me` | Auth | Standard | Current user profile + email verification state + optional mobile number + assigned canteen summaries |
| PATCH | `/api/v1/users/me` | Auth | Standard | Update `name`, `preferredDiet`, `avatarUrl`, or optional `phone` (E.164 or empty; resets `isPhoneVerified` to `false` on change; `409` if linked to another account) |
| PATCH | `/api/v1/users/me/password` | Auth | Strict | Change password (requires `currentPassword`), revokes all sessions + sends security notification email |

## 6. Student Engagement (Phase 5)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/favorites` | Auth | Paginated list of current user's saved dishes with live price/availability |
| POST | `/api/v1/favorites/:dishId` | Auth | Add dish to favourites (idempotent) |
| DELETE | `/api/v1/favorites/:dishId` | Auth | Remove dish from favourites (idempotent) |
| GET | `/api/v1/reviews/me` | Auth | **Implemented (Phase 8)** — Paginated list of reviews authored by current user. |
| POST | `/api/v1/dishes/:dishId/reviews` | Verified Student | **Implemented (Phase 8)** — Create review (`rating`: 1..5 int, `comment` optional max 1,000). Rejects unverified (`403 EMAIL_NOT_VERIFIED`), manager/admin (`403`), and duplicates (`409`). Uses transactions when supported + unique `(userId, dishId)` index. |
| PATCH | `/api/v1/reviews/:reviewId` | Verified Student (Owner) | **Implemented (Phase 8)** — Edit own review, recomputes dish & canteen aggregates inside transaction. |
| DELETE | `/api/v1/reviews/:reviewId` | Student (Owner) | **Implemented (Phase 8)** — Delete own review, recomputes dish & canteen aggregates inside transaction. |
| GET | `/api/v1/admin/reviews` | Admin | **Implemented (Phase 8)** — Moderation queue (`status`: `all`\|`visible`\|`flagged`\|`hidden`\|`removed`). |
| PATCH | `/api/v1/admin/reviews/:reviewId/moderate` | Admin | **Implemented (Phase 8)** — Moderate review status + reason; excludes hidden/removed reviews and recomputes dish & canteen aggregates. |
| POST | `/api/v1/admin/ratings/reconcile` | Admin | **Implemented (Phase 8)** — Recompute authoritative rating/trending aggregates (`dishId?`, `dryRun?`). |
| POST | `/api/v1/reviews/:reviewId/report` | Auth | Report review (`reason`, `details`) for Admin moderation |

## 7. Canteen Manager Console (Phase 6)

All endpoints require `role` in `['canteen_manager', 'admin']` AND (for `canteen_manager`) target canteen must exist in `req.user.assignedCanteenIds`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/manager/canteens` | Manager/Admin | **Implemented (Phase 5)** — Paginated list of canteens assigned to current manager (all active canteens for admin). |
| PATCH | `/api/v1/manager/canteens/:canteenId` | Manager/Admin | **Implemented (Phase 5)** — Update `description`, `campusLocation`, `campusZone`, `openingHours`, `coverImage`, `manualStatus`, `statusNote` on assigned canteens only (`403` otherwise; structural fields rejected `400`). |
| GET | `/api/v1/manager/canteens/:canteenId/dishes` | Manager/Admin | **Implemented (Phase 6)** — List all dishes for an assigned canteen (filters: `q`, `category`, `dietaryType`, `availability`, `status`: `all`\|`active`\|`archived`, `page`, `limit`). Returns `meta.canteen` & `meta.categories`. |
| POST | `/api/v1/manager/canteens/:canteenId/dishes` | Manager/Admin | **Implemented (Phase 6)** — Create dish (`pricePaise` integer `100`–`1,000,000`); verifies canteen ownership and asset ownership, syncs `Canteen.dishCount`. |
| PATCH | `/api/v1/manager/dishes/:dishId` | Manager/Admin | **Implemented (Phase 6)** — Edit dish details, price, dietary type, availability, or imagery; deletes replaced Cloudinary asset (best-effort). |
| PATCH | `/api/v1/manager/dishes/:dishId/quick-status` | Manager/Admin | **Implemented (Phase 6)** — Fast `pricePaise` and/or `availability` update on assigned canteen dish. |
| POST | `/api/v1/manager/dishes/:dishId/archive` | Manager/Admin | **Implemented (Phase 6)** — Soft-archive dish (`isActive: false`) and sync `Canteen.dishCount`. |
| POST | `/api/v1/manager/dishes/:dishId/restore` | Manager/Admin | **Implemented (Phase 6)** — Restore archived dish (`isActive: true`) and sync `Canteen.dishCount`. |
| GET | `/api/v1/manager/canteens/:canteenId/analytics` | Manager/Admin | **Implemented (Phase 10)** — Real MongoDB aggregation pipelines returning active/archived dish counts, available/sold-out/seasonal/unavailable breakdown, visible review total, average rating (`null` if 0 reviews), rating breakdown, and `topRated`/`lowestRated`/`mostReviewed` rankings explicitly flagging dishes with `< minReviews` as `insufficient`. Scoped strictly to assigned canteens (`403` otherwise). |
| GET | `/api/v1/manager/canteens/:canteenId/reviews` | Manager/Admin | **Implemented (Phase 10)** — Paginated visible student reviews for assigned canteen (`dishId?`, `page`, `limit`). Never exposes student email or phone numbers (`403` for unassigned canteens). |
| POST | `/api/v1/uploads/image` | Manager/Admin | **Implemented (Phase 6)** — Upload validated image (`multipart/form-data`, max 5 MB, JPEG/PNG/WebP + magic-byte check) to Cloudinary under `campusbites/canteens/<canteenId>`. Returns `503 SERVICE_NOT_CONFIGURED` if unconfigured. |
| DELETE | `/api/v1/uploads/image` | Manager/Admin | **Implemented (Phase 6)** — Delete Cloudinary asset strictly owned by target canteen (`403` cross-canteen or traversal). |

## 8. Administrator Console (Implemented — Phase 11)

All endpoints require `role === 'admin'`, an active account, and a live database connection (`401` for guests, `403` for non-admins/suspended accounts).

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/admin/overview` | Admin | **Implemented (Phase 11)** — Platform overview counts: users (total/active/suspended/students/managers/admins), canteens, categories, dishes, visible/flagged/moderated reviews, reviews in last 7 days, audit event count. |
| GET | `/api/v1/admin/analytics` | Admin | **Implemented (Phase 11)** — Platform analytics (`limit` 1..20, default 5): users by role/status and last-30-day signups, reviews by moderation status, visible rating average and breakdown, top canteens by reviews, top-rated dishes by Bayesian weighted score. |
| GET | `/api/v1/admin/users` | Admin | **Implemented (Phase 11)** — Paginated/searchable users (`q`, `role`: `all`\|`student`\|`canteen_manager`\|`admin`, `status`: `all`\|`active`\|`suspended`\|`deleted`, `page`, `limit` max 50). Never exposes password hashes. |
| GET | `/api/v1/admin/users/:userId` | Admin | **Implemented (Phase 11)** — Single user detail (`404` if missing). |
| PATCH | `/api/v1/admin/users/:userId` | Admin | **Implemented (Phase 11)** — Update `role` and/or `accountStatus` (`active`\|`suspended`\|`deleted`) with optional `reason` (max 300). Rejects unknown fields (`400`). Blocks demoting/suspending/deleting the last active administrator (`422 INVALID_STATE`). Changing away from `canteen_manager` clears canteen assignments and removes the user from canteen manager lists. Suspending/deleting revokes refresh sessions. Writes `AuditLog`. |
| GET | `/api/v1/admin/canteens` | Admin | **Implemented (Phase 5)** — Paginated list of all canteens (`q`, `campusZone`, `status`: `all`\|`active`\|`archived`). |
| GET | `/api/v1/admin/canteens/managers` | Admin | **Implemented (Phase 5)** — Paginated list of active `canteen_manager` accounts for assignment. |
| POST | `/api/v1/admin/canteens` | Admin | **Implemented (Phase 5)** — Create new canteen (auto-slugifies or validates unique slug, optional `managerIds`). |
| PATCH | `/api/v1/admin/canteens/:canteenId` | Admin | **Implemented (Phase 5)** — Edit any canteen fields (name, slug, location, zone, description, coverImage, hours, manual status). |
| POST | `/api/v1/admin/canteens/:canteenId/archive` | Admin | **Implemented (Phase 5)** — Soft-archive canteen (`isActive: false`, sets `archivedAt`). |
| POST | `/api/v1/admin/canteens/:canteenId/restore` | Admin | **Implemented (Phase 5)** — Restore archived canteen (`isActive: true`, clears `archivedAt`). |
| PUT | `/api/v1/admin/canteens/:canteenId/managers` | Admin | **Implemented (Phase 5)** — Replace assigned managers list with bidirectional `User.assignedCanteenIds` sync. |
| POST | `/api/v1/admin/canteens/:canteenId/managers` | Admin | **Implemented (Phase 5)** — Assign a single active `canteen_manager` user to the canteen. |
| DELETE | `/api/v1/admin/canteens/:canteenId/managers/:userId` | Admin | **Implemented (Phase 5)** — Remove a manager from the canteen and sync `User.assignedCanteenIds`. |
| GET | `/api/v1/admin/categories` | Admin | **Implemented (Phase 6)** — List all categories including archived. |
| POST | `/api/v1/admin/categories` | Admin | **Implemented (Phase 6)** — Create food category (`409` on duplicate slug). |
| PATCH | `/api/v1/admin/categories/:categoryId` | Admin | **Implemented (Phase 6)** — Update name, slug, order, description, or archive flag (`isActive`). |
| GET | `/api/v1/admin/reviews` | Admin | **Implemented (Phase 8)** — Moderation queue (`status`: `all`\|`visible`\|`flagged`\|`hidden`\|`removed`, `page`, `limit` max 50). |
| PATCH | `/api/v1/admin/reviews/:reviewId/moderate` | Admin | **Implemented (Phase 8/11)** — Moderate review status + reason; recomputes dish & canteen aggregates and writes a `review.moderated` audit entry. |
| POST | `/api/v1/admin/ratings/reconcile` | Admin | **Implemented (Phase 8/11)** — Recompute rating/trending aggregates (`dishId?`, `dryRun?`); writes a `ratings.reconciled` audit entry. |
| GET | `/api/v1/admin/reports` | Admin | Moderation queue (`status`: `open`\|`dismissed`\|`action_taken`) — **planned** |
| PATCH | `/api/v1/admin/reports/:reportId` | Admin | Dismiss report or hide/remove target review (recomputes rating + writes `AuditLog`) — **planned** |
| GET | `/api/v1/admin/audit-logs` | Admin | **Implemented (Phase 11)** — Paginated audit trail (`action`, `targetType`: `all`\|`user`\|`review`\|`canteen`\|`category`\|`rating`\|`system`, `actorId`, `page`, `limit` max 50). `meta.actions` lists distinct actions for filters. |

## 9. Role-Based Access Control Summary

| Capability | Guest | Student | Canteen Manager | Admin |
| --- | :---: | :---: | :---: | :---: |
| Browse canteens, dishes, prices, ratings | Yes | Yes | Yes | Yes |
| Manage own profile & favourites | No | Yes | Yes | Yes |
| Create/edit/delete own dish reviews | No | Yes | Yes | Yes |
| Report a review | No | Yes | Yes | Yes |
| Manage assigned canteen dishes & images | No | No | Yes | Yes |
| Manage unassigned canteen dishes | No | No | **No (403)** | Yes |
| Create/archive canteens & assign managers | No | No | No | Yes |
| Manage categories, users, roles | No | No | No | Yes |
| Moderate reviews & view audit logs | No | No | No | Yes |
