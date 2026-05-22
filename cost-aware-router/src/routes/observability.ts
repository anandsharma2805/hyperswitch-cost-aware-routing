import type { FastifyInstance } from "fastify";

import type { AppContext } from "../server.js";

/**
 * `GET /metrics` — BONUS +5 (SPEC §4.4). Prometheus exposition format.
 * `GET /health` — liveness/readiness probe.
 */
export function registerObservabilityRoutes(
  app: FastifyInstance,
  appCtx: AppContext,
): void {
  app.get("/metrics", async (_req, reply) => {
    // Refresh success-rate gauges on every scrape so Prometheus pulls a
    // current snapshot.
    const rates = new Map<string, { rate: number; samples: number }>();
    for (const c of appCtx.config.connectors) {
      rates.set(c.name, appCtx.successWindow.successRate(c.name));
    }
    appCtx.metrics.updateSuccessGauges(appCtx.config, rates);

    const body = await appCtx.metrics.expose();
    reply.header("content-type", appCtx.metrics.contentType());
    return reply.send(body);
  });

  app.get("/health", async (_req, reply) => {
    return reply.send({
      status: "ok",
      strategy: appCtx.router.name,
      connectors: appCtx.config.connectors.length,
      floorSuccessRate: appCtx.config.floorSuccessRate,
      windowMinutes: appCtx.config.windowMinutes,
    });
  });
}
