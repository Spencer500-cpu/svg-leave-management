import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

const { Pool } = pg;
const demoMode = process.env.DEMO_MODE === "true";
const connectionString = demoMode ? process.env.DEMO_DATABASE_URL : process.env.DATABASE_URL;
if (!connectionString) {
  console.error(`Set ${demoMode ? "DEMO_DATABASE_URL" : "DATABASE_URL"} before applying migrations.`);
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

try {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const folder = join(process.cwd(), "database", "migrations");
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
  for (const name of files) {
    const alreadyApplied = await pool.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
    if (alreadyApplied.rowCount) continue;
    const sql = await readFile(join(folder, name), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`Applied ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  if (!files.length) console.log("No database migrations found.");
  await pool.end();
} catch (error) {
  await pool.end();
  console.error("Database migration failed:", error);
  process.exitCode = 1;
}
