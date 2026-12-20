/**
 * Layer: Database
 * Purpose: Lazily boots the shared database driver (engine selection, schema DDL,
 *   seeding and in-place migrations) and exposes the small query/transaction
 *   API that every repository uses.
 * Rules: server-only; the only module that instantiates a concrete driver
 *   (node:sqlite or pg). Repositories never import drivers directly, and all
 *   SQL uses `?` placeholders rewritten by the Postgres driver. Never imports
 *   auth, components or actions.
 * Used by: all repositories (src/server/repositories/*), /api/health, and
 *   transitively every server action, page and route that touches data.
 */
// Database bootstrap + the small query API repositories use.
//
// Engine selection:
//   DATABASE_URL       -> Postgres (pg) — e.g. Neon/Supabase on serverless
//   (unset)            -> SQLite (node:sqlite) at DATABASE_PATH
//   DATABASE_READ_URL  -> optional Postgres read replica for reporting reads
//
// One shared driver per Node process (kept on globalThis so Next.js hot
// reloads in development do not reopen the database on every edit).

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { migrateDatabase } from "./migrate";
import { PostgresDriver } from "./postgres";
import { PG_SCHEMA_SQL, SCHEMA_SQL } from "./schema";
import { seedDatabase } from "./seed";
import { SqliteDriver } from "./sqlite";
import type { DbDriver, Dialect, RunResult, SqlParam } from "./types";

// --- Bootstrap -------------------------------------------------------------

type DbState = { primary: DbDriver; read: DbDriver; dialect: Dialect };

const globalForDb = globalThis as unknown as { __tibaDb?: Promise<DbState> };

/**
 * Resolves the Postgres pool size from DB_POOL_MAX, defaulting to 1 on Vercel
 * (serverless instances scale out) and 5 otherwise; invalid values fall back.
 */
function poolSize(): number {
  // Serverless functions scale out with small per-instance pools; default to
  // one connection on Vercel unless DB_POOL_MAX says otherwise.
  const fallback = process.env.VERCEL ? 1 : 5;
  const parsed = Number(process.env.DB_POOL_MAX ?? fallback);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Builds the primary driver: Postgres when DATABASE_URL is set, otherwise a
 * SQLite driver at DATABASE_PATH (default "data/tiba.db"). Creates the parent
 * folder for file-backed SQLite and supports ":memory:" for tests.
 */
function createPrimary(): DbDriver {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    return new PostgresDriver(databaseUrl, { max: poolSize() });
  }

  const configured = process.env.DATABASE_PATH || join("data", "tiba.db");
  const path =
    configured === ":memory:" ? configured : join(/*turbopackIgnore: true*/ process.cwd(), configured);

  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  return new SqliteDriver(path);
}

/**
 * Adds a dedicated Postgres read pool when DATABASE_READ_URL is set and the
 * primary is Postgres; otherwise reporting reads share the primary driver.
 */
function createReadReplica(primary: DbDriver): DbDriver {
  const readUrl = process.env.DATABASE_READ_URL?.trim();
  if (!readUrl || primary.dialect !== "postgres") return primary;
  return new PostgresDriver(readUrl, { max: poolSize() });
}

/**
 * One-time process bootstrap: create drivers, apply the idempotent schema,
 * seed an empty database and run in-place migrations. The order matters —
 * seed runs before migrations so legacy backfills can see seeded rows.
 */
async function initialize(): Promise<DbState> {
  const primary = createPrimary();
  const read = createReadReplica(primary);

  // 1. Schema (idempotent DDL), 2. seed an empty database,
  // 3. upgrade databases created by earlier versions.
  await primary.exec(primary.dialect === "postgres" ? PG_SCHEMA_SQL : SCHEMA_SQL);
  await seedDatabase(primary);
  await migrateDatabase(primary);

  return { primary, read, dialect: primary.dialect };
}

/**
 * Returns the memoised bootstrap promise stored on globalThis so Next.js dev
 * hot reloads reuse one driver. Clears the cache on failure so the next call
 * retries initialisation.
 */
function dbState(): Promise<DbState> {
  if (!globalForDb.__tibaDb) {
    globalForDb.__tibaDb = initialize().catch((error) => {
      globalForDb.__tibaDb = undefined;
      throw error;
    });
  }
  return globalForDb.__tibaDb;
}

// --- Primary (reads that must see the latest write, and all writes) ---------

/**
 * Runs a query on the primary driver and returns the first row (or undefined).
 * Use for reads that must observe the latest write.
 */
export async function queryOne<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
  return (await dbState()).primary.get<T>(sql, params);
}

/**
 * Runs a query on the primary driver and returns all rows as an array.
 * Use for reads that must observe the latest write.
 */
export async function queryAll<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return (await dbState()).primary.all<T>(sql, params);
}

/**
 * Executes a write statement (INSERT/UPDATE/DELETE) on the primary driver,
 * returning SQLite-shaped `changes` and `lastInsertId` on both engines.
 */
export async function execute(sql: string, params: SqlParam[] = []): Promise<RunResult> {
  return (await dbState()).primary.run(sql, params);
}

// --- Read replica (reporting: lists, stats, dashboards) ---------------------
// Falls back to the primary when DATABASE_READ_URL is not configured.

/**
 * Runs a reporting query on the read replica (or primary when no replica is
 * configured) and returns the first row. Never use right after a write.
 */
export async function queryOneRead<T>(
  sql: string,
  params: SqlParam[] = [],
): Promise<T | undefined> {
  return (await dbState()).read.get<T>(sql, params);
}

/**
 * Runs a reporting query on the read replica (or primary when no replica is
 * configured) and returns all rows. Never use right after a write.
 */
export async function queryAllRead<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return (await dbState()).read.all<T>(sql, params);
}

// --- Transactions ----------------------------------------------------------

/**
 * Runs `work` inside a single database transaction on the primary through a
 * `DbDriver` handle. SQLite takes the write lock up-front (BEGIN IMMEDIATE) and
 * serialises callbacks, so concurrent bookings cannot claim the same queue
 * number; UNIQUE(doctor_id, slot_key) is the final double-booking guard.
 * Postgres checks out a dedicated client for the transaction. Any thrown
 * error rolls back.
 */
export async function transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T> {
  const { primary } = await dbState();
  return primary.transaction(work);
}

// --- Dialect ---------------------------------------------------------------

/**
 * Reports which SQL engine is active ("sqlite" or "postgres"), used by the
 * health endpoint and to select dialect-specific statements when unavoidable.
 */
export async function databaseDialect(): Promise<Dialect> {
  return (await dbState()).dialect;
}
