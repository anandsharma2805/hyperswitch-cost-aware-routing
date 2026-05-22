import { buildMockServer } from "./server.js";

const host = process.env["HOST"] ?? "0.0.0.0";
const port = Number(process.env["PORT"] ?? 7001);

async function main(): Promise<void> {
  const app = buildMockServer();

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down mock-connectors");
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  try {
    await app.listen({ host, port });
    app.log.info({ host, port }, "mock-connectors listening");
  } catch (err) {
    app.log.fatal({ err }, "mock-connectors failed to start");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
