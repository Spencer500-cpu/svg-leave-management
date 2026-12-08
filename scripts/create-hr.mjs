import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
if (process.env.DEMO_MODE === "true") {
  console.error("Initial HR provisioning is disabled in demo mode. Use npm run db:seed-demo.");
  process.exit(1);
}
const required = ["DATABASE_URL", "HR_EMPLOYEE_NO", "HR_NAME", "HR_EMAIL", "HR_PASSWORD", "HR_DEPARTMENT"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Set these environment variables first: ${missing.join(", ")}`);
  process.exit(1);
}
if (process.env.HR_PASSWORD.length < 12) {
  console.error("HR_PASSWORD must be at least 12 characters.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});
const salt = randomBytes(16);
const digest = scryptSync(process.env.HR_PASSWORD, salt, 64);
const passwordHash = `scrypt$${salt.toString("hex")}$${digest.toString("hex")}`;

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const department = await client.query(
      "INSERT INTO departments (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id",
      [process.env.HR_DEPARTMENT],
    );
    const created = await client.query(
      `INSERT INTO users (employee_no, name, email, password_hash, role, department_id)
       VALUES ($1,$2,lower($3),$4,'HR',$5)
       ON CONFLICT (employee_no) DO NOTHING RETURNING employee_no`,
      [process.env.HR_EMPLOYEE_NO, process.env.HR_NAME, process.env.HR_EMAIL, passwordHash, department.rows[0].id],
    );
    if (!created.rowCount) throw new Error("That employee number already exists; no account was changed.");
    await client.query("COMMIT");
    console.log(`Created initial HR account ${created.rows[0].employee_no}.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Could not create HR account:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
