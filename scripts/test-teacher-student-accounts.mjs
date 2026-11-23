// Exercise the deployed manage-user handler with isolated Auth and database adapters.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const teacher = "aa000000-0000-4000-8000-000000000001";
const admin = "aa000000-0000-4000-8000-000000000002";
const student = "aa000000-0000-4000-8000-000000000003";
let caller = teacher;
let status = "active";
let created = null;
let owner = null;
let updates = 0;
let deletes = 0;
let handler;
let auditAccount = false;
const profiles = {
  [teacher]: { id: teacher, role: "teacher", status: "active" },
  [admin]: { id: admin, role: "admin", status: "active" },
  [student]: { id: student, role: "student", status: "active" },
};
const from = (table) => {
  let id;
  const q = {
    select() {
      return this;
    },
    eq(key, value) {
      if (key === "id") id = value;
      return this;
    },
    update(value) {
      this.value = value;
      return this;
    },
    upsert() {
      return Promise.resolve({ error: null });
    },
    async single() {
      if (this.value && table === "profiles")
        return { data: { id, role: this.value.role }, error: null };
      const profile = profiles[id];
      return {
        data: profile ? { ...profile, status: id === teacher ? status : profile.status } : null,
        error: null,
      };
    },
  };
  return q;
};
globalThis.__accountCreateClient = (_url, key) =>
  key === "public"
    ? {
        auth: {
          async getUser() {
            return {
              data: { user: { id: caller, app_metadata: { lighthouse_audit: auditAccount } } },
              error: null,
            };
          },
        },
      }
    : {
        from,
        auth: {
          admin: {
            async createUser(input) {
              created = input;
              return { data: { user: { id: student, email: input.email } }, error: null };
            },
            async updateUserById() {
              updates++;
              return { error: null };
            },
            async deleteUser() {
              deletes++;
              return { error: null };
            },
          },
        },
        async rpc(name, args) {
          assert.equal(name, "record_teacher_created_student");
          owner = args;
          return { error: null };
        },
      };
globalThis.Deno = {
  env: {
    get(key) {
      return {
        SUPABASE_URL: "https://example.invalid",
        SUPABASE_ANON_KEY: "public",
        SUPABASE_SECRET_KEY: "secret",
      }[key];
    },
  },
  serve(callback) {
    handler = callback;
  },
};
const folder = mkdtempSync(join(tmpdir(), "aura-account-handler-"));
try {
  const source = readFileSync("supabase/functions/manage-user/index.ts", "utf8")
    .replace(
      /import \{ createClient \} from "npm:[^"]+";/,
      "const createClient = globalThis.__accountCreateClient;",
    )
    .replace(
      /from "(\.\/[^"]+)"/g,
      (_, rel) => `from "${pathToFileURL(resolve("supabase/functions/manage-user", rel)).href}"`,
    );
  const file = join(folder, "handler.mjs");
  writeFileSync(
    file,
    ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  await import(pathToFileURL(file).href);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
const call = async (body) => {
  const response = await handler(
    new Request("https://example.invalid/manage-user", {
      method: "POST",
      headers: { Authorization: "Bearer test" },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await response.json() };
};

test("active teacher creates only student accounts and receives link ownership", async () => {
  const result = await call({
    action: "create",
    role: "student",
    fullName: "New Student",
    email: "NEW@example.invalid",
    password: "teacher-chosen",
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.user.id, student);
  assert.equal(created.email, "new@example.invalid");
  assert.equal(created.password, "teacher-chosen");
  assert.equal(JSON.stringify(result.body).includes("teacher-chosen"), false);
  assert.deepEqual(owner, { p_teacher: teacher, p_student: student });
  assert.equal(
    (
      await call({
        action: "create",
        role: "teacher",
        fullName: "Teacher",
        email: "teacher@example.invalid",
      })
    ).status,
    403,
  );
});

test("teacher must supply a valid password before an account is created", async () => {
  for (const password of [undefined, "", "short", 123456789, { length: 10 }]) {
    created = null;
    const result = await call({
      action: "create",
      role: "student",
      fullName: "Student",
      email: "student@example.invalid",
      password,
    });
    assert.equal(result.status, 400);
    assert.equal(created, null);
  }
});

test("teacher cannot change or delete student accounts, including one they created", async () => {
  assert.equal(
    (
      await call({
        action: "update",
        userId: student,
        fullName: "Changed",
        email: "changed@example.invalid",
      })
    ).status,
    403,
  );
  assert.equal((await call({ action: "delete", userId: student })).status, 403);
  assert.equal(updates, 0);
  assert.equal(deletes, 0);
});

test("inactive teacher is denied and administrator retains account management", async () => {
  status = "paused";
  assert.equal(
    (
      await call({
        action: "create",
        role: "student",
        fullName: "Blocked",
        email: "blocked@example.invalid",
      })
    ).status,
    403,
  );
  status = "active";
  caller = admin;
  const result = await call({
    action: "create",
    role: "teacher",
    fullName: "New Teacher",
    email: "new-teacher@example.invalid",
    password: "admin-secret",
  });
  assert.equal(result.status, 201);
  assert.equal(created.password, "admin-secret");
});

test("audit student, teacher, and admin cannot create, update, or delete accounts", async () => {
  const before = { created, updates, deletes, owner };
  auditAccount = true;
  try {
    for (caller of [student, teacher, admin]) {
      for (const action of ["create", "update", "delete"]) {
        const result = await call({
          action,
          userId: student,
          role: "student",
          fullName: "Blocked",
          email: "blocked@example.invalid",
          password: "valid-password",
          lighthouse_audit: false,
        });
        assert.equal(result.status, 403);
        assert.equal(result.body.error, "Audit accounts are read-only");
      }
    }
    assert.deepEqual({ created, updates, deletes, owner }, before);
  } finally {
    auditAccount = false;
  }
});
