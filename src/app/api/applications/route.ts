import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { query, transaction } from "@/lib/db";
import { queueEmails, deliverPendingEmails } from "@/lib/email";
import { HttpError, jsonError, requireSameOrigin, requireUser } from "@/lib/http";
import { applicationInput } from "@/lib/validation";

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function GET(request: Request) {
  await connection();
  try {
    const user = await requireUser(request);
    const url = new URL(request.url);
    const search = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const status = (url.searchParams.get("status") || "").trim().slice(0, 60);
    const values: unknown[] = [];
    const conditions: string[] = [];

    if (user.role === "EMPLOYEE") {
      values.push(user.id);
      conditions.push(`a.applicant_id = $${values.length}`);
    } else if (user.role === "HOD") {
      if (!user.departmentId) return Response.json({ applications: [] });
      values.push(user.id);
      conditions.push(`a.hod_user_id = $${values.length}`);
      values.push(user.departmentId);
      conditions.push(`a.department_id = $${values.length} AND a.employee_category = 'NON_EXECUTIVE'`);
    } else if (user.role === "EXECUTIVE_CHAIRPERSON") {
      conditions.push("a.employee_category = 'EXECUTIVE_MANAGEMENT'");
    }

    if (search) {
      values.push(`%${search}%`);
      conditions.push(`(a.reference ILIKE $${values.length} OR u.name ILIKE $${values.length} OR u.employee_no ILIKE $${values.length} OR a.leave_category ILIKE $${values.length})`);
    }
    if (status) {
      values.push(status);
      conditions.push(`a.status = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await query(
      `SELECT a.id, a.reference, a.employee_category AS "employeeCategory",
              a.leave_category AS "leaveCategory", a.start_date AS "startDate",
              a.end_date AS "endDate", a.resumption_date AS "resumptionDate",
              a.days_requested AS "daysRequested", a.balance_before AS "balanceBefore",
              a.projected_balance AS "projectedBalance", a.reason, a.contact_address AS "contactAddress",
              a.contact_number AS "contactNumber", a.status, a.belina_reference AS "belinaReference",
              a.created_at AS "createdAt", a.hod_user_id AS "hodUserId", h.name AS "hodName",
              u.name AS "employeeName", u.employee_no AS "employeeNo",
              u.email AS "employeeEmail", u.job_title AS "jobTitle", u.national_id AS "nationalId",
              u.work_location AS "workLocation", d.name AS "departmentName",
              EXISTS (SELECT 1 FROM leave_attachments f WHERE f.application_id = a.id) AS "hasAttachment",
              (SELECT f.id FROM leave_attachments f WHERE f.application_id = a.id LIMIT 1) AS "attachmentId"
         FROM leave_applications a
         JOIN users u ON u.id = a.applicant_id
         LEFT JOIN departments d ON d.id = a.department_id
         LEFT JOIN users h ON h.id = a.hod_user_id
         ${where}
        ORDER BY a.created_at DESC LIMIT 200`,
      values,
    );
    return Response.json({ applications: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request, ["EMPLOYEE"]);
    const form = await request.formData();
    const parsed = applicationInput.safeParse({
      leaveCategory: form.get("leaveCategory"),
      hodUserId: form.get("hodUserId") || undefined,
      startDate: form.get("startDate"),
      endDate: form.get("endDate"),
      resumptionDate: form.get("resumptionDate"),
      daysRequested: form.get("daysRequested"),
      reason: form.get("reason") || "",
      contactAddress: form.get("contactAddress") || "",
      contactNumber: form.get("contactNumber") || "",
      employeeDeclaration: form.get("employeeDeclaration") === "true",
    });
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Check the application details.");

    const file = form.get("supportingDocument");
    let attachment: { name: string; type: string; size: number; bytes: Buffer } | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) throw new HttpError(413, "Supporting files must be 4 MB or smaller.");
      if (!allowedTypes.has(file.type)) throw new HttpError(400, "Only PDF, JPEG, or PNG supporting files are accepted.");
      const signature = Buffer.from(await file.slice(0, 8).arrayBuffer());
      const validSignature = file.type === "application/pdf"
        ? signature.subarray(0, 5).toString() === "%PDF-"
        : file.type === "image/jpeg"
          ? signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
          : signature.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      if (!validSignature) throw new HttpError(400, "File contents do not match the selected document type.");
      attachment = {
        name: file.name.replace(/[^\w.-]/g, "_").slice(0, 180) || "supporting-document",
        type: file.type,
        size: file.size,
        bytes: Buffer.from(await file.arrayBuffer()),
      };
    }

    const category = user.employeeCategory;
    const initialStatus = category === "EXECUTIVE_MANAGEMENT" ? "AWAITING_HR_REVIEW" : "AWAITING_HOD_RECOMMENDATION";
    const reference = `LV-${parsed.data.startDate.slice(0, 4)}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const created = await transaction(async (client) => {
      let selectedHod: { id: string; email: string } | null = null;
      if (category === "NON_EXECUTIVE") {
        if (!parsed.data.hodUserId) throw new HttpError(400, "Select your HOD before submitting the application.");
        if (!user.departmentId) throw new HttpError(409, "Your account is not assigned to a department. Contact HR.");
        const hod = await client.query<{ id: string; email: string }>(
          `SELECT id, email FROM users
            WHERE id = $1 AND role = 'HOD' AND department_id = $2 AND active = true`,
          [parsed.data.hodUserId, user.departmentId],
        );
        selectedHod = hod.rows[0] ?? null;
        if (!selectedHod) throw new HttpError(409, "The selected HOD is no longer available for your department. Choose an active HOD.");
      }

      const year = Number(parsed.data.startDate.slice(0, 4));
      const balanceResult = await client.query<{ balance_days: string }>(
        "SELECT balance_days FROM leave_balances WHERE user_id = $1 AND leave_year = $2 AND leave_category = $3",
        [user.id, year, parsed.data.leaveCategory],
      );
      const balance = balanceResult.rows[0] ? Number(balanceResult.rows[0].balance_days) : null;
      const tracksBalance = ["ANNUAL", "STUDY", "OTHER"].includes(parsed.data.leaveCategory);
      const projected = balance !== null && tracksBalance ? balance - parsed.data.daysRequested : null;
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO leave_applications (
           reference, applicant_id, department_id, hod_user_id, employee_category, leave_category,
           start_date, end_date, resumption_date, days_requested, balance_before,
           projected_balance, reason, contact_address, contact_number, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING id`,
        [
          reference, user.id, user.departmentId, selectedHod?.id ?? null, category, parsed.data.leaveCategory,
          parsed.data.startDate, parsed.data.endDate, parsed.data.resumptionDate,
          parsed.data.daysRequested, tracksBalance ? balance : null, projected,
          parsed.data.reason, parsed.data.contactAddress, parsed.data.contactNumber, initialStatus,
        ],
      );
      const id = rows[0].id;
      await client.query(
        `INSERT INTO application_actions (application_id, actor_id, action, decision, metadata)
         VALUES ($1,$2,'SUBMITTED','SUBMITTED',$3)`,
        [id, user.id, { employeeDeclaration: true, hodUserId: selectedHod?.id ?? null }],
      );
      if (attachment) {
        await client.query(
          `INSERT INTO leave_attachments (application_id, uploaded_by, file_name, content_type, file_size, content)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [id, user.id, attachment.name, attachment.type, attachment.size, attachment.bytes],
        );
      }
      let recipientEmails: string[];
      if (category === "EXECUTIVE_MANAGEMENT") {
        const targets = await client.query<{ email: string }>("SELECT email FROM users WHERE role = 'HR' AND active = true");
        if (!targets.rowCount) {
          throw new HttpError(409, "No active HR account is configured to review executive applications. Contact HR administration.");
        }
        recipientEmails = targets.rows.map((row) => row.email);
      } else {
        if (!selectedHod) throw new HttpError(409, "Select an active HOD before submitting the application.");
        recipientEmails = [selectedHod.email];
      }
      await queueEmails(
        client,
        recipientEmails,
        `Leave application ${reference} requires review`,
        `${user.name} submitted ${parsed.data.leaveCategory} leave for ${parsed.data.startDate} through ${parsed.data.endDate}. Sign in to review application ${reference}.`,
      );
      return { id, reference, status: initialStatus };
    });

    const email = await deliverPendingEmails();
    return Response.json({ application: created, email }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
