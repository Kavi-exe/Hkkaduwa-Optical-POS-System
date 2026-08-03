import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function fail(message: string): never {
  console.error(`[env] ${message}`);
  process.exit(1);
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = process.env.JWT_SECRET || '';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';
const PORT = parseInt(process.env.PORT || '5000', 10);
const DATABASE_URL = process.env.DATABASE_URL || '';

if (!DATABASE_URL) {
  fail('DATABASE_URL is required. See .env.example.');
}

const DEFAULT_JWT_SECRETS = ['secret', 'your-super-secret-jwt-key-change-in-production', 'change-me-to-a-64-char-random-string-in-production'];

if (NODE_ENV === 'production') {
  if (!JWT_SECRET || JWT_SECRET.length < 32 || DEFAULT_JWT_SECRETS.includes(JWT_SECRET)) {
    fail('JWT_SECRET must be set to a random value of at least 32 characters in production.');
  }
  if (!DATABASE_URL.startsWith('postgres')) {
    fail('Production must use PostgreSQL. Run `npm run db:set postgres` and set DATABASE_URL.');
  }
}

export const env = {
  nodeEnv: NODE_ENV,
  isProduction: NODE_ENV === 'production',
  isDevelopment: NODE_ENV === 'development',
  isTest: NODE_ENV === 'test',
  port: PORT,
  jwtSecret: JWT_SECRET || 'dev-only-insecure-secret',
  jwtExpiresIn: JWT_EXPIRES_IN,
  databaseUrl: DATABASE_URL,
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '20', 10),
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads'),
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE || (5 * 1024 * 1024).toString(), 10),
};
