import { loadConfig, ConfigError } from "./config.js";
import { logger } from "./logger.js";
import { buildAppContext, buildServer } from "./server.js";

const configPath =
  process.env["CONFIG_PATH"] ?? "/app/config/connectors.yml";
const host = process.env["HOST"] ?? "0.0.0.0";
const port = Number(process.env["PORT"] ?? 9080);

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig(configPath);
  } catch (err) {
    if (err instanceof ConfigError) {
      logger.fatal({ err: err.message, configPath }, "config load failed");
      process.exit(1);
    }
    throw err;
  }

  const appCtx = buildAppContext({ config });
  const app = buildServer(appCtx);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, "shutting down");
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  try {
    await app.listen({ host, port });
    logger.info(
      {
        host,
        port,
        strategy: appCtx.router.name,
        connectors: appCtx.config.connectors.map((c) => c.name),
        floorSuccessRate: appCtx.config.floorSuccessRate,
        windowMinutes: appCtx.config.windowMinutes,
      },
      "cost-aware-router listening",
    );
  } catch (err) {
    logger.fatal({ err }, "server failed to start");
    process.exit(1);
  }
}

main().catch((err) => {
  logger.fatal({ err }, "fatal error");
  process.exit(1);
});
