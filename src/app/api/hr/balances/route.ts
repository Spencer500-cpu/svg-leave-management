import { connection } from "next/server";
import { query, transaction } from "@/lib/db";
import { HttpError, jsonError, requireSameOrigin, requireUser, requestJson } from "@/lib/http";
import { balanceInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  try {
    await requireUser(request, ["HR"]);
    const search = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) || "";
    const { rows } = await query(
      `SELECT u.id AS "userId", u.employee_no AS "employeeNo", u.name, u.email,
              d.name AS "departmentName", b.leave_year AS "leaveYear",
              b.leave_category AS "leaveCategory", b.balance_days AS "balanceDays"
         FROM users u LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN leave_balances b ON b.user_id = u.id AND b.leave_year = $1
        WHERE u.active = true AND ($2 = '' OR u.name ILIKE $3 OR u.employee_no ILIKE $3)
        ORDER BY u.name, b.leave_category LIMIT 1000`,
      [new Date().getFullYear(), search, `%${search}%`],
    );
    return Response.json({ balances: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireUser(request, ["HR"]);
    const parsed = balanceInput.safeParse(await requestJson(request));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Check the leave balance.");
    const input = parsed.data;
    await transaction(async (client) => {
      const previous = await client.query<{ balance_days: string }>(
        "SELECT balance_days FROM leave_balances WHERE user_id = $1 AND leave_year = $2 AND leave_category = $3 FOR UPDATE",
        [input.userId, input.leaveYear, input.leaveCategory],
      );
      await client.query(
        `INSERT INTO leave_balances (user_id, leave_year, leave_category, balance_days, updated_by, updated_at)
         VALUES ($1,$2,$3,$4,$5,now())
         ON CONFLICT (user_id, leave_year, leave_category) DO UPDATE
           SET balance_days = EXCLUDED.balance_days, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [input.userId, input.leaveYear, input.leaveCategory, input.balanceDays, actor.id],
      );
      await client.query(
        `INSERT INTO leave_balance_actions (user_id, actor_id, leave_year, leave_category, previous_balance, new_balance)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [input.userId, actor.id, input.leaveYear, input.leaveCategory, previous.rows[0]?.balance_days ?? null, input.balanceDays],
      );
    });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
