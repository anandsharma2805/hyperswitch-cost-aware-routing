#!/usr/bin/env node
// Poll cost-aware-router /health until it responds 200 or the timeout fires.
// Used by `npm run demo` so reviewers don't have to eyeball compose logs.

const url = process.env.HEALTH_URL ?? "http://localhost:9080/health";
const timeoutMs = Number(process.env.READY_TIMEOUT_MS ?? "30000");
const intervalMs = Number(process.env.READY_INTERVAL_MS ?? "500");

const started = Date.now();
process.stdout.write(`Waiting for ${url} ...`);

let lastErr = null;
while (Date.now() - started < timeoutMs) {
  try {
    const res = await fetch(url);
    if (res.ok) {
      const body = await res.json();
      process.stdout.write(" ready\n");
      console.log(JSON.stringify(body, null, 2));
      process.exit(0);
    }
    lastErr = `status ${res.status}`;
  } catch (err) {
    lastErr = err instanceof Error ? err.message : String(err);
  }
  process.stdout.write(".");
  await new Promise((r) => setTimeout(r, intervalMs));
}

process.stdout.write(` failed after ${timeoutMs}ms\n`);
console.error(`last error: ${lastErr}`);
process.exit(1);
