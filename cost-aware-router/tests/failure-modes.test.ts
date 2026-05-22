import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig } from "../src/config.js";
import { CostAwareRouter } from "../src/cost-aware.js";
import { NoEligibleConnectorError } from "../src/strategy.js";

import { baseConfig, fillWindow, freshWindow } from "./fixtures.js";

describe("CostAwareRouter — failure modes", () => {
  it("rejects payments with no eligible connector for the requested currency", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    fillWindow(win, "stripe_test", 100, 0);
    fillWindow(win, "adyen_test", 100, 0);

    const router = new CostAwareRouter(cfg, win);
    // JPY is not supported by any connector in the fixture.
    expect(() =>
      router.decide({
        amountMinor: 10_000,
        currency: "JPY",
        paymentMethod: "card",
        cardIsin: "411111",
      }),
    ).toThrow(NoEligibleConnectorError);
  });

  it("rejects payments when the eligibleGatewayList excludes all candidates", () => {
    const cfg = baseConfig();
    const win = freshWindow(cfg);
    const router = new CostAwareRouter(cfg, win);
    expect(() =>
      router.decide({
        amountMinor: 10_000,
        currency: "USD",
        paymentMethod: "card",
        cardIsin: "411111",
        eligibleGatewayList: ["nonexistent_connector"],
      }),
    ).toThrow(NoEligibleConnectorError);
  });
});

describe("config loader — failure modes", () => {
  function writeYaml(content: string): string {
    const dir = mkdtempSync(join(tmpdir(), "router-cfg-"));
    const p = join(dir, "connectors.yml");
    writeFileSync(p, content, "utf8");
    return p;
  }

  it("rejects a config with zero connectors (auto-fail guard)", () => {
    const p = writeYaml(`
floorSuccessRate: 0.9
windowMinutes: 5
connectors: []
`);
    expect(() => loadConfig(p)).toThrow(ConfigError);
  });

  it("rejects duplicate connector names", () => {
    const p = writeYaml(`
floorSuccessRate: 0.9
windowMinutes: 5
connectors:
  - name: stripe_test
    baseUrl: http://x/charge
    pctFee: 0.029
    fixedFeeMinor: 30
    supportsCurrencies: [USD]
    supportsPaymentMethods: [card]
  - name: stripe_test
    baseUrl: http://y/charge
    pctFee: 0.03
    fixedFeeMinor: 0
    supportsCurrencies: [EUR]
    supportsPaymentMethods: [card]
`);
    expect(() => loadConfig(p)).toThrow(/duplicate connector name/);
  });

  it("rejects an out-of-range floor success rate", () => {
    const p = writeYaml(`
floorSuccessRate: 1.5
windowMinutes: 5
connectors:
  - name: x
    baseUrl: http://x/charge
    pctFee: 0.02
    fixedFeeMinor: 0
    supportsCurrencies: [USD]
    supportsPaymentMethods: [card]
`);
    expect(() => loadConfig(p)).toThrow(ConfigError);
  });

  it("returns a clear error on missing config file (not a silent panic)", () => {
    expect(() => loadConfig("/tmp/does-not-exist-12345.yml")).toThrow(
      /failed to read config/,
    );
  });
});
