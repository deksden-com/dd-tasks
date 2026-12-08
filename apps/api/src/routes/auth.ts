import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from "../auth/password.js";
import {
  type AppEnv,
  type AuthUser,
  clearSessionCookie,
  createSession,
  deleteSession,
  requireUser,
  SESSION_COOKIE,
  setSessionCookie,
} from "../auth/session.js";
import type { DbContext } from "../db/index.js";
import { conflict, unauthorized } from "../errors.js";
import {
  assertOnlyKeys,
  parseEmail,
  parsePassword,
  readJsonObject,
} from "../validation.js";

const INVALID_CREDENTIALS = "Invalid email or password";
const CREDENTIAL_KEYS = ["email", "password"] as const;

/**
 * Auth routes. Mounted by app.ts under `/api`.
 * register/login/logout are public; only GET /auth/me is guarded, and the
 * guard is attached per route (plan decision 8: never `use()` here).
 */
export function authRoutes(ctx: Pick<DbContext, "sql" | "db">): Hono<AppEnv> {
  const { sql } = ctx;
  const r = new Hono<AppEnv>();

  r.post("/auth/register", async (c) => {
    const body = await readJsonObject(c);
    assertOnlyKeys(body, CREDENTIAL_KEYS);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password);
    const passwordHash = await hashPassword(password);

    const rows = await sql<AuthUser[]>`
      INSERT INTO users (email, password_hash)
      VALUES (${email}, ${passwordHash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email
    `;
    const row = rows[0];
    if (!row) throw conflict("Email is already registered");

    const token = await createSession(sql, row.id);
    setSessionCookie(c, token);
    return c.json({ user: { id: row.id, email: row.email } }, 201);
  });

  r.post("/auth/login", async (c) => {
    const body = await readJsonObject(c);
    assertOnlyKeys(body, CREDENTIAL_KEYS);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password);

    const rows = await sql<(AuthUser & { password_hash: string })[]>`
      SELECT id, email, password_hash FROM users WHERE email = ${email} LIMIT 1
    `;
    const row = rows[0];
    // Always run scrypt so unknown-email and wrong-password take similar time.
    const ok = await verifyPassword(
      password,
      row?.password_hash ?? DUMMY_PASSWORD_HASH,
    );
    if (!row || !ok) throw unauthorized(INVALID_CREDENTIALS);

    const token = await createSession(sql, row.id);
    setSessionCookie(c, token);
    return c.json({ user: { id: row.id, email: row.email } }, 200);
  });

  r.post("/auth/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await deleteSession(sql, token);
    clearSessionCookie(c);
    return c.body(null, 204);
  });

  r.get("/auth/me", requireUser(sql), (c) => {
    const user = c.get("user");
    return c.json({ user: { id: user.id, email: user.email } }, 200);
  });

  return r;
}
