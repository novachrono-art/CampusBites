# Project Status — CampusBites

## Summary

- **Current Phase:** Phase 11 — Administrator Dashboard (**Complete**)
- **Completed Phases:** Phase 0 (Planning & Documentation), Phase 1 (Project Initialisation), Phase 2 (Database Engineering), UI Cleanup, Phase 3 (Authentication and Authorisation + Brevo Email-Only MVP OTP), Phase 4 (UI and Design System), Phase 5 (Canteen Management), Phase 6 (Dish and Menu Management), Phase 7 (Food Discovery, Search and Filtering), Phase 8 (Ratings, Reviews and Popularity Ranking), Phase 10 (Canteen Manager Dashboard), Phase 11 (Administrator Dashboard)
- **Implementation Status:** Secure administrator console is implemented at `/admin` (role-gated UI) backed by admin-only REST endpoints (`/api/v1/admin/overview`, `/analytics`, `/users`, `/users/:userId`, `/audit-logs`). Includes platform overview and analytics, paginated/filterable user management with role changes and account activation/suspension, canteen creation/management and manager assignment (via the existing admin canteen manager UI linked from the console), category management, review moderation queue with confirmation dialogs, and an audit log viewer. Sensitive operations write `AuditLog` entries (role changes, suspensions/activation, review moderation, rating reconciliation, canteen and category changes, admin provisioning). The last active administrator cannot be demoted, suspended, or deleted (`422 INVALID_STATE`). Initial administrator provisioning uses a documented manual-credentials CLI (`npm run admin:provision`) with no hardcoded accounts or passwords.
- **Next Recommended Phase:** **Favourites (server-backed)** and **Security Hardening / Performance & Load Testing** (remaining hardening pass, Redis adapter, k6 load test, server-backed favourites).

## Completed Deliverables (Phase 11)

- **Audit Trail:** `server/models/AuditLog.js` (indexed `auditlogs` collection) and `server/services/auditLog.service.js`; exported in `server/models/index.js`.
- **Admin Backend:** `server/services/adminRepositories.js` (user search/filter, active-admin counting, session revocation, canteen manager cleanup, audit log pagination, platform overview/analytics aggregations), `server/services/admin.service.js` (last-admin guard, role/status updates, audit writes), `server/controllers/admin.controller.js`, `server/validators/admin.validator.js`, and `server/routes/admin.routes.js` mounted at `/api/v1/admin` behind `requireDatabase + authenticate + requireRoles('admin')`.
- **Audit Hooks:** Review moderation (`review.moderated`) and rating reconciliation (`ratings.reconciled`) in `review.service.js`; canteen lifecycle/manager assignment in `canteen.service.js`; category lifecycle in `dish.service.js`. Admin review router guards are now applied per-route so `/api/v1/admin/*` admin routes compose cleanly.
- **Admin Provisioning Command:** `server/services/adminProvision.service.js` and `server/scripts/provisionAdmin.js` (`npm run admin:provision -- --name ... --email ... --password ...`, or `ADMIN_PROVISION_PASSWORD` env var). Validates strength, hashes with bcrypt cost 12, rejects duplicates (`409`), writes `admin.provisioned` audit entry, never prints or logs the password.
- **Frontend Admin Console:** `src/features/admin/adminApi.js` and `src/pages/AdminConsolePage.jsx` (`/admin`) with tabs for Overview, Analytics, Users (search, role/status filters, pagination, role change and suspend/activate confirmation dialogs), Moderation (status queue, destructive confirmation dialog), Canteens (links to `/manage/canteens` for create/edit/archive/manager assignment), Categories (opens existing category manager), and Audit log (action/target filters, pagination). Added admin console shortcut to `AccountPage.jsx` and admin-only route in `src/app/router.jsx`.
- **Automated Verification:** 21 Vitest files (**123/123 tests passed**), ESLint 0 errors, Vite production build green. Added `tests/integration/admin.test.js` (10 tests) covering RBAC on all admin endpoints, privilege-escalation/mass-assignment rejection, user filtering/pagination, role/status/audit behavior with session revocation, last-active-admin protection, overview/analytics, audit log filtering, review moderation/reconciliation audit hooks, and provisioning validation/creation/duplicate rejection.

## Completed Deliverables (Phase 10)

- **Backend Manager Analytics & Reviews API:**
  - `server/validators/managerDashboard.validator.js` (strict Zod schemas for `canteenId`, `limit` 1..10, `minReviews` 1..50, and review pagination).
  - `server/services/managerDashboardRepositories.js` (real MongoDB `Dish.aggregate` and `Review.aggregate` pipelines with `$facet` rankings, excluding hidden/removed reviews and keeping student contact info private).
  - `server/services/managerDashboard.service.js`, `server/controllers/managerDashboard.controller.js`, `server/routes/managerDashboard.routes.js` mounted under `/api/v1/manager/canteens`.
  - Strict `requireRoles('canteen_manager', 'admin')` + `requireCanteenAccess` ownership guard on both endpoints (`403` for cross-canteen reads).
- **Frontend Responsive Manager Dashboard:**
  - `src/features/manager/managerApi.js` (`useManagerAnalytics`, `useManagerReviews`).
  - `src/pages/ManagerDashboardPage.jsx` (`/manage/canteens/:canteenId/dashboard`) with KPI cards, 3 ranking panels with explicit `"Insufficient ratings"` badges, quick menu management table, paginated student reviews, and direct `DishFormDialog` / `CanteenFormDialog` actions.
  - Registered route in `src/app/router.jsx` and added prominent `Dashboard` button to `src/pages/ManageCanteensPage.jsx`.
- **Automated Verification:** 20 Vitest files (**113/113 tests passed**), ESLint 0 errors, Vite production build green (`1874 modules transformed`).

## Completed Deliverables (Phase 8)

- **Math, Schema & Configuration:**
  - Extended `server/config/env.js` with optional `RATING_PRIOR_WEIGHT` (`5`), `TRENDING_WINDOW_DAYS` (`30`), and `TRENDING_HALF_LIFE_DAYS` (`7`).
  - Upgraded `server/utils/ratingMath.js` with configurable Bayesian `computeRatingStats(sum, count, { priorWeight, priorMean })` and separate time-decayed `computeTrendingScore(reviews, { now, windowDays, halfLifeDays })`.
  - Added `trendingScore`, `recentReviewCount`, and `idx_dish_trending` index in `server/models/Dish.js`; preserved platform-wide `weightedRating` during validation.
- **Backend Review, Moderation, Reconciliation & Ranking API:**
  - `server/validators/review.validator.js` (strict Zod schemas blocking mass assignment and invalid ratings/comments).
  - `server/services/reviewRepositories.js` (Mongoose repos + `withTransaction` with transparent standalone fallback, `returnDocument: 'after'`, authoritative aggregation, and canteen rollup sync).
  - `server/services/review.service.js`, `server/controllers/review.controller.js`, `server/routes/review.routes.js`, `reviewWriteRateLimiter` (`20 req / 15 min`), and CLI reconciliation script `server/scripts/reconcileRatings.js`.
  - Mounted `/api/v1/dishes/:dishId/reviews`, `/api/v1/dishes/:dishId/reviews/me`, `/api/v1/reviews/me`, `/api/v1/reviews/:reviewId` (`PATCH`/`DELETE`), `/api/v1/admin/reviews`, `/api/v1/admin/reviews/:reviewId/moderate`, `/api/v1/admin/ratings/reconcile`, `/api/v1/dishes/top-rated`, and `/api/v1/dishes/trending`.
  - Enforced verified-student-only creation, compound unique `(userId, dishId)` index + `11000` -> `409 CONFLICT` race handling, manager rating lock (`403` & strict dish schema), and admin-only moderation/reconciliation.
- **Frontend Accessible Rating & Review UI:**
  - Updated `src/components/ui/StarRating.jsx` to display `"Not rated yet"` for unrated dishes across the app.
  - Added `src/features/reviews/` (`reviewSchemas.js`, `reviewApi.js`, `RatingSummary.jsx`, `ReviewForm.jsx`, `ReviewList.jsx`).
  - Wired real rating summary histogram, review form (create/edit/delete + accessible confirmation dialog + role/verification states), and paginated review list with Admin moderation modal into `src/pages/DishDetailPage.jsx`.
  - Removed placeholder toast rating input from `src/components/cards/DishDetailDialog.jsx`.
- **Automated Verification:** 19 Vitest files (**108/108 tests passed**), ESLint check passing, Vite production build green (`1872 modules transformed`).

## Completed Deliverables (Phase 7)

- **Database Indexes & Discovery API:**
  - Added compound indexes in `server/models/Dish.js`: `idx_dish_popular` (`{ isActive: 1, ratingCount: -1, weightedRating: -1 }`), `idx_dish_newest` (`{ isActive: 1, createdAt: -1 }`), and `idx_dish_budget_price` (`{ isActive: 1, pricePaise: 1, weightedRating: -1 }`).
  - Extended `listPublicDishesQuerySchema` with `minRating` (`0`..`5`) and cross-field `minPriceInr <= maxPriceInr` validation; added `discoveryHomeQuerySchema` (`limit` 1..12, `maxBudgetInr` 1..500).
  - Upgraded `dishRepositories.js` and `dish.service.js` to scope public discovery queries strictly to active canteens, search across dish name/description/tags plus matching active canteen and category names, enforce `ratingCount > 0` for `minRating`, `popular`, and `highlyRated`, and added `GET /api/v1/dishes/home` returning all 5 bounded homepage sections without loading the full database.
- **Student Discovery Frontend:**
  - Created `src/hooks/useDebounce.js` (300ms debounce hook).
  - Added `useDiscoveryHome` and forwarded `minPriceInr`, `maxPriceInr`, `minRating` in `src/features/dishes/dishApi.js`.
  - Upgraded `src/components/ui/FilterControls.jsx` with price range inputs, minimum rating selector, `Recently added` sort option, inline price-range validation message, and collapsible mobile filter drawer.
  - Upgraded `src/pages/ExplorePage.jsx` with debounced URL-synced search, URL-preserved filter/sort/pagination state, loading skeletons, empty state, and error retry.
  - Upgraded `src/pages/DiscoverPage.jsx` to render all 5 homepage discovery sections with honest empty states when no dishes have been reviewed yet (and dev-only `503` sample preview fallback).
- **Automated Verification:** 16 Vitest files (**85/85 tests passed**), ESLint 0 errors, Vite production build green, `curl` `503` checks, and `playwright-cli` desktop/mobile verification (`?q=Banyan` debounce sync, 5-column desktop filter bar, collapsible mobile filters, `overflow: false`).

## Completed Deliverables (Phase 6)

- **Backend Dish, Category & Cloudinary Module:**
  - `server/utils/imageValidation.js` (JPEG/PNG/WebP magic-byte validation, 5 MB cap, canteen-scoped folder ownership & path-traversal check, Cloudinary `f_auto,q_auto,c_fill` URL optimisation).
  - `server/services/providers/cloudinaryProvider.js` (native `fetch` + SHA-1 signed REST upload/delete; honest `503 SERVICE_NOT_CONFIGURED` when Cloudinary env vars are missing).
  - `server/validators/dish.validator.js` (strict Zod schemas enforcing integer `pricePaise` `100`–`1,000,000`, HTTPS-only `imageUrl`, and blocking mass assignment of ratings, archival status, or `canteenId`).
  - `server/services/dishRepositories.js`, `server/services/dish.service.js`, `server/controllers/dish.controller.js`, `server/routes/dish.routes.js`.
  - Multer `memoryStorage` single-image upload with `MulterError` handling (`400 VALIDATION_ERROR`).
  - Strict canteen ownership checks on every manager read, dish write, and Cloudinary asset deletion; `Canteen.dishCount` synced on create/archive/restore; `storageRef` stripped on public responses; best-effort cleanup of replaced Cloudinary assets.
  - Updated `server/routes/canteen.routes.js` so `managerRouter` applies auth middleware per route, allowing `/api/v1/manager/canteens/:canteenId/dishes` to route cleanly to `managerDishRouter`.
- **Frontend Dish & Menu Management UI:**
  - `src/lib/apiClient.js` (`postForm` helper + user-safe Cloudinary error mapping).
  - `src/features/dishes/dishSchemas.js`, `dishApi.js` (TanStack Query hooks), `DishFormDialog.jsx` (Cloudinary upload/replace/remove, INR price + exact paise preview, dietary & availability controls), `ManageCategoriesDialog.jsx` (admin category CRUD/archive/restore).
  - `src/pages/DishDetailPage.jsx` (`/dishes/:dishId` with large optimised image, price comparison table, save toggle, rating input, and manager shortcut).
  - `src/pages/ManageMenuPage.jsx` (`/manage/canteens/:canteenId/menu` with category tabs, status/availability filters, inline quick price & availability updates, Add/Edit/Archive/Restore dish, and admin Categories button).
  - Wired `ExplorePage.jsx` to `usePublicDishes`, updated `DishCard.jsx` to prefer optimised Cloudinary thumbnails, added `View dish page` link to `DishDetailDialog.jsx`, added `Manage menu` links to `ManageCanteensPage.jsx`, and registered `/dishes/:dishId` and `/manage/canteens/:canteenId/menu` in `src/app/router.jsx`.
- **Automated Verification:** 16 Vitest files (**81/81 tests passed**), `bun audit --prod` (0 vulnerabilities across 472 packages), ESLint 0 errors, Prettier clean, Vite production build green, `curl` `503` checks, and `playwright-cli` desktop/mobile verification.

## Completed Deliverables (Phase 5)

- **Backend Canteen Module:**
  - `server/utils/canteenHours.js` (live open/closed evaluation with overnight shifts & manual overrides, 12h formatting, Monday–Sunday schedule normalization, regex escaping, pagination meta).
  - `server/validators/canteen.validator.js` (strict Zod schemas enforcing HTTPS-only `coverImage.url`, unique `dayOfWeek`, bounded pagination max `50`, and blocking managers from modifying `name`, `slug`, `isActive`, or `managerIds`).
  - `server/services/canteenRepositories.js`, `server/services/canteen.service.js`, `server/controllers/canteen.controller.js`, `server/routes/canteen.routes.js`.
  - Mounted `/api/v1/canteens`, `/api/v1/manager/canteens`, and `/api/v1/admin/canteens` with `createApp` DI overrides for integration testing.
  - Bidirectional sync between `Canteen.managerIds` and `User.assignedCanteenIds`.
- **Frontend Canteen Module:**
  - `src/features/canteens/canteenSchemas.js`, `src/features/canteens/canteenApi.js` (TanStack Query hooks via `apiClient`).
  - `src/features/canteens/CanteenFormDialog.jsx` (create/edit modal with 7-day opening hours editor, Copy Monday helper, HTTPS cover image preview) and `src/features/canteens/ManageManagersDialog.jsx` (search, assign, remove active `canteen_manager` accounts).
  - Connected `CanteensPage.jsx` (`/canteens`), `CanteenDetailPage.jsx` (`/canteens/:slug` with weekly schedule drawer, category navigation tabs, paginated dishes, and role-gated Manage link), and added protected `ManageCanteensPage.jsx` (`/manage/canteens`) plus shortcut card in `AccountPage.jsx`.
  - Updated `SearchBar.jsx` to use `useId()` so simultaneous search inputs (page + modal) maintain unique accessible IDs.

## Completed Deliverables (Phase 3)

- **Crypto & Provider Interfaces:** `server/utils/crypto.js` (bcrypt cost 12, CSPRNG tokens/OTPs, SHA-256, HMAC-SHA-256, constant-time comparison), `server/utils/duration.js`, `server/utils/cookies.js`, `server/services/providers/emailProvider.js` (Brevo SMTP via Nodemailer, STARTTLS port `587`, `requireTLS: true`, `TLSv1.2+`, exponential retry for transient errors), `server/services/providers/emailTemplates.js` (branded responsive HTML + text templates for email verification OTP & link, password reset, welcome email, and account security notifications). `server/services/providers/smsProvider.js` is preserved for future activation but **not initialised** while `ENABLE_SMS_AUTH=false`.
- **Security & Authorisation Middleware:** `validate.js` (Zod), `csrfOriginCheck.js` (Origin/Referer check on cookie routes), `requireConfig.js` (`503 SERVICE_NOT_CONFIGURED`), `authenticate.js` (HS256 JWT + live active-user check), `authorize.js` (`requireRoles`), `canteenAccess.js` (`requireCanteenAccess`), `ownership.js` (`requireOwnerOrAdmin`), and expanded `rateLimiter.js` (auth, email resend, password reset, and extensible OTP limiters keyed by IP + normalized identifier).
- **Validators, Services, Controllers & Routes:** Email-only MVP auth under `/api/v1/auth/*` (9 active endpoints with 6-digit email OTP verification via Brevo SMTP; `/api/v1/auth/otp/request` and `/api/v1/auth/otp/verify` disabled/`404` while `ENABLE_SMS_AUTH=false`) and `/api/v1/users/me*` (3 endpoints, including optional unverified mobile number in profile).
- **Frontend Auth & Account UI:** In-memory access token management, single-flight `/auth/refresh` retry, `AuthContext.jsx`, `ProtectedRoute.jsx`, and email-only `/login`, `/register`, `/verify-email` (6-digit OTP entry + resend cooldown), `/forgot-password`, `/reset-password`, and `/account` (optional mobile number field; no mobile auth tabs or "Coming Soon" placeholders).

## Pending Features

- **Deferred (Future Release — Operational Costs):** Mobile number registration/login and SMS OTP verification (`ENABLE_SMS_AUTH=false`; schemas and `smsProvider.js` retained for future activation)
- Student engagement (Ratings, reviews, report review, server-backed favourites)
- Manager analytics & feedback views
- Optional future models (`ReviewReport`, `PriceHistory`)
- Server-backed student favourites
- Security hardening, query explain tuning, Redis adapter, k6 load testing

## Remaining External Integrations & Required Credentials

1. **MongoDB Atlas:** `MONGODB_URI`
2. **JWT Signing Secrets:** `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (optional: `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY`)
3. **App Origin URL:** `CLIENT_URL` (used for verification/reset links and CSRF origin allowlist)
4. **Cloudinary Image Storage:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
5. **Brevo SMTP Email Delivery:** `SMTP_HOST` (`smtp-relay.brevo.com`), `SMTP_PORT` (`587`, STARTTLS), `SMTP_USER` (Brevo SMTP login), `SMTP_PASSWORD` (Brevo SMTP key), `SMTP_FROM` (verified Brevo sender)
6. **SMS / OTP Provider (Deferred — Not Required for MVP):** Deferred to a future release due to operational costs. Leave `ENABLE_SMS_AUTH=false` (default); `SMS_PROVIDER`, `SMS_ACCOUNT_ID`, `SMS_AUTH_TOKEN`, `SMS_FROM`, and `SMS_VERIFICATION_SERVICE_ID` are validated **only** if `ENABLE_SMS_AUTH=true`.
7. **Redis (optional scaling phase):** `REDIS_URL`

All sensitive credentials were moved out of `.env.example` into the untracked project-root `.env` file (`.gitignore` already ignores `.env*` while keeping `!.env.example`). In this local environment, MongoDB Atlas, JWT secrets, Cloudinary, and Brevo SMTP are configured and verified; `CLIENT_URL` and optional `REDIS_URL` remain blank. See `docs/ENVIRONMENT.md`.

## Known Bugs

None identified. Live Cloudinary image upload has not yet been exercised end-to-end. Note that this workspace has no `.git` directory, so prior Git commit history could not be scanned for previously committed credentials. (Non-blocking deprecation warning from Mongoose 9: `new: true` in `findOneAndUpdate()` -> `returnDocument: 'after'`.)

## Latest Verified Test Results

- `npm test` (Vitest + Supertest): **20 test files passed, 113 tests passed** (adds `managerDashboard.test.js` covering cross-canteen `403` isolation, dish/availability/review aggregation calculations, hidden review exclusion, insufficient-rating flagging, honest `null` unrated average, private contact exclusion, and `400`/`404` handling).
- `npm run lint` (ESLint 10): **Passed (0 errors)**.
- `npm run build` (Vite): **Succeeded** (`1874 modules transformed`).
- `.env` loading & `npm run dev` health probe: **Passed** (`GET http://localhost:8080/api/v1/health` returned `200`, `status: "ok"`, `database.connected: true`, `auth.configured: true`, `cloudinary.configured: true`, `smtp.configured: true`, `sms.enabled: false`).
- MongoDB Atlas connectivity (`.env`): **Passed (`{"connected":true,"state":"connected"}`)**.
- Brevo SMTP `verifyConnection()` & live OTP test dispatch (`.env`): **Passed** (`delivered: true`, `attempts: 1`, full OTP verification lifecycle passed and test records cleaned up).
- See `docs/TESTING.md` for full ledger.
