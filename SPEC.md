# SPEC — Cost-Aware Routing for Hyperswitch

> **Written before code.** Commit history will show this file landing in the first commit, followed by implementation. This is the contract the implementation must satisfy, not a post-hoc description.

## 1. Problem

Hyperswitch routes payments across PSPs via static rules (Euclid DSL), success-rate (SR) algorithms, and elimination routing. **It does not natively pick the cheapest connector** for a given payment that still meets a minimum reliability bar. A merchant processing 10k payments/day across Stripe (2.9% + $0.30), Adyen (2.8% + $0.25), and Razorpay (2.5% + $0.20) saves ~$X/month by routing each transaction to the cheapest connector whose recent success rate clears a configurable floor.

## 2. Goal

Add a **cost-aware routing decision engine** as a sidecar service that Hyperswitch consults via its native `open_router` extension protocol (`POST /decide-gateway`). The engine picks the connector that:

1. Is **eligible** for the payment (currency / payment method supported, not in maintenance, BIN-compatible).
2. Has **success rate over the last N minutes ≥ floor** (configurable, default 95%).
3. Has **lowest total cost** for the (amount, currency) tuple — `fixed_fee + percentage_fee * amount`.

If all candidates fail the floor → fall back to the highest-SR connector and emit a `degraded_fallback` decision reason.

## 3. Non-goals

- Re-implementing Hyperswitch's existing routing primitives.
- Persisting routing state in Postgres (success window is in-memory; doc'd in DECISIONS.md as 4-hour-followup item).
- Real PSP integration (Stripe/Adyen/Razorpay are mocked).
- Authentication on the routing decision endpoint (sidecar trust boundary; documented).

## 4. API contract

### 4.1 `POST /decide-gateway` (Hyperswitch open_router protocol)
Request: `OpenRouterDecideGatewayRequest` (see `hyperswitch-upstream/crates/api_models/src/open_router.rs:21`).
Response: `DecidedGateway` (line 99) — populates `gateway_priority_map: HashMap<String, f64>` where score = 1/cost (higher is cheaper).

### 4.2 `POST /payments` (direct demo path)
Request body:
```json
{ "amount": 5000, "currency": "USD", "card_isin": "411111", "payment_method": "card" }
```
Response: `{ "payment_id": "...", "chosen_connector": "...", "outcome": "succeeded|failed", "trace_id": "..." }`.

This path lets reviewers run the demo with one curl even if Hyperswitch's open_router wiring is misconfigured. It is documented as a demo convenience.

### 4.3 `GET /v1/payments/{id}/routing-trace` (BONUS +5)
Returns the full `DecisionTrace` for a payment: inputs, eligible candidates, candidates filtered (and why), cost-ranked list, chosen, fallback used (yes/no), latency.

### 4.4 `GET /metrics` (BONUS +5)
Prometheus exposition format. Required series:
- `routing_decisions_total{connector, reason}` (counter)
- `routing_decision_latency_seconds` (histogram)
- `connector_success_window{connector, window="5m"}` (gauge)

### 4.5 `POST /feedback`
Pushes payment outcome (success/failure) into the success-rate sliding window. Called by the demo orchestrator after each forwarded payment. Body: `{ "connector": "...", "success": bool }`.

## 5. Decision algorithm

```
fn decide(req) -> Decision:
  candidates = config.connectors.filter(supports(req.currency, req.payment_method))
  if req.card_isin: candidates.filter(bin_supported(req.card_isin))
  if candidates.empty: return Err(NoEligibleConnector)

  filtered = candidates.filter(|c| success_window.sr(c, 5min) >= floor)
  if filtered.empty:
    # Degraded: pick best-SR rather than fail
    chosen = candidates.max_by(success_window.sr)
    return Decision { chosen, reason: degraded_fallback, ... }

  ranked = filtered.sorted_by(cost_for(req.amount, req.currency))
  return Decision { chosen: ranked[0], reason: lowest_cost_above_floor, ... }
```

## 6. Configuration

`config/connectors.yml`:
```yaml
floor_success_rate: 0.95
window_minutes: 5
connectors:
  - name: stripe_test
    base_url: http://mock-connectors:7001/stripe
    pct_fee: 0.029
    fixed_fee_cents: 30
    supports_currencies: [USD, EUR, GBP]
    supports_payment_methods: [card]
    supports_bin_prefixes: ["4", "5", "3"]
  - name: adyen_test
    base_url: http://mock-connectors:7001/adyen
    pct_fee: 0.028
    fixed_fee_cents: 25
    supports_currencies: [USD, EUR, GBP, INR]
    ...
```

All connectors and parameters are config-driven. No hardcoded `if currency == "INR"`.

## 7. Tests (required by scorecard)

- **Happy path**: 3 connectors all above floor → cheapest selected, trace populated.
- **Edge: all below floor**: degraded fallback returns best-SR connector with reason `degraded_fallback`.
- **Edge: tied cost**: deterministic tiebreaker (alphabetical by name) prevents flapping.
- **Failure mode: malformed config**: server starts with sensible error message, not silent panic.
- **Failure mode: connector list empty**: `400` with `NoEligibleConnector`, not 500.

## 8. Hyperswitch integration

`config/hyperswitch.toml` overlay (mounted over the standard image's config) adds:
```toml
[open_router]
url = "http://cost-aware-router:9080"
static_routing_enabled = false
dynamic_routing_enabled = true
```

Hyperswitch's `crates/router/src/core/payments/routing/utils.rs:84` reads this URL and calls `POST {url}/decide-gateway` (verified call site: `routing.rs:2017`).

## 9. Non-functional

- p99 < 200 ms for the custom routing path under 100 RPS for 60 s (BONUS target).
- All requests get a `trace_id`; logs never include card PAN (only first-6 BIN); production-instinct note in DECISIONS.md.
- Graceful degradation: if the success window has zero samples for a connector, treat as "unknown" → eligible (don't filter out new connectors).

## 10. Out of scope for the 1–2 hour build (documented in DECISIONS.md)

- Persistent success window (Redis) — in-memory now.
- True deep integration into Hyperswitch's Euclid DSL.
- Real merchant-account provisioning (we use Hyperswitch's `stripe_test`, `adyen_test` dummy connectors).
- TLS / mTLS between hyperswitch-router and cost-aware-router (docker-compose internal network).
