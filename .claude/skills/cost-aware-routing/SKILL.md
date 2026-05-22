---
name: cost-aware-routing
description: Use when working on cost-aware-router/ or its tests. Gives you the project's mental model (interfaces, decision boundary, where each SPEC section lives) so you don't have to re-read the codebase from scratch every session.
---

# cost-aware-routing skill

## When to invoke

Use when the user wants to:
- Add or modify a routing strategy (anything implementing `RoutingStrategy`).
- Add or modify a connector to `config/connectors.yml`.
- Debug a `degraded_fallback` event in metrics or logs.
- Add a new endpoint to the cost-aware-router service.
- Touch the Hyperswitch `/decide-gateway` protocol mapping.

## Project mental model

This repo extends Hyperswitch with a cost-aware routing decision engine. It's a sidecar
service that Hyperswitch calls via the documented `open_router` extension protocol.

### The three big abstractions

- **`RoutingStrategy`** (`src/strategy.ts`) — interface. One method: `decide(ctx) → Decision`.
  `CostAwareRouter` implements it. Future `AdaptiveRetryRouter` or `BinBasedRouter` plug in
  here without HTTP-layer changes.

- **`SuccessWindow`** (`src/success-window.ts`) — interface. `InMemorySuccessWindow` is the
  current impl. The 4-hour follow-up in DECISIONS.md is `RedisSuccessWindow` — when
  swapping it in, only `src/index.ts` changes.

- **`TraceStore`** (`src/trace-store.ts`) — interface backing the bonus
  `GET /v1/payments/:id/routing-trace`. `InMemoryTraceStore` is FIFO-bounded.

### Where each SPEC section lives

| SPEC §       | File |
|:-:|---|
| §4.1 decide-gateway       | `src/routes/decide-gateway.ts` + `src/openrouter.ts` |
| §4.2 payments             | `src/routes/payments.ts` + `src/orchestrator.ts` |
| §4.3 trace API (BONUS)    | `src/routes/trace.ts` |
| §4.4 metrics (BONUS)      | `src/metrics.ts` + `src/routes/observability.ts` |
| §4.5 feedback             | `src/routes/payments.ts` (alongside /payments) |
| §5  algorithm             | `src/cost-aware.ts` |
| §6  config schema         | `src/config.ts` + `config/connectors.yml` |
| §7  test categories       | `tests/{happy-path,edge-cases,failure-modes}.test.ts` |
| §8  Hyperswitch overlay   | `docker-compose.yml` (with-hyperswitch profile) |

## Rules of the road

- **Never write a `if currency === "INR"` or similar hardcoded rule.** All routing
  knobs go in `config/connectors.yml`. This is the auto-fail clause of the brief; the
  config-loaded `Connector` type is what exists to answer it.

- **Add a test before changing the algorithm.** The 13 existing tests are the regression
  net. Edge cases (degraded fallback, zero-sample, tiebreak determinism) are non-obvious;
  break them and you've broken something a reviewer would catch.

- **Decision latency budget: < 200 ms p99 end-to-end.** Pure algorithm is currently
  ~600 µs. If a change pushes pure-algorithm latency above ~5 ms, you've probably added
  an unnecessary loop. The k6 baseline is in `loadtest/SUMMARY.md`.

- **Cardinality budget for metrics: connectors × 3 reasons.** Don't add high-cardinality
  labels (`payment_id`, `merchant_id`) to `routing_decisions_total`. The TypeScript types
  on `metrics.ts` enforce this — keep them tight.

- **PII**: only the first-6 BIN ever enters the service. PAN, CVV, expiry must never
  be accepted or logged. `src/logger.ts` redact paths are the safety net.

## When you finish a change, run

```
npm run typecheck --workspaces --if-present
npm test --workspaces --if-present
```

Both should be green before you commit.
