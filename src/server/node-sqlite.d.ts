// The part of Node's built-in SQLite the thread test uses. The app itself runs
// on Workers, so Node's global types stay out of the project.
declare module "node:sqlite" {
  interface StatementSync {
    all(...params: unknown[]): unknown[];
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
  }
}
