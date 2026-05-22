#!/usr/bin/env node
// Wrapper that runs the k6 load test in a Docker container so reviewers
// don't have to install k6 separately. Captures the summary to
// loadtest/summary.json for the SPEC §9 bonus.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const loadtestDir = resolve(here, "..", "loadtest");

const target =
  process.env.TARGET_URL ?? "http://host.docker.internal:9080/payments";

const args = [
  "run",
  "--rm",
  "-i",
  "-v",
  `${loadtestDir}:/loadtest`,
  "-e",
  `TARGET_URL=${target}`,
  "grafana/k6:latest",
  "run",
  "--summary-export=/loadtest/summary.json",
  "/loadtest/k6.js",
];

console.log(`> docker ${args.join(" ")}`);
const proc = spawn("docker", args, { stdio: "inherit" });
proc.on("exit", (code) => process.exit(code ?? 1));
