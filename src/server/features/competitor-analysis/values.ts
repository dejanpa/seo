import { isRecord } from "@/server/lib/dataforseo/envelope";

// Readers for the loosely typed provider payloads: a missing or mistyped
// field reads as "not collected".

export const record = (value: unknown): Record<string, unknown> =>
  isRecord(value) ? value : {};
export const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
export const str = (value: unknown) =>
  typeof value === "string" && value ? value : null;
