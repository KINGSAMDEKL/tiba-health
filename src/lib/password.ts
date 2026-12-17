import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Password hashing with scrypt (built into Node, no native dependencies).
// Stored format: "<salt hex>:<derived key hex>"

const KEY_LENGTH = 64;

// Syntactically valid hash used when an email does not exist, so the login
// action still pays the scrypt cost and response timing cannot reveal which
// accounts exist.
export const DUMMY_PASSWORD_HASH = `${"0".repeat(32)}:${"0".repeat(KEY_LENGTH * 2)}`;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
