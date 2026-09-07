import assert from "node:assert/strict";
import test from "node:test";
import { isMissingSchema, notificationErrorMessage } from "./notification-schema.ts";

test("pending report tables are recognized from SQL and REST schema errors", () => {
  for (const code of ["42P01", "PGRST205"]) {
    assert.equal(
      isMissingSchema(
        { code, message: "public.monthly_report_versions does not exist" },
        "monthly_report_versions",
      ),
      true,
    );
  }
});

test("compatibility handling preserves permission, network, and unrelated schema errors", () => {
  for (const error of [
    { code: "42501", message: "permission denied for monthly_report_versions" },
    { message: "Failed to fetch monthly_report_versions" },
    { code: "42P01", message: "relation classes does not exist" },
  ])
    assert.equal(isMissingSchema(error, "monthly_report_versions"), false);
  assert.equal(
    notificationErrorMessage({ code: "42501", message: "permission denied" }),
    "permission denied",
  );
});

test("unavailable notification endpoints explain pending setup", () => {
  assert.match(
    notificationErrorMessage({
      code: "PGRST202",
      message: "Could not find public.save_subject_evaluation in the schema cache",
    }),
    /not enabled yet/,
  );
});
