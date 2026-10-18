import assert from "node:assert/strict";
import test from "node:test";
import { provisionAccounts, roles } from "./provision.mjs";

function fixture(failure) {
  const created = [],
    deleted = [],
    updates = [];
  const client = {
    auth: {
      admin: {
        async createUser(input) {
          created.push(input);
          return { data: { user: { id: input.app_metadata.role } }, error: null };
        },
        async deleteUser(id) {
          deleted.push(id);
          return { error: null };
        },
      },
    },
    from() {
      let profile;
      return {
        update(value) {
          profile = value;
          updates.push(value);
          return this;
        },
        eq() {
          return this;
        },
        select() {
          return this;
        },
        async single() {
          return profile.role === failure ? { error: new Error("failure") } : { data: profile };
        },
      };
    },
  };
  return { client, created, deleted, updates };
}

const accounts = roles.map((role) => ({
  role,
  email: `lighthouse-${role}@example.invalid`,
  password: `unique-${role}-password`,
}));
test("dedicated audit accounts get confirmed Auth users and active database profiles", async () => {
  const f = fixture();
  await provisionAccounts(f.client, accounts);
  assert.deepEqual(
    f.created.map((user) => user.app_metadata.role),
    roles,
  );
  assert.ok(f.created.every((user) => user.email_confirm && user.app_metadata.lighthouse_audit));
  assert.ok(f.created.every((user) => !Object.hasOwn(user.user_metadata, "role")));
  assert.ok(f.updates.every((profile) => profile.status === "active"));
  assert.deepEqual(f.deleted, []);
});

test("partial provisioning rolls back only the accounts created by this invocation", async () => {
  const f = fixture("teacher");
  await assert.rejects(provisionAccounts(f.client, accounts), /activate the teacher/);
  assert.deepEqual(f.deleted, ["student", "teacher"]);
  assert.equal(f.created.length, 2);
});
