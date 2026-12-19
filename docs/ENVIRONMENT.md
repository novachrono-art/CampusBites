# Environment Configuration — CampusBites

All credentials are read **exclusively on the server** via `process.env`. Never place secrets in frontend code (`src/`), Vite `VITE_*` variables, logs, API responses, or git commits.

## 1. Where to Configure Secrets

- **Inside Google AI Studio:** Use the server-side **Secrets** panel. AI Studio injects configured secrets into the server runtime automatically.
- **Local Development:** `.env` lives at the **project root** (`./.env`, ignored by `.gitignore`'s `.env*` rule while keeping `!.env.example`). `server/index.js` loads it automatically via `import 'dotenv/config'` before parsing `server/config/env.js`. Keep `.env.example` strictly blank for all sensitive credentials (only safe defaults such as `PORT=8080`, `NODE_ENV=development`, `JWT_ACCESS_EXPIRY=15m`, `JWT_REFRESH_EXPIRY=7d`, `SMTP_PORT=587`, and `ENABLE_SMS_AUTH=false`).
- **Never overwrite** already-configured secrets or commit `.env` files.

## 2. Variable Reference (`.env.example`)

> **Administrator provisioning:** No new environment variable is required for the admin console. The one-time CLI `npm run admin:provision` reads `--name`, `--email`, and `--password` flags, or the optional `ADMIN_PROVISION_PASSWORD` variable (recommended over the flag to keep the password out of shell history). Never commit an admin password or store it in `.env`.

| Variable | Default / Example | Required From | Purpose |
| --- | --- | --- | --- |
| `PORT` | `8080` (AI Studio preview uses `3000`) | Phase 1 | HTTP server listen port. Server honors `process.env.PORT` with dev fallback `3000`. |
| `NODE_ENV` | `development` | Phase 1 | Runtime mode (`development` \| `test` \| `production`). Controls cookie flags, stack hiding, and dev preview guard. |
| `MONGODB_URI` | _(blank)_ | Phase 2 | MongoDB Atlas connection string (`mongodb+srv://...`). Never logged or exposed. |
| `JWT_ACCESS_SECRET` | _(blank)_ | Phase 4 | High-entropy random secret (>= 32 bytes) for signing access JWTs. |
| `JWT_REFRESH_SECRET` | _(blank)_ | Phase 4 | Separate high-entropy secret (>= 32 bytes) for refresh token/HMAC operations. |
| `JWT_ACCESS_EXPIRY` | `15m` | Phase 4 | Access token lifetime (short-lived). |
| `JWT_REFRESH_EXPIRY` | `7d` | Phase 4 | Refresh token lifetime (rotating cookie + DB expiry). |
| `CLOUDINARY_CLOUD_NAME` | _(blank)_ | Phase 6 | Cloudinary account cloud name. |
| `CLOUDINARY_API_KEY` | _(blank)_ | Phase 6 | Cloudinary server-side API key. |
| `CLOUDINARY_API_SECRET` | _(blank)_ | Phase 6 | Cloudinary server-side API secret. |
| `SMTP_HOST` | _(blank)_ | Phase 4 | Brevo SMTP relay hostname (`smtp-relay.brevo.com`). Configured via AI Studio Secrets or local `.env`. |
| `SMTP_PORT` | `587` | Phase 4 | SMTP port (`587` with enforced STARTTLS via `requireTLS: true`; `465` implicit TLS fallback). |
| `SMTP_USER` | _(blank)_ | Phase 4 | Brevo SMTP login username (from Brevo -> SMTP & API -> SMTP). |
| `SMTP_PASSWORD` | _(blank)_ | Phase 4 | Brevo SMTP key (generated in Brevo -> SMTP & API -> SMTP). |
| `SMTP_FROM` | _(blank)_ | Phase 4 | Verified Brevo sender email (e.g., `CampusBites <no-reply@example.edu>`). |
| `ENABLE_SMS_AUTH` | `false` | Deferred (Optional) | Feature flag for mobile/SMS OTP auth. Deferred for the current MVP due to operational costs; leave `false` so missing SMS credentials are ignored and `/api/v1/auth/otp/*` stays disabled. |
| `SMS_PROVIDER` | _(blank)_ | Deferred (Future) | Optional SMS adapter selector (`twilio` or `msg91`). Checked **only** when `ENABLE_SMS_AUTH=true`. |
| `SMS_ACCOUNT_ID` | _(blank)_ | Deferred (Future) | Provider account SID / key ID (not required when `ENABLE_SMS_AUTH=false`). |
| `SMS_AUTH_TOKEN` | _(blank)_ | Deferred (Future) | Provider auth token / API secret (not required when `ENABLE_SMS_AUTH=false`). |
| `SMS_FROM` | _(blank)_ | Deferred (Future) | Approved sender ID / phone number (if provider requires it). |
| `SMS_VERIFICATION_SERVICE_ID` | _(blank)_ | Deferred (Future) | Verification service / template ID (e.g., Twilio Verify SID or MSG91 template ID). |
| `CLIENT_URL` | _(blank)_ | Phase 4 | Allowed origin / base URL for email verification and password reset links. |
| `RATING_PRIOR_WEIGHT` | `5` | Phase 8 (Optional) | Bayesian prior weight (`m`) used in `W = (v * R + m * C) / (v + m)`. |
| `TRENDING_WINDOW_DAYS` | `30` | Phase 8 (Optional) | Rolling window (days) for legitimate reviews included in trending scores. |
| `TRENDING_HALF_LIFE_DAYS` | `7` | Phase 8 (Optional) | Exponential decay half-life (days) for recent reviews in trending scores. |
| `REDIS_URL` | _(blank)_ | Phase 8 (Optional) | Redis connection string for distributed rate limits and read caching when scaling horizontally. |

## 3. Generating Strong JWT Secrets (Locally)

Never ask an assistant to commit generated secrets. Run locally:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Run twice to create distinct values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.

## 4. Validation & Failure Behavior

In Phase 1, `server/config/env.js` will parse `process.env` using Zod:
- Never throws or leaks secret values in error messages — only logs missing variable **names**.
- Exposes safe boolean capability flags (`isDatabaseConfigured`, `isAuthConfigured`, `isCloudinaryConfigured`, `isSmtpConfigured`, `isSmsConfigured`, `isRedisConfigured`).
- Endpoints that depend on unconfigured services return HTTP `503` with `error.code = "SERVICE_NOT_CONFIGURED"` and a clear safe message.
- `/api/v1/health` exposes only booleans, never strings/URIs/keys.

## 5. Brevo SMTP Setup Notes

CampusBites uses **Brevo transactional SMTP** via Nodemailer (`server/services/providers/emailProvider.js`):

- **Host:** `smtp-relay.brevo.com`
- **Port:** `587` (`secure: false`, `requireTLS: true`, `tls.minVersion: 'TLSv1.2'` — enforces STARTTLS with no plaintext downgrade; implicit TLS is used only if `SMTP_PORT=465`)
- **Authentication:** `SMTP_USER` = Brevo SMTP login, `SMTP_PASSWORD` = Brevo SMTP key (not your Brevo account password)
- **Sender:** `SMTP_FROM` must be a verified sender address or domain in Brevo (e.g., `CampusBites <no-reply@your-domain.edu>`)
- **Google AI Studio / Local Secrets:** Leave all `SMTP_*` values blank in `.env.example` and configure them exclusively via Google AI Studio's server-side **Secrets** panel or the untracked project-root `.env` file.
- **Credential Rotation Reminder:** If any non-blank credentials (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_*`, `SMTP_*`) were previously committed, pushed, or shared via `.env.example`, rotate them immediately in their respective provider dashboards.
- **Managed Runtime Fallback Option:** If a managed hosting environment blocks outbound TCP port `587`, replace or supplement the SMTP transport behind the same `emailProvider` interface with **Brevo's HTTPS Transactional Email API** (`POST https://api.brevo.com/v3/smtp/email` over port `443`).

## 6. Starter Template Note

The AI Studio starter `.env.example` originally listed `GEMINI_API_KEY` and `APP_URL`. Because CampusBites does **not** use Gemini API features, `GEMINI_API_KEY` was omitted from `.env.example`. `APP_URL` may still be injected automatically by the AI Studio hosting runtime and can be used as a fallback link base when `CLIENT_URL` is blank.
