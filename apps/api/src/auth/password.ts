import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

const SALT_BYTES = 16;
const KEY_BYTES = 64;
const PREFIX = "scrypt";
const HEX_RE = /^[0-9a-f]+$/i;

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

function format(salt: Buffer, key: Buffer): string {
  return `${PREFIX}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  return format(salt, await scryptAsync(pw, salt, KEY_BYTES));
}

export async function verifyPassword(
  pw: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== PREFIX) return false;
  const saltHex = parts[1] ?? "";
  const hashHex = parts[2] ?? "";
  if (
    !HEX_RE.test(saltHex) ||
    saltHex.length % 2 !== 0 ||
    !HEX_RE.test(hashHex) ||
    hashHex.length !== KEY_BYTES * 2
  ) {
    return false;
  }
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(
    pw,
    Buffer.from(saltHex, "hex"),
    expected.length,
  );
  return timingSafeEqual(actual, expected);
}

/**
 * Well-formed hash of a random, never-disclosed password. Login verifies
 * against it for unknown emails so timing matches the wrong-password path.
 */
export const DUMMY_PASSWORD_HASH: string = (() => {
  const salt = randomBytes(SALT_BYTES);
  return format(
    salt,
    scryptSync(randomBytes(32).toString("hex"), salt, KEY_BYTES),
  );
})();
