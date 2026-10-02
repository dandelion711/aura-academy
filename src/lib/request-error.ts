export class PortalRequestError extends Error {
  readonly resource: string;
  readonly code?: string;
  readonly details?: string;
  readonly hint?: string;

  constructor(error: unknown, resource: string) {
    const info = error && typeof error === "object" ? error : {};
    const field = (name: string) =>
      name in info && typeof info[name as keyof typeof info] === "string"
        ? (info[name as keyof typeof info] as string)
        : undefined;
    const message = field("message") ?? (typeof error === "string" ? error : "Request failed");
    const code = field("code");
    super(`${resource}: ${message}${code ? ` (${code})` : ""}`, { cause: error });
    this.name = "PortalRequestError";
    this.resource = resource;
    this.code = code;
    this.details = field("details");
    this.hint = field("hint");
  }
}

export function portalRequestError(error: unknown, resource: string) {
  return error instanceof PortalRequestError ? error : new PortalRequestError(error, resource);
}
