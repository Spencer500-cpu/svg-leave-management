import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { query, transaction } from "@/lib/db";
import { HttpError, jsonError, requireSameOrigin, requireUser, requestJson } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { newUserInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  try {
    await requireUser(request, ["HR"]);
    const { rows } = await query(
      `SELECT u.id, u.employee_no AS "employeeNo", u.name, u.email, u.role,
              u.employee_category AS "employeeCategory", u.job_title AS "jobTitle",
              u.active, d.name AS "departmentName"
         FROM users u LEFT JOIN departments d ON d.id = u.department_id
        ORDER BY u.name LIMIT 1000`,
    );
    return Response.json({ users: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireUser(request, ["HR"]);
    const parsed = newUserInput.safeParse(await requestJson(request));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Check the employee information.");
    const input = parsed.data;
    const temporaryPassword = randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(temporaryPassword);
    const user = await transaction(async (client) => {
      let departmentId: string | null = null;
      if (input.departmentName) {
        const department = await client.query<{ id: string }>(
          `INSERT INTO departments (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [input.departmentName],
        );
        departmentId = department.rows[0].id;
      }
      const { rows } = await client.query<{ id: string; employee_no: string; name: string; email: string; role: string }>(
        `INSERT INTO users (employee_no, name, email, password_hash, role, employee_category,
                            department_id, job_title, contact_number, must_change_password)
         VALUES ($1,$2,lower($3),$4,$5,$6,$7,$8,$9,true)
         RETURNING id, employee_no, name, email, role`,
        [input.employeeNo, input.name, input.email, passwordHash, input.role, input.employeeCategory, departmentId, input.jobTitle, input.contactNumber],
      );
      await client.query(
        "INSERT INTO user_admin_actions (target_user_id, actor_id, action) VALUES ($1,$2,'ACCOUNT_CREATED')",
        [rows[0].id, actor.id],
      );
      return rows[0];
    });
    return Response.json({
      user: user,
      temporaryPassword,
      notice: "Share this one-time password securely with the employee. They must change it at first sign-in.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
