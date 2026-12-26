import path from "node:path";
import { SCHEMA } from "./schema";
import { seed } from "./seed";

export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 5 });
    pool.on("error", (error) => console.error("Idle database connection failed", error));
    return {
      query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
      exec: async (sql) => void (await pool.query(sql)),
    };
  }
  if (process.env.VERCEL) {
    // A serverless disk is temporary, so falling back here would silently lose documents.
    throw new Error("DATABASE_URL is not set.");
  }
  return embedded(path.join(process.cwd(), ".data", "db"));
}

/** Real Postgres compiled to WebAssembly: same SQL as production, nothing to install. */
async function embedded(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) (await import("node:fs")).mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
    exec: async (sql) => void (await lite.exec(sql)),
  };
}

async function prepare(db: Db): Promise<Db> {
  await db.exec(SCHEMA);
  await seed(db);
  return db;
}

export const createTestDb = async () => prepare(await embedded());

// Kept on globalThis so hot reload in development does not open a second connection.
const store = globalThis as unknown as { folioDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  store.folioDb ??= connect()
    .then(prepare)
    .catch((error) => {
      store.folioDb = undefined; // let the next request try again
      throw error;
    });
  return store.folioDb;
}
