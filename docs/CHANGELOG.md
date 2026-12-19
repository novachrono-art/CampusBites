# Changelog — CampusBites

All notable phase-level changes are recorded here.

## [Phase 11] — Administrator Dashboard — 2026-12-19

### Added
- `AuditLog` Mongoose model (`server/models/AuditLog.js`) with indexes for action, target, actor, and time queries; added to `server/models/index.js`.
- Audit trail service (`server/services/auditLog.service.js`) and audit hooks across review moderation/reconciliation (`review.service.js`), canteen lifecycle/manager assignment (`canteen.service.js`), and category lifecycle (`dish.service.js`).
- Admin backend: `admin.validator.js`, `adminRepositories.js`, `admin.service.js`, `admin.controller.js`, and `admin.routes.js` mounted under `/api/v1/admin` (`/overview`, `/analytics`, `/users`, `/users/:userId`, `/audit-logs`) with strict admin-only auth, `.strict()` Zod validation, last-active-administrator protection (`422 INVALID_STATE`), session revocation on suspension/deletion, and canteen manager cleanup on role change.
- Initial administrator provisioning CLI: `server/services/adminProvision.service.js`, `server/scripts/provisionAdmin.js`, and `npm run admin:provision` (manual credentials only, bcrypt hashed, no hardcoded/default passwords).
- Admin console frontend: `src/features/admin/adminApi.js`, `src/pages/AdminConsolePage.jsx` (`/admin`), admin-only route in `src/app/router.jsx`, and admin console shortcut in `src/pages/AccountPage.jsx` (overview, analytics, users, moderation, canteens, categories, audit log; confirmation dialogs for destructive actions).
- `tests/integration/admin.test.js` covering admin RBAC, privilege-escalation prevention, last-admin protection, audit logging, analytics/overview, moderation audit hooks, and admin provisioning.

### Changed
- Admin review router guards in `server/routes/review.routes.js` now apply per-route so admin routers under `/api/v1/admin` compose without cross-intercepting.
- Updated `docs/SECURITY.md`, `docs/API_CONTRACTS.md`, `docs/DATABASE.md`, `docs/DECISIONS.md` (ADR-015), `docs/TESTING.md`, and `docs/PROJECT_STATUS.md`.

## [Phase 10] — Canteen Manager Dashboard — 2026-12-19

### Added
- Backend manager analytics & reviews API: `server/validators/managerDashboard.validator.js`, `server/services/managerDashboardRepositories.js` (real MongoDB `Dish.aggregate` and `Review.aggregate` pipelines with `$facet` rankings), `server/services/managerDashboard.service.js`, `server/controllers/managerDashboard.controller.js`, and `server/routes/managerDashboard.routes.js`.
- Mounted `GET /api/v1/manager/canteens/:canteenId/analytics` and `GET /api/v1/manager/canteens/:canteenId/reviews` with strict RBAC and `requireCanteenAccess` ownership guards.
- Frontend responsive dashboard: `src/features/manager/managerApi.js` and `src/pages/ManagerDashboardPage.jsx` (`/manage/canteens/:canteenId/dashboard`) with KPI cards, insufficient-rating badges, ranking panels, menu overview table, paginated student reviews, and direct `DishFormDialog` / `CanteenFormDialog` actions.
- Added `Dashboard` link in `src/pages/ManageCanteensPage.jsx` and registered protected route in `src/app/router.jsx`.
- Added `tests/integration/managerDashboard.test.js` (5 tests; suite now 20 files / 113 passing tests).

## [Phase 8] — Ratings, Reviews and Popularity Ranking — 2026-12-19

### Added
- Configurable Bayesian rating prior (`RATING_PRIOR_WEIGHT`) and trending parameters (`TRENDING_WINDOW_DAYS`, `TRENDING_HALF_LIFE_DAYS`) in `server/config/env.js`.
- Time-decayed `computeTrendingScore` and platform-wide Bayesian `computeRatingStats` in `server/utils/ratingMath.js`; added `trendingScore`, `recentReviewCount`, and `idx_dish_trending` to `server/models/Dish.js`.
- Backend review module: `server/validators/review.validator.js`, `server/services/reviewRepositories.js` (with optional MongoDB transactions + standalone fallback), `server/services/review.service.js`, `server/controllers/review.controller.js`, `server/routes/review.routes.js`, `reviewWriteRateLimiter`, and CLI reconciliation script `server/scripts/reconcileRatings.js`.
- Ranking endpoints: `GET /api/v1/dishes/top-rated` (Bayesian `W`) and `GET /api/v1/dishes/trending` (recent visible review activity).
- Frontend accessible review components under `src/features/reviews/`: `reviewSchemas.js`, `reviewApi.js`, `RatingSummary.jsx`, `ReviewForm.jsx`, `ReviewList.jsx`. Wired into `src/pages/DishDetailPage.jsx`.
- Added `tests/unit/reviewValidators.test.js`, expanded `tests/unit/ratingMath.test.js`, and added `tests/integration/reviews.test.js` (19 files / 108 passing tests).

### Changed
- Updated `src/components/ui/StarRating.jsx` to display `"Not rated yet"` for unrated dishes across the app.
- Removed placeholder toast rating input from `src/components/cards/DishDetailDialog.jsx`.
- Updated `docs/DATABASE.md`, `docs/API_CONTRACTS.md`, `docs/DECISIONS.md` (`ADR-014`), `docs/ENVIRONMENT.md`, `docs/PROJECT_STATUS.md`, and `docs/TESTING.md`.

## [Email-Only MVP Auth] — Brevo Email OTP & Defer Mobile/SMS OTP — 2026-12-19

### Changed
- Switched MVP email verification in `auth.service.js`, `auth.validator.js`, `authSchemas.js`, `AuthContext.jsx`, and `VerifyEmailPage.jsx` to 6-digit email OTP verification via Brevo SMTP (10-minute expiry, 60s resend cooldown, 5-attempt lockout, HMAC-SHA-256 hashed in `VerificationChallenge`, OTP excluded from URLs).
- Removed mobile login/registration tabs and SMS OTP screens from `LoginPage.jsx` and `RegisterPage.jsx`; deleted `src/features/auth/PhoneOtpForm.jsx` and removed `/auth/otp/*` entries from `src/lib/apiClient.js`.
- Made mobile number an optional unverified profile field in `updateProfileSchema`, `user.service.js`, and `AccountPage.jsx` (validates E.164 format, rejects duplicates with `409`, resets `isPhoneVerified: false` on change).
- Disabled `/api/v1/auth/otp/request` and `/api/v1/auth/otp/verify` (`404`) and Twilio/SMS provider initialization by default behind `ENABLE_SMS_AUTH=false`; removed mandatory SMS env var validation when disabled while keeping `User.phone`, `VerificationChallenge`, and `smsProvider.js` intact for future activation.
- Updated `tests/integration/auth.test.js` (including `resetTokenRepo.findLatestForUser`), `tests/unit/authValidators.test.js`, and `tests/unit/env.test.js` (17 files / 98 passing tests).
- Updated `AGENTS.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/API_CONTRACTS.md`, `docs/ENVIRONMENT.md`, `docs/DECISIONS.md` (ADR-013), `docs/PROJECT_STATUS.md`, and `docs/TESTING.md`.

## [Brevo SMTP Upgrade] — Transactional Email Delivery — 2026-12-19

### Added
- Created `server/services/providers/emailTemplates.js` with branded, responsive CampusBites HTML and plain-text templates for email verification OTP (and link), password reset, welcome email, and account security notifications.
- Added safe exponential backoff retries (transient socket/`4xx` errors only), socket reset on connection drops, `verifyConnection()` safe diagnostics, and enforced STARTTLS (`requireTLS: true`, `TLSv1.2+`) on port `587` in `server/services/providers/emailProvider.js`.
- Added `emailResendRateLimiter` (`5 req / 15 min / IP+email`) for `/api/v1/auth/resend-email-verification`.
- Added `resetTokenRepo.findLatestForUser` and silent 60s anti-enumeration cooldown on `forgotPassword`.
- Wired best-effort welcome email (after email verification) and account security notifications (after password reset, password change, and logout-all) without altering core auth behavior.
- Added `tests/unit/emailProvider.test.js` (9 tests covering templates, URL sanitization, STARTTLS config, retry/backoff, permanent error handling, `503` unconfigured guard, and logger redaction).

### Changed
- Extended `server/config/logger.js` redaction pattern to cover SMTP host/user/password/from, verification/reset/action URLs, and recipient fields.
- Updated `server/services/health.service.js` integration label to `Brevo SMTP Email Delivery`.
- Updated `docs/ENVIRONMENT.md`, `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, and `docs/TESTING.md`.

## [Phase 7] — Food Discovery, Search and Filtering — 2026-12-19

### Added
- Added compound MongoDB indexes on `Dish`: `idx_dish_popular`, `idx_dish_newest`, and `idx_dish_budget_price`.
- Added `GET /api/v1/dishes/home` returning bounded homepage discovery sections (`popular`, `highlyRated`, `budgetFriendly`, `recentDishes`, `canteens`, `categories`) with `ratingCount > 0` required for popularity and ratings.
- Extended `GET /api/v1/dishes` and `listPublicDishesQuerySchema` with canteen/category name search, `minRating` filtering, cross-field `minPriceInr <= maxPriceInr` validation, and active-canteen scoping.
- Added `src/hooks/useDebounce.js`, `useDiscoveryHome` in `dishApi.js`, price range / minimum rating / recently added controls and collapsible mobile filter drawer in `FilterControls.jsx`.
- Rebuilt `DiscoverPage.jsx` with all 5 homepage discovery sections and honest empty states for unreviewed dishes.
- Upgraded `ExplorePage.jsx` with 300ms debounced search synced to URL query parameters and URL-persisted filters, sorting, and pagination.
- Expanded automated tests to 16 files / 85 passing tests covering discovery indexes, validator bounds, multi-entity search, archived canteen exclusion, and unreviewed homepage gating.

## [Phase 6] — Dish and Menu Management — 2026-12-19

### Added
- Backend dish, category, and image upload module: `server/utils/imageValidation.js`, `server/services/providers/cloudinaryProvider.js`, `server/validators/dish.validator.js`, `server/services/dishRepositories.js`, `server/services/dish.service.js`, `server/controllers/dish.controller.js`, and `server/routes/dish.routes.js`.
- Installed `multer` for authenticated single-image `multipart/form-data` memory uploads (5 MB cap, JPEG/PNG/WebP + magic-byte validation); added `MulterError` handling in `server/middleware/errorHandler.js`.
- Public endpoints: `GET /api/v1/categories`, `GET /api/v1/dishes`, and `GET /api/v1/dishes/:dishId` (with cross-canteen `comparisons`, Cloudinary URL optimisation, and `storageRef` stripped).
- Manager endpoints: `GET/POST /api/v1/manager/canteens/:canteenId/dishes`, `PATCH /api/v1/manager/dishes/:dishId`, `PATCH /api/v1/manager/dishes/:dishId/quick-status`, `POST .../archive`, and `POST .../restore` with strict ownership enforcement and `Canteen.dishCount` sync.
- Upload endpoints: `POST /api/v1/uploads/image` and `DELETE /api/v1/uploads/image` (canteen-scoped folder ownership check, best-effort replaced-asset cleanup, honest `503 SERVICE_NOT_CONFIGURED` when Cloudinary env vars are missing).
- Admin category endpoints: `GET/POST /api/v1/admin/categories` and `PATCH /api/v1/admin/categories/:categoryId`.
- Frontend dish & menu module: `postForm` in `apiClient.js`, `dishSchemas.js`, `dishApi.js`, `DishFormDialog.jsx`, `ManageCategoriesDialog.jsx`, `DishDetailPage.jsx` (`/dishes/:dishId`), and `ManageMenuPage.jsx` (`/manage/canteens/:canteenId/menu`).
- Wired `ExplorePage.jsx` to `/api/v1/dishes` (with dev-only `503` sample fallback), preferred optimised thumbnails in `DishCard.jsx`, added `View dish page` link in `DishDetailDialog.jsx`, and added `Manage menu` links in `ManageCanteensPage.jsx`.
- Added unit and integration tests (`imageValidation.test.js`, `dishValidators.test.js`, `dishes.test.js`), expanding suite to 16 files / 81 passing tests.

### Fixed
- Moved `managerCanteenRouter` auth middleware per-route in `server/routes/canteen.routes.js` so `/api/v1/manager/canteens/:canteenId/dishes` routes cleanly to `managerDishRouter` without running canteen-router middleware first.

## [Phase 5] — Canteen Management — 2026-12-19

### Added
- Backend canteen module: `server/utils/canteenHours.js`, `server/validators/canteen.validator.js`, `server/services/canteenRepositories.js`, `server/services/canteen.service.js`, `server/controllers/canteen.controller.js`, and `server/routes/canteen.routes.js`.
- Public endpoints: `GET /api/v1/canteens`, `GET /api/v1/canteens/:idOrSlug`, and `GET /api/v1/canteens/:idOrSlug/dishes` with search, campus zone, open-now, category, dietary filters, and bounded pagination.
- Manager endpoints: `GET /api/v1/manager/canteens` and `PATCH /api/v1/manager/canteens/:canteenId` (strictly scoped to assigned canteens).
- Admin endpoints: `GET/POST /api/v1/admin/canteens`, `GET /api/v1/admin/canteens/managers`, `PATCH /api/v1/admin/canteens/:canteenId`, `POST .../archive`, `POST .../restore`, and `PUT/POST/DELETE .../managers` with bidirectional `User.assignedCanteenIds` synchronization.
- Frontend canteen module: `canteenSchemas.js`, `canteenApi.js` (TanStack Query), `CanteenFormDialog.jsx` (7-day opening hours editor & HTTPS cover image preview), `ManageManagersDialog.jsx`, and protected `/manage/canteens` page (`ManageCanteensPage.jsx`).
- Connected `/canteens` (`CanteensPage.jsx`) and `/canteens/:slug` (`CanteenDetailPage.jsx`) to real REST APIs with weekly opening hours schedule, menu category navigation tabs, dish filtering, and pagination.
- Added role-aware `Canteen management` shortcut card to `AccountPage.jsx` for `canteen_manager` and `admin` accounts.
- Added unit and integration tests (`canteenHours.test.js`, `canteenValidators.test.js`, `canteens.test.js`), expanding suite to 13 files / 58 passing tests.

### Fixed
- Updated `SearchBar.jsx` to generate unique accessible input IDs with `useId()` when multiple search inputs appear on screen (e.g., modal inside management page).

## [Phase 4] — UI and Design System — 2026-12-19

### Added
- Generated 6 cohesive editorial food and canteen images (`src/assets/images/`) matching CampusBites's warm cream, deep green, and muted orange palette.
- Implemented reusable accessible design system components under `src/components/ui/`: `Button`, `FormField` (`Input`, `Select`, `Textarea`, `DietaryMark`), `StarRating` (`StarRatingDisplay`, keyboard-accessible `StarRatingInput`), `SearchBar`, `FilterControls`, `Skeleton` (`DishCardSkeleton`, `CanteenCardSkeleton`, `GridSkeleton`), `StateDisplay` (`EmptyState`, `ErrorState`, `SampleDataNotice`), `Pagination`, `Dialog`, and `Toast` (`ToastProvider`, `useToast`).
- Implemented `DishCard`, `CanteenCard`, and `DishDetailDialog` (with cross-canteen price comparison and interactive star rating control) with resilient CSS/SVG fallbacks for missing images.
- Added labelled sample preview catalog (`src/features/catalog/sampleCatalog.js`) and client-side preview bookmarking (`src/features/catalog/SavedContext.jsx`).
- Built public discovery pages and routes: `DiscoverPage` (`/`), `ExplorePage` (`/explore` with URL-synced filters/sort/pagination), `CanteensPage` (`/canteens`), `CanteenDetailPage` (`/canteens/:slug`), and `SavedPage` (`/saved`).
- Upgraded `AppShell.jsx` with a strict 3-zone desktop top bar, skip-to-content link, desktop footer, and compact mobile header + 5-tab bottom navigation bar (`120px` combined sticky height, `< 15%` of mobile viewport).

### Removed
- Removed superseded `src/pages/OverviewPage.jsx`.

### Fixed
- Tightened `DishDetailDialog` vertical spacing so dish comparison and 5-star rating controls stay visible above the fold on desktop.
- Replaced duplicate cold coffee featured card on `DiscoverPage` with a balanced full-directory navigation card.
- Shortened `ExplorePage` search placeholder so it fits cleanly on `390px` mobile screens without truncation.

## [Phase 3] — Authentication and Authorisation — 2026-12-19

### Added
- Implemented email/password registration, email verification, resend with 60s cooldown, login, forgot password (anti-enumeration), and single-use password reset with session revocation.
- Implemented mobile OTP request and verification with 60s cooldown, 10-minute expiry, 5-attempt lockout, HMAC-SHA-256 hashing, and configurable Twilio/MSG91 provider adapters (`server/services/providers/smsProvider.js`).
- Implemented SMTP email provider adapter (`server/services/providers/emailProvider.js`) using `nodemailer` with HTML-escaped templates.
- Implemented short-lived HS256 JWT access tokens (`15m`), opaque rotating refresh tokens stored hashed in `RefreshSession` with family-wide reuse detection, HttpOnly refresh cookie scoped to `/api/v1/auth`, and non-sensitive `cb_session=1` boot hint cookie.
- Implemented middleware: `validate.js` (Zod), `csrfOriginCheck.js`, `requireConfig.js` (`503 SERVICE_NOT_CONFIGURED`), `authenticate.js`, `authorize.js` (`requireRoles`), `canteenAccess.js` (`requireCanteenAccess`), `ownership.js` (`requireOwnerOrAdmin`), and expanded IP + account-keyed auth/OTP/reset rate limiters.
- Mounted `/api/v1/auth/*` (11 endpoints) and `/api/v1/users/me*` (3 endpoints) with `cookie-parser` in `server/app.js`.
- Added strict Zod validators (`server/validators/auth.validator.js`, `server/validators/user.validator.js`) blocking self-assigned roles, statuses, or verification flags.
- Added in-memory access token storage and single-flight `/auth/refresh` retry in `src/lib/apiClient.js` plus user-safe error mapping.
- Added `AuthContext.jsx`, `ProtectedRoute.jsx`, `useCountdown.js`, `AuthLayout.jsx`, `PhoneOtpForm.jsx`, and responsive pages: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, and protected `/account`.
- Added unit and Supertest integration tests (`crypto.test.js`, `authValidators.test.js`, `authorization.test.js`, `auth.test.js`) using DI-mocked providers only inside automated tests (40/40 tests passing).

### Changed
- Updated `AppShell.jsx` header right zone to render `Sign in` for guests (hidden on `/login`) and account link for authenticated users.
- Installed `bcrypt`, `jsonwebtoken`, `cookie-parser`, `nodemailer`, `react-hook-form`, `@hookform/resolvers`, and `supertest`.

## [UI Cleanup] — Hide Unfinished Features & Internal Copy — 2026-12-19

### Changed
- Removed phase labels, roadmap cards, technical architecture copy, environment variable names, and inactive/placeholder links from the user-facing interface.
- Simplified `AppShell.jsx` header and footer to show only live branding and removed unimplemented mobile bottom-tab routes.
- Updated `OverviewPage.jsx` to a balanced centered layout backed by `useHealthQuery` with genuine loading skeleton, error retry state, and calm empty state (`No menus published yet`).
- Simplified `src/app/router.jsx` to expose only `/` and `*` (`NotFoundPage.jsx`) until feature routes are implemented and verified.
- Added the permanent "Hide Unfinished Features" rule to `AGENTS.md` and `docs/DESIGN_SYSTEM.md`.

### Removed
- `src/pages/PlaceholderPage.jsx`
- `src/features/system/IntegrationStatusPanel.jsx`

### Unchanged
- All backend endpoints (including `/api/v1/health`), Mongoose models, seed scripts, tests, and planned feature documentation (`docs/PRD.md`, `docs/DATABASE.md`, `docs/API_CONTRACTS.md`) remain intact.

## [Phase 2] — Database Engineering — 2026-12-19

### Added
- Implemented 9 Mongoose models under `server/models/` (`User`, `Canteen`, `Category`, `Dish`, `Review`, `Favourite`, `RefreshSession`, `VerificationChallenge`, `PasswordResetToken`) plus barrel export `server/models/index.js`.
- Added pure schema validators (`server/models/helpers/validators.js`), async referential checks (`server/models/helpers/referentialChecks.js`), and Bayesian rating/paise math (`server/utils/ratingMath.js`).
- Added unique partial indexes for `User.email` and `User.phone`, compound unique `(userId, dishId)` indexes for `Review` and `Favourite`, weighted text & browse/filter/sort/price-compare indexes, and TTL expiry indexes on all 3 auth collections.
- Added fictional development-only seed dataset (`server/seeds/devSeedData.js`: 6 categories, 4 canteens, 18 dishes) and safety-gated idempotent runner (`server/seeds/devSeed.js`, `npm run seed:dev`).
- Added 13 Vitest unit tests (`tests/unit/models.test.js`, `tests/unit/ratingMath.test.js`, `tests/unit/devSeed.test.js`).

### Changed
- Updated `Dish` pricing model to integer paise (`pricePaise`) with `priceInr` virtual.
- Updated `docs/DATABASE.md` and `docs/DECISIONS.md` (ADR-011, ADR-012) to match implemented schemas.
- Added `seed:dev` script to `package.json`.

## [Phase 1] — Project Initialisation — 2026-12-19

### Added
- Express ESM backend skeleton (`server/index.js`, `server/app.js`) mounting Vite middleware in development and serving `dist/` in production.
- Zod environment validator (`server/config/env.js`) with safe boolean capability flags and missing env var names only.
- Mongoose connection manager (`server/config/database.js`) with unconfigured preview mode and graceful shutdown.
- Structured JSON logger (`server/config/logger.js`) with recursive secret redaction.
- Middleware pipeline: request ID, structured request logger, Helmet, CORS allowlist, rate limiter, centralized error handler, and `/api/v1` 404 fallback.
- `GET /api/v1/health` endpoint wired through route, controller, and service layers.
- Frontend foundation in JavaScript/JSX (`src/main.jsx`, `src/app/App.jsx`, `src/app/router.jsx`, `src/app/queryClient.js`, `src/lib/apiClient.js`, `src/lib/formatters.js`).
- Tailwind v4 design tokens (`src/index.css`) with CampusBites palette (`#FAF7F2`, `#1B4332`, `#C86D3B`) and Google Fonts (`Fraunces`, `Plus Jakarta Sans`).
- Responsive `AppShell` (3-zone desktop header, compact mobile header + bottom nav) and live `IntegrationStatusPanel` showing unavailable services honestly.
- ESLint 10 config (`eslint.config.js`), Prettier config (`.prettierrc`, `.prettierignore`), Vitest config (`vitest.config.js`), and 7 unit tests across `tests/unit/`.

### Changed
- Replaced starter `src/App.tsx` and `src/main.tsx` with JS/JSX modules and updated `index.html` script entry to `/src/main.jsx`.
- Updated `package.json` name to `campusbites` and scripts (`dev`, `build`, `start`, `lint`, `format`, `format:check`, `test`).
- Installed Phase 1 packages: `mongoose`, `zod`, `helmet`, `express-rate-limit`, `cors`, `react-router-dom`, `@tanstack/react-query`, `eslint`, `@eslint/js`, `globals`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `prettier`, `vitest`.

### Fixed
- Tightened logger redaction regex so `statusCode` and `errorCode` remain readable while OTP/verification codes and secrets are redacted.
- Switched ESLint config off `eslint-plugin-react` (incompatible with ESLint 10's removed `getFilename` API) to `@eslint/js` + `eslint-plugin-react-hooks`.
- Converted mobile integration readiness view to stacked rows to eliminate horizontal table scrolling on narrow viewports.

## [Phase 0] — Planning & Documentation — 2026-12-19

### Added
- Created `AGENTS.md` with permanent engineering rules, locked MERN stack, architecture boundaries, security rules, and per-phase workflow.
- Created `README.md` with project overview, target structure, and documentation index.
- Created `docs/PRD.md` covering problem statement, roles, functional/non-functional requirements, non-goals, assumptions, and 8-phase roadmap.
- Created `docs/ARCHITECTURE.md` detailing the modular monolith, layer responsibilities, starter-to-Phase-1 JS transition plan, and AI Studio runtime model.
- Created `docs/DATABASE.md` specifying all 11 planned Mongoose schemas, indexes, soft-archive rules, and rating/trending formulas.
- Created `docs/API_CONTRACTS.md` defining `/api/v1` response envelopes, error codes, auth strategy, all planned endpoints, and RBAC matrix.
- Created `docs/DESIGN_SYSTEM.md` defining warm cream, deep green, and muted orange tokens, typography, dish card anatomy, navigation, and accessibility rules.
- Created `docs/PROJECT_STATUS.md`, `docs/DECISIONS.md` (ADR-001 through ADR-010), `docs/ENVIRONMENT.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md`, and `docs/KNOWN_ISSUES.md`.

### Changed
- Replaced `.env.example` with the CampusBites blank server-side environment template (`PORT`, `NODE_ENV`, `MONGODB_URI`, JWT, Cloudinary, SMTP, SMS, `CLIENT_URL`, `REDIS_URL`).
- Updated `metadata.json` (`name` and `description`) and `index.html` (`<title>`, meta description, OpenGraph title/description) for CampusBites.

### Not Changed (Intentionally Deferred to Phase 1)
- No application features, React screens, Express routes, Mongoose models, or npm dependency changes were made.
