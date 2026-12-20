/**
 * Layer: Database
 * Purpose: SQLite driver wrapping Node's built-in DatabaseSync (node:sqlite)
 *   in the async DbDriver interface, with WAL, foreign keys and a busy timeout.
 * Rules: server-only; only this driver imports node:sqlite (alongside
 *   connection.ts selecting it). One shared synchronous connection per process,
 *   so transactions are serialised through a promise lock. Never imports
 *   auth/components/actions/repositories.
 * Used by: connection.ts createPrimary() when DATABASE_URL is unset.
 */
// SQLite driver: wraps Node's built-in DatabaseSync (node:sqlite) in the async
// DbDriver interface. The underlying calls are synchronous; the only extra
// care needed is serialising transactions so two "BEGIN IMMEDIATE" blocks can
// never interleave on the single shared connection.

import { DatabaseSync } from "node:sqlite";
import type { DbDriver, RunResult, SqlParam } from "./types";

/**
 * node:sqlite-backed DbDriver. Applies WAL journaling, enforces foreign keys
 * and waits up to 5 s on a busy database in the constructor.
 */
export class SqliteDriver implements DbDriver {
  readonly dialect = "sqlite" as const;
  private readonly db: DatabaseSync;
  // Promise chain acting as a mutex for transaction callbacks on the shared connection.
  private lock: Promise<unknown> = Promise.resolve();

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
  }

  // --- Query API ---

  /** Prepares the statement and returns the first row (or undefined). */
  async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  /** Prepares the statement and returns every row. */
  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }

  /** Runs a write statement, normalising rowid/changes to numbers. */
  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const result = this.db.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertId: Number(result.lastInsertRowid) };
  }

  /** Executes one or more raw SQL statements (used for schema DDL and PRAGMAs). */
  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  // --- Transactions ---

  // Serialises transactions on the shared connection: each one waits for the
  // previous one to finish (successfully or not) before taking the write lock.
  /**
   * Runs `work` inside BEGIN IMMEDIATE / COMMIT on the shared connection,
   * chained behind any in-flight transaction. Rolls back and rethrows on error;
   * the lock queue keeps advancing regardless of the outcome.
   */
  async transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(this);
        this.db.exec("COMMIT");
        return result;
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    };
    // Chain on both fulfilment and rejection so one failed tx cannot stall the queue.
    const next = this.lock.then(run, run);
    this.lock = next.catch(() => undefined);
    return next;
  }

  /** Closes the underlying synchronous database handle. */
  async close(): Promise<void> {
    this.db.close();
  }
}
