import { createHash } from "node:crypto";
import { z } from "zod";
import { createSession, sessionCookie, type UserRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { jsonError, HttpError, requireSameOrigin, requestJson } from "@/lib/http";
import { verifyPassword } from "@/lib/password";
import { loginInput } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    if (process.env.DEMO_MODE === "true") {
      throw new HttpError(403, "Password sign-in is disabled in demo mode. Choose a demo role instead.");
    }
    const parsed = loginInput.safeParse(await requestJson(request));
    if (!parsed.success) throw new HttpError(400, "Enter a valid email address and password.");
    const email = parsed.data.email.toLowerCase().trim();
    const emailHash = createHash("sha256").update(email).digest("hex");
    const attempts = await query<{ attempts: number; window_started_at: Date }>(
      "SELECT attempts, window_started_at FROM login_attempts WHERE email_hash = $1",
      [emailHash],
    );
    if (attempts.rows[0] && attempts.rows[0].attempts >= 10 &&
        Date.now() - new Date(attempts.rows[0].window_started_at).getTime() < 15 * 60_000) {
      throw new HttpError(429, "Too many sign-in attempts. Try again in 15 minutes.");
    }

    const result = await query<{
      id: string; password_hash: string; active: boolean; must_change_password: boolean; role: UserRole;
    }>("SELECT id, password_hash, active, must_change_password, role FROM users WHERE lower(email) = $1", [email]);
    const account = result.rows[0];
    const valid = account ? await verifyPassword(parsed.data.password, account.password_hash) : false;
    if (!account || !account.active || !valid) {
      await query(
        `INSERT INTO login_attempts (email_hash, attempts, window_started_at) VALUES ($1, 1, now())
         ON CONFLICT (email_hash) DO UPDATE SET
           attempts = CASE WHEN login_attempts.window_started_at < now() - interval '15 minutes'
                           THEN 1 ELSE login_attempts.attempts + 1 END,
           window_started_at = CASE WHEN login_attempts.window_started_at < now() - interval '15 minutes'
                                    THEN now() ELSE login_attempts.window_started_at END`,
        [emailHash],
      );
      throw new HttpError(401, "Email or password is incorrect.");
    }

    await query("DELETE FROM login_attempts WHERE email_hash = $1", [emailHash]);
    if (account.role !== parsed.data.role) {
      throw new HttpError(403, "This account does not match the selected sign-in role.");
    }
    const session = await createSession(account.id);
    const response = Response.json({ mustChangePassword: account.must_change_password });
    response.headers.append("Set-Cookie", sessionCookie(session.token, session.expiresAt));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: "Invalid request." }, { status: 400 });
    return jsonError(error);
  }
}
