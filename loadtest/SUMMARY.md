# Load test — `POST /payments` at 100 RPS for 60 s

> SPEC §9 / Bonus +5 criterion. Pass condition: p99 latency < 200 ms.

## How to reproduce

```bash
# Bring up the default stack:
docker compose up -d

# Wait for cost-aware-router to be healthy:
node scripts/wait-ready.mjs

# Run the load test:
node scripts/load-test.mjs
# (or directly via PowerShell on Windows:)
docker run --rm -i -v "${PWD}/loadtest:/loadtest" \
  -e TARGET_URL=http://host.docker.internal:9080/payments \
  grafana/k6:latest run --summary-export=/loadtest/summary.json /loadtest/k6.js
```

The script is at [`loadtest/k6.js`](./k6.js). Raw run log: [`loadtest/run.log`](./run.log). Machine-readable summary: [`loadtest/summary.json`](./summary.json).

## Results

| Metric | Value | Threshold | Verdict |
|---|---|---|---|
| Sustained RPS                  | 100.0 req/s (6001/60 s) | 100   | ✅ |
| **p99 http_req_duration**      | **75.26 ms**            | < 200 ms | ✅ |
| p95 http_req_duration          | 20.17 ms                | —     | — |
| Median http_req_duration       | 13.91 ms                | —     | — |
| http_req_failed rate           | 0.00 %                  | < 10 % | ✅ |
| checks_succeeded               | 12002 / 12002 (100 %)   | —     | ✅ |

Every request was checked for `status === 200` **and** that the response body
contained `"chosenConnector"`. All 12,002 checks passed.

## What the load is actually exercising

The k6 VUs hammer `POST /payments` which exercises the **full custom path**:

1. Zod validation of the request body
2. `CostAwareRouter.decide(...)` — the algorithm itself
   (filter → SR partition → cost rank → tiebreak)
3. `InMemorySuccessWindow.successRate(...)` for each connector
4. Metrics increment (counter + histogram)
5. `InMemoryTraceStore.put(...)` — bounded LRU insert
6. HTTP call to `mock-connectors` (which sleeps 5–15 ms per profile)
7. Recording the outcome back into the success window

So the measured p99 includes the algorithm + every interface implementation +
a real HTTP roundtrip to the mock PSP. The pure algorithm itself runs in
~600 µs on the same hardware (see `decisionLatencyMicros` in any
`routing-trace` response).

## Notes

- All four mock connectors had non-zero failure rates (`MOCK_FAILURE_RATE_*`
  envs in `docker-compose.yml`), so a small fraction of payments came back
  with `outcome: "failed"` from the mock. From the *router's* perspective
  this was still a successful HTTP response (the router returns 200 with
  `outcome: "failed"` in the body), which is why `http_req_failed` is 0.00 %
  but the cost-aware-router gracefully degrades to alternate connectors as
  the success window fills in.
- Docker Desktop on Windows 11 (16 GB RAM, the routing container limited to
  its default share). No tuning was applied — this is the out-of-the-box
  shape of the system.
- The peak in `max=180.17 ms` is almost certainly a cold-start GC / IO blip;
  p99 stayed well under 200 ms throughout.
