---
description: Bring the stack up, run the end-to-end demo curls, verify the routing trace + metrics endpoints respond, and report pass/fail in one short table.
allowed-tools: Bash
---

You're running the smoke test for the cost-aware routing stack.

## Steps

Run these commands in order. Capture output for the final report.

1. `docker compose ps --format '{{.Service}}\t{{.Status}}'` — confirm the four required services are healthy (`pg`, `redis`, `mock-connectors`, `cost-aware-router`). If any is missing, `docker compose up -d` and re-check.

2. `curl -fsS http://localhost:9080/health` — must return JSON with `"status":"ok"`.

3. `curl -fsS -X POST http://localhost:9080/payments -H 'content-type: application/json' -d '{"amountMinor":10000,"currency":"USD","paymentMethod":"card","cardIsin":"411111"}'` — capture the `paymentId`. Expect `"chosenConnector":"adyen_test"` (cheapest above floor) and `"outcome":"succeeded"`.

4. `curl -fsS http://localhost:9080/v1/payments/<paymentId>/routing-trace` — must return a JSON object with `costRanking` containing all eligible candidates in ascending cost order. **DRIFT** if `chosen` doesn't match the first entry of `costRanking` whose connector is in `aboveFloor`.

5. `curl -fsS http://localhost:9080/metrics | grep '^routing_decisions_total{'` — must show at least one series.

6. `curl -fsS -X POST http://localhost:9080/payments -H 'content-type: application/json' -d '{"amountMinor":100000,"currency":"JPY","paymentMethod":"card","cardIsin":"411111"}'` — expect HTTP 400 with `code: "no_eligible_connector"`. NOT a 500.

## Report format

A 6-row markdown table: step, command, expected, observed, ✓/✗. Then one paragraph at the bottom: was the smoke test green or red, and if red, the smallest hypothesis for *why* (don't fix; just hypothesise).
