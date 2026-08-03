#!/usr/bin/env node
/**
 * Switches the Prisma datasource provider between SQLite (local dev) and
 * PostgreSQL (production) and regenerates the schema/client + migrations.
 *
 * Usage:
 *   npm run db:set sqlite     # local dev (default)
 *   npm run db:set postgres   # production-grade database
 *
 * After switching to postgres you must set DATABASE_URL in server/.env to a
 * PostgreSQL connection string (see .env.example).
 */
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, '..', 'prisma', 'schema.prisma');
const migrationsPath = path.join(__dirname, '..', 'prisma', 'migrations');

const target = process.argv[2]?.toLowerCase();
if (target !== 'sqlite' && target !== 'postgres') {
  console.error('Usage: node scripts/set-db.mjs <sqlite|postgres>');
  process.exit(1);
}

const schema = readFileSync(schemaPath, 'utf8');

if (!schema.includes('provider = "sqlite"') && !schema.includes('provider = "postgresql"')) {
  console.error('Could not find a datasource provider line to swap.');
  process.exit(1);
}

const updated = target === 'sqlite'
  ? schema.replace('provider = "postgresql"', 'provider = "sqlite"')
  : schema.replace('provider = "sqlite"', 'provider = "postgresql"');

writeFileSync(schemaPath, updated);
console.log(`Datasource provider set to "${target}".`);

// Migrations are provider-specific. A provider switch invalidates the old
// history, so the baseline is regenerated from scratch (safe pre-launch).
if (existsSync(migrationsPath)) {
  rmSync(migrationsPath, { recursive: true, force: true });
  console.log('Removed old migrations (provider-specific).');
}

execSync('npx prisma migrate dev --name init --create-only', { stdio: 'inherit' });
console.log('Created a fresh baseline migration.');

if (target === 'postgres') {
  console.log(
    '\nNext steps:\n' +
    '  1. Set DATABASE_URL in server/.env to your PostgreSQL connection string.\n' +
    '  2. Run:  npx prisma migrate dev\n' +
    '  3. Rebuild the app and deploy.\n'
  );
} else {
  console.log('\nReady for local development. Run:  npm run dev\n');
}
