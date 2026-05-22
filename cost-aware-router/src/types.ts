import { z } from "zod";

/**
 * Inputs to a routing decision. Built from either the Hyperswitch open_router
 * request or our direct `/payments` request — see `openrouter.ts`.
 *
 * Currency uses ISO 4217 codes (uppercase). Amount is in the smallest unit
 * (cents/paise/etc.) so the routing engine never has to think about decimals.
 */
export const PaymentContextSchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase()),
  paymentMethod: z.string().min(1),
  /** First 6 digits of the card (BIN). PAN is never accepted by this service. */
  cardIsin: z
    .string()
    .regex(/^[0-9]{6}$/)
    .optional(),
  /** Explicit shortlist forwarded from Hyperswitch's `eligibleGatewayList`. */
  eligibleGatewayList: z.array(z.string()).optional(),
  /** Echo-back identifier used to correlate trace entries. */
  paymentId: z.string().optional(),
});

export type PaymentContext = z.infer<typeof PaymentContextSchema>;

/**
 * Why a particular connector was picked. Drives metrics labels and is surfaced
 * in the routing trace. Adding a variant requires updating the
 * `routing_decisions_total` cardinality budget in `metrics.ts` too.
 */
export type DecisionReason =
  | "lowest_cost_above_floor"
  | "degraded_fallback"
  | "sole_eligible";

export type CostRankEntry = {
  connector: string;
  costMinor: number;
  pctFee: number;
  fixedFeeMinor: number;
};

export type FilteredCandidate = {
  connector: string;
  successRate: number;
  samples: number;
};

/**
 * Full audit trail of a routing decision. The bonus
 * `GET /v1/payments/{id}/routing-trace` returns this verbatim. Every filter
 * step is recorded so reviewers can see *why* a decision happened, not just
 * *what* was chosen.
 */
export type DecisionTrace = {
  traceId: string;
  paymentId: string | null;
  input: PaymentContext;
  configuredFloor: number;
  windowMinutes: number;
  allConnectors: string[];
  eligibleAfterFilters: FilteredCandidate[];
  aboveFloor: string[];
  belowFloor: string[];
  costRanking: CostRankEntry[];
  chosen: string;
  reason: DecisionReason;
  decidedAtUnixMs: number;
  decisionLatencyMicros: number;
};

export type Decision = {
  chosenConnector: string;
  reason: DecisionReason;
  trace: DecisionTrace;
};
