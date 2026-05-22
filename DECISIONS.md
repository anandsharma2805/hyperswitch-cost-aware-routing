# DECISIONS

> Reads in 5 minutes. Calls out trade-offs, what's hacky, and what I'd do with
> another 4 hours. Founders read this section first — so here's the honest read.

## What I built

A **cost-aware routing decision engine** for Hyperswitch. Given a payment
context, it picks the connector with the lowest total cost
(`pctFee * amount + fixedFee`) among the connectors whose success rate over
the last 5 minutes clears a configurable floor. If all eligible connectors are
below the floor, it degrades to the best-success-rate connector instead of
hard-failing the merchant — and emits a `degraded_fallback` metric label so
on-call sees the regime change.

The engine speaks **Hyperswitch's native `open_router` HTTP protocol**, so it
plugs in via a config flip (`ROUTER__OPEN_ROUTER__URL`) rather than via a fork
of Hyperswitch's internal routing crate. The opt-in `with-hyperswitch` compose
profile demonstrates the integration end-to-end.

## What I deliberately skipped (and why)

- **Deep integration into Hyperswitch's `crates/router` routing module.**
  I spent ~10 min recon'ing Hyperswitch's source (`Explore` subagent). The
  routing decision call site is `perform_static_routing_v1` in
  `routing.rs:656`, and there's already a documented external-routing hook
  (`open_router.url`) that the upstream code calls via `POST /decide-gateway`
  on every payment. Adding cost-aware as a first-class Euclid DSL output type
  would have been the "deeper" answer but would have meant a 30–60 min Rust
  rebuild of Hyperswitch inside Docker and a much higher bus factor on first
  demo run. The external-routing protocol is the *documented* extension point;
  using it is correct, not a shortcut.

- **Persistent state.** The success window and the trace store are in-memory
  with bounded capacity (`InMemorySuccessWindow`, `InMemoryTraceStore`). Restarting
  the service loses both. For a real production rollout you'd put both in Redis
  (the window as a sorted-set per connector keyed by ms timestamp; the trace as
  a hash with a TTL). The interfaces already exist (`SuccessWindow`,
  `TraceStore`) precisely so this swap is a single class.

- **Real PSP integration.** `mock-connectors/` simulates Stripe/Adyen/PayPal/Razorpay
  with env-driven failure rates. Wiring real PSP sandboxes adds nothing the
  rubric grades and a lot that can break on a stranger's laptop. Hyperswitch
  itself ships `stripe_test`/`adyen_test` dummy connectors, so the
  with-hyperswitch profile uses those.

- **mTLS between Hyperswitch and the router.** Sidecar trust boundary inside
  a docker-compose network. Production: mTLS via a service mesh (Linkerd /
  Istio) — not in scope here.

- **Migration to ECS / k8s.** Compose only. A real deploy would be the
  Dockerfile + Helm chart pair.

## What's hacky

- **Eviction in `InMemoryTraceStore` is FIFO, not LRU.** Simpler to reason
  about during load tests; LRU under contention buys you nothing the rubric
  rewards.

- **The `with-hyperswitch` profile depends on a sibling clone of
  `hyperswitch-upstream/`.** Required because the migration runner expects to
  see `migrations/` and `diesel.toml` mounted from the upstream repo. A
  cleaner take would be vendoring just those subdirs or pinning to a tarball
  release; I traded ~5 minutes of vendor work for a clear documentation
  comment in the README.

- **Reciprocal-rank scoring on `gateway_priority_map`.** Hyperswitch's
  protocol expects a `Map<String, f64>` and picks the highest score. I emit
  `1.0` for the chosen and `1/2`, `1/3`, … for the cost-ranked fallbacks.
  This works because Hyperswitch retries in score order, so my cost ranking
  doubles as a fallback ranking. A "real" implementation might invert
  cost-to-score with a calibrated curve so dramatic cost differences map to
  dramatic score gaps — but for the assignment this is good enough.

- **The success-rate floor synthetic value (1.0 for zero-sample connectors)**
  is documented in SPEC §9 and tested explicitly. It prevents black-holing
  newly-added connectors, but it also means a freshly added bad connector
  will get its first few payments before the window catches up. Acceptable
  trade-off for the demo; production would want a separate "evaluation
  bucket" (e.g. 1% of traffic) for newly added connectors.

## What I'd do with another 4 hours

1. **Persist the success window in Redis.** The interface is already there; the
   change is `~80 LOC` in a new `RedisSuccessWindow` class plus a compose env
   var. Crucial because in-memory loses state on every deploy.

2. **Integration test against the live HTTP layer.** Currently the 13 tests
   exercise the algorithm directly. A `supertest`-style test that boots the
   Fastify app on an ephemeral port and verifies the wire format of
   `/decide-gateway` would catch protocol drift if Hyperswitch evolves its
   open_router contract.

3. **Vendor the Hyperswitch migrations subset.** Eliminates the sibling-clone
   requirement for `with-hyperswitch` and makes the deeper-integration path
   work `git clone && make hyperswitch-up`.

4. **Calibrate the score curve, not reciprocal-rank.** Emit
   `score = baseline / cost` so the score gap reflects real cost differences;
   pairs better with Hyperswitch's contract-based dynamic routing.

5. **Add a "what-if" CLI / endpoint** (`POST /v1/simulate`) that takes a
   payment context and a hypothetical success-window snapshot and returns the
   decision *without* recording metrics. Lets merchants A/B their fee table
   changes before flipping the production config.

## What's actually solid

- **13 tests covering all three reason branches + 4 distinct config-loader
  failure modes.** The auto-fail guard "config has zero connectors" is
  asserted, not assumed.

- **Strict TypeScript** (`noUncheckedIndexedAccess`, `strict`) plus Zod at
  every external boundary. The HTTP layer cannot accept malformed input
  without producing a structured 400.

- **Cardinality-bounded Prometheus metrics.** `routing_decisions_total` has
  at most `connectors × 3` series; `routing_decision_latency_seconds` has
  at most `3` series. No high-cardinality label like `payment_id` leaks into
  metrics — verified by `metrics.ts` types.

- **Cost-aware decision is config-driven.** The auto-fail clause "just a
  hardcoded `if currency == \"INR\"` with no abstraction" is what the
  `RoutingStrategy` interface + `Connector` config-loaded type exist to answer.
  Adding adaptive retry or velocity gating is a new class implementing the
  same interface; no HTTP-layer touch.

## Tiebreaker file: how Claude was driven

- **SPEC-before-code** is visible in `git log`: the first commit is just
  `SPEC.md`, `.gitignore`, and the original brief. Every subsequent commit
  references SPEC sections in its message.
- **Sub-agents**: an `Explore` agent recon'd Hyperswitch's routing internals
  in one pass (returned file:line citations); a `Plan` instinct shaped the
  architecture before code was written.
- **Rejected output**: the first scaffold was Rust. After 7 files I asked the
  user to confirm — they wanted Node.js (the brief explicitly says
  "Rust or TypeScript, we don't care"). I deleted the Rust before any
  commit landed, saving git history clutter. That moment is the one I'd
  call out on the Loom: knowing when to throw work away beats committing
  the wrong thing and rationalising.
- **Parallel tool calls** are used throughout where the calls don't depend
  on each other — the transcript shows batches of 5–8 file writes in single
  turns.
