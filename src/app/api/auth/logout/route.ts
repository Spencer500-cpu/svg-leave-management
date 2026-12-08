import { clearSessionCookie, deleteSession } from "@/lib/auth";
import { jsonError, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    await deleteSession(request);
    const response = Response.json({ ok: true });
    response.headers.append("Set-Cookie", clearSessionCookie());
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
