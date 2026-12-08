import { createHash } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createHarness,
  expectError,
  PASSWORD,
  sessionToken,
  uniqueEmail,
} from "./helpers.js";

// SCN-002: accounts and sessions (spec AC3–AC9).
describe("SCN-002 auth and sessions", () => {
  const h = createHarness();
  const { req, ctx } = h;

  afterAll(async () => {
    await h.close();
  });

  it("AC3: register -> 201 with HttpOnly, SameSite=Lax, Path=/ session cookie, no Secure", async () => {
    expect(process.env.COOKIE_SECURE).not.toBe("1");
    const email = uniqueEmail("ac3");
    const res = await req("POST", "/api/auth/register", {
      body: { email, password: PASSWORD },
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { user: { id: string; email: string } };
    expect(body.user.email).toBe(email);
    expect(typeof body.user.id).toBe("string");

    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("dd_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=2592000");
    expect(cookie).not.toMatch(/;\s*secure/i);
    expect(sessionToken(res).length).toBeGreaterThan(20);
  });

  it("AC4: password_hash is scrypt$… and never contains the plain password", async () => {
    const user = await h.register(uniqueEmail("ac4"));
    const rows = await ctx.sql<{ password_hash: string }[]>`
      SELECT password_hash FROM users WHERE id = ${user.id}
    `;
    const hash = rows[0]?.password_hash ?? "";
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain(PASSWORD);
  });

  it("AC5: sessions.token_hash = sha256(cookie token) hex; raw token not stored", async () => {
    const user = await h.register(uniqueEmail("ac5"));
    const expected = createHash("sha256").update(user.cookie).digest("hex");
    const rows = await ctx.sql<{ token_hash: string }[]>`
      SELECT token_hash FROM sessions WHERE user_id = ${user.id}
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toBe(expected);
    const raw = await ctx.sql`
      SELECT 1 FROM sessions WHERE token_hash = ${user.cookie}
    `;
    expect(raw).toHaveLength(0);
  });

  it("AC6: duplicate email (case-insensitive) -> 409 CONFLICT", async () => {
    const email = uniqueEmail("ac6");
    await h.register(email);
    const res = await req("POST", "/api/auth/register", {
      body: { email: `  ${email.toUpperCase()} `, password: PASSWORD },
    });
    await expectError(res, 409, "CONFLICT");
  });

  it("AC7: invalid email or short password -> 400 VALIDATION_ERROR", async () => {
    for (const path of ["/api/auth/register", "/api/auth/login"]) {
      await expectError(
        await req("POST", path, {
          body: { email: "not-an-email", password: PASSWORD },
        }),
        400,
        "VALIDATION_ERROR",
      );
      await expectError(
        await req("POST", path, {
          body: { email: uniqueEmail("ac7"), password: "short7!" },
        }),
        400,
        "VALIDATION_ERROR",
      );
    }
  });

  it("AC8: wrong password and unknown email -> identical 401 UNAUTHORIZED", async () => {
    const user = await h.register(uniqueEmail("ac8"));
    const wrong = await expectError(
      await req("POST", "/api/auth/login", {
        body: { email: user.email, password: "wrong-password-123" },
      }),
      401,
      "UNAUTHORIZED",
    );
    const unknown = await expectError(
      await req("POST", "/api/auth/login", {
        body: { email: uniqueEmail("ac8-unknown"), password: PASSWORD },
      }),
      401,
      "UNAUTHORIZED",
    );
    expect(wrong).toEqual(unknown);

    const ok = await req("POST", "/api/auth/login", {
      body: { email: user.email, password: PASSWORD },
    });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { user: { id: string } }).user.id).toBe(
      user.id,
    );
    expect(sessionToken(ok)).not.toBe(user.cookie);
  });

  it("AC9: GET /api/auth/me without cookie -> 401", async () => {
    await expectError(await req("GET", "/api/auth/me"), 401, "UNAUTHORIZED");
    await expectError(
      await req("GET", "/api/auth/me", { cookie: "bogus-token" }),
      401,
      "UNAUTHORIZED",
    );
  });

  it("AC9: me with valid cookie -> 200; after logout -> 401 and cookie cleared", async () => {
    const user = await h.register(uniqueEmail("ac9"));
    const me = await req("GET", "/api/auth/me", { cookie: user.cookie });
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({
      user: { id: user.id, email: user.email },
    });

    const out = await req("POST", "/api/auth/logout", { cookie: user.cookie });
    expect(out.status).toBe(204);
    const cleared = out.headers.get("set-cookie") ?? "";
    expect(cleared).toContain("dd_session=");
    expect(cleared).toContain("Max-Age=0");

    const rows =
      await ctx.sql`SELECT 1 FROM sessions WHERE user_id = ${user.id}`;
    expect(rows).toHaveLength(0);
    await expectError(
      await req("GET", "/api/auth/me", { cookie: user.cookie }),
      401,
      "UNAUTHORIZED",
    );
  });

  it("AC9: logout without a session is idempotent (204)", async () => {
    const res = await req("POST", "/api/auth/logout");
    expect(res.status).toBe(204);
  });

  it("AC9: expired session -> 401", async () => {
    const user = await h.register(uniqueEmail("ac9-exp"));
    expect(
      (await req("GET", "/api/auth/me", { cookie: user.cookie })).status,
    ).toBe(200);
    await ctx.sql`
      UPDATE sessions SET expires_at = now() - interval '1 minute'
      WHERE user_id = ${user.id}
    `;
    await expectError(
      await req("GET", "/api/auth/me", { cookie: user.cookie }),
      401,
      "UNAUTHORIZED",
    );
    await expectError(
      await req("GET", "/api/workspaces", { cookie: user.cookie }),
      401,
      "UNAUTHORIZED",
    );
  });
});
