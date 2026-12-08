import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  await connection();
  try {
    const user = await getCurrentUser(request);
    if (!user) return Response.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
    const [balances, unread] = await Promise.all([
      query("SELECT leave_category, leave_year, balance_days FROM leave_balances WHERE user_id = $1 AND leave_year = $2 ORDER BY leave_category", [user.id, new Date().getFullYear()]),
      query<{ pending: string; emailConfigured: boolean }>(
        `SELECT (SELECT count(*)::text FROM email_outbox WHERE sent_at IS NULL) AS pending,
                ($1::boolean AND $2::boolean) AS "emailConfigured"`,
        [Boolean(process.env.SMTP_HOST), Boolean(process.env.SMTP_FROM)],
      ),
    ]);
    return Response.json({
      user,
      balances: balances.rows,
      integration: {
        emailConfigured: unread.rows[0]?.emailConfigured ?? false,
        pendingNotifications: Number(unread.rows[0]?.pending ?? 0),
        belina: "MANUAL_PROCESSING",
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
