# Architecture Decision Records (ADRs) — CampusBites

This document captures significant architectural, technology, and design decisions along with trade-offs.

---

## ADR-001: Modular Monolith over Microservices

- **Status:** Accepted (Phase 0)
- **Context:** Target scale at launch is `1,000+` registered university students across multiple campus canteens, with future scalability headroom.
- **Decision:** Build a single modular monolithic Node.js/Express backend (`/api/v1`) co-hosted with the React/Vite SPA, strictly separated into `routes -> validators -> middleware -> controllers -> services -> models`.
- **Trade-offs:** Simpler deployment, single runtime compatible with AI Studio preview, faster feature iteration, zero distributed transaction overhead. Domain boundaries inside `server/` allow future extraction only if scale demands it.

## ADR-002: JavaScript (ESM) Instead of TypeScript

- **Status:** Accepted (Phase 0)
- **Context:** Project specification explicitly requires JavaScript (not TypeScript) for both frontend and backend. The AI Studio starter template ships with `src/App.tsx`, `src/main.tsx`, `tsconfig.json`, and `vite.config.ts`.
- **Decision:** Author all CampusBites source files in ES Module JavaScript (`.js` / `.jsx`) starting in Phase 1. Keep `vite.config.ts` strictly as Vite's tooling config (preserving the platform asset-copy plugin and `DISABLE_HMR` flag) and use Zod schemas for runtime type validation at API and form boundaries.
- **Trade-offs:** Loses compile-time static type checking, mitigated by strict Zod validation on all API inputs/outputs, forms, and environment config plus Vitest unit tests.

## ADR-003: MongoDB Atlas + Mongoose as Exclusive Persistent Database

- **Status:** Accepted (Phase 0)
- **Context:** CampusBites requires flexible canteen/dish documents (images, opening hours, rating breakdowns, tags) and explicit rejection of Firebase, Supabase, SQL, or `localStorage` as database replacements.
- **Decision:** Use MongoDB Atlas via Mongoose ODM with denormalized rating/count rollups on `Dish` and `Canteen`, compound indexes for hot browse/filter queries, and soft archiving.
- **Trade-offs:** Requires careful atomic recomputation of denormalized metrics on every review/moderation mutation. In return, read queries stay fast and index-backed without expensive multi-table joins.

## ADR-004: Same-Origin Express + Vite Middleware on Port 3000 (AI Studio Preview)

- **Status:** Accepted (Phase 0)
- **Context:** AI Studio's managed preview requires port `3000` and benefits from same-origin relative `/api/v1` calls (avoiding CORS fragility and cookie blocking in preview iframes). `.env.example` sets `PORT=8080` for standard standalone deployments.
- **Decision:** Express server reads `process.env.PORT` (defaulting to `3000` in development/AI Studio preview when unset or overridden by the platform, and honoring `8080` when configured in production). In development, Express mounts Vite middleware; in production, Express serves built static assets from `dist/` and falls back to `dist/index.html` for SPA routes while reserving `/api/v1/*`.
- **Trade-offs:** Slight bootstrap coupling between Express and Vite dev middleware, which eliminates separate proxy configs and enables HttpOnly same-origin refresh cookies cleanly.

## ADR-005: Short-Lived JWT Access Token + Rotating HttpOnly Refresh Cookie

- **Status:** Accepted (Phase 0)
- **Context:** Storing JWTs in `localStorage` exposes accounts to XSS token theft. Long-lived access tokens cannot be revoked cleanly.
- **Decision:** Issue short-lived (`15m`) JWT access tokens held in React memory + opaque (`7d`) rotating refresh tokens stored hashed (SHA-256) in MongoDB `RefreshToken` collection and delivered via `HttpOnly` cookie scoped to `Path=/api/v1/auth`. Support token family reuse detection and `logout-all`.
- **Trade-offs:** Requires a single-flight refresh retry interceptor in `src/lib/apiClient.js` and careful cookie `SameSite`/`Secure` flags across dev vs production HTTPS.

## ADR-006: Denormalized Rating Aggregates & Deterministic Trending Formula

- **Status:** Accepted (Phase 0)
- **Context:** Discovery feeds must sort rapidly by average rating, review count, and trending score without scanning every review document per request.
- **Decision:** Store `avgRating`, `ratingCount`, `ratingBreakdown`, `favoriteCount`, and `trendingScore` directly on `Dish` documents (and rollup stats on `Canteen`), updated server-side whenever a review or moderation status changes.
- **Trade-offs:** Minor write amplification during review submission (acceptable—reads heavily outnumber writes on a food discovery platform).

## ADR-007: Explicit Safe Degradation Without Fake Production Persistence

- **Status:** Accepted (Phase 0)
- **Context:** External secrets (MongoDB, Cloudinary, SMTP, SMS) are supplied by the user outside source control.
- **Decision:** Validate env vars on startup with boolean capability flags. Missing credentials always return explicit `503 SERVICE_NOT_CONFIGURED` on writes, auth, uploads, email, and OTP flows. Only public read discovery screens in `development` mode may render clearly labelled, non-persistent sample preview data so UI work can be inspected before secrets are supplied.
- **Trade-offs:** Requires clear UI messaging for unconfigured integrations rather than hiding missing credentials behind silent mocks.

## ADR-008: Provider-Agnostic SMS/OTP and SMTP Adapters

- **Status:** Accepted (Phase 0)
- **Context:** The exact production SMS OTP vendor and SMTP host are not locked yet.
- **Decision:** Wrap email sending in `server/config/mailer.js` (Nodemailer over SMTP) and mobile OTP in `server/config/sms.js` (adapter keyed by `SMS_PROVIDER`). Store OTP/verification codes only as HMAC/SHA-256 hashes with TTL expiry and max attempt limits.
- **Trade-offs:** Small upfront abstraction layer that avoids rewriting auth services when the user chooses a specific SMS provider.

## ADR-009: No AI / Gemini Features Despite Platform `metadata.json` Field

- **Status:** Accepted (Phase 0)
- **Context:** CampusBites explicitly prohibits AI chatbots and unnecessary Gemini API integrations. The AI Studio template's `metadata.json` includes `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` by default.
- **Decision:** Keep the `metadata.json` capability field untouched purely for platform schema compatibility, but do **not** import or invoke `@google/genai` anywhere in CampusBites source code.
- **Trade-offs:** Unused pre-installed `@google/genai` package remains in starter `package.json` unless removed later after verifying platform compatibility.

## ADR-010: Cross-Canteen Price Comparison via `canonicalKey`

- **Status:** Accepted (Phase 0)
- **Context:** Two canteens may name the same dish `"Masala Dosa"` vs `"Crispy Masala Dosa"`. Exact name matching misses obvious comparisons.
- **Decision:** Include an optional normalized `canonicalKey` on `Dish` (auto-suggested from dish name, editable by Manager/Admin) so `/api/v1/dishes/compare` can cleanly group comparable dishes across canteens by price (`₹`), rating, and availability.
- **Trade-offs:** Requires lightweight curation for best grouping accuracy; falls back to keyword text search when `canonicalKey` is absent.

## ADR-011: Store Dish Prices in Integer Paise (`pricePaise`)

- **Status:** Accepted (Phase 2)
- **Context:** Floating-point rupee amounts risk precision errors in sorting, range filters, and price-difference comparisons.
- **Decision:** Store prices strictly as integer paise (`pricePaise`, `100` to `1,000,000`) on `Dish`, with a `priceInr` virtual (`pricePaise / 100`) and shared `paiseToInr` / `inrToPaise` helpers in `server/utils/ratingMath.js`.
- **Trade-offs:** API/seed inputs must convert rupees to integer paise cleanly, gaining exact integer arithmetic and index comparisons.

## ADR-012: Three Dedicated Auth Collections with TTL Expiry

- **Status:** Accepted (Phase 2)
- **Context:** Combining refresh sessions, OTP challenges, and password reset tokens into a single collection mixes lifecycle semantics and unique index rules.
- **Decision:** Split into `RefreshSession`, `VerificationChallenge`, and `PasswordResetToken`, each with `select: false` hashed secrets, safe `toJSON` stripping, and MongoDB TTL indexes (`expireAfterSeconds: 0`) on `expiresAt`.
- **Trade-offs:** Slightly more model files in exchange for clearer indexes, stricter validation per flow, and automatic cleanup of expired records.

## ADR-013: Email-Only Authentication for MVP (Defer Mobile/SMS OTP)

- **Status:** Accepted (2026-12-19)
- **Context:** Recurring SMS OTP delivery costs (Twilio/MSG91) are unnecessary for the initial campus MVP while Brevo transactional SMTP is already verified and cost-effective.
- **Decision:** Restrict MVP authentication exclusively to email + password with 6-digit email OTP verification via Brevo SMTP (10m expiry, 60s resend cooldown, 5-attempt lockout, HMAC-SHA-256 hashed in `VerificationChallenge`). Remove mobile login/registration tabs and SMS OTP screens from the UI, keep mobile number as an optional unverified profile field, disable `/api/v1/auth/otp/*` endpoints and Twilio initialization by default behind `ENABLE_SMS_AUTH=false`, and remove mandatory SMS environment validation.
- **Trade-offs:** Defers phone-only signup to a future release while eliminating SMS operational costs immediately. Existing MongoDB schemas (`User.phone`, `VerificationChallenge`) and `smsProvider.js` remain intact so mobile OTP can be re-enabled cleanly later without rewriting authentication.

## ADR-014: Platform-Wide Bayesian Ratings & Time-Decayed Trending Score

- **Status:** Accepted (Phase 8)
- **Context:** Raw dish averages let a single 5-star review outrank consistently praised dishes. Trending feeds also need to reward recent genuine student feedback without fabricating buzz for unrated items.
- **Decision:** Recompute `ratingSum`, `ratingCount`, `averageRating`, `ratingBreakdown`, `weightedRating` (`W = (v * R + m * C) / (v + m)` using live platform-wide `C` and configurable `m` via `RATING_PRIOR_WEIGHT`), `recentReviewCount`, and `trendingScore` (30-day rolling window, 7-day exponential half-life, quality multiplier `0.6 + 0.4 * (r / 5)`) inside MongoDB transactions when supported (transparent fallback for standalone dev DBs). Provide both an Admin reconciliation endpoint and CLI script (`server/scripts/reconcileRatings.js`) to detect and repair drift.
- **Trade-offs:** Full aggregation per review write costs slightly more than blind `$inc`, but eliminates drift under retries/concurrency. Trending reflects review activity only (no click/view telemetry yet) and decays on writes or reconciliation runs.

## ADR-015: Administrator Console Security, Auditing & Provisioning

- **Status:** Accepted (Phase 11)
- **Context:** Administrative operations (role changes, account suspension, moderation, canteen/category changes) are high-impact and must be restricted, traceable, and protected from lockout. Hardcoded admin credentials are forbidden.
- **Decision:** Guard every `/api/v1/admin/*` endpoint with live authentication + `requireRoles('admin')` and `.strict()` Zod schemas. Enforce a last-active-administrator invariant in the service layer (`422 INVALID_STATE`) for role demotion, suspension, and deletion. Write `AuditLog` entries (actor, role, action, target, summary, structured metadata, request ID) for all sensitive mutations; audit write failures are logged as warnings. Revoke refresh sessions when an admin suspends/deletes a user. Provision the first admin only through `npm run admin:provision` with manually supplied credentials, bcrypt cost 12, password strength checks, duplicate-email rejection, and an `admin.provisioned` audit entry.
- **Trade-offs:** Last-admin checks and audit writes add extra queries per sensitive mutation, acceptable at campus scale. Audit logs are best-effort on storage failure (the warning is logged) rather than rolling back a completed operation; monitoring log warnings covers this edge case.
