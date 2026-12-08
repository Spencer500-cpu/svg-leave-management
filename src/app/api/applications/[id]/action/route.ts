import { connection } from "next/server";
import { query, transaction } from "@/lib/db";
import { queueEmails, deliverPendingEmails } from "@/lib/email";
import { HttpError, jsonError, requireSameOrigin, requireUser, requestJson } from "@/lib/http";
import { applicationActionInput } from "@/lib/validation";
import { decideNextStatus } from "@/lib/workflow.mjs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request, ["HOD", "HR", "EXECUTIVE_CHAIRPERSON"]);
    const { id } = await context.params;
    const parsed = applicationActionInput.safeParse(await requestJson(request));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid workflow action.");
    const next = await transaction(async (client) => {
      const selected = await client.query<{
        id: string; applicant_id: string; employee_category: "NON_EXECUTIVE" | "EXECUTIVE_MANAGEMENT";
        department_id: string | null; hod_user_id: string | null; status: string;
        reference: string; employee_name: string; email: string;
      }>(
        `SELECT a.id, a.applicant_id, a.employee_category, a.department_id, a.hod_user_id,
                a.status, a.reference,
                u.name AS employee_name, u.email
           FROM leave_applications a JOIN users u ON u.id = a.applicant_id
          WHERE a.id = $1 FOR UPDATE OF a`,
        [id],
      );
      const application = selected.rows[0];
      if (!application) throw new HttpError(404, "Application not found.");

      if (user.role === "HOD" &&
          (application.employee_category !== "NON_EXECUTIVE" ||
           application.hod_user_id !== user.id ||
           application.department_id !== user.departmentId ||
           application.status !== "AWAITING_HOD_RECOMMENDATION")) {
        throw new HttpError(403, "This application is not assigned to you for recommendation.");
      }
      if (user.role === "HR") {
        const mayReviewEmployee = application.employee_category === "NON_EXECUTIVE" &&
          ["HOD_RECOMMENDED", "HOD_NOT_RECOMMENDED"].includes(application.status);
        const mayReviewExecutive = application.employee_category === "EXECUTIVE_MANAGEMENT" &&
          application.status === "AWAITING_HR_REVIEW";
        const mayProcess = application.status === "PENDING_HR_PROCESSING" && parsed.data.action === "RECORD_IN_BELINA";
        if (!mayReviewEmployee && !mayReviewExecutive && !mayProcess) throw new HttpError(409, "This application is not in an HR action queue.");
      }
      if (user.role === "EXECUTIVE_CHAIRPERSON" &&
          (application.employee_category !== "EXECUTIVE_MANAGEMENT" || application.status !== "AWAITING_EXECUTIVE_APPROVAL")) {
        throw new HttpError(403, "This executive application is not awaiting your decision.");
      }

      const nextStatus = decideNextStatus(application.status, parsed.data.action, application.employee_category);
      if (!nextStatus) throw new HttpError(409, "That action is not valid at this workflow stage.");
      const decision = parsed.data.action === "HR_APPROVE" ? "HR_APPROVED"
        : parsed.data.action === "HR_DECLINE" ? "HR_DECLINED"
        : parsed.data.action === "EXECUTIVE_APPROVE" ? "EXECUTIVE_APPROVED"
        : parsed.data.action === "EXECUTIVE_DECLINE" ? "EXECUTIVE_DECLINED"
        : parsed.data.action;
      const metadata = parsed.data.action === "RECORD_IN_BELINA"
        ? { processingMethod: "MANUAL_BELINA_ENTRY" }
        : {};
      await client.query(
        `UPDATE leave_applications SET status = $2, belina_reference = COALESCE($3, belina_reference), updated_at = now()
          WHERE id = $1`,
        [id, nextStatus, parsed.data.action === "RECORD_IN_BELINA" ? parsed.data.belinaReference : null],
      );
      await client.query(
        `INSERT INTO application_actions (application_id, actor_id, action, decision, comments, metadata)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, user.id, parsed.data.action, decision, parsed.data.comments, metadata],
      );

      let recipients = [application.email];
      if (parsed.data.action === "FORWARD_EXECUTIVE") {
        const chairs = await client.query<{ email: string }>(
          "SELECT email FROM users WHERE role = 'EXECUTIVE_CHAIRPERSON' AND active = true",
        );
        if (!chairs.rowCount) {
          throw new HttpError(409, "No active Executive Chairperson account is configured. Contact HR administration.");
        }
        recipients = chairs.rows.map((row) => row.email);
      }
      const summary = nextStatus === "PENDING_HR_PROCESSING"
        ? "The application is approved and is awaiting HR recording in Belina."
        : nextStatus === "RECORDED_IN_BELINA"
          ? `HR recorded this leave in Belina. Reference: ${parsed.data.belinaReference}.`
          : `Application ${application.reference} status: ${nextStatus.replaceAll("_", " ")}.`;
      await queueEmails(
        client,
        recipients,
        `Leave application ${application.reference} updated`,
        `${summary}${parsed.data.comments ? ` Comments: ${parsed.data.comments}` : ""}`,
      );
      return { id, reference: application.reference, status: nextStatus };
    });
    const email = await deliverPendingEmails();
    return Response.json({ application: next, email }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    const user = await requireUser(request);
    const { id } = await context.params;
    const { rows } = await query(
      `SELECT a.id, a.reference, a.status, a.employee_category AS "employeeCategory",
              a.leave_category AS "leaveCategory", a.start_date AS "startDate",
              a.end_date AS "endDate", a.resumption_date AS "resumptionDate",
              a.days_requested AS "daysRequested", a.balance_before AS "balanceBefore",
              a.projected_balance AS "projectedBalance", a.reason, a.contact_address AS "contactAddress",
              a.contact_number AS "contactNumber", a.belina_reference AS "belinaReference",
              a.created_at AS "createdAt", u.name AS "employeeName", u.employee_no AS "employeeNo",
              u.email AS "employeeEmail", u.job_title AS "jobTitle", u.national_id AS "nationalId",
              u.work_location AS "workLocation", d.name AS "departmentName",
              a.department_id AS "departmentId", a.hod_user_id AS "hodUserId",
              h.name AS "hodName",
              EXISTS (SELECT 1 FROM leave_attachments f WHERE f.application_id = a.id) AS "hasAttachment",
              (SELECT f.id FROM leave_attachments f WHERE f.application_id = a.id LIMIT 1) AS "attachmentId"
         FROM leave_applications a
         JOIN users u ON u.id = a.applicant_id
         LEFT JOIN departments d ON d.id = a.department_id
         LEFT JOIN users h ON h.id = a.hod_user_id
        WHERE a.id = $1`,
      [id],
    );
    const application = rows[0];
    if (!application) throw new HttpError(404, "Application not found.");
    const allowed = user.role === "HR" ||
      (user.role === "EMPLOYEE" && application.employeeNo === user.employeeNo) ||
      (user.role === "HOD" && user.departmentId && application.departmentId === user.departmentId && application.hodUserId === user.id) ||
      (user.role === "EXECUTIVE_CHAIRPERSON" && application.employeeCategory === "EXECUTIVE_MANAGEMENT");
    if (!allowed) throw new HttpError(403, "You do not have access to this application.");
    const actions = await query(
      `SELECT aa.action, aa.decision, aa.comments, aa.created_at AS "createdAt",
              u.name AS "actorName", u.role AS "actorRole"
         FROM application_actions aa JOIN users u ON u.id = aa.actor_id
        WHERE aa.application_id = $1 ORDER BY aa.created_at`,
      [id],
    );
    return Response.json({ application, actions: actions.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
