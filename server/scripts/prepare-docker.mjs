#!/usr/bin/env node
/**
 * Prepares the Prisma schema + migrations for a PostgreSQL Docker build
 * WITHOUT requiring a live database connection.
 *
 * Steps:
 *   1. Swap the datasource provider from sqlite to postgresql.
 *   2. Drop provider-specific migration history.
 *   3. Generate a baseline migration purely from the schema
 *      (via `prisma migrate diff --from-empty ...`, which is offline).
 *   4. Regenerate the Prisma client for the postgresql provider.
 *
 * This keeps the checked-in repo on SQLite for local development while
 * allowing the Docker image to self-contain a correct Postgres migration.
 */
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');
const migrationsPath = path.join(root, 'prisma', 'migrations');

const schema = readFileSync(schemaPath, 'utf8');
if (schema.includes('provider = "postgresql"')) {
  console.log('Schema is already on postgresql.');
} else {
  writeFileSync(schemaPath, schema.replace('provider = "sqlite"', 'provider = "postgresql"'));
  console.log('Datasource provider set to "postgresql".');
}

if (existsSync(migrationsPath)) {
  rmSync(migrationsPath, { recursive: true, force: true });
}
const initDir = path.join(migrationsPath, '0_init');
mkdirSync(initDir, { recursive: true });

const sql = execSync(
  'npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script',
  { cwd: root, encoding: 'utf8' }
);
writeFileSync(path.join(initDir, 'migration.sql'), sql);
writeFileSync(path.join(migrationsPath, 'migration_lock.toml'), 'provider = "postgresql"\n');
console.log('Generated baseline PostgreSQL migration at prisma/migrations/0_init.');

execSync('npx prisma generate', { cwd: root, stdio: 'inherit' });
console.log('Regenerated Prisma client for postgresql.');
