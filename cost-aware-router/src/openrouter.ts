import { z } from "zod";

import type { Decision, PaymentContext } from "./types.js";

/**
 * Hyperswitch open_router protocol mapping. SPEC §4.1.
 *
 * The wire format for the request is camelCase (per Hyperswitch
 * `#[serde(rename_all = "camelCase")]` on `OpenRouterDecideGatewayRequest`
 * in `crates/api_models/src/open_router.rs:20`).
 *
 * The response (`DecidedGateway`, same file line 99) does NOT have the
 * camelCase attribute, so its field names stay snake_case on the wire.
 * Hyperswitch picks the gateway with the highest score in
 * `gateway_priority_map`. We emit a reciprocal-rank score (1.0 for the
 * chosen, declining for less-preferred fallbacks) so Hyperswitch retries
 * down our ranking if the chosen one fails.
 */
export const OpenRouterDecideGatewayRequestSchema = z
  .object({
    paymentInfo: z.object({
      paymentId: z.string(),
      amount: z.number().int().nonnegative(),
      currency: z.string().length(3),
      paymentType: z.string(),
      metadata: z.string().nullish(),
      paymentMethodType: z.string(),
      paymentMethod: z.string(),
      cardIsin: z.string().nullish(),
    }),
    merchantId: z.string(),
    eligibleGatewayList: z.array(z.string()).nullish(),
    rankingAlgorithm: z.string().nullish(),
    eliminationEnabled: z.boolean().nullish(),
  })
  .passthrough();

export type OpenRouterDecideGatewayRequest = z.infer<
  typeof OpenRouterDecideGatewayRequestSchema
>;

export type DecidedGatewayResponse = {
  gateway_priority_map: Record<string, number>;
  debit_routing_output: null;
  routing_approach: string;
};

export function toPaymentContext(
  req: OpenRouterDecideGatewayRequest,
): PaymentContext {
  return {
    amountMinor: req.paymentInfo.amount,
    currency: req.paymentInfo.currency.toUpperCase(),
    paymentMethod: req.paymentInfo.paymentMethod,
    cardIsin: req.paymentInfo.cardIsin ?? undefined,
    eligibleGatewayList: req.eligibleGatewayList ?? undefined,
    paymentId: req.paymentInfo.paymentId,
  };
}

/**
 * Build a `DecidedGateway` response from our internal decision. Score
 * assignment is reciprocal-rank: chosen → 1.0, next → 0.5, next → 0.33, …
 * Hyperswitch will try them in descending score order, so this gives a
 * natural fallback chain seeded by our cost-aware logic.
 */
export function toDecidedGateway(decision: Decision): DecidedGatewayResponse {
  const priorityMap: Record<string, number> = {};
  priorityMap[decision.chosenConnector] = 1.0;

  let rank = 2;
  for (const entry of decision.trace.costRanking) {
    if (entry.connector === decision.chosenConnector) continue;
    priorityMap[entry.connector] = 1 / rank;
    rank += 1;
  }

  return {
    gateway_priority_map: priorityMap,
    debit_routing_output: null,
    routing_approach: `COST_AWARE:${decision.reason.toUpperCase()}`,
  };
}
