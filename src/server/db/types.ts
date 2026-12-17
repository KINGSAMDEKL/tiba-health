// Storage-agnostic database contract. Both drivers (node:sqlite and pg)
// implement the same small async interface, so repositories never care which
// database is behind them.

export type SqlParam = string | number | null;

export type Dialect = "sqlite" | "postgres";

export type RunResult = { changes: number; lastInsertId: number };

export interface DbDriver {
  readonly dialect: Dialect;
  get<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  run(sql: string, params?: SqlParam[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(work: (tx: DbDriver) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
