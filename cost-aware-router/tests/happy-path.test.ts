import { describe, expect, it } from "vitest";

import { CostAwareRouter } from "../src/cost-aware.js";

import { baseConfig, fillWindow, freshWindow } from "./fixtures.js";

describe("CostAwareRouter — happy path", () => {
  it("picks the cheapest connector when all are above the floor", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    // All three connectors comfortably above floor (0.9).
    fillWindow(win, "stripe_test", 99, 1);
    fillWindow(win, "adyen_test", 98, 2);
    fillWindow(win, "razorpay", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    const decision = router.decide({
      amountMinor: 10_000,
      currency: "USD",
      paymentMethod: "card",
      cardIsin: "411111",
    });

    // Cost for $100 amount:
    //   stripe: 290 + 30 = 320
    //   adyen:  280 + 25 = 305
    //   razorpay: not eligible (no USD)
    expect(decision.chosenConnector).toBe("adyen_test");
    expect(decision.reason).toBe("lowest_cost_above_floor");
    expect(decision.trace.aboveFloor.sort()).toEqual([
      "adyen_test",
      "stripe_test",
    ]);
    expect(decision.trace.belowFloor).toEqual([]);
    // Razorpay must not appear in the eligible set (currency filter rejected it).
    expect(
      decision.trace.eligibleAfterFilters.find(
        (c) => c.connector === "razorpay",
      ),
    ).toBeUndefined();
  });

  it("populates a full audit trail (cost ranking, latency, trace id)", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    fillWindow(win, "stripe_test", 50, 0);
    fillWindow(win, "adyen_test", 50, 0);
    const router = new CostAwareRouter(cfg, win);

    const decision = router.decide({
      amountMinor: 50_000,
      currency: "EUR",
      paymentMethod: "card",
      cardIsin: "411111",
      paymentId: "pay_audit_1",
    });

    expect(decision.trace.traceId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(decision.trace.paymentId).toBe("pay_audit_1");
    expect(decision.trace.decisionLatencyMicros).toBeGreaterThanOrEqual(0);
    expect(decision.trace.costRanking.length).toBe(2);
    expect(decision.trace.costRanking[0]?.costMinor).toBeLessThanOrEqual(
      decision.trace.costRanking[1]!.costMinor,
    );
    expect(decision.trace.configuredFloor).toBe(0.9);
  });
});
