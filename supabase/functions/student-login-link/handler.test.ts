import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createLoginLinkHandler,
  hashToken,
  LinkFailure,
  tokenPattern,
  type LoginLinkServices,
  type LinkState,
} from "./handler.ts";
const admin = "aa110000-0000-4000-8000-000000000001";
const student = "aa110000-0000-4000-8000-000000000002";
const token = "a".repeat(43);
function setup(overrides: Partial<LoginLinkServices> = {}) {
  let state: LinkState = "valid";
  let sessions = 0;
  let inspections = 0;
  let storedHash = "";
  const services: LoginLinkServices = {
    authenticate: async (header) => (header === "Bearer synthetic-admin" ? admin : null),
    issue: async (actor, target, hash) => {
      assert.equal(actor, admin);
      assert.equal(target, student);
      storedHash = hash;
      return { id: student, expires_at: "2026-10-19T00:00:00Z" };
    },
    inspect: async () => {
      inspections++;
      return { state, expires_at: "2026-10-19T00:00:00Z", student_id: student };
    },
    consume: async () => {
      if (state !== "valid") return { state };
      state = "used";
      return { state: "valid", student_id: student };
    },
    revoke: async (actor) => {
      assert.equal(actor, admin);
      state = "revoked";
      return true;
    },
    session: async (id) => {
      sessions++;
      assert.equal(id, student);
      return { access_token: "synthetic-access", refresh_token: "synthetic-refresh" };
    },
    ...overrides,
  };
  const handler = createLoginLinkHandler(services);
  const request = (body: unknown, authorization?: string) =>
    handler(
      new Request("https://example.invalid", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authorization ? { Authorization: authorization } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  return {
    handler,
    request,
    sessions: () => sessions,
    inspections: () => inspections,
    storedHash: () => storedHash,
    setState: (next: LinkState) => {
      state = next;
    },
  };
}
test("GET, HEAD and OPTIONS never inspect or consume a link", async () => {
  const h = setup();
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    const response = await h.handler(
      new Request("https://example.invalid?token=anything", { method }),
    );
    assert.equal(response.status, method === "OPTIONS" ? 204 : 405);
  }
  assert.equal(h.sessions(), 0);
  assert.equal(h.inspections(), 0);
});
test("creation verifies the caller and returns a random token while storing only its hash", async () => {
  const h = setup();
  assert.equal((await h.request({ action: "create", studentId: student })).status, 401);
  assert.equal(
    (await h.request({ action: "create", studentId: student }, "Bearer forged")).status,
    401,
  );
  const result = await h.request(
    { action: "create", studentId: student, actor: student },
    "Bearer synthetic-admin",
  );
  assert.equal(result.status, 201);
  const body = await result.json();
  assert.match(body.token, tokenPattern);
  assert.equal(h.storedHash(), await hashToken(body.token));
  assert.notEqual(h.storedHash(), body.token);
  assert.equal(result.headers.get("cache-control"), "no-store");
});
test("the verified non-admin caller cannot impersonate an admin via request fields", async () => {
  const h = setup({
    authenticate: async () => student,
    issue: async (actor) => {
      assert.equal(actor, student);
      throw new LinkFailure("admin_required", 403);
    },
  });
  assert.equal(
    (
      await h.request(
        { action: "create", studentId: student, actor: admin },
        "Bearer synthetic-student",
      )
    ).status,
    403,
  );
});
test("preview is non-consuming and exposes only the valid link's display name", async () => {
  const h = setup({
    inspect: async () => ({
      state: "valid",
      display_name: "  Link Student  ",
      student_id: student,
      expires_at: "2026-10-19T00:00:00Z",
    }),
  });
  const response = await h.request({ action: "inspect", token });
  assert.deepEqual(await response.json(), {
    state: "valid",
    expires_at: "2026-10-19T00:00:00Z",
    display_name: "Link Student",
  });
  assert.equal(h.sessions(), 0);
  assert.equal((await h.request({ action: "redeem", token })).status, 200);
  assert.equal(h.sessions(), 1);
});
test("terminal link previews strip names and account identifiers even if the service returns them", async () => {
  for (const state of ["expired", "used", "revoked", "unavailable", "invalid"] as const) {
    const h = setup({
      inspect: async () => ({ state, display_name: "Link Student", student_id: student }),
    });
    assert.deepEqual(await (await h.request({ action: "inspect", token })).json(), { state });
  }
});
test("two simultaneous redemption requests mint exactly one session", async () => {
  const h = setup();
  const responses = await Promise.all([
    h.request({ action: "redeem", token }),
    h.request({ action: "redeem", token }),
  ]);
  const bodies = await Promise.all(responses.map((response) => response.json()));
  assert.deepEqual(bodies.map((body) => body.state).sort(), ["used", "valid"]);
  assert.equal(h.sessions(), 1);
});
test("expired, used, revoked and unavailable links never mint sessions", async () => {
  for (const state of ["expired", "used", "revoked", "unavailable"] as const) {
    const h = setup();
    h.setState(state);
    assert.deepEqual(await (await h.request({ action: "redeem", token })).json(), { state });
    assert.equal(h.sessions(), 0);
  }
});
test("failed session creation stays consumed and hides internal error data", async () => {
  const h = setup({
    session: async () => {
      throw new Error("sensitive internal error");
    },
  });
  const first = await h.request({ action: "redeem", token });
  assert.equal(first.status, 503);
  assert.deepEqual(await first.json(), { error: "temporarily_unavailable" });
  assert.deepEqual(await (await h.request({ action: "redeem", token })).json(), { state: "used" });
});
test("malformed requests and oversized bodies never reach token inspection", async () => {
  const h = setup();
  for (const body of [null, [], { action: "other" }, { action: "create", studentId: "bad" }]) {
    assert.ok((await h.request(body, "Bearer synthetic-admin")).status >= 400);
  }
  assert.deepEqual(await (await h.request({ action: "inspect", token: "123456" })).json(), {
    state: "invalid",
  });
  assert.equal((await h.request({ action: "inspect", token: "a".repeat(5000) })).status, 400);
  assert.equal(h.inspections(), 0);
});
test("revocation requires authenticated admin and never returns a session", async () => {
  const h = setup();
  assert.equal((await h.request({ action: "revoke", id: student })).status, 401);
  assert.deepEqual(
    await (await h.request({ action: "revoke", id: student }, "Bearer synthetic-admin")).json(),
    { revoked: true },
  );
  assert.deepEqual(await (await h.request({ action: "redeem", token })).json(), {
    state: "revoked",
  });
  assert.equal(h.sessions(), 0);
});

const teacher = "aa110000-0000-4000-8000-000000000003";
test("teacher creation validates authentication and target before issuing", async () => {
  let calls = 0;
  const api = setup({
    issueTeacher: async (actor, target, hash) => {
      calls++;
      assert.equal(actor, admin);
      assert.equal(target, teacher);
      assert.match(hash, /^[a-f0-9]{64}$/);
      return { id: teacher, expires_at: "2026-10-19T00:00:00Z" };
    },
  });
  assert.equal((await api.request({ action: "createTeacher", teacherId: teacher })).status, 401);
  assert.equal(
    (await api.request({ action: "createTeacher", teacherId: "bad" }, "Bearer synthetic-admin"))
      .status,
    400,
  );
  assert.equal(calls, 0);
  const response = await api.request(
    { action: "createTeacher", teacherId: teacher },
    "Bearer synthetic-admin",
  );
  assert.equal(response.status, 201);
  assert.match((await response.json()).token, tokenPattern);
  assert.equal(calls, 1);
});
test("teacher creation surfaces the database authorization and inactive target errors", async () => {
  for (const [code, status] of [
    ["admin_required", 403],
    ["teacher_unavailable", 409],
  ] as const) {
    const api = setup({
      issueTeacher: async () => {
        throw new LinkFailure(code, status);
      },
    });
    const response = await api.request(
      { action: "createTeacher", teacherId: teacher },
      "Bearer synthetic-admin",
    );
    assert.equal(response.status, status);
    assert.equal((await response.json()).error, code);
  }
});
