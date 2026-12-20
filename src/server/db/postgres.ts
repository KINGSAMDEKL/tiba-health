/**
 * Layer: Database
 * Purpose: Postgres driver (pg) implementing DbDriver; translates the
 *   repositories' portable SQL onto Postgres (placeholders, RETURNING id,
 *   SQLite-style error messages) and manages the pool and transaction clients.
 * Rules: server-only; the only module besides selection code that imports `pg`.
 *   Repositories depend on DbDriver, never this class. Error mapping must keep
 *   node:sqlite's message shapes so callers stay dialect-agnostic. Never imports
 *   auth/components/actions/repositories.
 * Used by: connection.ts createPrimary() (DATABASE_URL) and createReadReplica()
 *   (DATABASE_READ_URL).
 */
// Postgres driver (pg) for serverless deployments and read replicas.
// Translates the repositories' portable SQL onto Postgres:
//   - "?" placeholders           -> $1, $2, ...
//   - INSERT ...                 -> INSERT ... RETURNING id (for lastInsertId)
//   - unique violations          -> "UNIQUE constraint failed: table.column"
//     (the same message shape node:sqlite produces, so callers stay portable)

import { Pool, type PoolClient } from "pg";
import type { DbDriver, RunResult, SqlParam } from "./types";

// --- Dialect translation ----------------------------------------------------

/** Minimal query surface shared by the pg Pool and a checked-out PoolClient. */
type Queryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
};

// Named UNIQUE constraints in the Postgres schema -> SQLite-style description.
const UNIQUE_MESSAGES: Record<string, string> = {
  appointments_reference_unique: "appointments.reference",
  appointments_doctor_slot_unique: "appointments.doctor_id, appointments.slot_key",
  departments_slug_unique: "departments.slug",
  admin_users_email_unique: "admin_users.email",
  doctor_schedules_doctor_weekday_unique: "doctor_schedules.doctor_id, doctor_schedules.weekday",
};

// Tables without an auto-increment `id` column: appending RETURNING id would
// be invalid SQL on Postgres.
const TABLES_WITHOUT_ID = new Set(["schema_meta"]);

/** Extracts the lower-cased table name from an `INSERT INTO ...` statement. */
function insertTable(sql: string): string | null {
  const match = /^\s*insert\s+into\s+"?(\w+)"?/i.exec(sql);
  return match?.[1]?.toLowerCase() ?? null;
}

/**
 * Maps Postgres SQLSTATE codes (23505 unique, 23503 FK, 23514 check) to the
 * error messages node:sqlite produces, so repositories can branch on one shape.
 */
function normalizePgError(error: unknown): Error {
  const pgError = error as { code?: string; constraint?: string; message?: string };
  if (pgError && typeof pgError.code === "string") {
    if (pgError.code === "23505") {
      const constraint = pgError.constraint ?? "unknown";
      return new Error(`UNIQUE constraint failed: ${UNIQUE_MESSAGES[constraint] ?? constraint}`);
    }
    if (pgError.code === "23503") return new Error("FOREIGN KEY constraint failed");
    if (pgError.code === "23514") {
      return new Error(`CHECK constraint failed: ${pgError.constraint ?? "check"}`);
    }
  }
  return error instanceof Error ? error : new Error(String(error));
}

// Rewrites positional "?" placeholders to Postgres "$1..$n", skipping quotes.
/**
 * Rewrites positional `?` placeholders to `$1..$n` with a quote-aware scanner,
 * so `?` characters inside single-quoted string literals are left untouched
 * (escaped `''` quotes are handled).
 */
export function toPositional(sql: string): string {
  let out = "";
  let index = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (ch === "?" && !inSingleQuote) {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += ch;
  }
  return out;
}

// --- Executor --------------------------------------------------------------

/**
 * DbDriver implementation over any Queryable (pool or dedicated client).
 * Rewrites placeholders, appends RETURNING id to plain INSERTs for a portable
 * lastInsertId, and normalises Postgres errors. Nested transactions are rejected.
 */
class PostgresExecutor implements DbDriver {
  readonly dialect = "postgres" as const;

  constructor(protected readonly target: Queryable) {}

  /** Returns the first row of a query, or undefined. */
  async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const rows = await this.all<T>(sql, params);
    return rows[0];
  }

  /** Runs a query with placeholders rewritten to $n and returns all rows. */
  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    try {
      const result = await this.target.query(toPositional(sql), params);
      return result.rows as T[];
    } catch (error) {
      throw normalizePgError(error);
    }
  }

  /**
   * Runs a write statement. Plain INSERTs targeting a table with an integer id
   * get `RETURNING id` appended so `lastInsertId` matches node:sqlite; tables
   * without an id column (schema_meta) and statements already using RETURNING
   * are left alone.
   */
  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const isInsert = /^\s*insert\s/i.test(sql);
    const table = isInsert ? insertTable(sql) : null;
    const needsReturning =
      isInsert && !/\breturning\b/i.test(sql) && !(table && TABLES_WITHOUT_ID.has(table));
    const text = toPositional(needsReturning ? `${sql} RETURNING id` : sql);
    try {
      const result = await this.target.query(text, params);
      const row = result.rows[0] as { id?: number } | undefined;
      return {
        changes: result.rowCount ?? 0,
        lastInsertId: needsReturning ? Number(row?.id ?? 0) : 0,
      };
    } catch (error) {
      throw normalizePgError(error);
    }
  }

  /** Executes raw SQL (schema DDL) without placeholder rewriting. */
  async exec(sql: string): Promise<void> {
    try {
      await this.target.query(sql);
    } catch (error) {
      throw normalizePgError(error);
    }
  }

  /** Executors are not transaction owners; PostgresDriver opens transactions. */
  async transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T> {
    void work;
    throw new Error("Nested transactions are not supported.");
  }

  async close(): Promise<void> {
    // Pool lifecycle is owned by PostgresDriver.
  }
}

/** Constructor options for PostgresDriver. */
export type PostgresDriverOptions = {
  max?: number;
  // Test hook: lets a test swap in an in-memory Postgres (pg-mem).
  poolFactory?: (connectionString: string, max: number) => Pool;
};

// --- Pool driver -----------------------------------------------------------

/**
 * PostgresDriver with its own pg connection pool (default max 5, 10 s idle /
 * connect timeouts). `poolFactory` allows injecting pg-mem in tests.
 */
export class PostgresDriver extends PostgresExecutor {
  private readonly pool: Pool;

  constructor(connectionString: string, options: PostgresDriverOptions = {}) {
    const max = options.max ?? 5;
    const pool = options.poolFactory
      ? options.poolFactory(connectionString, max)
      : new Pool({
          connectionString,
          max,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 10_000,
        });
    super(pool as unknown as Queryable);
    this.pool = pool;
  }

  // A transaction checks out one dedicated client, so BEGIN/COMMIT apply to
  // every statement inside the callback (and never to the shared pool).
  /**
   * Checks out one pooled client, wraps `work` in BEGIN / COMMIT, maps driver
   * errors to SQLite-style messages and always releases the client. Rolls back
   * and rethrows if `work` fails.
   */
  async transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const tx = new PostgresExecutor(client as unknown as Queryable);
      const result = await work(tx);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw normalizePgError(error);
    } finally {
      client.release();
    }
  }

  /** Ends the pool and closes all idle connections. */
  async close(): Promise<void> {
    await this.pool.end();
  }
}
