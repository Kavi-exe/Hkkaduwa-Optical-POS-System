# Hikkaduwa Opticals — Point of Sale System

A modern, production-ready, **multi-tenant** Point of Sale (POS) System built for optical retail. Each registered store gets its own fully isolated workspace (products, customers, invoices, users, settings) on a shared cloud platform.

Built with React + TypeScript, Node.js + Express + TypeScript, and Prisma. Runs on **PostgreSQL in production** and **SQLite for zero-config local development**.

## Features

- **Multi-tenant SaaS** — self-serve store registration (`/api/auth/register`), strict tenant isolation on every query
- **POS Sales** — fast search/barcode entry, cart, item & invoice discounts, auto-tax from store settings, cash/card/mobile payment, change due
- **Invoices** — server-side pricing (never trust the client), atomic stock decrement, `INV-YYYYMMDD-NNNN` numbering, printable receipts, refunds that restore stock
- **Products** — CRUD with image upload, category/brand, cost vs selling price, reorder levels, low-stock alerts, inventory transactions
- **Customers** — walk-in customers created on the fly; saved customers on demand
- **Reports & Dashboard** — daily/monthly/profit/inventory analytics, best sellers
- **Users & Roles** — admin and cashier roles; guards last active admin
- **Held Sales** — hold and resume incomplete sales (F8)
- **Settings** — store profile, tax rate, receipt footer, data backup export
- **Audit Log** — every meaningful action recorded per store
- **Security** — bcrypt password hashing, JWT auth, Helmet, CORS allow-list, rate limiting (brute-force protection), request logging, production-mode secret validation
- **Keyboard Shortcuts** — F2 (New), F4 (Save), F8 (Held Sales), Esc (Close)

## Tech Stack

| Layer      | Technology                                            |
|------------|-------------------------------------------------------|
| Frontend   | React 18, TypeScript, Vite, Tailwind CSS, Recharts    |
| Backend    | Node.js, Express, TypeScript                          |
| Database   | PostgreSQL (prod) / SQLite (local dev)                |
| ORM        | Prisma                                                |
| Auth       | JWT (JSON Web Tokens)                                 |
| Validation | Zod                                                    |
| Tests      | Vitest + Supertest                                    |
| Tooling    | ESLint, Prettier, Docker, GitHub Actions              |

## Prerequisites

- Node.js 18+ (tested with Node 24)
- npm
- Docker + Docker Compose (only for the containerized production deployment)

## Quick Start (local development)

```bash
# 1. Backend
cd server
npm install
cp ../.env.example .env          # zero-config: uses SQLite
npx prisma migrate dev
npm run prisma:seed
npm run dev                      # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                      # http://localhost:5173
```

Open http://localhost:5173. The seeded demo store is **Hikkaduwa Opticals**:

| Role    | Username | Password   |
|---------|----------|------------|
| Admin   | admin    | admin123   |
| Cashier | cashier  | cashier123 |

> For production, register your own store from the login screen — demo credentials are only shown in development builds.

## Production (PostgreSQL)

The Prisma datasource provider cannot be switched via an environment variable, so the schema defaults to SQLite for local work and is switched to PostgreSQL with a script:

```bash
cd server
npm run db:set postgres     # swaps schema provider, regenerates baseline migration
```

Then set `DATABASE_URL` in `server/.env` to a PostgreSQL connection string:

```
DATABASE_URL="postgresql://user:password@host:5432/dbname?schema=public"
```

Create the schema:

```bash
npx prisma migrate deploy
```

The server refuses to boot in `NODE_ENV=production` unless `JWT_SECRET` is a random value of at least 32 characters and the database is PostgreSQL.

### Docker deployment

```bash
cp docker-compose.env.example .env   # fill in POSTGRES_PASSWORD and JWT_SECRET
docker compose up -d --build
```

- Web app: http://localhost:3000
- API: http://localhost:5000

The API container runs `prisma migrate deploy` automatically on startup, so no manual migration step is needed.

## Scripts

| Command                 | Where   | Description                              |
|-------------------------|---------|------------------------------------------|
| `npm run dev`           | server  | Start API with hot reload                |
| `npm run build`         | server  | Compile TypeScript to `dist/`            |
| `npm start`             | server  | Run compiled API                         |
| `npm run lint`          | server  | ESLint on `src`, `prisma`, `tests`       |
| `npm run format`        | server  | Prettier on `src` and `prisma`           |
| `npm test`              | server  | Integration tests (Vitest + Supertest)   |
| `npm run db:set`        | server  | Switch Prisma provider (sqlite/postgres) |
| `npm run prisma:seed`   | server  | Seed a demo store                        |
| `npm run dev`           | client  | Vite dev server (proxies `/api`)         |
| `npm run build`         | client  | Type-check and production build          |

## Tests

```bash
cd server
npm test
```

The suite runs against an isolated SQLite file (`prisma/test.db`, created and reset automatically). It covers auth, role enforcement, product CRUD, server-side invoice pricing, stock movement, refunds, tenant isolation, store settings/tax, and the audit log.

## API Overview

All endpoints except `/api/health`, `/api/auth/login`, and `/api/auth/register` require a `Bearer` token. Every resource is scoped to the caller's store.

| Method | Endpoint                    | Description                | Access |
|--------|-----------------------------|----------------------------|--------|
| POST   | `/api/auth/register`        | Create store + admin       | Public |
| POST   | `/api/auth/login`           | Sign in                    | Public |
| GET    | `/api/auth/me`              | Current user + store       | JWT    |
| PUT    | `/api/auth/password`        | Change password            | JWT    |
| GET/POST | `/api/products`           | List / create products     | JWT / Admin |
| GET    | `/api/products/low-stock`   | Low-stock products         | JWT    |
| GET/POST | `/api/invoices`           | List / create invoices     | JWT    |
| PUT    | `/api/invoices/:id/refund`  | Refund + restore stock     | Admin  |
| GET/POST | `/api/customers`         | Customers                  | JWT    |
| GET/POST | `/api/categories`        | Categories                 | JWT / Admin |
| GET/POST/PUT/DELETE | `/api/users` | User management          | Admin  |
| GET    | `/api/dashboard/*`          | Dashboard stats & charts   | JWT    |
| GET    | `/api/reports/*`            | Reports                    | Admin  |
| GET/POST/DELETE | `/api/holding`      | Held sales                 | JWT    |
| GET/PUT | `/api/settings`            | Store settings & tax       | JWT / Admin |
| POST    | `/api/settings/reset-dashboard` | Clear all sales analytics (invoices, revenue logs, sale records) and restart invoice numbering. Stock untouched | Admin |
| POST    | `/api/settings/reset-invoices`  | Delete all invoice history and sale records; restart invoice numbering | Admin |
| GET    | `/api/audit`                | Audit log                  | Admin  |
| GET    | `/api/backup`               | Full store data export     | Admin  |
| GET    | `/api/health`               | Health + DB ping           | Public |

## Project Structure

```
hikkaduwa-optical-pos/
  client/                   # React frontend (Vite)
    src/
      pages/               # Login, POS, Products, Invoices, Dashboard, ...
      components/          # Layout, ReceiptTemplate, ui/ primitives
      contexts/            # AuthProvider (user + store)
      lib/                 # API client, utils, types
  server/                  # Express backend
    src/
      routes/              # API route modules
      middleware/          # auth, validate, audit, rate-limit, request-logger
      utils/               # env, errors, logger, schemas, money, pagination, ...
    prisma/
      schema.prisma        # Multi-tenant data model (source of truth)
      seed.ts              # Demo store seed
    tests/                 # Integration tests
    scripts/               # set-db.mjs, prepare-docker.mjs
  docker-compose.yml       # postgres + api + web
  .github/workflows/ci.yml # Lint, build, test pipeline
```

## License

Private — Hikkaduwa Opticals.
