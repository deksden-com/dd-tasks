import type { Context } from "hono";
import { validation } from "./errors.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readJsonObject(
  c: Context,
): Promise<Record<string, unknown>> {
  const contentType = c.req.header("content-type") ?? "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw validation("Content-Type must be application/json");
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw validation("Request body must be valid JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw validation("Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

export function assertOnlyKeys(
  body: Record<string, unknown>,
  allowed: readonly string[],
): void {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      throw validation(`Unknown field: ${key}`);
    }
  }
}

function boundedTrimmedString(v: unknown, field: string, max: number): string {
  if (typeof v !== "string") {
    throw validation(`${field} must be a string`);
  }
  const s = v.trim();
  if (s.length < 1 || s.length > max) {
    throw validation(`${field} must be 1-${max} characters`);
  }
  return s;
}

export function parseEmail(v: unknown): string {
  if (typeof v !== "string") {
    throw validation("email must be a string");
  }
  const email = v.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    throw validation("email is invalid");
  }
  return email;
}

export function parsePassword(v: unknown): string {
  if (typeof v !== "string") {
    throw validation("password must be a string");
  }
  if (v.length < 8 || v.length > 128) {
    throw validation("password must be 8-128 characters");
  }
  return v;
}

export function parseName(v: unknown): string {
  return boundedTrimmedString(v, "name", 100);
}

export function parseTitle(v: unknown): string {
  return boundedTrimmedString(v, "title", 200);
}

/**
 * Optional task description. `undefined` means "not provided";
 * `null`, empty and whitespace-only strings become `null`.
 */
export function parseDescription(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") {
    throw validation("description must be a string or null");
  }
  if (v.length > 5000) {
    throw validation("description must be at most 5000 characters");
  }
  return v.trim() === "" ? null : v;
}

export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/** Exact match only: no trimming or case folding. */
export function parsePriority(v: unknown): TaskPriority {
  if (
    typeof v !== "string" ||
    !(TASK_PRIORITIES as readonly string[]).includes(v)
  ) {
    throw validation("priority must be one of low, medium, high");
  }
  return v as TaskPriority;
}

export function isUuid(s: unknown): s is string {
  return typeof s === "string" && UUID_RE.test(s);
}
