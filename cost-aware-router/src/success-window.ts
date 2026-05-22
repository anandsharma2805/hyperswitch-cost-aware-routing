/**
 * Sliding window of payment outcomes, queried per-connector to compute
 * success rate over the last N minutes.
 *
 * Interface-based so we can swap in a Redis-backed implementation later
 * without touching the routing logic. DECISIONS.md flags this as a 4-hour
 * follow-up item.
 */
export interface SuccessWindow {
  record(connector: string, success: boolean): void;
  /**
   * Returns `{ rate, samples }`. `samples === 0` means "no data in window" —
   * callers must treat that as eligible (SPEC §9) so newly-added connectors
   * aren't black-holed.
   */
  successRate(connector: string): { rate: number; samples: number };
}

type Sample = { atMs: number; success: boolean };

export class InMemorySuccessWindow implements SuccessWindow {
  private readonly windowMs: number;
  private readonly data = new Map<string, Sample[]>();

  constructor(windowMinutes: number) {
    if (windowMinutes <= 0) {
      throw new RangeError(`windowMinutes must be > 0, got ${windowMinutes}`);
    }
    this.windowMs = windowMinutes * 60 * 1000;
  }

  record(connector: string, success: boolean): void {
    const now = Date.now();
    let arr = this.data.get(connector);
    if (!arr) {
      arr = [];
      this.data.set(connector, arr);
    }
    arr.push({ atMs: now, success });
    this.prune(arr, now);
  }

  successRate(connector: string): { rate: number; samples: number } {
    const arr = this.data.get(connector);
    if (!arr || arr.length === 0) return { rate: 0, samples: 0 };
    const now = Date.now();
    this.prune(arr, now);
    if (arr.length === 0) return { rate: 0, samples: 0 };
    let ok = 0;
    for (const s of arr) if (s.success) ok += 1;
    return { rate: ok / arr.length, samples: arr.length };
  }

  private prune(arr: Sample[], now: number): void {
    const cutoff = now - this.windowMs;
    while (arr.length > 0 && arr[0]!.atMs < cutoff) {
      arr.shift();
    }
  }
}
