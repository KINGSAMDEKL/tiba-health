/**
 * Layer: Core helper — password hashing
 * Purpose: Hashes and verifies staff passwords with Node's built-in scrypt and generates readable temporary passwords.
 * Rules: server-only: node:crypto; no SQL, no React; never stores or logs plaintext passwords; constant-time hash comparison.
 * Used by: auth actions (login, change-password) and staff account management actions.
 */

import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

// Password hashing with scrypt (built into Node, no native dependencies).
// Stored format: "<salt hex>:<derived key hex>"

const KEY_LENGTH = 64;

// --- Hashing and verification ---

/**
 * Syntactically valid hash used when an email does not exist, so the login
 * action still pays the scrypt cost and response timing cannot reveal which
 * accounts exist.
 */
export const DUMMY_PASSWORD_HASH = `${"0".repeat(32)}:${"0".repeat(KEY_LENGTH * 2)}`;

/**
 * Hashes a password with scrypt and a random 16-byte salt.
 * Returns the stored format "<salt hex>:<derived key hex>".
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Constant-time verifies a password against a stored "<salt>:<hash>" string.
 * Returns false for malformed stored hashes.
 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// --- Temporary password generation ---

// Ambiguous characters (0/O, 1/l/I) are left out so the admin can read the
// temporary password aloud or type it without confusion.
const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Generates a random temporary password containing at least one letter and
 * one digit, retrying until both classes are present.
 */
export function generateTemporaryPassword(length = 12): string {
  let candidate = "";
  do {
    candidate = "";
    for (let i = 0; i < length; i += 1) {
      candidate += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
    }
  } while (!/[A-Za-z]/.test(candidate) || !/[0-9]/.test(candidate));
  return candidate;
}
