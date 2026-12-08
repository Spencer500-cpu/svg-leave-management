import { connection } from "next/server";
import { query } from "@/lib/db";
import { HttpError, jsonError, requireUser } from "@/lib/http";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await connection();
  try {
    const user = await requireUser(request);
    const { id } = await context.params;
    const { rows } = await query<{
      application_id: string; applicant_id: string; department_id: string | null;
      hod_user_id: string | null;
      employee_category: string; file_name: string; content_type: string; content: Buffer;
    }>(
      `SELECT f.application_id, a.applicant_id, a.department_id, a.hod_user_id, a.employee_category,
              f.file_name, f.content_type, f.content
         FROM leave_attachments f JOIN leave_applications a ON a.id = f.application_id
        WHERE f.id = $1`,
      [id],
    );
    const attachment = rows[0];
    if (!attachment) throw new HttpError(404, "Supporting document not found.");
    const allowed = user.role === "HR" ||
      (user.role === "EMPLOYEE" && attachment.applicant_id === user.id) ||
      (user.role === "HOD" && attachment.hod_user_id === user.id && attachment.department_id === user.departmentId && attachment.employee_category === "NON_EXECUTIVE") ||
      (user.role === "EXECUTIVE_CHAIRPERSON" && attachment.employee_category === "EXECUTIVE_MANAGEMENT");
    if (!allowed) throw new HttpError(403, "You do not have access to this document.");
    const safeName = attachment.file_name.replace(/["\\\r\n]/g, "_");
    return new Response(new Uint8Array(attachment.content), {
      headers: {
        "Content-Type": attachment.content_type,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
