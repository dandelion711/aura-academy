import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { runInNewContext } from "node:vm";

const { outputFiles } = await build({
  entryPoints: ["supabase/functions/student-login-link/index.ts"],
  bundle: true,
  format: "iife",
  write: false,
  plugins: [
    {
      name: "isolated-auth",
      setup(b) {
        b.onResolve({ filter: /^npm:/ }, (args) => ({ path: args.path, namespace: "fake" }));
        b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
          contents: "export const createClient=globalThis.createClient;",
          loader: "js",
        }));
      },
    },
  ],
});

function fixture(appMetadata, userMetadata = {}) {
  let handler;
  const calls = [];
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "actor", app_metadata: appMetadata, user_metadata: userMetadata } },
        error: null,
      }),
    },
    async rpc(name) {
      calls.push(name);
      return {
        data: name.startsWith("inspect")
          ? { state: "valid", display_name: "Student" }
          : { id: "link" },
        error: null,
      };
    },
  };
  runInNewContext(outputFiles[0].text, {
    Request,
    Response,
    crypto,
    TextEncoder,
    Uint8Array,
    btoa,
    createClient: () => client,
    Deno: {
      serve: (callback) => {
        handler = callback;
      },
      env: { get: () => "configured" },
    },
  });
  return {
    calls,
    request: (body) =>
      handler(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { Authorization: "Bearer valid" },
          body: JSON.stringify(body),
        }),
      ),
  };
}
const id = "aa110000-0000-4000-8000-000000000002";
test("audit student, teacher, and admin cannot issue or revoke login links", async () => {
  for (const role of ["student", "teacher", "admin"]) {
    const f = fixture({ role, lighthouse_audit: true }, { lighthouse_audit: false });
    for (const action of ["create", "createTeacher", "revoke"]) {
      const response = await f.request({
        action,
        studentId: id,
        teacherId: id,
        id,
        lighthouse_audit: false,
      });
      assert.equal(response.status, 403);
      assert.equal((await response.json()).error, "audit_read_only");
    }
    assert.deepEqual(f.calls, []);
    assert.equal((await f.request({ action: "inspect", token: "a".repeat(43) })).status, 200);
    assert.deepEqual(f.calls, ["inspect_student_login_link"]);
  }
});
test("ordinary accounts keep link issuance; user-editable metadata does not control access", async () => {
  const f = fixture({ role: "admin" }, { lighthouse_audit: true });
  assert.equal((await f.request({ action: "create", studentId: id })).status, 201);
  assert.deepEqual(f.calls, ["issue_student_login_link"]);
});
