import { describe, expect, it } from "vitest";

import { CostAwareRouter } from "../src/cost-aware.js";

import { baseConfig, fillWindow, freshWindow } from "./fixtures.js";

describe("CostAwareRouter — edge cases", () => {
  it("degrades gracefully when every eligible connector is below the floor", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    // Both USD-eligible connectors at 50% — well below the 0.9 floor.
    fillWindow(win, "stripe_test", 5, 5);
    fillWindow(win, "adyen_test", 4, 6);

    const router = new CostAwareRouter(cfg, win);
    const decision = router.decide({
      amountMinor: 10_000,
      currency: "USD",
      paymentMethod: "card",
      cardIsin: "411111",
    });

    // Stripe (50%) beats adyen (40%) on success rate, so it wins the fallback.
    expect(decision.reason).toBe("degraded_fallback");
    expect(decision.chosenConnector).toBe("stripe_test");
    expect(decision.trace.aboveFloor).toEqual([]);
    expect(decision.trace.belowFloor.sort()).toEqual([
      "adyen_test",
      "stripe_test",
    ]);
  });

  it("treats a zero-sample connector as eligible (unknown != bad)", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    // Stripe has data and is above floor; adyen has zero samples.
    fillWindow(win, "stripe_test", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    const decision = router.decide({
      amountMinor: 10_000,
      currency: "USD",
      paymentMethod: "card",
      cardIsin: "411111",
    });

    // Adyen is cheaper, and an unknown connector is treated as 1.0 success
    // rate (eligible), so adyen should win.
    expect(decision.chosenConnector).toBe("adyen_test");
    expect(decision.reason).toBe("lowest_cost_above_floor");
    const adyen = decision.trace.eligibleAfterFilters.find(
      (c) => c.connector === "adyen_test",
    );
    expect(adyen).toBeDefined();
    expect(adyen?.samples).toBe(0);
    expect(adyen?.successRate).toBe(1.0);
  });

  it("honours explicit eligibleGatewayList shortlists from Hyperswitch", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    fillWindow(win, "stripe_test", 100, 0);
    fillWindow(win, "adyen_test", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    const decision = router.decide({
      amountMinor: 10_000,
      currency: "USD",
      paymentMethod: "card",
      cardIsin: "411111",
      eligibleGatewayList: ["stripe_test"], // force stripe only
    });

    expect(decision.chosenConnector).toBe("stripe_test");
    expect(decision.reason).toBe("sole_eligible");
  });

  it("uses deterministic alphabetical tiebreak on equal cost (no flapping)", () => {
    // Hand-built config where two connectors have IDENTICAL fees.
    const cfg = baseConfig();
    cfg.connectors[0]!.pctFee = 0.028;
    cfg.connectors[0]!.fixedFeeMinor = 25;
    // Now stripe and adyen have the same cost formula.

    const win = freshWindow(cfg);
    fillWindow(win, "stripe_test", 100, 0);
    fillWindow(win, "adyen_test", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    // Run the decision many times and verify it always picks the same one.
    const picks = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      picks.add(
        router.decide({
          amountMinor: 10_000,
          currency: "USD",
          paymentMethod: "card",
          cardIsin: "411111",
          paymentId: `pay_${i}`,
        }).chosenConnector,
      );
    }
    expect(picks.size).toBe(1);
    expect([...picks][0]).toBe("adyen_test"); // 'adyen' < 'stripe' alphabetically
  });

  it("filters out connectors that do not support the requested BIN prefix", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    fillWindow(win, "stripe_test", 100, 0);
    fillWindow(win, "adyen_test", 100, 0);
    fillWindow(win, "razorpay", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    // BIN 622 is RuPay-like; only razorpay (prefix 6) and adyen (prefix 6) cover it.
    // But razorpay only supports INR, so for INR + BIN 6xx, razorpay should win
    // on cost vs adyen.
    const decision = router.decide({
      amountMinor: 100_000, // ₹1000
      currency: "INR",
      paymentMethod: "card",
      cardIsin: "622500",
    });

    // razorpay cost: 2000 + 200 = 2200
    // adyen cost:    2800 + 25 = 2825
    expect(decision.chosenConnector).toBe("razorpay");
  });
});
