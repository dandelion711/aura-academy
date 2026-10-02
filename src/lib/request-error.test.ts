import { test } from "node:test";
import assert from "node:assert/strict";
import { portalRequestError, PortalRequestError } from "./request-error.ts";

test("plain Supabase errors retain the resource, diagnostic code, and details", () => {
  const raw = {
    message: "JWT expired",
    code: "PGRST303",
    details: "Expired",
    hint: "Refresh session",
  };
  const error = portalRequestError(raw, "Homework");
  assert.ok(error instanceof Error);
  assert.equal(error.message, "Homework: JWT expired (PGRST303)");
  assert.equal(error.code, raw.code);
  assert.equal(error.details, raw.details);
  assert.equal(error.hint, raw.hint);
  assert.equal(error.cause, raw);
  assert.equal(portalRequestError(error, "Student portal"), error);
});

test("network Error instances and malformed failures still have useful messages", () => {
  const error = portalRequestError(new TypeError("Failed to fetch"), "Certificates");
  assert.ok(error instanceof PortalRequestError);
  assert.equal(error.message, "Certificates: Failed to fetch");
  assert.equal(portalRequestError(null, "Courses").message, "Courses: Request failed");
});
