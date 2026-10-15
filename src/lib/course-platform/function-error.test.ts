import test from "node:test";
import assert from "node:assert/strict";
import { courseFunctionError } from "./function-error.ts";

test("transport failures cannot be mistaken for rejected receipt data", async () => {
  const error = await courseFunctionError({
    name: "FunctionsFetchError",
    message: "Failed to send a request to the Edge Function",
    context: new TypeError("Failed to fetch"),
  });
  assert.equal(error.code, "NETWORK");
  assert.match(error.message, /could not be confirmed/);
  assert.equal(error.details, "Failed to send a request to the Edge Function");
});

test("server validation and authentication errors preserve the actual response", async () => {
  for (const status of [400, 401, 409]) {
    const response = new Response(JSON.stringify({ error: "Review the updated impact" }), {
      status,
    });
    const error = await courseFunctionError({
      name: "FunctionsHttpError",
      message: "Edge Function returned a non-2xx status code",
      context: response,
    });
    assert.equal(error.code, `HTTP ${status}`);
    assert.match(error.message, /Review the updated impact/);
    assert.equal(response.bodyUsed, false);
  }
});
