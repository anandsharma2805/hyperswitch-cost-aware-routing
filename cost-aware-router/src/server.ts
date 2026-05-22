import { randomUUID } from "node:crypto";

import fastifySensible from "@fastify/sensible";
import Fastify, { type FastifyInstance } from "fastify";

import type { RouterConfig } from "./config.js";
import { CostAwareRouter } from "./cost-aware.js";
import { loggerOptions } from "./logger.js";
import { Metrics } from "./metrics.js";
import { registerDecideGatewayRoute } from "./routes/decide-gateway.js";
import { registerObservabilityRoutes } from "./routes/observability.js";
import { registerPaymentsRoutes } from "./routes/payments.js";
import { registerTraceRoutes } from "./routes/trace.js";
import type { RoutingStrategy } from "./strategy.js";
import {
  InMemorySuccessWindow,
  type SuccessWindow,
} from "./success-window.js";
import { InMemoryTraceStore, type TraceStore } from "./trace-store.js";

export type AppContext = {
  config: RouterConfig;
  router: RoutingStrategy;
  successWindow: SuccessWindow;
  traceStore: TraceStore;
  metrics: Metrics;
};

export type BuildOptions = {
  config: RouterConfig;
  /** Inject deps for tests; production wires the in-memory implementations. */
  successWindow?: SuccessWindow;
  traceStore?: TraceStore;
  metrics?: Metrics;
};

export function buildAppContext(opts: BuildOptions): AppContext {
  const successWindow =
    opts.successWindow ?? new InMemorySuccessWindow(opts.config.windowMinutes);
  const traceStore =
    opts.traceStore ?? new InMemoryTraceStore(10_000);
  const metrics = opts.metrics ?? new Metrics();
  const router = new CostAwareRouter(opts.config, successWindow);
  return { config: opts.config, router, successWindow, traceStore, metrics };
}

export function buildServer(appCtx: AppContext): FastifyInstance {
  const app = Fastify({
    logger: loggerOptions,
    disableRequestLogging: false,
    requestIdHeader: "x-request-id",
    genReqId: (req) => req.headers["x-request-id"]?.toString() ?? randomUUID(),
  });

  app.register(fastifySensible);

  // Count every HTTP outcome — bonus metrics endpoint surfaces this.
  app.addHook("onResponse", async (req, reply) => {
    appCtx.metrics.httpRequests.inc({
      method: req.method,
      route: req.routeOptions?.url ?? req.url,
      status: String(reply.statusCode),
    });
  });

  registerDecideGatewayRoute(app, appCtx);
  registerPaymentsRoutes(app, appCtx);
  registerTraceRoutes(app, appCtx);
  registerObservabilityRoutes(app, appCtx);

  return app;
}
