/**
 * Layer: Database
 * Purpose: Storage-agnostic database contract (DbDriver) plus shared SQL types
 *   implemented by both the SQLite and Postgres drivers.
 * Rules: server-only types with no runtime imports or SQL; both drivers must
 *   conform so repositories stay dialect-agnostic.
 * Used by: connection.ts, sqlite.ts, postgres.ts, and repositories that type
 *   their bound parameters (SqlParam).
 */
// Storage-agnostic database contract. Both drivers (node:sqlite and pg)
// implement the same small async interface, so repositories never care which
// database is behind them.

/** A value accepted as a bound `?` parameter by both drivers. */
export type SqlParam = string | number | null;

/** The SQL engine currently backing the application. */
export type Dialect = "sqlite" | "postgres";

/** Result shape returned by write statements: affected rows and new integer id. */
export type RunResult = { changes: number; lastInsertId: number };

/**
 * Minimal async database interface implemented by SqliteDriver and
 * PostgresDriver. `transaction` runs `work` atomically and rolls back on throw.
 */
export interface DbDriver {
  readonly dialect: Dialect;
  get<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  run(sql: string, params?: SqlParam[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
