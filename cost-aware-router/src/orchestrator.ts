import type { ConnectorConfig } from "./connector.js";
import type { Decision, PaymentContext } from "./types.js";

/**
 * After a routing decision, forward the payment to the chosen connector and
 * report the outcome back. This is the demo path (SPEC §4.2) that lets one
 * curl exercise the whole flow without needing Hyperswitch in the loop.
 *
 * In production, Hyperswitch itself would be doing the forwarding; this
 * orchestrator exists so reviewers can validate the routing decision against
 * a real network call.
 */
export type ForwardOutcome = {
  outcome: "succeeded" | "failed";
  connectorResponseStatus: number;
  connectorResponseBody: unknown;
  forwardLatencyMs: number;
};

export async function forwardToConnector(
  connector: ConnectorConfig,
  ctx: PaymentContext,
  decision: Decision,
): Promise<ForwardOutcome> {
  const url = `${connector.baseUrl}/charge`;
  const start = Date.now();
  let status = 0;
  let body: unknown = null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-routing-trace-id": decision.trace.traceId,
      },
      body: JSON.stringify({
        amountMinor: ctx.amountMinor,
        currency: ctx.currency,
        paymentMethod: ctx.paymentMethod,
        cardIsin: ctx.cardIsin,
        paymentId: ctx.paymentId ?? decision.trace.traceId,
      }),
    });
    status = res.status;
    body = await res.json().catch(() => null);
  } catch (err) {
    return {
      outcome: "failed",
      connectorResponseStatus: 0,
      connectorResponseBody: {
        error: err instanceof Error ? err.message : String(err),
      },
      forwardLatencyMs: Date.now() - start,
    };
  }
  return {
    outcome: status >= 200 && status < 300 ? "succeeded" : "failed",
    connectorResponseStatus: status,
    connectorResponseBody: body,
    forwardLatencyMs: Date.now() - start,
  };
}
