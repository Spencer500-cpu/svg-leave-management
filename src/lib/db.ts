import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

let pool: Pool | undefined;

export function getPool(): Pool {
  const demoMode = process.env.DEMO_MODE === "true";
  const connectionString = demoMode ? process.env.DEMO_DATABASE_URL : process.env.DATABASE_URL;
  if (!connectionString) {
    const variable = demoMode ? "DEMO_DATABASE_URL" : "DATABASE_URL";
    throw new Error(`${variable} is not configured. Apply the database migration and configure a PostgreSQL connection.`);
  }
  pool ??= new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
  return getPool().query<T>(text, values);
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
