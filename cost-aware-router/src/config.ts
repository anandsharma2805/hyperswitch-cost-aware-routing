import { readFileSync } from "node:fs";

import yaml from "js-yaml";
import { z } from "zod";

import { ConnectorSchema, type ConnectorConfig } from "./connector.js";

export const RouterConfigSchema = z
  .object({
    /**
     * Minimum success rate a connector must clear to be eligible. SPEC §5.
     * Range (0, 1]. A connector with no samples in the window is treated as
     * eligible (unknown != bad) so we don't black-hole newly-added connectors.
     */
    floorSuccessRate: z.number().gt(0).max(1),
    windowMinutes: z.number().int().positive(),
    connectors: z.array(ConnectorSchema).nonempty(),
  })
  .strict()
  .superRefine((cfg, ctx) => {
    const seen = new Set<string>();
    for (const [i, c] of cfg.connectors.entries()) {
      if (seen.has(c.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["connectors", i, "name"],
          message: `duplicate connector name: ${c.name}`,
        });
      }
      seen.add(c.name);
    }
  });

export type RouterConfig = z.infer<typeof RouterConfigSchema>;

export function loadConfig(path: string): RouterConfig {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ConfigError(`failed to read config at ${path}: ${message}`);
  }
  let parsed: unknown;
  try {
    parsed = yaml.load(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ConfigError(`failed to parse YAML at ${path}: ${message}`);
  }
  const result = RouterConfigSchema.safeParse(parsed);
  if (!result.success) {
    throw new ConfigError(
      `config schema violation: ${result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    );
  }
  return result.data;
}

export function connectorByName(
  cfg: RouterConfig,
  name: string,
): ConnectorConfig | undefined {
  return cfg.connectors.find((c) => c.name === name);
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}
