export type DashboardFailureKind = "authentication" | "authorization" | "validation" | "server" | "network" | "invalid";

export class DashboardRequestError extends Error {
  constructor(message: string, public readonly kind: DashboardFailureKind, public readonly status?: number) {
    super(message);
    this.name = "DashboardRequestError";
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function responseMessage(payload: unknown, status: number) {
  const body = isRecord(payload) ? payload : {};
  const apiMessage = typeof body.error === "string" ? body.error : undefined;
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return apiMessage ?? "You do not have permission to do that.";
  if (status === 400 && Array.isArray(body.issues)) {
    const issues = body.issues.flatMap((issue) => isRecord(issue) && typeof issue.message === "string" ? [issue.message] : []);
    if (issues.length) return issues.join(" ");
  }
  if (status >= 500) return apiMessage ?? "The service is temporarily unavailable. Try again.";
  return apiMessage ?? "The request could not be completed. Check the details and try again.";
}

export async function requestDashboardJson<T>(
  url: string,
  init: RequestInit,
  validate: (value: unknown) => value is T,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new DashboardRequestError("Connection failed. Check your network and try again.", "network");
  }

  let payload: unknown = undefined;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      throw new DashboardRequestError("The server returned an unreadable response. Try again.", "invalid", response.status);
    }
  }

  if (!response.ok) {
    const kind: DashboardFailureKind = response.status === 401 ? "authentication"
      : response.status === 403 ? "authorization"
        : response.status === 400 ? "validation"
          : response.status >= 500 ? "server" : "invalid";
    throw new DashboardRequestError(responseMessage(payload, response.status), kind, response.status);
  }
  if (!validate(payload)) {
    throw new DashboardRequestError("The server returned data in an unexpected format. Try again.", "invalid", response.status);
  }
  return payload;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Try again.") {
  if (error instanceof DashboardRequestError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
