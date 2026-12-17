import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { SCHEMA_SQL } from "./schema";
import { seedDatabase } from "./seed";

// One shared connection per Node process (kept on globalThis so Next.js hot
// reloads in development do not open a new connection on every edit).

const globalForDb = globalThis as unknown as { __tibaDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (globalForDb.__tibaDb) return globalForDb.__tibaDb;

  const configured = process.env.DATABASE_PATH || join("data", "tiba.db");
  const path =
    configured === ":memory:" ? configured : join(/*turbopackIgnore: true*/ process.cwd(), configured);

  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);
  seedDatabase(db);

  globalForDb.__tibaDb = db;
  return db;
}

// Runs a function inside an immediate write transaction. SQLite's write lock
// is taken up-front (BEGIN IMMEDIATE), so concurrent bookings cannot both
// claim the same queue number; the UNIQUE(doctor_id, slot_key) constraint is
// the final guard against double-booking.
export function transaction<T>(work: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
