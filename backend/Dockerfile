# ── Build stage ─────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

# ── Production dependencies only ───────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev
RUN npx prisma generate

# ── Runtime image ───────────────────────────────────────────────────
# Single image for both the HTTP API and the queue workers — they
# differ only in CMD (see docker-compose.yml), so one image keeps the
# build pipeline and dependency tree identical across all processes.
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S shopbridge && adduser -S shopbridge -G shopbridge

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma
COPY --from=builder /app/dist ./dist
COPY package*.json ./

USER shopbridge

EXPOSE 3000
CMD ["node", "dist/main.js"]
