# syntax=docker/dockerfile:1.7
# Multi-stage build for mock-connectors.
# Build context is the repo root so we can use npm workspaces.

FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY cost-aware-router/package.json ./cost-aware-router/
COPY mock-connectors/package.json ./mock-connectors/
RUN npm ci --workspaces --include-workspace-root --no-audit --no-fund

COPY mock-connectors/tsconfig.json ./mock-connectors/
COPY mock-connectors/src ./mock-connectors/src
RUN npm run build -w mock-connectors

RUN rm -rf node_modules cost-aware-router/node_modules mock-connectors/node_modules \
 && npm ci --workspace=mock-connectors --include-workspace-root --omit=dev --no-audit --no-fund

# -----------------------------------------------------------------------------
FROM node:20-alpine AS runtime
RUN apk add --no-cache dumb-init curl

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=7001
ENV HOST=0.0.0.0

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/mock-connectors/package.json ./mock-connectors/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/mock-connectors/dist ./mock-connectors/dist

EXPOSE 7001

HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=5 \
  CMD curl -fsS http://localhost:7001/health || exit 1

WORKDIR /app/mock-connectors
USER node
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
