import { PortalRequestError } from "./request-error.ts";

/** Retry a read once after recovering authentication; never replay a mutation. */
export async function authenticatedRead<T>(read: () => Promise<T>, recover: () => Promise<void>) {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof PortalRequestError) || error.code !== "HTTP 401") throw error;
    await recover();
    return read();
  }
}
