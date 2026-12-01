import { isRecord } from "@/server/lib/dataforseo/envelope";

// Readers for the loosely typed provider payloads: a missing or mistyped
// field reads as "not collected".

export const record = (value: unknown): Record<string, unknown> =>
  isRecord(value) ? value : {};
export const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
export const str = (value: unknown) =>
  typeof value === "string" && value ? value : null;

/**
 * Runs at most `limit` paid calls at once. Hosted credits are held with a
 * compare-and-set on one balance, so a burst of parallel calls on the same
 * workspace loses the race ("Too many requests are spending credits at once").
 */
export function paidGate(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(run: () => Promise<T>): Promise<T> => {
    if (running < limit) running++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await run();
    } finally {
      // A finished call hands its slot straight to the next waiting one.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
