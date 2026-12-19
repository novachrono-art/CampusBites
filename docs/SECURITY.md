# Security Architecture & Hardening Plan — CampusBites

## 1. Threat Model Summary

Primary assets to protect:
- Student accounts, credentials, emails, and mobile numbers
- Canteen menu pricing and availability integrity (prevent unauthorized edits)
- Rating and review integrity (prevent spam, duplicate ratings, cross-user edits)
- Server-side secrets (MongoDB URI, JWT secrets, Cloudinary, SMTP, SMS tokens)
- Platform availability (rate limiting against abuse and brute-force attacks)

## 2. Authentication & Session Security

- **Password Hashing:** `bcrypt` with cost factor `12`. Never store, return, or log plaintext passwords or hashes.
- **Access Tokens:** Signed JWT (`HS256` with high-entropy `JWT_ACCESS_SECRET`), `15m` expiry, carried in `Authorization: Bearer <token>` and held **only in memory** on the frontend (never `localStorage`).
- **Refresh Tokens:** Cryptographically random opaque tokens, stored **only as SHA-256 hashes** in `RefreshToken` collection, sent via `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie (`Secure` in production HTTPS).
- **Token Rotation & Reuse Detection:** Every `/auth/refresh` invalidates the presented token and issues a new token in the same `familyId`. Presenting an already-rotated token revokes the entire token family immediately.
- **Logout & Password Reset:** `/auth/logout` revokes the current token; `/auth/logout-all` and password reset revoke all user sessions.
- **No Production Mock Auth:** Missing `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` returns `503 SERVICE_NOT_CONFIGURED`; no hardcoded fallback secrets are permitted.

## 3. Verification & OTP Security

- Email verification tokens, password reset tokens, and SMS OTP codes are stored **only as keyed HMAC/SHA-256 hashes** in `VerificationCode`.
- Short TTL (`10m` for SMS OTP, `60m` for email verification/reset).
- Maximum `5` verification attempts per code before automatic invalidation.
- Single-use (`consumedAt` set atomically on successful verification).
- Strict per-IP and per-target rate limiting on `/auth/otp/request`, `/auth/otp/verify`, and `/auth/forgot-password` to prevent SMS pumping/cost abuse and brute-force guessing.
- `/auth/forgot-password` and `/auth/resend-email-verification` always return generic success messages to prevent account enumeration.

## 4. Authorization (RBAC & Ownership)

All checks run exclusively on the backend (frontend hiding is UX only):

- **Role Guard (`authorize.js`):** Explicit allowlists per route (`student`, `canteen_manager`, `admin`).
- **Canteen Ownership (`canteenAccess.js`):** For every manager mutation/read on a canteen or dish, load the authoritative `canteenId` from the DB (never trust a client-supplied `canteenId` on dish updates) and verify `req.user.assignedCanteenIds.includes(canteenId)`. Admins bypass ownership checks.
- **Review Ownership:** `PATCH /reviews/:id` and `DELETE /reviews/:id` verify `review.userId.equals(req.user._id)`.
- **Mass Assignment Prevention:** Zod validators strip unknown keys; controllers pass explicit allowlisted fields to services (a user can never submit `role: "admin"`, `status: "active"`, `avgRating: 5`, or `assignedCanteenIds`).
- **Suspended Accounts:** Auth middleware rejects `status === 'suspended'` users even if their access token has not yet expired. Suspending, deleting, or changing the role of a user through the admin console also revokes that user's active refresh sessions.
- **Administrator Console (`/api/v1/admin/*`):** Every admin endpoint (overview, analytics, users, audit logs) is guarded by `authenticate` + `requireRoles('admin')` and a live database check. Non-admin roles receive `403`; guests and suspended/deleted accounts receive `401`/`403`.
- **Last Active Administrator Protection:** The backend refuses (`422 INVALID_STATE`) any role change, suspension, or deletion that would leave zero active administrators. The check counts active admins excluding the target and runs before any write.
- **Admin Mass Assignment Prevention:** `PATCH /api/v1/admin/users/:userId` accepts only `role`, `accountStatus`, and optional `reason` via `.strict()` Zod validation. Fields such as `isEmailVerified`, `passwordHash`, `assignedCanteenIds`, or unknown keys are rejected (`400`).
- **Initial Administrator Provisioning:** `npm run admin:provision` creates the first admin from manually supplied `--name`, `--email`, and `--password` (or `ADMIN_PROVISION_PASSWORD`). It has no hardcoded or default credentials, rejects passwords under 12 characters or without letters and numbers, hashes with bcrypt cost 12, marks the email verified, refuses duplicate emails (`409`), and writes an `admin.provisioned` audit entry. The password is never logged or echoed.

## 5. Input Validation & Injection Defense

- Every `req.body`, `req.query`, and `req.params` validated with Zod (`.strict()` or explicit field picking).
- Validate MongoDB `ObjectId` parameters before querying to prevent cast errors and weird behavior.
- **NoSQL Injection Prevention:** Reject/sanitize keys starting with `$` or containing `.` from query/body inputs (Zod validation + explicit query object construction — never pass raw `req.query` to `Model.find()`).
- **ReDoS Prevention:** Never build unbounded user-supplied RegExp patterns; prefer MongoDB text indexes or escaped, length-bounded prefix regexes.
- **XSS Prevention:** React escapes rendered text by default. Never use `dangerouslySetInnerHTML` for reviews, dish descriptions, or user profiles.

## 6. HTTP Hardening & Rate Limiting

- **Helmet:** Security headers enabled (`X-Content-Type-Options`, `X-Frame-Options` / frame policy compatible with AI Studio preview iframe in dev, `Referrer-Policy`, `HSTS` in production HTTPS).
- **CORS:** Strict origin allowlist in production (`CLIENT_URL`); same-origin preferred inside AI Studio.
- **Body Size Limits:** `express.json({ limit: '100kb' })` on standard API routes to prevent memory exhaustion.
- **Rate Limits (`express-rate-limit`, Redis-backed in Phase 8):**
  - Global `/api/v1`: e.g., `200 req / 15 min / IP` (tune for campus NAT Wi-Fi — note shared university IPs may require higher limits + per-user keys on auth routes!)
  - Auth login/register: `10 req / 15 min / IP+email`
  - OTP request: `3 req / 10 min / phone` + `10 req / hr / IP`
  - Review create/edit: `20 req / hr / user`
  - Image upload: `20 req / hr / user`

> **Campus NAT Note:** University students frequently share a handful of public egress IPs on campus Wi-Fi. Avoid overly aggressive IP-only global limits; key write/auth limits on `(IP + normalized account/userId)` where safe.

## 7. Image Upload Security (Cloudinary)

- Authenticated `canteen_manager` or `admin` only.
- Enforce max file size (`5 MB`) in memory/stream middleware (`multer` or equivalent).
- Allowlist MIME types (`image/jpeg`, `image/png`, `image/webp`) **and verify magic bytes** server-side.
- Re-encode/strip EXIF metadata via Cloudinary upload transformation options.
- Restrict deletion to assets strictly prefixed under the caller's authorized canteen folder (`campusbites/canteens/<canteenId>/`).

## 8. Logging & Secret Hygiene

- Structured JSON logger automatically redacts keys matching `password`, `passwordHash`, `token`, `authorization`, `cookie`, `otp`, `code`, `secret`, `mongodb_uri`, `apiKey`, `smtp`.
- Never send stack traces, raw Mongoose errors, or internal file paths in API responses (`NODE_ENV=production`).
- Maintain `AuditLog` entries for role changes, suspensions, canteen assignments, review moderation, and dish archiving. Implemented actions include `user.role_changed`, `user.suspended`, `user.activated`, `user.deleted`, `review.moderated`, `ratings.reconciled`, `canteen.created`, `canteen.updated`, `canteen.archived`, `canteen.restored`, `canteen.managers_updated`, `category.created`, `category.updated`, `category.archived`, `category.restored`, and `admin.provisioned`. Entries store actor, role, target type/id, summary, structured metadata, request ID, and timestamp; they are readable only by admins via `GET /api/v1/admin/audit-logs`.
- Audit write failures are logged as warnings and never expose secrets; sensitive mutations still return their result only after the operation succeeds.
- Run `npm audit` periodically before production launch.
