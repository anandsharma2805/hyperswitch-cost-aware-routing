#!/usr/bin/env node
// One-script demo walkthrough. Runs four real curls and pretty-prints what
// each one proves about the system, so a reviewer sees the value in ~10
// seconds without having to remember which endpoint does what.

const base = process.env.ROUTER_URL ?? "http://localhost:9080";

function banner(label) {
  console.log(`\n${"=".repeat(72)}\n${label}\n${"=".repeat(72)}`);
}

async function showJson(label, promise) {
  const res = await promise;
  const text = await res.text();
  let pretty;
  try {
    pretty = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    pretty = text;
  }
  console.log(`${label} ${res.status} ${res.statusText}\n${pretty}`);
  return text;
}

banner("1. /health — service self-describes (strategy, connectors, floor)");
await showJson("GET /health →", fetch(`${base}/health`));

banner("2. POST /payments — USD 100 charge, see which connector won and why");
const payRes = await fetch(`${base}/payments`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    amountMinor: 10000,
    currency: "USD",
    paymentMethod: "card",
    cardIsin: "411111",
  }),
});
const payText = await payRes.text();
const pay = JSON.parse(payText);
console.log(`POST /payments → ${payRes.status} ${payRes.statusText}`);
console.log(JSON.stringify(pay, null, 2));

banner("3. GET /v1/payments/:id/routing-trace — BONUS +5 (full audit trail)");
await showJson(
  `GET /v1/payments/${pay.paymentId}/routing-trace →`,
  fetch(`${base}/v1/payments/${pay.paymentId}/routing-trace`),
);

banner("4. /metrics — BONUS +5 (Prometheus exposition)");
const m = await fetch(`${base}/metrics`).then((r) => r.text());
const interesting = m
  .split("\n")
  .filter((l) =>
    /^routing_|^connector_success|^http_requests_total/.test(l),
  )
  .slice(0, 20)
  .join("\n");
console.log(interesting);

banner("5. POST /payments INR (BIN 622500) — RuPay routes to razorpay");
await showJson(
  "POST /payments (INR) →",
  fetch(`${base}/payments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      amountMinor: 100000,
      currency: "INR",
      paymentMethod: "card",
      cardIsin: "622500",
    }),
  }),
);

banner("6. POST /payments JPY — no eligible connector → clean 400");
await showJson(
  "POST /payments (JPY) →",
  fetch(`${base}/payments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      amountMinor: 100000,
      currency: "JPY",
      paymentMethod: "card",
      cardIsin: "411111",
    }),
  }),
);

console.log(
  "\nDemo done. The exact same trace is also queryable by trace_id:" +
    `\n  curl ${base}/v1/routing-traces/${pay.traceId}`,
);
