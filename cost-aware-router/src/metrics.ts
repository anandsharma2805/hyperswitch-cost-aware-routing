import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from "prom-client";

import type { RouterConfig } from "./config.js";
import type { DecisionReason } from "./types.js";

/**
 * Prometheus metrics. SPEC §4.4 (Bonus +5).
 *
 * Cardinality budget: connector label is bounded by the config (typically
 * 3–10 connectors); reason label has 3 fixed values. So
 * `routing_decisions_total` has at most ~30 series — safe for Prometheus.
 */
export class Metrics {
  readonly registry = new Registry();

  readonly decisions: Counter<"connector" | "reason">;
  readonly latency: Histogram<"reason">;
  readonly successWindow: Gauge<"connector" | "window">;
  readonly httpRequests: Counter<"method" | "route" | "status">;

  constructor() {
    collectDefaultMetrics({ register: this.registry });

    this.decisions = new Counter({
      name: "routing_decisions_total",
      help: "Routing decisions made, labelled by chosen connector and reason.",
      labelNames: ["connector", "reason"],
      registers: [this.registry],
    });

    this.latency = new Histogram({
      name: "routing_decision_latency_seconds",
      help: "Time taken to compute a routing decision (algorithm only, no I/O).",
      labelNames: ["reason"],
      buckets: [
        0.0005, 0.001, 0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25,
      ],
      registers: [this.registry],
    });

    this.successWindow = new Gauge({
      name: "connector_success_rate",
      help: "Observed success rate per connector over the configured window.",
      labelNames: ["connector", "window"],
      registers: [this.registry],
    });

    this.httpRequests = new Counter({
      name: "http_requests_total",
      help: "HTTP requests handled by the cost-aware-router service.",
      labelNames: ["method", "route", "status"],
      registers: [this.registry],
    });
  }

  recordDecision(params: {
    connector: string;
    reason: DecisionReason;
    latencyMicros: number;
  }): void {
    this.decisions.inc({ connector: params.connector, reason: params.reason });
    this.latency.observe({ reason: params.reason }, params.latencyMicros / 1_000_000);
  }

  updateSuccessGauges(
    cfg: RouterConfig,
    rates: ReadonlyMap<string, { rate: number; samples: number }>,
  ): void {
    const windowLabel = `${cfg.windowMinutes}m`;
    for (const connector of cfg.connectors) {
      const sr = rates.get(connector.name);
      if (sr && sr.samples > 0) {
        this.successWindow.set(
          { connector: connector.name, window: windowLabel },
          sr.rate,
        );
      }
    }
  }

  async expose(): Promise<string> {
    return this.registry.metrics();
  }

  contentType(): string {
    return this.registry.contentType;
  }
}
