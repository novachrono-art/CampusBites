# Product Requirements Document (PRD) — CampusBites

## 1. Problem Statement

University campuses typically operate multiple independent canteens, hostels' night canteens, and kiosks, each with its own pricing, menu availability, and specialty dishes. Students lack a unified, mobile-friendly platform to:

- Know which canteens are open and where they are located.
- Check dish prices and photos before walking to a canteen.
- Compare the same or similar dish (e.g., masala dosa, cold coffee, paneer roll) across canteens by price and rating.
- Separate genuinely popular, well-rated dishes from overpriced or unavailable ones.
- Remember favourite dishes across visits.

CampusBites solves this with a single, clean food discovery, digital menu, and community rating platform.

## 2. Goals & Success Criteria

### Product Goals
- Let any student (even without logging in) find a dish or canteen in under 3 taps on a mobile screen.
- Maintain trustworthy, real-time menu pricing and availability managed directly by assigned canteen managers.
- Provide fair, moderated dish ratings and written reviews to surface trending and top-rated campus food.
- Support at least **1,000 registered users** at launch with clean scalability to 10,000+.

### Non-Functional Targets (Initial Launch)
- Mobile-first UX optimised for `360px–430px` viewports and responsive up to desktop (`1440px`).
- Public browse endpoints (`GET /canteens`, `GET /dishes`, `GET /dishes/:id`) p95 latency under `300ms` under typical load (indexed MongoDB Atlas queries).
- Zero unauthenticated or cross-tenant writes (100% backend-enforced RBAC and canteen ownership).
- WCAG AA contrast, semantic HTML, keyboard navigation, and accessible labels on all controls.

### Explicit Non-Goals (Out of Scope)
- Online ordering or table reservations.
- Shopping carts, promo codes, or checkout flows.
- Payment gateways, wallets, or financial transactions.
- Delivery tracking or rider management.
- AI chatbots, recommendation assistants, or Gemini API features.

## 3. Target Users & Roles

| Role | Description | Core Capabilities |
| --- | --- | --- |
| **Guest** | Unauthenticated visitor browsing campus food | Browse canteens, explore dishes, view prices/photos/ratings/availability, search, filter, sort, compare prices across canteens |
| **Student** | Verified university student account | Everything Guest can do + register/login (email + password with Brevo email OTP verification), rate & review dishes, edit/delete own reviews, save/unsave favourites, manage profile (optional unverified mobile number) |
| **Canteen Manager** | Staff responsible for one or more specific canteens | Manage **only assigned canteens**, add/edit/archive dishes, toggle availability & update prices, upload photos (Cloudinary), view dish performance & student feedback |
| **Administrator** | Platform owner / student affairs admin | Manage users/roles/status, create/edit/deactivate all canteens, assign/unassign canteen managers, manage global categories, moderate/hide/delete reviews, view platform analytics |

## 4. Core Functional Requirements

### 4.1 Discovery & Home
- Featured / Trending dishes (computed from recent rating volume and quality, e.g. last 30 days weighted score).
- Top-rated dishes across campus.
- Canteen directory showing name, location/block, opening hours, live open/closed indicator derived from schedule + manual status, dish count, and average rating.
- Category navigation (e.g., Breakfast, Meals, Snacks, Fast Food, Beverages, Desserts, South Indian, Chinese — managed dynamically by Admin).

### 4.2 Search, Filter & Price Comparison
- Full-text / keyword search across dish names, descriptions, tags, and canteen names.
- Filter by:
  - Canteen (single or multiple)
  - Category
  - Dietary type (`veg`, `non_veg`, `egg` — UI indicator strictly supports Veg / Non-Veg clearly)
  - Availability (`in_stock` only vs show all)
  - Price range (`minPrice`, `maxPrice` in `₹`)
  - Minimum rating (`3.5+`, `4.0+`, `4.5+`)
- Sort by: Trending, Highest Rated, Price: Low to High, Price: High to Low, Most Reviewed, Recently Added.
- **Price Comparison View**: Group or filter identical/similar dishes (via `canonicalKey` or category/search match) across canteens showing side-by-side price (`₹`), rating, review count, canteen name, and availability.

### 4.3 Dish Detail & Ratings/Reviews
- Dish photograph gallery (primary image required for published dishes or clean neutral fallback placeholder when unuploaded).
- Name, canteen link, category, description, dietary badge, price (`₹`), availability status, average star rating (1 decimal), total ratings count, rating distribution histogram (1★–5★), and favourite toggle.
- Student reviews: 1–5 integer star rating + optional written comment (up to 1,000 chars).
- One active review per `(userId, dishId)` pair — students can edit or delete their own review.
- Rating edits/deletes/moderation immediately recalculate the dish's aggregate rating metrics (`avgRating`, `ratingCount`, `ratingBreakdown`).
- Report review action for students (flags for Admin moderation).

### 4.4 Favourites
- Authenticated students can save and remove dishes from their Favourites list.
- Dedicated Favourites page showing saved dishes with current live price, availability, and rating.
- Favourites persist across devices in MongoDB.

### 4.5 Authentication & Account Management
- Register using **email + password** with **6-digit email OTP verification via Brevo SMTP** (10-minute expiry, 60s resend cooldown, 5-attempt lockout, HMAC-SHA-256 hashed at rest).
- Login via email + password (unverified email accounts blocked until OTP verified).
- Password reset via Brevo SMTP email token (single-use, expiring, hashed at rest, silent 60s cooldown, revokes active sessions).
- Transactional welcome email (on email verification) and account security notifications (password change, password reset, logout-all).
- Profile page: display name, email verification status, optional mobile number (unverified), preferred dietary filter, avatar, change password, active session logout / logout-all.
- Short-lived JWT access token (`15m`) + rotating HttpOnly refresh token (`7d`).
- **Deferred (Future Release):** Mobile number login/registration and SMS OTP verification are deferred because of ongoing SMS gateway operational costs. Existing user/challenge schemas and extensible backend interfaces are preserved behind `ENABLE_SMS_AUTH=false`.

### 4.6 Canteen Manager Console
- View only assigned canteens (attempts to access unassigned canteen IDs return `403 FORBIDDEN`).
- Update canteen operational metadata (hours, temporary closed toggle, contact note, cover image).
- CRUD dishes (soft-archive instead of hard delete to preserve historical reviews).
- Quick inline controls for price updates (`₹`) and availability toggle (`available`, `sold_out`, `seasonal`).
- Upload dish images directly via authenticated backend Cloudinary upload pipeline.
- View dish performance table: average rating, review count, favourites count, recent student feedback, and price-change log.

### 4.7 Administrator Console
- Platform analytics overview: total users, active students, canteens, published dishes, reviews, flagged reviews, top canteens, rating activity trends.
- User management: search users, change roles (`student`, `canteen_manager`, `admin`), suspend/reactivate accounts.
- Canteen management: create, edit, deactivate canteens; assign/remove Canteen Managers.
- Category management: create, rename, reorder, archive dish categories.
- Review moderation queue: inspect reported/flagged reviews, dismiss report, hide review, or remove review (triggers dish rating recompute).
- Audit log viewer for sensitive admin/manager actions (role changes, canteen assignments, review moderation, price changes).

## 5. Key Assumptions

1. **University Context:** Single-university campus initially, with 5–20 canteens and 150–1,000+ dishes. Schema uses `campusCode` optional field later if multi-campus expansion is ever needed (not built now).
2. **Pricing Model:** Flat single-portion integer/decimal price in INR (`₹`) per dish. Optional `portionLabel` (e.g., `"Regular"`, `"Full Plate"`, `"250ml"`) covers size variations cleanly without order-modifier complexity.
3. **Dietary Representation:** `veg` and `non_veg` as primary indicators (standard Indian FSSAI green/red square-with-dot symbol), with optional `egg` mapped clearly as non-veg/eggetarian metadata if needed later.
4. **Canteen Verification:** Canteen Managers are provisioned or promoted by Administrators (no self-serve manager signup) to prevent fraudulent menu edits.
5. **No Real-Time WebSockets Needed at Launch:** Menu availability and reviews refresh via TanStack Query focus/mutation invalidation and sensible stale times. WebSockets are unnecessary complexity for a discovery app at 1,000 users.
6. **External Services Configured by Owner:** MongoDB Atlas, Cloudinary, and Brevo SMTP secrets are supplied by the project owner via environment variables / AI Studio Secrets. Before those secrets are configured, development preview uses explicitly labelled, non-persistent sample data only. SMS/OTP credentials are not required for the current MVP (deferred due to operational costs).
7. **Image Uploads:** Routed through the Express server (validated for MIME type, size limit, and magic bytes) to Cloudinary, or signed Cloudinary direct upload if payload sizes become a concern. Server-side validation is mandatory in either flow.
8. **AI Studio Runtime Adaptation:** Both frontend and Express backend run in one Node.js server process on port `3000` in the AI Studio preview environment, using relative `/api/v1` requests.

## 6. Phased Implementation Roadmap

| Phase | Scope | Key Deliverables |
| --- | --- | --- |
| **Phase 0 (Current)** | Planning & Documentation | `AGENTS.md`, `README.md`, `.env.example`, all `/docs/*` specs, roadmap |
| **Phase 1** | Foundation & Runtime Shell | JS/JSX frontend + Express ESM backend skeleton on port `3000`, env validator, Helmet/rate-limit/logging middleware, `/api/v1/health`, Mongoose connection bootstrap (graceful unconfigured state), Vite + Tailwind design tokens, app shell & responsive navigation |
| **Phase 2** | Database Models, Seeds & Public Discovery API | Mongoose models (`User`, `Canteen`, `Category`, `Dish`, `Review`, `Favorite`, `PriceHistory`, `AuditLog`), indexes, explicit dev seed script, public read APIs (`canteens`, `categories`, `dishes`, `trending`, `compare`), Supertest & Vitest baseline |
| **Phase 3** | Public Discovery Frontend | Mobile-first Home, Explore/Search/Filter, Price Comparison, Canteen Directory, Canteen Detail, Dish Detail pages with skeletons, empty/error states, and explicitly labelled dev sample preview fallback when DB is unconfigured |
| **Phase 4** | Authentication & User Accounts | Email+password registration/login, bcrypt, JWT access + rotating HttpOnly refresh cookies, SMTP email verification & password reset, configurable SMS OTP flow, auth middleware, frontend Login/Register/Verify/Reset/Profile pages |
| **Phase 5** | Student Engagement (Ratings, Reviews & Favourites) | Review CRUD + atomic rating recalculation service, report review flow, Favourites API & UI, Student Profile reviews/favourites management, regression tests |
| **Phase 6** | Canteen Manager Console & Cloudinary Uploads | Canteen ownership RBAC guard, Cloudinary upload service with MIME/size validation, manager dashboard (assigned canteens, dish CRUD, quick price/availability toggle, price history, feedback metrics) |
| **Phase 7** | Administrator Console & Moderation | Admin analytics aggregations, user/role management, canteen & manager assignment CRUD, category management, review moderation queue, audit log viewer |
| **Phase 8** | Hardening, Performance & Load Testing | Security audit, query explain/index tuning, Redis optional rate-limit/cache adapter, Vitest/RTL/Supertest coverage expansion, k6 load testing scripts (`1,000+` user profile), accessibility pass, deployment checklist |

## 7. Open Questions (Non-Blocking for Phase 0)

- Mobile/SMS OTP authentication is deferred to a future release due to operational costs; keep `ENABLE_SMS_AUTH=false` until an SMS provider (e.g., Twilio, MSG91) is budgeted and selected.
- Should student registration restrict email domains to the university domain (e.g., `@university.edu.in`)? Currently designed as configurable (optional allowlist env var if desired in Phase 4).
- Should canteen hours follow IST (`Asia/Kolkata`) strictly? Assumed `Asia/Kolkata` timezone by default.
