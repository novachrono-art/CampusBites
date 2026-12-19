# CampusBites

CampusBites is a mobile-first campus food discovery, digital menu, price comparison, and dish rating platform for university canteens.

It helps students discover canteens across campus, browse menus with prices in Indian rupees (`₹`) and food photography, compare ratings and prices, read and write dish reviews, discover trending and top-rated items, and save favourite dishes.

**Scope Note:** CampusBites is strictly a food discovery platform—not a food delivery app. It does not include online ordering, shopping carts, payment gateways, delivery tracking, or AI chatbots.

## Current Status

- **Phase 0 (Planning & Documentation):** Complete.
- **Phase 1 (Project Initialisation):** Complete — Express ESM backend, Vite/React/Tailwind JS shell, env validation, MongoDB connection manager, `/api/v1/health`, structured logging, error handling, ESLint/Prettier/Vitest tooling.
- **Business & Auth Features:** Not implemented yet. See [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md) for next phase.

### Scripts
- `npm run dev` — Run Express + Vite middleware server on `PORT` (defaults to `3000`)
- `npm run build` — Build React frontend into `dist/`
- `npm start` — Run Express production server serving `/api/v1` and `dist/`
- `npm test` — Run Vitest unit tests
- `npm run lint` — Run ESLint across `src/`, `server/`, and `tests/`
- `npm run format` / `npm run format:check` — Format or check code with Prettier

## Technology Stack

- **Frontend:** React.js (Vite), JavaScript, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod
- **Backend:** Node.js, Express.js, JavaScript (ESM), REST API (`/api/v1`), Mongoose, JWT, bcrypt, Zod, Helmet, Express Rate Limit
- **Database:** MongoDB Atlas
- **External Services:** Cloudinary (images), SMTP email provider, configurable SMS/OTP provider, optional Redis (`REDIS_URL`)
- **Testing:** Vitest, React Testing Library, Supertest, k6

## Planned Repository Structure

```text
.
├── AGENTS.md                 # Permanent instructions for engineers & AI assistants
├── README.md                 # Project overview and quick start
├── .env.example              # Blank server-side environment template
├── docs/                     # Project memory & engineering documentation
├── server/                   # Express.js modular monolith backend (Phase 1+)
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── seeds/
│   ├── services/
│   ├── utils/
│   └── validators/
├── src/                      # React + Vite frontend (Phase 1+)
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── lib/
│   └── pages/
└── tests/                    # Vitest, Supertest, and k6 load tests (Phase 2+)
```

## Documentation Index

| Document | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Permanent rules, stack, architecture, and workflow |
| [`docs/PRD.md`](docs/PRD.md) | Product requirements, personas, journeys, and roadmap |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System architecture, layering, and AI Studio runtime design |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Mongoose schemas, indexes, relationships, and rating aggregation |
| [`docs/API_CONTRACTS.md`](docs/API_CONTRACTS.md) | `/api/v1` REST API endpoints, envelopes, and RBAC matrix |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Color palette, typography, card spec, and UI discipline |
| [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md) | Current phase, progress, blockers, and next step |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Architecture Decision Records (ADRs) |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Phase-by-phase change history |
| [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) | Environment variables and external service setup guide |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model, auth/OTP design, RBAC, and hardening |
| [`docs/TESTING.md`](docs/TESTING.md) | Testing strategy and executed test ledger |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | AI Studio preview, production deployment, and scaling plan |
| [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md) | Open issues, template constraints, and technical debt |

## Environment Setup

Copy `.env.example` to `.env` for local development (or configure secrets in Google AI Studio's server-side Secrets panel). Never commit `.env` files or place secrets in frontend code.

See [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) for the complete list of variables and which phase requires each service.

## License / Notice

Built incrementally inside Google AI Studio Build mode. Initial starter template currently holds only placeholder frontend files pending Phase 1 implementation.
