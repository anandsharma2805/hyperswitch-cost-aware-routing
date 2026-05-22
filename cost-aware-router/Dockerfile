# syntax=docker/dockerfile:1.7
# Multi-stage build for cost-aware-router.
# Build context is the repo root so we can use npm workspaces.

FROM node:20-alpine AS builder
WORKDIR /app

# Install workspace deps (all packages, dev included — needed for `tsc`).
COPY package.json package-lock.json tsconfig.base.json ./
COPY cost-aware-router/package.json ./cost-aware-router/
COPY mock-connectors/package.json ./mock-connectors/
RUN npm ci --workspaces --include-workspace-root --no-audit --no-fund

# Compile TS -> JS.
COPY cost-aware-router/tsconfig.json ./cost-aware-router/
COPY cost-aware-router/src ./cost-aware-router/src
RUN npm run build -w cost-aware-router

# Reinstall with prod-only deps so the runtime image stays slim.
RUN rm -rf node_modules cost-aware-router/node_modules mock-connectors/node_modules \
 && npm ci --workspace=cost-aware-router --include-workspace-root --omit=dev --no-audit --no-fund

# -----------------------------------------------------------------------------
FROM node:20-alpine AS runtime
RUN apk add --no-cache dumb-init curl

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=9080
ENV HOST=0.0.0.0
ENV CONFIG_PATH=/app/config/connectors.yml

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/cost-aware-router/package.json ./cost-aware-router/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/cost-aware-router/dist ./cost-aware-router/dist

EXPOSE 9080

HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=10 \
  CMD curl -fsS http://localhost:9080/health || exit 1

WORKDIR /app/cost-aware-router
USER node
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
