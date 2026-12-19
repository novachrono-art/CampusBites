# Deployment & Operations Plan — CampusBites

No production accounts, databases, or deployments should be created without explicit project owner approval.

## 1. Environments

| Environment | Runtime | Port | Notes |
| --- | --- | --- | --- |
| **AI Studio Preview** | Single Node.js + Express + Vite middleware | `3000` (managed) | Relative `/api/v1` requests; secrets injected via AI Studio Secrets panel |
| **Local Development** | `npm run dev` (Express + Vite middleware) | `3000` (or `PORT` in `.env`) | Uses local untracked `.env` copied from `.env.example` |
| **Staging (Planned)** | Managed Node.js host (Render/Railway/Fly/Cloud Run) + Atlas M0/M2 | `process.env.PORT` (`8080`) | Dedicated staging DB, Cloudinary folder, sandbox SMTP/SMS |
| **Production (Planned)** | Managed Node.js host (HTTPS) + MongoDB Atlas (M10 recommended) | `process.env.PORT` (`8080`) | Automated Atlas backups, monitoring, Redis when scaling > 1 replica |

## 2. Production Build & Start Flow

Target scripts (introduced in Phase 1):
- Build frontend bundle: `npm run build` (outputs static assets into `dist/`).
- Start production server: `npm start` (`NODE_ENV=production node server/index.js`), which serves `/api/v1/*` and static files from `dist/` with SPA fallback to `dist/index.html`.

## 3. Pre-Deployment Checklist

- [ ] `NODE_ENV=production` configured.
- [ ] All required secrets set (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, Cloudinary, SMTP, SMS).
- [ ] Distinct, high-entropy JWT secrets (`>= 48` random hex bytes each).
- [ ] MongoDB Atlas network access restricted (allowlist host IPs or VPC peering) and dedicated least-privilege DB user created.
- [ ] Indexes synced on startup or migration script (avoid heavy `autoIndex` on massive collections later).
- [ ] `devSeed.js` verified blocked when `NODE_ENV === 'production'`.
- [ ] HTTPS enforced (so `Secure` cookies and HSTS work properly).
- [ ] Reverse proxy trust configured (`app.set('trust proxy', 1)`) so `express-rate-limit` and secure cookies see accurate client IP/protocol.
- [ ] Health endpoint (`GET /api/v1/health`) wired to uptime check.
- [ ] `npm audit --omit=dev` reviewed for high/critical vulnerabilities.
- [ ] Initial Admin account provisioned safely via one-time CLI script (never hardcoded default password).
- [ ] Backups & Atlas restore drill verified.

## 4. Monitoring & Observability

- Structured JSON logs with `requestId`, method, path, status, latency (secrets redacted).
- Alerting on: elevated `5xx` rate, DB connection drops, p95 latency > `500ms`, high `429` spikes on OTP routes (SMS pumping detection).
- MongoDB Atlas Performance Advisor for slow query / missing index detection.

## 5. Rollback Strategy

- Deploy immutable builds/commits; roll back to previous container/release immediately on `5xx` spike or healthcheck failure.
- Keep Mongoose schema changes backward-compatible (additive fields with defaults first, remove deprecated fields only in a subsequent release).
