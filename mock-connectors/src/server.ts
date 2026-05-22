import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import Fastify, { type FastifyInstance } from "fastify";

import { ChargeRequestSchema, MOCK_PROFILES, type MockProfile } from "./connectors.js";

export function buildMockServer(): FastifyInstance {
  const app = Fastify({
    logger: {
      level: process.env["LOG_LEVEL"] ?? "info",
      transport:
        process.env["NODE_ENV"] !== "production"
          ? {
              target: "pino-pretty",
              options: {
                colorize: true,
                translateTime: "SYS:HH:MM:ss.l",
                ignore: "pid,hostname",
              },
            }
          : undefined,
    },
  });

  app.get("/health", async () => ({
    status: "ok",
    profiles: MOCK_PROFILES.map((p) => ({
      name: p.name,
      path: p.path,
      failureRate: p.failureRate,
      latencyMs: p.latencyMs,
    })),
  }));

  for (const profile of MOCK_PROFILES) {
    registerCharge(app, profile);
  }

  app.setNotFoundHandler((req, reply) => {
    reply.code(404).send({
      error: {
        code: "unknown_path",
        message: `${req.method} ${req.url} not implemented by mock-connectors`,
        knownPaths: MOCK_PROFILES.map((p) => `${p.path}/charge`),
      },
    });
  });

  return app;
}

function registerCharge(app: FastifyInstance, profile: MockProfile): void {
  app.post(`${profile.path}/charge`, async (req, reply) => {
    const parsed = ChargeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: "invalid_request", message: parsed.error.message },
      });
    }

    if (profile.latencyMs > 0) {
      await sleep(profile.latencyMs);
    }

    const shouldFail = Math.random() < profile.failureRate;
    const chargeId = `${profile.name}_${randomUUID().slice(0, 12)}`;

    if (shouldFail) {
      return reply.code(502).send({
        connector: profile.name,
        chargeId,
        status: "failed",
        reason: "simulated_failure",
      });
    }

    return reply.send({
      connector: profile.name,
      chargeId,
      status: "succeeded",
      amountMinor: parsed.data.amountMinor,
      currency: parsed.data.currency,
    });
  });
}
