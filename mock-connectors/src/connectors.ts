import { z } from "zod";

/**
 * Mock PSP profiles. Each "connector" runs at its own URL path; the failure
 * rate is configured by an env var so reviewers can produce different
 * trace shapes deterministically:
 *
 *   MOCK_FAILURE_RATE_STRIPE=0.50  → stripe fails 50% of the time
 *   MOCK_FAILURE_RATE_ADYEN=0.05   → adyen fails ~5% of the time
 */
export type MockProfile = {
  name: string;
  path: string;
  /** 0.0 = never fail, 1.0 = always fail */
  failureRate: number;
  latencyMs: number;
};

export const MOCK_PROFILES: MockProfile[] = [
  {
    name: "stripe_test",
    path: "/stripe",
    failureRate: parseRate("MOCK_FAILURE_RATE_STRIPE", 0.02),
    latencyMs: parseInt(process.env["MOCK_LATENCY_STRIPE"] ?? "5"),
  },
  {
    name: "adyen_test",
    path: "/adyen",
    failureRate: parseRate("MOCK_FAILURE_RATE_ADYEN", 0.05),
    latencyMs: parseInt(process.env["MOCK_LATENCY_ADYEN"] ?? "8"),
  },
  {
    name: "paypal_test",
    path: "/paypal",
    failureRate: parseRate("MOCK_FAILURE_RATE_PAYPAL", 0.08),
    latencyMs: parseInt(process.env["MOCK_LATENCY_PAYPAL"] ?? "12"),
  },
  {
    name: "razorpay",
    path: "/razorpay",
    failureRate: parseRate("MOCK_FAILURE_RATE_RAZORPAY", 0.10),
    latencyMs: parseInt(process.env["MOCK_LATENCY_RAZORPAY"] ?? "15"),
  },
];

function parseRate(envKey: string, fallback: number): number {
  const raw = process.env[envKey];
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (Number.isNaN(n) || n < 0 || n > 1) {
    throw new Error(
      `${envKey}=${raw} must be a number in [0, 1]`,
    );
  }
  return n;
}

export const ChargeRequestSchema = z
  .object({
    amountMinor: z.number().int().nonnegative(),
    currency: z.string().length(3),
    paymentMethod: z.string().optional(),
    cardIsin: z.string().optional(),
    paymentId: z.string().optional(),
  })
  .passthrough();
