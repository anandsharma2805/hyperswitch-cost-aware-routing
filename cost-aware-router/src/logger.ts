import pino, { type LoggerOptions } from "pino";

const isDev = process.env["NODE_ENV"] !== "production";

/**
 * Pino options shared by Fastify and the bare logger. We pass *options*
 * (not a pino instance) to Fastify so its FastifyInstance type stays as
 * the default `FastifyBaseLogger` and route registration types compose
 * cleanly across files.
 */
export const loggerOptions: LoggerOptions = {
  level: process.env["LOG_LEVEL"] ?? "info",
  transport: isDev
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:HH:MM:ss.l",
          ignore: "pid,hostname",
        },
      }
    : undefined,
  // Production instinct: redact card data and any field that could carry PAN.
  // We *never* take full PAN — only first-6 BIN — but defense in depth.
  redact: {
    paths: [
      "*.cardNumber",
      "*.cvv",
      "*.expiry",
      "*.card.*",
      "req.headers.authorization",
      "req.headers.cookie",
    ],
    censor: "[REDACTED]",
  },
};

export const logger = pino(loggerOptions);
