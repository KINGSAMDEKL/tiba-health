// SQLite driver: wraps Node's built-in DatabaseSync (node:sqlite) in the async
// DbDriver interface. The underlying calls are synchronous; the only extra
// care needed is serialising transactions so two "BEGIN IMMEDIATE" blocks can
// never interleave on the single shared connection.

import { DatabaseSync } from "node:sqlite";
import type { DbDriver, RunResult, SqlParam } from "./types";

export class SqliteDriver implements DbDriver {
  readonly dialect = "sqlite" as const;
  private readonly db: DatabaseSync;
  private lock: Promise<unknown> = Promise.resolve();

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
  }

  async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const result = this.db.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertId: Number(result.lastInsertRowid) };
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  // Serialises transactions on the shared connection: each one waits for the
  // previous one to finish (successfully or not) before taking the write lock.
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
    const next = this.lock.then(run, run);
    this.lock = next.catch(() => undefined);
    return next;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
