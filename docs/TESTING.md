# Testing Strategy & Verification Ledger — CampusBites

Only record tests that were **actually executed** and their honest results. Never mark planned tests as passing.

## 1. Testing Stack

| Layer | Tool | Target Scope |
| --- | --- | --- |
| Unit Tests | Vitest | Zod validators, price/trending calculators, IST canteen open/closed logic, crypto helpers, formatting utils |
| API / Integration Tests | Vitest + Supertest | `/api/v1` endpoints, auth flows, refresh token rotation, RBAC (`403` on unassigned canteen), review rating recalculation |
| Frontend Component Tests | Vitest + React Testing Library | `DishCard`, filter bar, RHF+Zod auth/review forms, skeletons, empty/error states, accessibility labels |
| Load Testing | k6 (`tests/load/`) | Public discovery browsing (`1,000+` user profile, ramp to concurrent virtual users), search/filter p95 latency |
| End-to-End Visual Check | Browser verification (Playwright CLI inside AI Studio) | Desktop & mobile (`390px`) key user journeys, DOM snapshots, console/network errors |

## 2. Executed Test Ledger

| Date | Phase | Suite / Command | Result | Notes |
| --- | --- | --- | --- | --- |
| 2026-12-19 | Phase 0 | Planning & documentation only | Not run | No test framework, backend, or application features exist yet. |
| 2026-12-19 | Phase 1 | `npm test` (Vitest) | Passed (7/7) | Initial run failed 1 assertion (`statusCode` redacted by `/code/i`); fixed regex in `server/config/logger.js` and re-ran: 3 files, 7 tests passed. |
| 2026-12-19 | Phase 1 | `npm run lint` (ESLint 10) | Passed (0 errors) | Initial run crashed in `eslint-plugin-react` under ESLint 10; switched to `@eslint/js` + `eslint-plugin-react-hooks` and re-ran cleanly. |
| 2026-12-19 | Phase 1 | `npm run build` (Vite) | Passed | Clean production bundle build. |
| 2026-12-19 | Phase 1 | `bun audit` | Passed (0 vulns) | Checked 502 packages. |
| 2026-12-19 | Phase 1 | `curl` smoke check on `/api/v1/health` and `/api/v1/nonexistent` | Passed | `/health` returned `200 OK` (`status: "degraded"`, `database.state: "unconfigured"`, Helmet & RateLimit headers); `/nonexistent` returned `404 NOT_FOUND` envelope. |
| 2026-12-19 | Phase 1 | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Verified Overview and `/explore` navigation, live `/api/v1/health` panel, 0 console errors/warnings, mobile stacked readiness rows, no horizontal overflow (`scrollWidth: 390`). |
| 2026-12-19 | Phase 2 | `npm test` (Vitest) | Passed (20/20) | 6 test files passed: env (3), logger (2), formatters (2), Mongoose models/indexes (8), ratingMath/paise (3), devSeed safety & dataset validation (2). |
| 2026-12-19 | Phase 2 | `node server/seeds/devSeed.js` (no confirm flag) | Passed (safely aborted) | Exited 1 with warning log; did not connect to or modify any database. |
| 2026-12-19 | Phase 2 | Live MongoDB Atlas index/CRUD test | Not run | `MONGODB_URI` is intentionally blank; run `npm run seed:dev -- --confirm-dev-seed` locally against a dev cluster once configured. |
| 2026-12-19 | UI Cleanup | `npm test`, `npm run lint`, `npm run format:check`, `npm run build` | Passed | Vitest 6/6 files (20/20 tests), ESLint 0 errors, Prettier clean, Vite build succeeded. |
| 2026-12-19 | UI Cleanup | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Verified clean Overview empty state, `/api/v1/health` 200 OK, `/explore` renders 404 cleanly, 0 console errors/warnings, no horizontal overflow (`scrollWidth: 390`). |
| 2026-12-19 | Phase 3 | `npm test` (Vitest + Supertest) | Passed (40/40) | 10 test files passed: env (3), logger (2), formatters (2), models (8), ratingMath (3), devSeed (2), crypto (4), authValidators (6), authorization/CSRF (4), integration auth/session/OTP/RBAC/503 (6). |
| 2026-12-19 | Phase 3 | `bun audit` | Passed (0 vulns) | Checked 534 packages after installing auth dependencies. |
| 2026-12-19 | Phase 3 | `npm run lint`, `npm run format:check`, `npm run build` | Passed | Removed redundant synchronous `setState` in `AuthContext.jsx` effect flagged by `react-hooks/set-state-in-effect`; re-ran cleanly. |
| 2026-12-19 | Phase 3 | `curl` unconfigured smoke checks | Passed | `/api/v1/health` returned `200`; `/api/v1/auth/login` and `/api/v1/users/me` returned `503 SERVICE_NOT_CONFIGURED` cleanly. |
| 2026-12-19 | Phase 3 | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Inspected `/`, `/login` (Email & Mobile OTP tabs + unconfigured error state), `/register`, `/forgot-password`; 0 console errors/warnings, no horizontal overflow, user-safe alert copy with no env var names. |
| 2026-12-19 | Phase 3 | Live MongoDB, SMTP & SMS provider delivery tests | Not run | External credentials are intentionally blank in `.env.example`; test live delivery after configuring secrets. |
| 2026-12-19 | Phase 4 | `npm test`, `npm run lint`, `npm run format:check`, `npm run build` | Passed | Vitest 10/10 files (40/40 tests), ESLint 0 errors, Prettier clean, Vite build succeeded. |
| 2026-12-19 | Phase 4 | Browser check (`playwright-cli`, `1440x900`, `768x1024`, `390x844`) | Passed | Verified `/`, `/explore`, `/canteens`, `/saved`, `/login`, dish detail dialog, save toast, 0 broken images, 0 console errors/warnings, no horizontal overflow across all 3 viewports. Fixed clipped dialog stars, duplicate featured photo, and mobile placeholder truncation, then re-verified. |
| 2026-12-19 | Phase 5 | `npm test` (Vitest + Supertest) | Passed (58/58) | 13 test files passed, adding `canteenHours.test.js` (7), `canteenValidators.test.js` (5), and `canteens.test.js` (6) covering CRUD, archive/restore, search, pagination, manager sync, RBAC, ownership (`403`), and unconfigured `503`. |
| 2026-12-19 | Phase 5 | `npm run lint`, `npm run format`, `npm run build` | Passed | ESLint 0 errors, Prettier clean, Vite production build succeeded. |
| 2026-12-19 | Phase 5 | `curl` unconfigured smoke checks | Passed | `/api/v1/health` returned `200`; `/api/v1/canteens`, `/api/v1/canteens/banyan-courtyard-canteen`, `/api/v1/manager/canteens`, `/api/v1/admin/canteens` all returned `503 SERVICE_NOT_CONFIGURED`. |
| 2026-12-19 | Phase 5 | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Verified `/canteens` live `503` call + labelled sample preview, `Open now` filter (4 -> 3), `/canteens/banyan-courtyard-canteen`, category navigation (`South Indian` 5 -> 2), `/manage/canteens` guest redirect to `/login`, and zero horizontal overflow (`scrollWidth: 390`). |
| 2026-12-19 | Phase 5 | Live MongoDB Atlas canteen CRUD & manager sync test | Not run | `MONGODB_URI` and `JWT_*` remain blank in `.env.example`; exercise end-to-end after configuring secrets. |
| 2026-12-19 | Phase 6 | `npm test` (Vitest + Supertest) | Passed (81/81) | 16 test files passed, adding `imageValidation.test.js` (8), `dishValidators.test.js` (8), and `dishes.test.js` (7) covering public discovery, admin categories, manager dish CRUD, `dishCount` sync, ownership (`403`), Cloudinary upload/replacement/spoof rejection, and unconfigured `503`. |
| 2026-12-19 | Phase 6 | `bun audit --prod` | Passed (0 vulns) | Checked 472 packages after installing `multer`. |
| 2026-12-19 | Phase 6 | `npm run lint`, `npm run format`, `npm run build` | Passed | ESLint 0 errors, Prettier clean, Vite production build succeeded. |
| 2026-12-19 | Phase 6 | `curl` unconfigured smoke checks | Passed | `/api/v1/health` returned `200`; `/api/v1/categories`, `/api/v1/dishes`, `/api/v1/dishes/dish-1`, `/api/v1/uploads/image`, and `/api/v1/manager/canteens/canteen-1/dishes` all returned `503 SERVICE_NOT_CONFIGURED`. |
| 2026-12-19 | Phase 6 | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Verified `/explore` live `503` call + labelled sample preview (14 dishes), `DishDetailDialog` `View dish page` link, `/dishes/dish-1` detail & comparison table, `/manage/canteens/canteen-1/menu` guest redirect to `/login`, and zero horizontal overflow (`overflow: false`). |
| 2026-12-19 | Phase 6 | Live MongoDB Atlas & Cloudinary upload test | Not run | `MONGODB_URI`, `JWT_*`, and `CLOUDINARY_*` remain blank in `.env.example`; exercise end-to-end after configuring secrets. |
| 2026-12-19 | Phase 7 | `npm test` (Vitest + Supertest) | Passed (85/85) | 16 test files passed, adding assertions for `idx_dish_popular`/`idx_dish_newest`/`idx_dish_budget_price`, `minRating` & price-range validator rules, dish/canteen/category search, archived canteen exclusion, and `GET /api/v1/dishes/home` omitting unreviewed dishes from `popular`/`highlyRated`. |
| 2026-12-19 | Phase 7 | `npm run lint`, `npm run format`, `npm run build` | Passed | ESLint 0 errors, Prettier clean, Vite production build succeeded. |
| 2026-12-19 | Phase 7 | `curl` unconfigured smoke checks | Passed | `/api/v1/dishes/home?limit=4&maxBudgetInr=80` and filtered `/api/v1/dishes` returned `503 SERVICE_NOT_CONFIGURED`. |
| 2026-12-19 | Phase 7 | Browser check (`playwright-cli`, `1440x900` & `390x844`) | Passed | Verified all 5 homepage sections on `/`, 5-control desktop filter bar on `/explore`, debounced typing `"Banyan"` syncing URL to `?q=Banyan`, collapsible mobile `Filters` button, and zero horizontal overflow (`overflow: false`). |
| 2026-12-19 | Brevo SMTP Upgrade | `npm test` (Vitest + Supertest) | Passed (94/94) | 17 test files passed; added `tests/unit/emailProvider.test.js` (9 tests) covering Brevo STARTTLS port 587, 4 responsive branded templates, XSS/URL sanitization, transient retries, permanent errors, logger redaction, and `503` unconfigured guard. |
| 2026-12-19 | Brevo SMTP Upgrade | `npm run lint` & `npm run build` | Passed | ESLint 0 errors (removed unused `lastError`), Vite production build succeeded. |
| 2026-12-19 | Brevo SMTP Upgrade | TCP probe to `smtp-relay.brevo.com:587` | Passed (`TCP_OK`) | Host network allows outbound STARTTLS port 587 (sandbox returned `ENOTFOUND`). Live SMTP auth/delivery not tested yet because `SMTP_*` vars are blank. |
| 2026-12-19 | Email-Only MVP Auth | `verifyConnection()` against Brevo SMTP | Passed | `{"ok":true,"port":587,"tlsMode":"starttls"}` using credentials read from `.env.example` (no `.env` file yet; credentials not logged). |
| 2026-12-19 | Email-Only MVP Auth | `npm test` (Vitest + Supertest) | Passed (98/98) | Initial run caught missing `findLatestForUser` in the integration test's in-memory `resetTokenRepo` mock; added it and re-ran cleanly: 17 test files, 98 tests passed (email OTP flow, welcome & security notifications, silent forgot-password cooldown, optional phone field, disabled `/api/v1/auth/otp/*` `404`, `ENABLE_SMS_AUTH` flag). |
| 2026-12-19 | Email-Only MVP Auth | `npm run lint` & `npm run build` | Passed | ESLint 0 errors, Vite build succeeded (`1865 modules transformed`). Leftover-string scan in `src/` found 0 mobile auth / `Coming Soon` references. |
| 2026-12-19 | Live Env & Brevo OTP | Live MongoDB Atlas + Brevo SMTP OTP delivery & workflow script | Passed | Dispatched real `email_verification_otp` email to `tilakbanaa@gmail.com` via Brevo STARTTLS port 587 (`delivered: true`, `attempts: 1`, `messageId` returned; OTP never logged). Exercised full `createAuthService` OTP flow against live MongoDB Atlas (unverified registration, HMAC-SHA-256 hashing, `EMAIL_NOT_VERIFIED` block, `RESEND_COOLDOWN`, `INVALID_OTP` + attempt increment, OTP verify + welcome email trigger, reuse rejection, login JWT/refresh session issuance) and cleaned up all test records. |
| 2026-12-19 | Phase 8 | `npm test` (Vitest + Supertest) | Passed (108/108) | 19 test files passed; initial run caught Bayesian shrinkage nuance where platform mean `C = 4.75` pulled single-5★ above three `(5,5,4)`; added realistic Dish C ratings and reconciliation pass -> 108/108 passed (concurrency, duplicate-review `409`, verified-student RBAC, edit/delete, moderation, drift reconciliation, `top-rated` & `trending`). |
| 2026-12-19 | Phase 8 | `npm run lint` & `npm run build` | Passed | Fixed `react-hooks/set-state-in-effect` in `ReviewForm.jsx`; Vite build succeeded (`1872 modules transformed`). |
| 2026-12-19 | Phase 10 | `npm test` (Vitest + Supertest) | Passed (113/113) | 20 test files passed; added `tests/integration/managerDashboard.test.js` (5 tests) covering cross-canteen `403` isolation, dish/availability/review aggregation math, hidden review exclusion, insufficient-rating flagging, honest `null` unrated average, and private contact exclusion. |
| 2026-12-19 | Phase 10 | `npm run lint` & `npm run build` | Passed | ESLint 0 errors, Vite build succeeded (`1874 modules transformed`). |
| 2026-12-19 | Phase 11 | `npm test` (Vitest + Supertest) | Passed (123/123) | 21 test files passed; added `tests/integration/admin.test.js` (10 tests) covering admin RBAC (`401`/`403`), privilege-escalation/mass-assignment rejection, user search/filter/pagination, role/status changes with session revocation and audit entries, last-active-admin protection (`422`), platform overview/analytics, audit log filtering/pagination, review moderation/reconciliation audit hooks, and admin provisioning validation/creation/duplicate rejection. |
| 2026-12-19 | Phase 11 | `npm run lint` & `npm run build` | Passed | ESLint 0 errors, Vite production build succeeded. |
| 2026-12-19 | Phase 11 | `node server/scripts/provisionAdmin.js --help` | Passed | Printed usage with no default credentials; did not connect to any database. |
| 2026-12-19 | Phase 11 | Browser check of `/admin` console | Not run | No browser session was driven for this phase; verify on desktop and mobile after signing in as an administrator. |

## 3. Planned Test Milestones

- **Phase 1:** Smoke check on `/api/v1/health`, env validator unit checks, frontend build verification (`npm run build`).
- **Phase 2:** Install Vitest & Supertest; unit tests for trending/open-now helpers & Zod query schemas; integration tests for public discovery routes (against isolated test DB or mocked service boundary when MongoDB URI is absent in CI).
- **Phase 3:** React Testing Library tests for `DishCard`, search/filter state sync, price comparison table, empty/error states.
- **Phase 4:** Auth integration tests: email signup/verify, duplicate `409`, wrong password `401`, refresh rotation & reuse detection, OTP attempt lockout, forgot-password enumeration resistance.
- **Phase 5:** Review & favourite tests: one review per `(user, dish)`, edit/delete recalculating `avgRating` & `ratingBreakdown`, cross-user edit rejected `403`, report deduplication.
- **Phase 6:** Manager RBAC tests: unassigned canteen access returns `403`, price update creates `PriceHistory`, invalid upload MIME/size rejected `400`.
- **Phase 7:** Admin tests: non-admin rejected `403`, moderation hide/remove recomputes dish rating and writes `AuditLog`, manager assignment updates access. (Covered in Phase 8/11 tests.)
- **Phase 8:** k6 load test script executed locally against staging/Atlas replica set targeting `1,000+` user profile (read-heavy 85% discovery / 15% auth & review writes).
  - Local command (once script exists): `k6 run tests/load/discovery.js`
