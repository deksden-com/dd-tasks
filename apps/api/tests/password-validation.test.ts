import { createHash } from "node:crypto";
import { Hono } from "hono";
import type { Sql } from "postgres";
import { afterEach, describe, expect, it } from "vitest";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from "../src/auth/password.js";
import {
  type AppEnv,
  clearSessionCookie,
  generateToken,
  hashToken,
  requireUser,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  setSessionCookie,
} from "../src/auth/session.js";
import {
  conflict,
  forbidden,
  HttpError,
  notFound,
  unauthorized,
  validation,
} from "../src/errors.js";
import {
  assertOnlyKeys,
  isUuid,
  parseDescription,
  parseEmail,
  parseName,
  parsePassword,
  parseTitle,
  readJsonObject,
} from "../src/validation.js";

function expectValidationError(fn: () => unknown): void {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    expect((err as HttpError).code).toBe("VALIDATION_ERROR");
    return;
  }
  throw new Error("expected VALIDATION_ERROR");
}

describe("errors", () => {
  it("factories produce HttpError with the right status and code", () => {
    expect(
      [notFound(), unauthorized(), forbidden()].map((e) => e.code),
    ).toEqual(["NOT_FOUND", "UNAUTHORIZED", "FORBIDDEN"]);
    expect(notFound().status).toBe(404);
    expect(unauthorized().status).toBe(401);
    expect(forbidden().status).toBe(403);
    const c = conflict("taken");
    expect([c.status, c.code, c.message]).toEqual([409, "CONFLICT", "taken"]);
    const v = validation("bad");
    expect([v.status, v.code, v.message]).toEqual([
      400,
      "VALIDATION_ERROR",
      "bad",
    ]);
    expect(notFound("Workspace not found").message).toBe("Workspace not found");
  });
});

describe("password hashing", () => {
  it("produces scrypt$<16-byte salt hex>$<64-byte hash hex> without the plain password", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(hash).not.toContain("correct horse battery");
  });

  it("uses a random salt", async () => {
    expect(await hashPassword("password123")).not.toBe(
      await hashPassword("password123"),
    );
  });

  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("password123");
    expect(await verifyPassword("password123", hash)).toBe(true);
    expect(await verifyPassword("password124", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("returns false for malformed stored hashes", async () => {
    for (const stored of [
      "",
      "plain",
      "bcrypt$00$00",
      "scrypt$zz$00",
      "scrypt$abcd$abcd",
      "scrypt$abcd",
    ]) {
      expect(await verifyPassword("password123", stored)).toBe(false);
    }
  });

  it("DUMMY_PASSWORD_HASH is well-formed and matches nothing obvious", async () => {
    expect(DUMMY_PASSWORD_HASH).toMatch(
      /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/,
    );
    expect(await verifyPassword("password123", DUMMY_PASSWORD_HASH)).toBe(
      false,
    );
  });
});

describe("session token helpers", () => {
  it("generates 32-byte base64url tokens", () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(t, "base64url")).toHaveLength(32);
    expect(generateToken()).not.toBe(t);
  });

  it("hashes tokens as sha256 hex", () => {
    const t = generateToken();
    expect(hashToken(t)).toBe(createHash("sha256").update(t).digest("hex"));
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("exposes the frozen constants", () => {
    expect(SESSION_COOKIE).toBe("dd_session");
    expect(SESSION_TTL_SECONDS).toBe(30 * 24 * 60 * 60);
  });
});

describe("session cookies and requireUser (no DB)", () => {
  const original = process.env.COOKIE_SECURE;
  afterEach(() => {
    if (original === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = original;
  });

  function cookieApp() {
    const app = new Hono();
    app.get("/set", (c) => {
      setSessionCookie(c, "tok");
      return c.body(null, 204);
    });
    app.get("/clear", (c) => {
      clearSessionCookie(c);
      return c.body(null, 204);
    });
    return app;
  }

  it("sets HttpOnly, SameSite=Lax, Path=/, Max-Age and no Secure by default", async () => {
    delete process.env.COOKIE_SECURE;
    const res = await cookieApp().request("/set");
    const header = res.headers.get("set-cookie") ?? "";
    expect(header).toContain("dd_session=tok");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Path=/");
    expect(header).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
    expect(header).not.toContain("Secure");
    expect(header).not.toContain("Domain");
  });

  it("adds Secure only when COOKIE_SECURE=1", async () => {
    process.env.COOKIE_SECURE = "1";
    const res = await cookieApp().request("/set");
    expect(res.headers.get("set-cookie")).toContain("Secure");
  });

  it("clears the cookie with Max-Age=0", async () => {
    delete process.env.COOKIE_SECURE;
    const res = await cookieApp().request("/clear");
    const header = res.headers.get("set-cookie") ?? "";
    expect(header).toContain("dd_session=");
    expect(header).toContain("Max-Age=0");
    expect(header).toContain("Path=/");
  });

  it("requireUser throws 401 without a cookie and never queries", async () => {
    let queried = false;
    const sql = (() => {
      queried = true;
      throw new Error("must not query");
    }) as unknown as Sql;
    const app = new Hono<AppEnv>();
    app.get("/me", requireUser(sql), (c) => c.json(c.var.user));
    app.onError((err, c) =>
      err instanceof HttpError
        ? c.json({ code: err.code }, err.status)
        : c.json({ code: "INTERNAL_ERROR" }, 500),
    );
    const res = await app.request("/me");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "UNAUTHORIZED" });
    expect(queried).toBe(false);
  });
});

describe("readJsonObject", () => {
  const app = new Hono();
  app.post("/", async (c) => c.json(await readJsonObject(c)));
  app.onError((err, c) =>
    err instanceof HttpError
      ? c.json({ code: err.code }, err.status)
      : c.json({ code: "INTERNAL_ERROR" }, 500),
  );

  const post = (body: string, contentType?: string) =>
    app.request("/", {
      method: "POST",
      body,
      headers: contentType ? { "content-type": contentType } : {},
    });

  it("accepts a JSON object with application/json (incl. charset)", async () => {
    const res = await post('{"a":1}', "application/json; charset=utf-8");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ a: 1 });
  });

  it.each([
    ["missing content-type", '{"a":1}', undefined],
    ["text/plain", '{"a":1}', "text/plain"],
    ["form", "a=1", "application/x-www-form-urlencoded"],
    ["invalid JSON", "{nope", "application/json"],
    ["empty body", "", "application/json"],
    ["array", "[1]", "application/json"],
    ["null", "null", "application/json"],
    ["string", '"x"', "application/json"],
  ])("rejects %s with 400 VALIDATION_ERROR", async (_name, body, ct) => {
    const res = await post(body, ct);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "VALIDATION_ERROR" });
  });
});

describe("validators", () => {
  it("assertOnlyKeys rejects unknown keys", () => {
    expect(() => assertOnlyKeys({ title: "x" }, ["title"])).not.toThrow();
    expect(() => assertOnlyKeys({}, ["title"])).not.toThrow();
    expectValidationError(() =>
      assertOnlyKeys({ title: "x", unknownField: 1 }, ["title"]),
    );
  });

  it("parseEmail trims, lower-cases and validates", () => {
    expect(parseEmail("  Alice@Example.COM ")).toBe("alice@example.com");
    for (const bad of [
      undefined,
      null,
      42,
      "",
      "alice",
      "alice@example",
      "a b@example.com",
      "@example.com",
      `${"a".repeat(250)}@x.io`,
    ]) {
      expectValidationError(() => parseEmail(bad));
    }
  });

  it("parsePassword enforces 8-128 chars without trimming", () => {
    expect(parsePassword("12345678")).toBe("12345678");
    expect(parsePassword(" 1234567")).toBe(" 1234567");
    expect(parsePassword("x".repeat(128))).toHaveLength(128);
    expectValidationError(() => parsePassword("1234567"));
    expectValidationError(() => parsePassword("x".repeat(129)));
    expectValidationError(() => parsePassword(12345678));
  });

  it("parseName trims and enforces 1-100", () => {
    expect(parseName("  Team  ")).toBe("Team");
    expect(parseName("n".repeat(100))).toHaveLength(100);
    expectValidationError(() => parseName("   "));
    expectValidationError(() => parseName(""));
    expectValidationError(() => parseName("n".repeat(101)));
    expectValidationError(() => parseName(null));
  });

  it("parseTitle trims and enforces 1-200", () => {
    expect(parseTitle(" Buy milk ")).toBe("Buy milk");
    expect(parseTitle("t".repeat(200))).toHaveLength(200);
    expectValidationError(() => parseTitle(" \t "));
    expectValidationError(() => parseTitle("t".repeat(201)));
    expectValidationError(() => parseTitle(undefined));
  });

  it("parseDescription handles undefined, null, blank and length", () => {
    expect(parseDescription(undefined)).toBeUndefined();
    expect(parseDescription(null)).toBeNull();
    expect(parseDescription("")).toBeNull();
    expect(parseDescription("   \n")).toBeNull();
    expect(parseDescription("Details")).toBe("Details");
    expect(parseDescription("d".repeat(5000))).toHaveLength(5000);
    expectValidationError(() => parseDescription("d".repeat(5001)));
    expectValidationError(() => parseDescription(5));
  });

  it("isUuid accepts canonical UUIDs only", () => {
    expect(isUuid("3f2504e0-4f89-41d3-9a0c-0305e82c3301")).toBe(true);
    expect(isUuid("3F2504E0-4F89-41D3-9A0C-0305E82C3301")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("3f2504e04f8941d39a0c0305e82c3301")).toBe(false);
    expect(isUuid("3f2504e0-4f89-41d3-9a0c-0305e82c33011")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
