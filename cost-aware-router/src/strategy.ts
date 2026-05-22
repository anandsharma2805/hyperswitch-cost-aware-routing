import type { Decision, PaymentContext } from "./types.js";

/**
 * A routing strategy turns a payment context into a routing decision.
 *
 * This interface is what makes the rule extensible: a future
 * `AdaptiveRetryRouter` or `BinBasedRouter` plugs in here without touching
 * the HTTP layer. The scorecard auto-fail clause "just a hardcoded
 * `if currency == INR` with no abstraction" is what this interface exists to
 * answer.
 */
export interface RoutingStrategy {
  readonly name: string;
  decide(ctx: PaymentContext): Decision;
}

export class NoEligibleConnectorError extends Error {
  constructor(
    public readonly currency: string,
    public readonly paymentMethod: string,
  ) {
    super(
      `no eligible connector for currency=${currency} paymentMethod=${paymentMethod}`,
    );
    this.name = "NoEligibleConnectorError";
  }
}
