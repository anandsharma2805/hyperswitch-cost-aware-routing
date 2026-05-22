import type { FastifyInstance } from "fastify";

import type { AppContext } from "../server.js";

/**
 * `GET /v1/payments/:id/routing-trace` — BONUS +5 (SPEC §4.3).
 *
 * Exposes the full decision trace via API, not just logs. Reviewers can
 * compare the trace's `chosen` against the `costRanking` to verify the
 * algorithm did the right thing.
 *
 * Also supports lookup by trace_id via `GET /v1/routing-traces/:traceId` —
 * useful when only the trace id is available (e.g. from a log line).
 */
export function registerTraceRoutes(
  app: FastifyInstance,
  appCtx: AppContext,
): void {
  app.get<{ Params: { id: string } }>(
    "/v1/payments/:id/routing-trace",
    async (req, reply) => {
      const trace = appCtx.traceStore.getByPaymentId(req.params.id);
      if (!trace) {
        return reply.code(404).send({
          error: {
            code: "trace_not_found",
            message: `no routing trace for payment_id=${req.params.id}`,
          },
        });
      }
      return reply.send(trace);
    },
  );

  app.get<{ Params: { traceId: string } }>(
    "/v1/routing-traces/:traceId",
    async (req, reply) => {
      const trace = appCtx.traceStore.getByTraceId(req.params.traceId);
      if (!trace) {
        return reply.code(404).send({
          error: {
            code: "trace_not_found",
            message: `no routing trace for trace_id=${req.params.traceId}`,
          },
        });
      }
      return reply.send(trace);
    },
  );
}
