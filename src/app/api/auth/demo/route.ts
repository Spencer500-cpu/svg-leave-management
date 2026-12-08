import { createSession, sessionCookie } from "@/lib/auth";
import { query } from "@/lib/db";
import { HttpError, jsonError, requireSameOrigin, requestJson } from "@/lib/http";
import { demoLoginInput } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    if (process.env.DEMO_MODE !== "true" || !process.env.DEMO_DATABASE_URL) {
      throw new HttpError(404, "Demo sign-in is not enabled.");
    }

    const parsed = demoLoginInput.safeParse(await requestJson(request));
    if (!parsed.success) throw new HttpError(400, "Choose a valid demo role.");
    const { rows } = await query<{ id: string }>(
      "SELECT id FROM users WHERE role = $1 AND is_demo_account = true AND active = true",
      [parsed.data.role],
    );
    if (!rows[0]) throw new HttpError(503, "Demo data is not initialized. Contact the site administrator.");

    const session = await createSession(rows[0].id, 60 * 60 * 1000);
    const response = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.headers.append("Set-Cookie", sessionCookie(session.token, session.expiresAt));
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
