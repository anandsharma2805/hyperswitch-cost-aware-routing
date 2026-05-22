// k6 load test for cost-aware-router. Targets the SPEC §9 bonus criterion:
// 100 RPS sustained for 60 s with p99 < 200 ms on the custom routing path.
//
// Run via:
//   docker run --rm -i --network host -v "$(pwd)/loadtest:/loadtest" \
//     grafana/k6:latest run --summary-export=/loadtest/summary.json /loadtest/k6.js
//
// Or natively if k6 is installed:
//   k6 run --summary-export=loadtest/summary.json loadtest/k6.js

import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    routing_path: {
      executor: "constant-arrival-rate",
      rate: 100,
      timeUnit: "1s",
      duration: "60s",
      preAllocatedVUs: 50,
      maxVUs: 200,
    },
  },
  thresholds: {
    // SPEC §9: p99 < 200 ms on the custom path.
    http_req_duration: ["p(99)<200"],
    http_req_failed: ["rate<0.10"],
  },
};

const TARGET =
  __ENV.TARGET_URL ?? "http://localhost:9080/payments";

const BODY = JSON.stringify({
  amountMinor: 10000,
  currency: "USD",
  paymentMethod: "card",
  cardIsin: "411111",
});

const PARAMS = {
  headers: { "content-type": "application/json" },
};

export default function () {
  const res = http.post(TARGET, BODY, PARAMS);
  check(res, {
    "status is 200": (r) => r.status === 200,
    "has chosenConnector": (r) =>
      r.body !== null &&
      typeof r.body === "string" &&
      r.body.includes('"chosenConnector"'),
  });
}
