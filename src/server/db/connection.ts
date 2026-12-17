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

type DbState = { primary: DbDriver; read: DbDriver; dialect: Dialect };

const globalForDb = globalThis as unknown as { __tibaDb?: Promise<DbState> };

function poolSize(): number {
  // Serverless functions scale out with small per-instance pools; default to
  // one connection on Vercel unless DB_POOL_MAX says otherwise.
  const fallback = process.env.VERCEL ? 1 : 5;
  const parsed = Number(process.env.DB_POOL_MAX ?? fallback);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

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

function createReadReplica(primary: DbDriver): DbDriver {
  const readUrl = process.env.DATABASE_READ_URL?.trim();
  if (!readUrl || primary.dialect !== "postgres") return primary;
  return new PostgresDriver(readUrl, { max: poolSize() });
}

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

export async function queryOne<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
  return (await dbState()).primary.get<T>(sql, params);
}

export async function queryAll<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return (await dbState()).primary.all<T>(sql, params);
}

export async function execute(sql: string, params: SqlParam[] = []): Promise<RunResult> {
  return (await dbState()).primary.run(sql, params);
}

// --- Read replica (reporting: lists, stats, dashboards) ---------------------
// Falls back to the primary when DATABASE_READ_URL is not configured.

export async function queryOneRead<T>(
  sql: string,
  params: SqlParam[] = [],
): Promise<T | undefined> {
  return (await dbState()).read.get<T>(sql, params);
}

export async function queryAllRead<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return (await dbState()).read.all<T>(sql, params);
}

// Runs a callback inside a transaction on the primary. SQLite takes the write
// lock up-front (BEGIN IMMEDIATE), so concurrent bookings cannot claim the
// same queue number; UNIQUE(doctor_id, slot_key) is the final double-booking
// guard. Postgres checks out a dedicated client for the transaction.
export async function transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T> {
  const { primary } = await dbState();
  return primary.transaction(work);
}

export async function databaseDialect(): Promise<Dialect> {
  return (await dbState()).dialect;
}
