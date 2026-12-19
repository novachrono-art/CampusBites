# Known Issues & Starter Template Constraints — CampusBites

## Active Open Items

| ID | Area | Severity | Description | Resolution Plan |
| --- | --- | --- | --- | --- |
| KI-002 | Platform Metadata | Info | `metadata.json` includes `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` and `package.json` includes `@google/genai` by default in AI Studio. | Keep `metadata.json` field for platform compatibility; do **not** use or import `@google/genai` anywhere in CampusBites. |
| KI-004 | Remaining Dependencies | Planned | Component-test dependency (`@testing-library/react`) is not installed yet. | Install when React Testing Library component tests are added. |
| KI-009 | Env PORT=0 in test runner | Info | If the shell sets `PORT=0`, `server/config/env.js` rejects it (valid range starts at `1`) and test imports fail before running. | Run tests with a valid port (`PORT=3000 npm test`); no code change needed. |
| KI-005 | Unconfigured Secrets | Expected | MongoDB Atlas, Cloudinary, SMTP, SMS OTP, and JWT secrets are blank in `.env.example`. | User configures secrets via AI Studio Secrets panel or local `.env` before testing persistent DB, auth, email/OTP, or upload flows. |
| KI-006 | SMS Provider Selection | Low | Production SMS OTP provider (`SMS_PROVIDER`: `twilio` or `msg91`) must be chosen by the project owner. | Provider-agnostic adapters are implemented in `server/services/providers/smsProvider.js`; configure credentials when ready. |
| KI-007 | Email Domain Restriction | Low | Unclear whether student registration should allow any email or only university domain emails. | Currently allows valid email addresses; add domain allowlist check later if required by the university. |
| KI-008 | ESLint 10 React Plugin | Info | `eslint-plugin-react` is installed in `package.json` but throws `contextOrFilename.getFilename is not a function` under ESLint 10. | `eslint.config.js` currently uses `@eslint/js` + `eslint-plugin-react-hooks` cleanly. Re-enable React lint plugin when an ESLint 10–compatible release is available (or remove unused dependency in a later cleanup). |

## Resolved Issues

| ID | Area | Resolution | Phase |
| --- | --- | --- | --- |
| KI-001 | Starter Template JS Migration | Migrated `src/main.tsx` and `src/App.tsx` to `src/main.jsx` and `src/app/App.jsx`; switched `"lint"` to ESLint 10 (`eslint .`). Retained `vite.config.ts` strictly for Vite tooling compatibility. | Phase 1 |
| KI-003 | Port Alignment | `server/config/env.js` defaults `PORT` to `3000` for AI Studio preview and honors explicit `PORT=8080` (or any valid port) in production/local `.env`. | Phase 1 |
