import { randomUUID } from "node:crypto";

import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { connectorByName } from "../config.js";
import { forwardToConnector } from "../orchestrator.js";
import { NoEligibleConnectorError } from "../strategy.js";
import type { AppContext } from "../server.js";

const PaymentRequestSchema = z
  .object({
    amountMinor: z.number().int().positive(),
    currency: z.string().length(3),
    paymentMethod: z.string().default("card"),
    cardIsin: z
      .string()
      .regex(/^[0-9]{6}$/)
      .optional(),
    paymentId: z.string().optional(),
    /** Force a specific connector to fail (test hook). Defaults to "ok". */
    forceMode: z.enum(["ok", "fail"]).default("ok"),
  })
  .strict();

const FeedbackSchema = z
  .object({
    connector: z.string().min(1),
    success: z.boolean(),
  })
  .strict();

/**
 * `POST /payments` — direct demo path (SPEC §4.2).
 *
 * Hyperswitch is the canonical caller, but this endpoint lets one curl
 * exercise the whole flow without needing Hyperswitch wiring to be perfect:
 *   1. decide a connector
 *   2. forward the payment to that connector (mock)
 *   3. record the outcome into the success window (so subsequent decisions
 *      see the live rate)
 *   4. return chosen, outcome, trace id
 */
export function registerPaymentsRoutes(
  app: FastifyInstance,
  appCtx: AppContext,
): void {
  app.post("/payments", async (req, reply) => {
    const parsed = PaymentRequestSchema.safeParse(req.body);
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
    const body = parsed.data;
    const paymentId = body.paymentId ?? randomUUID();

    try {
      const decision = appCtx.router.decide({
        amountMinor: body.amountMinor,
        currency: body.currency.toUpperCase(),
        paymentMethod: body.paymentMethod,
        cardIsin: body.cardIsin,
        paymentId,
      });

      appCtx.metrics.recordDecision({
        connector: decision.chosenConnector,
        reason: decision.reason,
        latencyMicros: decision.trace.decisionLatencyMicros,
      });
      appCtx.traceStore.put(paymentId, decision.trace);

      const connector = connectorByName(appCtx.config, decision.chosenConnector);
      if (!connector) {
        return reply.code(500).send({
          error: {
            code: "connector_lookup_failed",
            message: `chosen connector '${decision.chosenConnector}' not in config`,
          },
        });
      }

      const outcome = await forwardToConnector(
        connector,
        {
          amountMinor: body.amountMinor,
          currency: body.currency.toUpperCase(),
          paymentMethod: body.paymentMethod,
          cardIsin: body.cardIsin,
          paymentId,
        },
        decision,
      );

      appCtx.successWindow.record(
        decision.chosenConnector,
        outcome.outcome === "succeeded",
      );

      req.log.info(
        {
          traceId: decision.trace.traceId,
          paymentId,
          chosen: decision.chosenConnector,
          reason: decision.reason,
          outcome: outcome.outcome,
          connectorStatus: outcome.connectorResponseStatus,
        },
        "payment processed",
      );

      return reply.send({
        paymentId,
        traceId: decision.trace.traceId,
        chosenConnector: decision.chosenConnector,
        routingReason: decision.reason,
        outcome: outcome.outcome,
        connectorResponseStatus: outcome.connectorResponseStatus,
        connectorResponseBody: outcome.connectorResponseBody,
      });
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

  app.post("/feedback", async (req, reply) => {
    const parsed = FeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: "invalid_request",
          message: parsed.error.message,
        },
      });
    }
    appCtx.successWindow.record(parsed.data.connector, parsed.data.success);
    return reply.send({ ok: true });
  });
}
