/**
 * Layer: Type shim — ambient module declarations
 * Purpose: Minimal ambient types for Node's built-in SQLite module (node:sqlite), since @types/node in this project is v20 and predates the module.
 * Rules: declaration-only shim; no runtime code, no React, no imports; Node 24+ ships this module natively.
 * Used by: the server/db SQLite driver (type checking only).
 */

// Minimal ambient types for Node's built-in SQLite module (node:sqlite).
// @types/node in this project is v20, which predates the module, so we declare
// the small surface we use. Node 24+ ships this module natively.
declare module "node:sqlite" {
  /** Values accepted as bound SQL parameters by node:sqlite. */
  type SQLInputValue = null | number | bigint | string | NodeJS.ArrayBufferView;

  /** Result of `DatabaseSync.prepare()`: a synchronously executable statement. */
  export interface StatementSync {
    /** Returns all matching rows as plain objects. */
    all(...params: SQLInputValue[]): Record<string, unknown>[];
    /** Returns the first matching row, or undefined. */
    get(...params: SQLInputValue[]): Record<string, unknown> | undefined;
    /** Executes a write statement and reports affected rows and last insert rowid. */
    run(...params: SQLInputValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }

  /** Synchronous SQLite database handle exposed by Node 24+. */
  export class DatabaseSync {
    constructor(location: string, options?: { open?: boolean; readOnly?: boolean });
    /** Executes one or more SQL statements without returning rows. */
    exec(sql: string): void;
    /** Compiles a SQL statement for repeated bound execution. */
    prepare(sql: string): StatementSync;
    /** Closes the database handle. */
    close(): void;
  }
}
