import { randomBytes } from "node:crypto";

// Human-friendly appointment reference, e.g. "TB-7KQ4ZP".
// Excludes ambiguous characters (0/O, 1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateReference(): string {
  const bytes = randomBytes(6);
  let code = "";
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `TB-${code}`;
}
