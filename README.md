# Hikkaduwa Opticals - Point of Sale System

A modern, professional Point of Sale (POS) System built for Hikkaduwa Opticals optical shop. Built with React, TypeScript, Node.js, Express, MySQL, and Prisma.

## Features

- **Dashboard** - Sales analytics, revenue charts, low stock alerts
- **POS Sales** - Fast product search, cart management, invoice generation
- **Product Management** - Full CRUD with image upload, search, filters
- **Invoice History** - Permanent invoice storage with search and filters
- **Revenue Reports** - Daily, monthly, profit, and inventory reports
- **User Management** - Admin and cashier roles with authentication
- **Receipt Printing** - Professional printable receipts
- **Held Sales** - Hold and resume incomplete sales
- **Dark Mode** - Toggle between light and dark themes
- **Keyboard Shortcuts** - F2 (New), F4 (Save), F8 (Held Sales)

## Tech Stack

| Layer    | Technology                        |
|----------|-----------------------------------|
| Frontend | React, TypeScript, Tailwind CSS   |
| Backend  | Node.js, Express, TypeScript      |
| Database | MySQL                             |
| ORM      | Prisma                            |
| Auth     | JWT (JSON Web Tokens)             |

## Prerequisites

- Node.js 18+ 
- MySQL 8+
- npm or yarn

## Installation

### 1. Clone the repository

```bash
git clone <repo-url>
cd hikkaduwa-optical-pos
```

### 2. Set up the database

Create a MySQL database:

```sql
CREATE DATABASE hikkaduwa_optical_pos;
```

### 3. Configure environment

Copy `.env.example` to `server/.env` and update the values:

```bash
cp .env.example server/.env
```

Edit `server/.env` with your MySQL credentials:

```
DATABASE_URL="mysql://root:yourpassword@localhost:3306/hikkaduwa_optical_pos"
JWT_SECRET="your-secure-random-secret"
```

### 4. Install backend dependencies

```bash
cd server
npm install
```

### 5. Run Prisma migrations

```bash
npx prisma migrate dev --name init
```

### 6. Seed the database

```bash
npm run prisma:seed
```

### 7. Install frontend dependencies

```bash
cd ../client
npm install
```

### 8. Start the application

Terminal 1 - Backend:

```bash
cd server
npm run dev
```

Terminal 2 - Frontend:

```bash
cd client
npm run dev
```

### 9. Access the application

Open http://localhost:5173 in your browser.

## Default Credentials

| Role    | Username | Password   |
|---------|----------|------------|
| Admin   | admin    | admin123   |
| Cashier | cashier  | cashier123 |

## Keyboard Shortcuts

| Key | Action          |
|-----|-----------------|
| F2  | New Invoice     |
| F4  | Complete Sale   |
| F8  | Held Sales      |
| Esc | Close modal     |

## Project Structure

```
hikkaduwa-optical-pos/
  client/                 # React frontend
    src/
      pages/             # Page components
      components/        # Shared components
      contexts/          # React contexts
      lib/               # Utilities and API client
      types/             # TypeScript types
  server/                # Express backend
    src/
      routes/            # API routes
      middleware/         # Auth middleware
      utils/             # Utilities
    prisma/
      schema.prisma      # Database schema
      seed.ts            # Seed data
```

## API Endpoints

| Method | Endpoint                  | Description          | Auth     |
|--------|---------------------------|----------------------|----------|
| POST   | /api/auth/login           | Login                | Public   |
| GET    | /api/auth/me              | Current user         | JWT      |
| PUT    | /api/auth/password        | Change password      | JWT      |
| GET    | /api/products             | List products        | JWT      |
| POST   | /api/products             | Create product       | Admin    |
| PUT    | /api/products/:id         | Update product       | Admin    |
| DELETE | /api/products/:id         | Delete product       | Admin    |
| GET    | /api/products/low-stock   | Low stock products   | JWT      |
| GET    | /api/invoices             | List invoices        | JWT      |
| POST   | /api/invoices             | Create invoice       | JWT      |
| GET    | /api/invoices/:id         | Get invoice          | JWT      |
| PUT    | /api/invoices/:id/refund  | Refund invoice       | JWT      |
| GET    | /api/dashboard/stats      | Dashboard stats      | JWT      |
| GET    | /api/dashboard/*          | Dashboard charts     | JWT      |
| GET    | /api/reports/*            | Report data          | Admin    |
| GET    | /api/users                | List users           | Admin    |
| POST   | /api/users                | Create user          | Admin    |
| GET    | /api/customers            | List customers       | JWT      |
| POST   | /api/holding              | Hold sale            | JWT      |
| GET    | /api/holding              | List held sales      | JWT      |

## License

Private - Hikkaduwa Opticals
