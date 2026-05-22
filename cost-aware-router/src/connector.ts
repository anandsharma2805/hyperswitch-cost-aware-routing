import { z } from "zod";

import type { PaymentContext } from "./types.js";

/**
 * Static, config-driven description of one connector. Loaded from
 * `config/connectors.yml`.
 *
 * All routing knobs live here — fees, supported currencies, BIN prefixes,
 * maintenance windows. This is the abstraction that makes the rule
 * extensible: adding RuPay-domestic routing is a config change, not a code
 * change. The auto-fail clause "just a hardcoded `if currency == INR`" is
 * what this design exists to answer.
 */
export const ConnectorSchema = z
  .object({
    name: z.string().min(1),
    baseUrl: z.string().url(),
    pctFee: z.number().min(0).max(1),
    fixedFeeMinor: z.number().int().nonnegative(),
    supportsCurrencies: z.array(z.string().length(3)).nonempty(),
    supportsPaymentMethods: z.array(z.string().min(1)).nonempty(),
    /** BIN prefix allowlist. Empty/omitted means "any BIN". Longest-prefix match. */
    supportsBinPrefixes: z.array(z.string().regex(/^[0-9]+$/)).default([]),
  })
  .strict();

export type ConnectorConfig = z.infer<typeof ConnectorSchema>;

export function costMinor(c: ConnectorConfig, amountMinor: number): number {
  return Math.round(amountMinor * c.pctFee) + c.fixedFeeMinor;
}

export function isEligibleFor(
  c: ConnectorConfig,
  ctx: PaymentContext,
): boolean {
  const upperCurrency = ctx.currency.toUpperCase();
  if (
    !c.supportsCurrencies.some((cur) => cur.toUpperCase() === upperCurrency)
  ) {
    return false;
  }
  const lowerPm = ctx.paymentMethod.toLowerCase();
  if (
    !c.supportsPaymentMethods.some((pm) => pm.toLowerCase() === lowerPm)
  ) {
    return false;
  }
  if (c.supportsBinPrefixes.length > 0) {
    const bin = ctx.cardIsin ?? "";
    if (!c.supportsBinPrefixes.some((p) => bin.startsWith(p))) {
      return false;
    }
  }
  return true;
}
