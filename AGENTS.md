# AGENTS.md — CampusBites Permanent Engineering Instructions

Read this file and `docs/PROJECT_STATUS.md` before beginning any phase.

## 1. Project Identity & Scope

- **Name**: CampusBites
- **Purpose**: Mobile-first campus food discovery, digital menu, price comparison, and dish rating platform for university canteens.
- **Target Scale**: Initial baseline of at least 1,000 registered users with horizontal-ready modular monolith architecture.
- **Primary Audience**: University students on mobile devices.
- **Currency**: Indian Rupees (INR, formatted as `₹`).

### Explicit Non-Goals (Never Implement)
- Online ordering or checkout
- Shopping carts
- Payment gateways or financial transactions
- Delivery tracking
- AI chatbots, assistants, or Gemini API integrations

## 2. Locked Technology Stack

Do not silently change any part of this stack.

### Frontend
- React.js (React 19 already installed in starter template)
- Vite
- **JavaScript only (`.js` / `.jsx`)** — do not author application code in TypeScript
- Tailwind CSS (v4 via `@tailwindcss/vite` and `@import "tailwindcss";`)
- React Router
- TanStack Query
- React Hook Form
- Zod

### Backend
- Node.js (ESM `"type": "module"`)
- Express.js (v4)
- **JavaScript only (`.js`)** — do not author backend code in TypeScript
- REST APIs versioned under `/api/v1`
- Mongoose (MongoDB Atlas)
- JWT authentication (short-lived access token + rotating refresh token)
- bcrypt password hashing
- Zod request validation
- Helmet
- Express Rate Limit
- Structured JSON server logging (redacting all secrets, tokens, passwords, OTPs)

### External Services
- MongoDB Atlas (primary and only persistent database — never replace with Firebase, Supabase, SQL, or `localStorage`)
- Cloudinary (dish and canteen image storage)
- Brevo transactional SMTP email provider via Nodemailer (email OTP verification, password reset, welcome, and security notifications)
- Deferred (future release due to operational costs): Configurable mobile OTP / SMS provider (disabled by default via `ENABLE_SMS_AUTH=false`; optional phone field retained in schema/profile without SMS verification)
- Optional Redis (`REDIS_URL`) for distributed rate limiting and caching when scaling beyond one instance

### Testing
- Vitest
- React Testing Library
- Supertest
- k6 (load testing scripts under `tests/load/`)

### Runtime Compatibility
- Run Express + Vite middleware from a single Node.js entry point so the AI Studio managed preview runtime works on port `3000` (honoring `process.env.PORT || 3000` in dev/AI Studio preview, and `8080` when explicitly configured via `PORT` in standalone production).
- Keep frontend API calls same-origin using relative `/api/v1` URLs inside AI Studio.
- Retain `vite.config.ts` and the starter `copy-unbundled-src-assets` plugin if required by the AI Studio bundler. Note that `metadata.json` carries `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` for platform schema compatibility only; CampusBites does **not** use the Gemini API.

## 3. Architecture Rules (Modular Monolith)

Separate concerns strictly across these layers:

- `server/config/` — environment validation, database connection, Cloudinary/SMTP/SMS clients, logger
- `server/routes/` — Express routers mapping HTTP verbs and paths to middleware + controllers
- `server/controllers/` — HTTP concerns only (extract validated input, invoke service, send standardized response)
- `server/services/` — all business logic, Mongoose transactions, rating aggregation, ownership checks
- `server/models/` — Mongoose schemas, indexes, virtuals, and serialization transforms
- `server/middleware/` — auth verification, RBAC, canteen ownership guard, Zod validation, rate limiting, error handler, request ID/logging
- `server/validators/` — Zod schemas for params, query, body
- `server/utils/` — `AppError`, response helpers, pagination helpers, OTP/token crypto helpers, safe formatting
- `server/seeds/` — explicit development-only seed scripts (never auto-run in production)
- `src/app/` — providers, router, query client
- `src/components/` — reusable layout, navigation, UI primitives, cards, skeletons, empty/error states
- `src/features/<feature>/` — feature-scoped API hooks, components, forms, schemas (`auth`, `canteens`, `dishes`, `reviews`, `favorites`, `profile`, `manager`, `admin`)
- `src/pages/` — thin route-level page assemblies
- `src/lib/` — shared API client (`/api/v1`), auth token refresh coordinator, currency/date formatters

### Forbidden Patterns
- Business logic or raw database queries inside controllers or route files
- Direct `fetch` calls scattered inside UI components (route through `src/lib/apiClient.js` + TanStack Query hooks)
- Hardcoded credentials, fallback JWT secrets, or mock production auth
- Auto-falling back to sample data when a production database error occurs
- Returning stack traces, raw Mongoose errors, password hashes, refresh token hashes, or secrets in API responses

## 4. API & Security Conventions

- Base path: `/api/v1`
- Success envelope:
  ```json
  { "success": true, "data": ..., "meta": { ... } }
  ```
- Error envelope:
  ```json
  { "success": false, "error": { "code": "ERROR_CODE", "message": "Human-readable message", "details": [] } }
  ```
- Enforce RBAC (`student`, `canteen_manager`, `admin`) and resource ownership (`assignedCanteenIds`, `review.userId`) exclusively on the backend.
- Every list endpoint must paginate with bounded `limit` (default `20`, max `50`).
- Validate every `req.body`, `req.query`, and `req.params` with Zod before reaching controllers.
- Missing external credentials must fail safely with explicit `503 SERVICE_NOT_CONFIGURED` responses (never fake success for DB writes, OTP sends, emails, or uploads).
- Explicitly labelled development-only sample preview data may be used **only** when `NODE_ENV !== 'production'` and MongoDB is unconfigured, with clear UI labeling indicating it is non-persistent preview data.

## 5. Coding & UI Conventions

- ES Modules (`import` / `export`) everywhere.
- Named exports for utilities, components, and services; default export only where Vite/React routing benefits.
- Descriptive kebab-case filenames or PascalCase for React components (consistent per folder).
- Use `₹` formatting via a single helper (`Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })`).
- Design tokens: warm off-white/cream canvas, deep green primary, muted orange accent, restrained borders, clean typography, mobile-first spacing.
- No emojis in the main interface, no excessive gradients, no glassmorphism, no excessive shadows, no oversized rounded cards, no fake testimonials, no unrequested promotional banners.
- Always implement loading skeletons, meaningful empty states, accessible form labels (`<label>` / `aria-label`), native interactive elements (`<button>`, `<a>`), and clear error states.
- **Hide Unfinished Features (Permanent Rule):** Unfinished, planned, or unverified features must remain completely hidden from the user-facing interface until they are implemented and verified. Never display "Planned Scope", "Coming Soon", "Under Development", implementation phase labels, progress indicators, development roadmaps, technical architecture details, internal documentation, environment variable names, placeholder analytics, fabricated data, or inactive buttons/navigation links in the UI. Keep internal planning and integration checklists exclusively inside `/docs/` and server health endpoints.

## 6. Per-Phase Development Workflow

Before every phase:
1. Read `AGENTS.md`.
2. Read `docs/PROJECT_STATUS.md`.
3. Read the relevant docs (`ARCHITECTURE.md`, `DATABASE.md`, `API_CONTRACTS.md`, `DESIGN_SYSTEM.md`, `DECISIONS.md`).
4. Inspect existing implementation files.
5. Identify dependencies, missing secrets, and blockers.
6. Implement **only** the requested phase.

After every phase:
1. Run available build checks and tests (`npm run build`, unit/integration tests when installed).
2. Fix any errors introduced in the phase.
3. Verify existing functionality has not regressed.
4. Update `docs/PROJECT_STATUS.md`, `docs/CHANGELOG.md`, and any changed spec docs (`DATABASE.md`, `API_CONTRACTS.md`, `TESTING.md`, `DECISIONS.md`, `KNOWN_ISSUES.md`).
5. Report completed and incomplete work honestly.
6. List any credentials the user must configure.
7. Explain how to manually verify the phase.
8. Stop and wait for the next phase prompt.

Never claim a command, test, or integration ran successfully if it did not run or could not execute inside AI Studio. Provide the equivalent local verification command instead.
