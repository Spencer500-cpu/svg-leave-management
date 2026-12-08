import { connection } from "next/server";
import { query } from "@/lib/db";
import { jsonError, requireUser } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  try {
    await requireUser(request, ["HR"]);
    const { rows } = await query(
      `SELECT
        (SELECT count(*)::int FROM leave_applications WHERE status IN ('AWAITING_HR_REVIEW','HOD_RECOMMENDED','HOD_NOT_RECOMMENDED')) AS "awaitingReview",
        (SELECT count(*)::int FROM leave_applications WHERE status = 'PENDING_HR_PROCESSING') AS "pendingProcessing",
        (SELECT count(*)::int FROM email_outbox WHERE sent_at IS NULL) AS "pendingEmails",
        (SELECT count(*)::int FROM email_outbox WHERE last_error IS NOT NULL AND sent_at IS NULL) AS "failedEmails",
        (SELECT count(*)::int FROM leave_applications WHERE status = 'RECORDED_IN_BELINA' AND created_at >= date_trunc('year', now())) AS "recordedThisYear"`,
    );
    return Response.json({
      summary: rows[0],
      notificationsConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM),
      belina: {
        mode: "manual",
        message: "No Belina API or vendor-approved integration details are configured. HR must continue manual entry.",
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
