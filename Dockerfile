# syntax=docker/dockerfile:1
#
# Tiba Health production image — multi-stage, minimal standalone Node runtime.
# Layers: deps (install from lockfile) → builder (next build) → runner (non-root,
# only standalone output + static assets, SQLite volume at /app/data).
# For serverless/Postgres, skip this image and deploy to Vercel + Neon (README § Deploy).

# Stage 1 — dependencies from the committed lockfile
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Stage 2 — production build (standalone output is emitted into .next/standalone)
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Stage 3 — minimal runtime: non-root user, standalone server, writable SQLite volume
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S nodejs -g 1001 && adduser -S nextjs -u 1001

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
RUN mkdir -p /app/data && chown -R nextjs:nodejs /app/data

USER nextjs
EXPOSE 3000
VOLUME ["/app/data"]

CMD ["node", "server.js"]
