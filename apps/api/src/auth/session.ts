import { createHash, randomBytes } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { Sql } from "postgres";
import { unauthorized } from "../errors.js";

export const SESSION_COOKIE = "dd_session";
export const SESSION_TTL_SECONDS = 2592000; // 30 days

export type AuthUser = { id: string; email: string };
export type AppEnv = { Variables: { user: AuthUser } };

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(sql: Sql, userId: string): Promise<string> {
  const token = generateToken();
  await sql`
    INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES (
      ${userId},
      ${hashToken(token)},
      now() + make_interval(secs => ${SESSION_TTL_SECONDS})
    )
  `;
  return token;
}

export async function findSessionUser(
  sql: Sql,
  token: string,
): Promise<AuthUser | null> {
  if (!token) return null;
  const rows = await sql<AuthUser[]>`
    SELECT u.id, u.email
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)}
      AND s.expires_at > now()
    LIMIT 1
  `;
  const row = rows[0];
  return row ? { id: row.id, email: row.email } : null;
}

export async function deleteSession(sql: Sql, token: string): Promise<void> {
  if (!token) return;
  await sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge,
    secure: process.env.COOKIE_SECURE === "1",
  } as const;
}

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, cookieOptions(SESSION_TTL_SECONDS));
}

export function clearSessionCookie(c: Context): void {
  setCookie(c, SESSION_COOKIE, "", cookieOptions(0));
}

/**
 * Per-route auth guard: attach inline (`r.get(path, requireUser(sql), h)`),
 * never via `use()` (plan decision 8). Throws 401 when no valid session.
 */
export function requireUser(sql: Sql): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const user = token ? await findSessionUser(sql, token) : null;
    if (!user) throw unauthorized();
    c.set("user", user);
    await next();
  };
}
