import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
if (process.env.DEMO_MODE !== "true") {
  console.error("Set DEMO_MODE=true before seeding demo data.");
  process.exit(1);
}
if (!process.env.DEMO_DATABASE_URL) {
  console.error("Set DEMO_DATABASE_URL to the isolated demo database.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DEMO_DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});
const accounts = [
  { role: "EMPLOYEE", employeeNo: "DEMO-EMP-001", name: "Alex Morgan", email: "employee@example.invalid", category: "NON_EXECUTIVE", jobTitle: "Project Officer" },
  { role: "HOD", employeeNo: "DEMO-HOD-001", name: "Jordan Lee", email: "hod@example.invalid", category: "NON_EXECUTIVE", jobTitle: "Department Head" },
  { role: "HR", employeeNo: "DEMO-HR-001", name: "Taylor Reed", email: "hr@example.invalid", category: "NON_EXECUTIVE", jobTitle: "HR Officer" },
  { role: "EXECUTIVE_CHAIRPERSON", employeeNo: "DEMO-EXEC-001", name: "Casey Kim", email: "executive@example.invalid", category: "EXECUTIVE_MANAGEMENT", jobTitle: "Executive Chairperson" },
];

function unusedPasswordHash() {
  const salt = randomBytes(16);
  const digest = scryptSync(randomBytes(32).toString("base64url"), salt, 64);
  return `scrypt$${salt.toString("hex")}$${digest.toString("hex")}`;
}

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const department = await client.query(
      "INSERT INTO departments (name) VALUES ('Demo Department') ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id",
    );
    const departmentId = department.rows[0].id;
    const userIds = new Map();

    for (const account of accounts) {
      const { rows } = await client.query(
        `INSERT INTO users (
           employee_no, name, email, password_hash, role, employee_category,
           department_id, job_title, must_change_password, is_demo_account
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,true)
         ON CONFLICT (role) WHERE is_demo_account = true
         DO UPDATE SET employee_no = EXCLUDED.employee_no, name = EXCLUDED.name,
                       email = EXCLUDED.email, password_hash = EXCLUDED.password_hash,
                       employee_category = EXCLUDED.employee_category,
                       department_id = EXCLUDED.department_id, job_title = EXCLUDED.job_title,
                       active = true, updated_at = now()
         RETURNING id`,
        [account.employeeNo, account.name, account.email, unusedPasswordHash(), account.role, account.category, departmentId, account.jobTitle],
      );
      userIds.set(account.role, rows[0].id);
    }

    const samples = [
      { reference: "DEMO-2027-001", applicant: "EMPLOYEE", hod: "HOD", category: "NON_EXECUTIVE", leave: "ANNUAL", start: "2027-01-11", end: "2027-01-15", resumes: "2027-01-18", days: 5, status: "AWAITING_HOD_RECOMMENDATION", reason: "Sample annual leave request for the demo." },
      { reference: "DEMO-2027-002", applicant: "EXECUTIVE_CHAIRPERSON", hod: null, category: "EXECUTIVE_MANAGEMENT", leave: "ANNUAL", start: "2027-02-01", end: "2027-02-03", resumes: "2027-02-04", days: 3, status: "AWAITING_HR_REVIEW", reason: "Sample executive leave request for the demo." },
    ];

    for (const sample of samples) {
      const { rows } = await client.query(
        `INSERT INTO leave_applications (
           reference, applicant_id, department_id, hod_user_id, employee_category, leave_category,
           start_date, end_date, resumption_date, days_requested, balance_before,
           projected_balance, reason, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,20,$11,$12,$13)
         ON CONFLICT (reference) DO NOTHING
         RETURNING id`,
        [
          sample.reference, userIds.get(sample.applicant), departmentId,
          sample.hod ? userIds.get(sample.hod) : null, sample.category,
          sample.leave, sample.start, sample.end, sample.resumes, sample.days, 20 - sample.days,
          sample.reason, sample.status,
        ],
      );
      if (rows[0]) {
        await client.query(
          `INSERT INTO application_actions (application_id, actor_id, action, decision, metadata)
           VALUES ($1,$2,'SUBMITTED','SUBMITTED',$3)`,
          [rows[0].id, userIds.get(sample.applicant), { employeeDeclaration: true }],
        );
      }
    }

    for (const role of ["EMPLOYEE", "EXECUTIVE_CHAIRPERSON"]) {
      await client.query(
        `INSERT INTO leave_balances (user_id, leave_year, leave_category, balance_days, updated_by)
         VALUES ($1, 2027, 'ANNUAL', 20, $2)
         ON CONFLICT (user_id, leave_year, leave_category) DO NOTHING`,
        [userIds.get(role), userIds.get("HR")],
      );
    }

    await client.query("COMMIT");
    console.log("Seeded demo-only accounts and fictional leave records.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Could not seed demo data:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
