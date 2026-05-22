import type { FastifyInstance } from "fastify";

import { NoEligibleConnectorError } from "../strategy.js";
import type { AppContext } from "../server.js";
import {
  OpenRouterDecideGatewayRequestSchema,
  toDecidedGateway,
  toPaymentContext,
} from "../openrouter.js";

/**
 * `POST /decide-gateway` — Hyperswitch open_router protocol endpoint.
 *
 * Hyperswitch calls this path verbatim; see
 * `crates/router/src/core/payments/routing.rs:2017` in the upstream repo.
 * Wire format: camelCase request body, snake_case response body
 * (per the serde attributes on the upstream structs).
 */
export function registerDecideGatewayRoute(
  app: FastifyInstance,
  appCtx: AppContext,
): void {
  app.post("/decide-gateway", async (req, reply) => {
    const parsed = OpenRouterDecideGatewayRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: "invalid_request",
          message: parsed.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
      });
    }

    const ctx = toPaymentContext(parsed.data);

    try {
      const decision = appCtx.router.decide(ctx);
      appCtx.metrics.recordDecision({
        connector: decision.chosenConnector,
        reason: decision.reason,
        latencyMicros: decision.trace.decisionLatencyMicros,
      });
      if (ctx.paymentId) {
        appCtx.traceStore.put(ctx.paymentId, decision.trace);
      }
      req.log.info(
        {
          traceId: decision.trace.traceId,
          paymentId: ctx.paymentId,
          chosen: decision.chosenConnector,
          reason: decision.reason,
          latencyMicros: decision.trace.decisionLatencyMicros,
        },
        "routing decision",
      );
      return reply.send(toDecidedGateway(decision));
    } catch (err) {
      if (err instanceof NoEligibleConnectorError) {
        return reply.code(400).send({
          error: {
            code: "no_eligible_connector",
            message: err.message,
          },
        });
      }
      throw err;
    }
  });
}
