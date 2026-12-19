# System Architecture — CampusBites

## 1. Architecture Style

CampusBites uses a **modular monolith** architecture:

- One Express.js REST API service (`/api/v1`) serving JSON responses and handling auth, RBAC, validation, business logic, database access, and external service adapters.
- One React + Vite SPA frontend served from the same origin.
- One MongoDB Atlas database accessed exclusively through Mongoose models in `server/models/`.
- Clear internal module boundaries so domains (`auth`, `canteens`, `dishes`, `reviews`, `favorites`, `admin`, `uploads`) can be tested independently and extracted later only if traffic warrants it.

No microservices, message queues, or serverless fragmentation are introduced for the initial 1,000+ user target.

## 2. High-Level Topology

```text
┌────────────────────────────────────────────────────────────────────┐
│  Browser / Mobile Device                                           │
│  React 19 + Vite + React Router + TanStack Query + RHF + Zod       │
└───────────────────────────────┬────────────────────────────────────┘
                                │ Same-origin HTTPS (/api/v1/*)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│  Node.js + Express.js Server (ESM JavaScript)                      │
│  - In dev/AI Studio: Express mounts vite.middlewares (port 3000)   │
│  - In production: Express serves dist/ SPA + /api/v1 (PORT/8080)   │
│                                                                    │
│  Middleware Pipeline:                                              │
│  requestId -> structuredLogger -> helmet -> cors -> rateLimiter -> │
│  json/cookie parsers -> route validators (Zod) -> auth/RBAC ->     │
│  controller -> service -> centralized errorHandler                 │
└───────┬────────────────┬──────────────┬──────────────┬─────────────┘
        │                │              │              │
        ▼                ▼              ▼              ▼
  MongoDB Atlas     Cloudinary      Brevo SMTP     SMS / OTP (Deferred)
  (Mongoose ODM)    (Image CDN)     (Port 587)     (ENABLE_SMS_AUTH=false)
        │
        ▼ (Optional when scaling > 1 instance)
      Redis (distributed rate-limit store & hot read cache)
```

## 3. Repository Layout (Target from Phase 1 Onward)

```text
/
├── AGENTS.md
├── README.md
├── .env.example
├── index.html
├── metadata.json
├── package.json
├── vite.config.ts               # Platform-compatible Vite config (keeps asset copy plugin)
├── docs/                        # Project memory & specifications
├── server/
│   ├── index.js                 # Entry point: validates env, connects DB, starts HTTP server
│   ├── app.js                   # Express app factory (imported by index.js and Supertest)
│   ├── config/
│   │   ├── env.js               # Zod-validated process.env loader + capability flags
│   │   ├── database.js          # Mongoose connection lifecycle & graceful shutdown
│   │   ├── cloudinary.js        # Lazy Cloudinary client (fails safely if unconfigured)
│   │   ├── mailer.js            # Lazy Brevo SMTP Nodemailer adapter (STARTTLS port 587)
│   │   ├── sms.js               # Configurable SMS/OTP provider adapter
│   │   ├── redis.js             # Optional Redis client for scaling
│   │   └── logger.js            # Structured JSON logger with secret redaction
│   ├── middleware/
│   │   ├── requestId.js         # Assigns X-Request-Id
│   │   ├── requestLogger.js     # Logs method, path, status, duration, requestId
│   │   ├── rateLimiter.js       # Global, auth, OTP, and review rate limits
│   │   ├── validate.js          # Zod validation wrapper for body/query/params
│   │   ├── authenticate.js      # Verifies JWT access token, loads minimal user context
│   │   ├── authorize.js         # Role guard (student, canteen_manager, admin)
│   │   ├── canteenAccess.js     # Ensures manager is assigned to target canteenId
│   │   └── errorHandler.js      # Converts AppError/Zod/Mongoose errors to API envelope
│   ├── models/
│   │   ├── User.js
│   │   ├── RefreshToken.js
│   │   ├── VerificationCode.js
│   │   ├── Canteen.js
│   │   ├── Category.js
│   │   ├── Dish.js
│   │   ├── Review.js
│   │   ├── ReviewReport.js
│   │   ├── Favorite.js
│   │   ├── PriceHistory.js
│   │   └── AuditLog.js
│   ├── validators/
│   │   └── *.validator.js       # Zod schemas per domain
│   ├── services/
│   │   └── *.service.js         # Pure business logic & Mongoose data orchestration
│   ├── controllers/
│   │   └── *.controller.js      # Thin HTTP handlers
│   ├── routes/
│   │   ├── index.js             # Mounts /api/v1/* routers
│   │   └── *.routes.js
│   ├── seeds/
│   │   └── devSeed.js           # Idempotent dev seed script (blocked when NODE_ENV=production)
│   └── utils/
│       ├── AppError.js
│       ├── apiResponse.js
│       ├── asyncHandler.js
│       ├── crypto.js
│       └── pagination.js
├── src/
│   ├── main.jsx
│   ├── index.css                # Tailwind v4 + CampusBites design tokens
│   ├── app/
│   │   ├── App.jsx
│   │   ├── router.jsx
│   │   └── queryClient.js
│   ├── components/
│   │   ├── layout/              # Header, BottomNav, Sidebar, PageContainer
│   │   ├── ui/                  # Button, Input, Select, Modal, Skeleton, EmptyState, ErrorState
│   │   └── domain/              # DishCard, CanteenCard, VegIndicator, RatingStars, PriceTag
│   ├── features/
│   │   ├── auth/
│   │   ├── canteens/
│   │   ├── dishes/
│   │   ├── reviews/
│   │   ├── favorites/
│   │   ├── profile/
│   │   ├── manager/
│   │   └── admin/
│   ├── lib/
│   │   ├── apiClient.js         # Relative /api/v1 fetch wrapper + single-flight refresh retry
│   │   ├── formatters.js        # INR currency, IST canteen hours, relative timestamps
│   │   └── devPreviewData.js    # Explicitly labelled dev-only sample preview (never production)
│   └── pages/
└── tests/
    ├── unit/                    # Vitest unit tests (services, validators, utils)
    ├── integration/             # Supertest API tests (against isolated test DB)
    ├── ui/                      # React Testing Library component & form tests
    └── load/                    # k6 scenarios for 1,000+ user traffic profile
```

## 4. Layer Responsibilities

| Layer | Allowed | Forbidden |
| --- | --- | --- |
| **Routes** | Declare HTTP verb, URL, middleware chain, controller | Business logic, DB queries, inline response crafting |
| **Validators** | Zod schemas for params, query, body | Database access, side effects |
| **Middleware** | Request ID, logging, rate limiting, auth, RBAC, canteen ownership, Zod check, error formatting | Domain mutation logic |
| **Controllers** | Read validated input, call service, format HTTP response via `apiResponse` | Mongoose queries, complex conditionals, external SDK calls |
| **Services** | Business rules, transactions, rating recomputation, authorization invariants, external adapter orchestration | Express `req`/`res` objects |
| **Models** | Mongoose schema definitions, indexes, hooks, safe `toJSON` transforms | HTTP logic, calling services |
| **Frontend Features** | TanStack Query hooks, RHF + Zod forms, domain UI components | Direct raw `fetch`, hardcoded secrets, business rules that must live on server |

## 5. Starter Template -> Phase 1 Transition Plan

The initial Google AI Studio starter template contains `src/App.tsx`, `src/main.tsx`, `tsconfig.json`, and `vite.config.ts` (with TypeScript `"lint": "tsc --noEmit"`). Because CampusBites is locked to **JavaScript (not TypeScript)**:

1. In Phase 1, keep `vite.config.ts` intact (preserving the `copy-unbundled-src-assets` plugin and `DISABLE_HMR` handling) while updating `index.html` to load `/src/main.jsx`.
2. Replace `src/main.tsx` and `src/App.tsx` with `src/main.jsx` and `src/app/App.jsx` once Phase 1 begins.
3. Introduce `server/index.js` and `server/app.js` in pure ESM JavaScript using Express 4 + `vite.middlewares` in development.
4. Keep `package.json` scripts aligned with AI Studio runtime:
   - `"dev": "node server/index.js"` (listens on `process.env.PORT || 3000`)
   - `"build": "vite build"`
   - `"start": "NODE_ENV=production node server/index.js"`
5. Do not introduce TypeScript in any `src/` or `server/` module.

## 6. External Integration Degradation Strategy

Every external service exposes an explicit capability check from `server/config/env.js`:

- `isDatabaseConfigured`: `Boolean(env.MONGODB_URI)`
- `isAuthConfigured`: `Boolean(env.JWT_ACCESS_SECRET && env.JWT_REFRESH_SECRET)`
- `isCloudinaryConfigured`: `Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)`
- `isSmtpConfigured`: `Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.SMTP_FROM)` (Brevo SMTP over Nodemailer with enforced STARTTLS on port `587`, `requireTLS: true`, `TLSv1.2+`, exponential retry on transient errors, and zero credential/OTP logging; see `server/services/providers/emailProvider.js` and `emailTemplates.js`)
- `isSmsConfigured`: `Boolean(env.ENABLE_SMS_AUTH && env.SMS_PROVIDER && env.SMS_ACCOUNT_ID && env.SMS_AUTH_TOKEN)` — **deferred for the current MVP due to operational costs.** When `ENABLE_SMS_AUTH` is `false` (default), missing SMS environment variables are ignored (`missing.sms = []`), Twilio/MSG91 provider initialization is skipped, and `/api/v1/auth/otp/*` routes are not mounted. Existing `User.phone`, `VerificationChallenge`, and `smsProvider.js` remain intact for future activation.
- `isRedisConfigured`: `Boolean(env.REDIS_URL)`

Behavior when missing:
- **In `production`**: Server refuses insecure fallbacks. Missing `MONGODB_URI` or JWT secrets logs a fatal structured error and serves `503` on affected endpoints (or exits cleanly if startup checks require it). Missing Cloudinary/SMTP/SMS returns `503 SERVICE_NOT_CONFIGURED` with a safe error message—never fakes success.
- **In `development` (AI Studio preview)**:
  - `/api/v1/health` reports capability booleans **without** exposing any credential values or connection strings.
  - Auth, write operations, uploads, OTP sends, and emails return `503 SERVICE_NOT_CONFIGURED` when credentials are absent.
  - Public browse pages (`Home`, `Explore`, `Canteens`, `Dish Detail`) may display explicitly labelled development-only sample data so UI layout and navigation can be previewed without MongoDB Atlas credentials. A visible notice marks it as non-persistent preview data.

## 7. Scaling Path (1,000 -> 10,000+ Users)

- **At 1,000 users (Launch):** Single Node.js instance, MongoDB Atlas M0/M2+ (recommend M10 for production reliability and backups), compound indexes on hot queries, Cloudinary CDN caching, Express in-memory rate limits.
- **At 5,000–10,000+ users:**
  - Plug `REDIS_URL` into `rateLimiter` store (`rate-limit-redis`) so horizontal replicas share limits.
  - Cache hot public responses (`GET /categories`, `GET /canteens`, `GET /dishes/trending`) in Redis with short TTL (60–300s) and explicit invalidation on manager writes.
  - Move image uploads to signed direct-to-Cloudinary uploads to free Express memory/bandwidth.
  - Monitor slow queries via MongoDB Atlas Performance Advisor and k6 regression runs.
