/**
 * Layer: Core helper — appointment reference generator
 * Purpose: Generates human-friendly appointment reference codes such as "TB-7KQ4ZP".
 * Rules: server-only: node:crypto; no SQL, no React; excludes ambiguous characters (0/O, 1/I).
 * Used by: the appointment booking/creation flow.
 */

import { randomBytes } from "node:crypto";

// Human-friendly appointment reference, e.g. "TB-7KQ4ZP".
// Excludes ambiguous characters (0/O, 1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Returns a random "TB-XXXXXX" reference using 6 crypto-random bytes mapped onto the unambiguous alphabet. */
export function generateReference(): string {
  const bytes = randomBytes(6);
  let code = "";
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `TB-${code}`;
}
