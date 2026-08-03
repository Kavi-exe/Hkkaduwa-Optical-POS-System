# ---- Build stage -----------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY prisma ./prisma
COPY scripts ./scripts

# Swap the schema to PostgreSQL and generate a baseline migration offline.
# A placeholder URL is only used to satisfy the Prisma CLI during generation;
# the real DATABASE_URL is injected at runtime via the environment.
ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder
RUN node scripts/prepare-docker.mjs

RUN npm run build

# ---- Runtime stage ---------------------------------------------------------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Full install (includes the Prisma CLI used for `migrate deploy` at startup).
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/package-lock.json ./package-lock.json

RUN mkdir -p /app/uploads

EXPOSE 5000

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
