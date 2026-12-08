import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { jsonError, HttpError, requireSameOrigin, requestJson } from "@/lib/http";
import { hashPassword, verifyPassword } from "@/lib/password";
import { passwordChangeInput } from "@/lib/validation";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await getCurrentUser(request);
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    const input = passwordChangeInput.safeParse(await requestJson(request));
    if (!input.success) throw new HttpError(400, "Your new password must be at least 12 characters.");
    const { rows } = await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!rows[0] || !(await verifyPassword(input.data.currentPassword, rows[0].password_hash))) {
      throw new HttpError(400, "Current password is incorrect.");
    }
    const nextHash = await hashPassword(input.data.newPassword);
    await query("UPDATE users SET password_hash = $2, must_change_password = false, updated_at = now() WHERE id = $1", [user.id, nextHash]);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
