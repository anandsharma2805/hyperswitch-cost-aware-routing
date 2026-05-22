import type { RouterConfig } from "../src/config.js";
import { InMemorySuccessWindow } from "../src/success-window.js";

export function baseConfig(): RouterConfig {
  return {
    floorSuccessRate: 0.9,
    windowMinutes: 5,
    connectors: [
      {
        name: "stripe_test",
        baseUrl: "http://stripe.test/charge",
        pctFee: 0.029,
        fixedFeeMinor: 30,
        supportsCurrencies: ["USD", "EUR"],
        supportsPaymentMethods: ["card"],
        supportsBinPrefixes: ["4", "5"],
      },
      {
        name: "adyen_test",
        baseUrl: "http://adyen.test/charge",
        pctFee: 0.028,
        fixedFeeMinor: 25,
        supportsCurrencies: ["USD", "EUR", "INR"],
        supportsPaymentMethods: ["card"],
        supportsBinPrefixes: ["4", "5", "6"],
      },
      {
        name: "razorpay",
        baseUrl: "http://razorpay.test/charge",
        pctFee: 0.02,
        fixedFeeMinor: 200,
        supportsCurrencies: ["INR"],
        supportsPaymentMethods: ["card", "upi"],
        supportsBinPrefixes: ["6"],
      },
    ],
  };
}

export function freshWindow(cfg: RouterConfig): InMemorySuccessWindow {
  return new InMemorySuccessWindow(cfg.windowMinutes);
}

export function fillWindow(
  win: InMemorySuccessWindow,
  connector: string,
  successes: number,
  failures: number,
): void {
  for (let i = 0; i < successes; i += 1) win.record(connector, true);
  for (let i = 0; i < failures; i += 1) win.record(connector, false);
}
