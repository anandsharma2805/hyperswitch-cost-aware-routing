import type { DecisionTrace } from "./types.js";

/**
 * Audit log of recent routing decisions. The bonus
 * `GET /v1/payments/{id}/routing-trace` endpoint reads from this.
 */
export interface TraceStore {
  put(paymentId: string, trace: DecisionTrace): void;
  getByPaymentId(paymentId: string): DecisionTrace | undefined;
  getByTraceId(traceId: string): DecisionTrace | undefined;
}

/**
 * Bounded in-memory store. Capacity is a hard cap to prevent unbounded growth
 * during load tests. Eviction is FIFO (oldest insertion order). DECISIONS.md
 * lists "move to Redis with TTL" as a 4-hour follow-up.
 */
export class InMemoryTraceStore implements TraceStore {
  private readonly byPayment = new Map<string, DecisionTrace>();
  private readonly byTrace = new Map<string, string>();
  private readonly order: string[] = [];

  constructor(private readonly capacity: number) {
    if (capacity <= 0) {
      throw new RangeError(`capacity must be > 0, got ${capacity}`);
    }
  }

  put(paymentId: string, trace: DecisionTrace): void {
    if (this.byPayment.has(paymentId)) {
      this.byTrace.set(trace.traceId, paymentId);
      this.byPayment.set(paymentId, trace);
      return;
    }
    while (this.order.length >= this.capacity) {
      const evicted = this.order.shift();
      if (evicted === undefined) break;
      const t = this.byPayment.get(evicted);
      if (t) this.byTrace.delete(t.traceId);
      this.byPayment.delete(evicted);
    }
    this.byPayment.set(paymentId, trace);
    this.byTrace.set(trace.traceId, paymentId);
    this.order.push(paymentId);
  }

  getByPaymentId(paymentId: string): DecisionTrace | undefined {
    return this.byPayment.get(paymentId);
  }

  getByTraceId(traceId: string): DecisionTrace | undefined {
    const paymentId = this.byTrace.get(traceId);
    if (!paymentId) return undefined;
    return this.byPayment.get(paymentId);
  }

  size(): number {
    return this.byPayment.size;
  }
}
