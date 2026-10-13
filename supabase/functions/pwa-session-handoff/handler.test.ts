import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandoffHandler, type HandoffServices } from "./handler.ts";

function setup(overrides: Partial<HandoffServices> = {}) {
  const calls: string[] = [];
  const services: HandoffServices = {
    authenticate: async () => null,
    manage: async (action) => {
      calls.push(action);
      return { state: "claimed", user_id: "user", claim_id: "claim" };
    },
    mint: async () => ({
      access_token: "new-access",
      refresh_token: "new-refresh",
      session_id: "new-session",
    }),
    discard: async () => {
      calls.push("discard");
    },
    seal: async () => "encrypted",
    open: async () => ({ access_token: "saved-access", refresh_token: "saved-refresh" }),
    ...overrides,
  };
  const handler = createHandoffHandler(services);
  return {
    calls,
    call: (body: object) =>
      handler(
        new Request("https://backend.invalid", { method: "POST", body: JSON.stringify(body) }),
      ),
  };
}
const redeem = { action: "redeem", token: "t".repeat(43), retrySecret: "r".repeat(43) };

test("unauthenticated issuance, inspection, and revocation are denied", async () => {
  const h = setup();
  for (const action of ["prepare", "status", "revoke"])
    assert.equal((await h.call({ action })).status, 401);
  assert.deepEqual(h.calls, []);
});
test("pending, used, and invalid credentials never mint sessions", async () => {
  for (const state of ["pending", "used", "invalid", "unavailable"]) {
    const h = setup({
      manage: async () => ({ state }),
      mint: async () => {
        throw new Error("Must not mint");
      },
    });
    assert.equal((await (await h.call(redeem)).json()).state, state);
  }
});
test("failed minting releases only the current client's claim", async () => {
  const h = setup({
    mint: async () => {
      throw new Error("Auth outage");
    },
  });
  assert.equal((await h.call(redeem)).status, 503);
  assert.deepEqual(h.calls, ["claim", "release"]);
});
test("a cancelled claim revokes its minted session instead of returning it", async () => {
  const h = setup({
    manage: async (action) => {
      h.calls.push(action);
      return action === "claim"
        ? { state: "claimed", user_id: "user", claim_id: "claim" }
        : { state: "invalid" };
    },
  });
  assert.equal((await h.call(redeem)).status, 503);
  assert.deepEqual(h.calls, ["claim", "complete", "discard", "release"]);
});
