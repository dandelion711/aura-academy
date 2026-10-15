import { portalRequestError } from "../request-error.ts";

export async function courseFunctionError(error: {
  name: string;
  message: string;
  context?: unknown;
}) {
  if (error.context instanceof Response) {
    let message = error.message;
    try {
      const detail = await error.context.clone().json();
      if (typeof detail?.error === "string") message = detail.error;
    } catch {
      /* Keep the HTTP error if the response is not JSON. */
    }
    return portalRequestError({ message, code: `HTTP ${error.context.status}` }, "Courses");
  }
  return portalRequestError(
    {
      message:
        error.name === "FunctionsFetchError"
          ? "The request could not be confirmed. Check your connection and try again."
          : error.message,
      ...(error.name === "FunctionsFetchError" ? { code: "NETWORK", details: error.message } : {}),
    },
    "Courses",
  );
}
