import { connection } from "next/server";
import { query } from "@/lib/db";
import { jsonError, requireUser } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  try {
    const user = await requireUser(request, ["EMPLOYEE"]);
    if (user.employeeCategory !== "NON_EXECUTIVE" || !user.departmentId) {
      return Response.json({ hods: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const { rows } = await query(
      `SELECT u.id, u.name, d.name AS "departmentName"
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
        WHERE u.role = 'HOD' AND u.active = true AND u.department_id = $1
        ORDER BY u.name, u.id
        LIMIT 100`,
      [user.departmentId],
    );
    return Response.json({ hods: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
