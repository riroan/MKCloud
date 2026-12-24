# MKCloud — Next.js standalone multi-stage build
# 최종 이미지는 node:22-alpine + standalone 번들 + prisma CLI(migration 용) + production node_modules.

# ---------- deps ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --prefer-offline --no-audit --no-fund

# ---------- builder ----------
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 빌드 시에는 placeholder ENV 사용. 실제 값은 런타임에 주입된다.
ENV DATABASE_URL="mysql://build:build@localhost:3306/build"
ENV AUTH_SECRET="build-time-placeholder-secret-at-least-16-chars"
ENV NEXT_TELEMETRY_DISABLED=1

RUN npx prisma generate
RUN npm run build
# dev deps 제거 → runner 가 production node_modules 를 통째로 가져간다
# (init container 의 prisma CLI, 썸네일용 sharp 네이티브 바이너리, seed 용 tsx 포함).
RUN npm prune --omit=dev
# 화면 쪽 패키지와 Next 빌드 도구는 뺀다 — 서버가 쓰는 부분은 standalone 에 이미 들어 있다 (이미지 약 480MB 절약)
RUN rm -rf node_modules/next node_modules/@next node_modules/lucide-react node_modules/@radix-ui node_modules/pdfjs-dist node_modules/@napi-rs

# ---------- runner ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# 업로드된 파일 저장 위치 — 운영에서는 볼륨을 여기에 마운트
ENV STORAGE_DIR=/data

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs \
 && mkdir -p /data && chown nextjs:nodejs /data

# standalone 번들 (server.js + 필요한 의존성만)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Prisma: schema + 마이그레이션 — 같은 이미지로 init container(migrate deploy)도 돌린다
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts

# 나머지 production node_modules (prisma CLI·seed 용) — standalone 의 subset 위에 덮음
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/lib/generated ./lib/generated

USER nextjs
EXPOSE 3000
VOLUME ["/data"]

CMD ["node", "server.js"]
