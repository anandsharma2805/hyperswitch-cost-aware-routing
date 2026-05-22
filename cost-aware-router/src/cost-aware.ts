import { randomUUID } from "node:crypto";

import { performance } from "node:perf_hooks";

import type { RouterConfig } from "./config.js";
import { costMinor, isEligibleFor, type ConnectorConfig } from "./connector.js";
import {
  NoEligibleConnectorError,
  type RoutingStrategy,
} from "./strategy.js";
import type { SuccessWindow } from "./success-window.js";
import type {
  CostRankEntry,
  Decision,
  DecisionReason,
  DecisionTrace,
  FilteredCandidate,
  PaymentContext,
} from "./types.js";

/**
 * Cost-aware routing strategy. SPEC §5.
 *
 * Pseudocode:
 *   1. Filter by eligibility (currency, payment_method, BIN prefix).
 *   2. Filter by success-rate floor over the last N minutes.
 *      Connectors with zero samples are treated as eligible (unknown != bad).
 *   3. If all eligible candidates fail the floor → degraded fallback to the
 *      best-SR candidate (so the merchant isn't hard-failed by a global
 *      outage scenario).
 *   4. Otherwise → cheapest connector among those above the floor.
 *   5. Deterministic tiebreaker on equal cost: alphabetical by connector name.
 *      Prevents flapping under load (otherwise hash-order would oscillate).
 */
export class CostAwareRouter implements RoutingStrategy {
  readonly name = "cost-aware";

  constructor(
    private readonly cfg: RouterConfig,
    private readonly window: SuccessWindow,
  ) {}

  decide(ctx: PaymentContext): Decision {
    const startedAt = performance.now();
    const traceId = randomUUID();

    const allNames = this.cfg.connectors.map((c) => c.name);
    const eligibleByStatic = this.filterByEligibility(ctx);

    if (eligibleByStatic.length === 0) {
      throw new NoEligibleConnectorError(ctx.currency, ctx.paymentMethod);
    }

    const eligibleAfterFilters: FilteredCandidate[] = eligibleByStatic.map(
      (c) => {
        const sr = this.window.successRate(c.name);
        return {
          connector: c.name,
          successRate: sr.samples === 0 ? 1.0 : sr.rate,
          samples: sr.samples,
        };
      },
    );

    // SPEC §5: zero-sample connectors are treated as eligible (rate = 1.0
    // synthetic) so a freshly added connector gets a fair shot.
    const aboveFloor = eligibleAfterFilters.filter(
      (c) => c.successRate >= this.cfg.floorSuccessRate,
    );
    const belowFloor = eligibleAfterFilters.filter(
      (c) => c.successRate < this.cfg.floorSuccessRate,
    );

    let chosen: ConnectorConfig;
    let reason: DecisionReason;

    if (aboveFloor.length === 0) {
      const best = eligibleAfterFilters.reduce((a, b) =>
        a.successRate > b.successRate
          ? a
          : a.successRate < b.successRate
            ? b
            : a.connector < b.connector
              ? a
              : b,
      );
      chosen = eligibleByStatic.find((c) => c.name === best.connector)!;
      reason = "degraded_fallback";
    } else if (aboveFloor.length === 1) {
      chosen = eligibleByStatic.find((c) => c.name === aboveFloor[0]!.connector)!;
      reason = "sole_eligible";
    } else {
      const aboveSet = new Set(aboveFloor.map((c) => c.connector));
      const sorted = [...eligibleByStatic]
        .filter((c) => aboveSet.has(c.name))
        .sort((a, b) => {
          const ca = costMinor(a, ctx.amountMinor);
          const cb = costMinor(b, ctx.amountMinor);
          if (ca !== cb) return ca - cb;
          return a.name.localeCompare(b.name);
        });
      chosen = sorted[0]!;
      reason = "lowest_cost_above_floor";
    }

    const costRanking: CostRankEntry[] = eligibleByStatic
      .map((c) => ({
        connector: c.name,
        costMinor: costMinor(c, ctx.amountMinor),
        pctFee: c.pctFee,
        fixedFeeMinor: c.fixedFeeMinor,
      }))
      .sort((a, b) => {
        if (a.costMinor !== b.costMinor) return a.costMinor - b.costMinor;
        return a.connector.localeCompare(b.connector);
      });

    const decidedAtUnixMs = Date.now();
    const decisionLatencyMicros = Math.round(
      (performance.now() - startedAt) * 1000,
    );

    const trace: DecisionTrace = {
      traceId,
      paymentId: ctx.paymentId ?? null,
      input: ctx,
      configuredFloor: this.cfg.floorSuccessRate,
      windowMinutes: this.cfg.windowMinutes,
      allConnectors: allNames,
      eligibleAfterFilters,
      aboveFloor: aboveFloor.map((c) => c.connector),
      belowFloor: belowFloor.map((c) => c.connector),
      costRanking,
      chosen: chosen.name,
      reason,
      decidedAtUnixMs,
      decisionLatencyMicros,
    };

    return {
      chosenConnector: chosen.name,
      reason,
      trace,
    };
  }

  private filterByEligibility(ctx: PaymentContext): ConnectorConfig[] {
    const restricted = ctx.eligibleGatewayList
      ? new Set(ctx.eligibleGatewayList)
      : null;
    return this.cfg.connectors.filter((c) => {
      if (restricted && !restricted.has(c.name)) return false;
      return isEligibleFor(c, ctx);
    });
  }
}
