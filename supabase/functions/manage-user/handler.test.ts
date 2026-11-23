import assert from "node:assert/strict";
import { test } from "node:test";
import { createManageUserHandler, ManageUserError, type ExistingProfile } from "./handler.ts";

const adminId = "aa000000-0000-4000-8000-000000000001";
const teacherId = "aa000000-0000-4000-8000-000000000002";
const studentId = "aa000000-0000-4000-8000-000000000003";

function makeFixture(overrides: Partial<Parameters<typeof createManageUserHandler>[0]> = {}) {
  const profiles: Record<string, ExistingProfile> = {
    [adminId]: {
      id: adminId,
      role: "admin",
      status: "active",
      full_name: "Admin",
      email: "admin@example.invalid",
    },
    [teacherId]: {
      id: teacherId,
      role: "teacher",
      status: "active",
      full_name: "Teacher",
      email: "teacher@example.invalid",
    },
    [studentId]: {
      id: studentId,
      role: "student",
      status: "active",
      full_name: "Student",
      email: "student@example.invalid",
    },
  };
  const authUpdates: Array<{ id: string; input: Record<string, unknown> }> = [];
  const profileUpdates: Array<{ id: string; input: Record<string, unknown> }> = [];
  const deleted: string[] = [];

  const handler = createManageUserHandler({
    authenticate: async () => ({ id: adminId, readOnly: false }),
    loadProfile: async (id) => profiles[id] ?? null,
    createAuthUser: async (input) => ({ id: studentId, email: input.email }),
    deleteAuthUser: async (id) => {
      deleted.push(id);
    },
    updateAuthUser: async (id, input) => {
      authUpdates.push({ id, input: input as Record<string, unknown> });
    },
    updateProfile: async (id, input) => {
      profileUpdates.push({ id, input: input as Record<string, unknown> });
      const current = profiles[id];
      if (current) Object.assign(current, input);
      return { id, role: (input.role ?? current?.role ?? "student") as string };
    },
    recordTeacherCreatedStudent: async () => {},
    ensureBillingAccount: async () => {},
    userHasCourseRecords: async () => false,
    ...overrides,
  });

  const call = async (body: unknown) => {
    const res = await handler(
      new Request("https://example.invalid/manage-user", {
        method: "POST",
        headers: { Authorization: "Bearer test" },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };

  return { profiles, authUpdates, profileUpdates, deleted, call };
}

test("teachers cannot be deleted and must be archived instead", async () => {
  const { call, deleted, authUpdates, profiles } = makeFixture();
  const del = await call({ action: "delete", userId: teacherId });
  assert.equal(del.status, 400);
  assert.match(del.body.error, /archive/i);
  assert.deepEqual(deleted, []);

  const archived = await call({ action: "archive", userId: teacherId });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.archived, true);
  assert.equal(profiles[teacherId].status, "archived");
  assert.equal(authUpdates.at(-1)?.input.banDuration, "876000h");
});

test("students with cohort or payment history cannot be deleted", async () => {
  const { call, deleted } = makeFixture({ userHasCourseRecords: async () => true });
  const del = await call({ action: "delete", userId: studentId });
  assert.equal(del.status, 409);
  assert.deepEqual(deleted, []);
});

test("invalid statuses including invited are rejected before mutating Auth", async () => {
  const { call, authUpdates } = makeFixture();
  const invited = await call({
    action: "update",
    userId: teacherId,
    fullName: "Teacher",
    email: "teacher@example.invalid",
    status: "invited",
  });
  assert.equal(invited.status, 400);
  assert.equal(authUpdates.length, 0);

  const studentArchived = await call({
    action: "update",
    userId: studentId,
    fullName: "Student",
    email: "student@example.invalid",
    status: "archived",
  });
  assert.equal(studentArchived.status, 400);
  assert.equal(authUpdates.length, 0);
});

test("failed profile update rolls back Auth changes and failed billing setup rolls back creation", async () => {
  const { call, authUpdates } = makeFixture({
    updateProfile: async () => {
      throw new ManageUserError("duplicate email", 400);
    },
  });
  const res = await call({
    action: "update",
    userId: teacherId,
    fullName: "New Name",
    email: "taken@example.invalid",
    status: "paused",
  });
  assert.equal(res.status, 400);
  assert.equal(authUpdates.length, 2);
  assert.equal(authUpdates[0].input.banDuration, "876000h");
  assert.equal(authUpdates[1].input.email, "teacher@example.invalid");
  assert.equal(authUpdates[1].input.banDuration, "none");

  const billingFail = makeFixture({
    ensureBillingAccount: async () => {
      throw new ManageUserError("billing failed", 500);
    },
  });
  const created = await billingFail.call({
    action: "create",
    role: "student",
    fullName: "Student",
    email: "student2@example.invalid",
    password: "valid-password",
  });
  assert.equal(created.status, 500);
  assert.deepEqual(billingFail.deleted, [studentId]);
});
