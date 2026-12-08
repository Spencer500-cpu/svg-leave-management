import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { query } from "@/lib/db";

export const SESSION_COOKIE = "sv_leave_session";
export const SESSION_DAYS = 14;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export type UserRole = "EMPLOYEE" | "HOD" | "HR" | "EXECUTIVE_CHAIRPERSON";
export type CurrentUser = {
  id: string;
  employeeNo: string;
  name: string;
  email: string;
  role: UserRole;
  employeeCategory: "NON_EXECUTIVE" | "EXECUTIVE_MANAGEMENT";
  departmentId: string | null;
  departmentName: string | null;
  jobTitle: string;
  mustChangePassword: boolean;
};

export function getCookie(request: Request, name: string): string | null {
  const cookies = request.headers.get("cookie")?.split(";") ?? [];
  const item = cookies.find((part) => part.trim().startsWith(`${name}=`));
  return item ? decodeURIComponent(item.trim().slice(name.length + 1)) : null;
}

export async function createSession(userId: string, lifetimeMs = SESSION_DAYS * 24 * 60 * 60 * 1000) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + lifetimeMs);
  await query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [userId, sha256(token), expiresAt]);
  return { token, expiresAt };
}

export async function deleteSession(request: Request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
}

export async function getCurrentUser(request: Request): Promise<CurrentUser | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || token.length > 200) return null;
  const { rows } = await query<CurrentUser>(
    `SELECT u.id, u.employee_no AS "employeeNo", u.name, u.email, u.role,
            u.employee_category AS "employeeCategory", u.department_id AS "departmentId",
            d.name AS "departmentName", u.job_title AS "jobTitle",
            u.must_change_password AS "mustChangePassword"
       FROM sessions s
       JOIN users u ON u.id = s.user_id AND u.active = true
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export function sessionCookie(token: string, expiresAt: Date): string {
  const options = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (process.env.NODE_ENV === "production") options.push("Secure");
  return options.join("; ");
}

export function clearSessionCookie(): string {
  const options = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (process.env.NODE_ENV === "production") options.push("Secure");
  return options.join("; ");
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
