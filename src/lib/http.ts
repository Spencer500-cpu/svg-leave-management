import { getCurrentUser, sameOrigin, type CurrentUser } from "@/lib/auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(request: Request, roles?: CurrentUser["role"][]) {
  const user = await getCurrentUser(request);
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  if (user.mustChangePassword) throw new HttpError(403, "Change your temporary password before continuing.");
  if (roles && !roles.includes(user.role)) throw new HttpError(403, "You do not have permission to perform this action.");
  return user;
}

export function requireSameOrigin(request: Request) {
  if (!sameOrigin(request)) throw new HttpError(403, "Cross-origin request rejected.");
}

export function jsonError(error: unknown) {
  if (error instanceof HttpError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error("API request failed:", error);
  return Response.json({ error: "The service could not complete the request. Please try again later." }, { status: 503 });
}

export async function requestJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}
