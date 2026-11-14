import { test } from "node:test";
import assert from "node:assert/strict";
import type { Session } from "@supabase/supabase-js";
import type { PortalUser } from "./portal-data.ts";
import { createAuthSession, initialAuthState, ProfileLoadError } from "./auth-session.ts";
import { isRetryableProfileFailure, passwordVerificationMessage } from "./auth-errors.ts";

test("password verification distinguishes rejected credentials from service and rate-limit failures", () => {
  assert.equal(
    passwordVerificationMessage({ code: "invalid_credentials", status: 400 }),
    "Your current password is incorrect.",
  );
  for (const error of [{ code: "unexpected_failure", status: 500 }, { status: 0 }, { status: 400 }])
    assert.equal(
      passwordVerificationMessage(error),
      "Could not verify your current password. Try again.",
    );
  assert.equal(
    passwordVerificationMessage({ code: "over_request_rate_limit", status: 429 }),
    "Too many attempts. Try again later.",
  );
});

const student: PortalUser = {
  id: "student",
  role: "student",
  name: "Test Student",
  email: "test@example.invalid",
  initials: "TS",
};
const session = (id = student.id, token = id) => ({ user: { id }, access_token: token }) as Session;
const unavailable = () => new ProfileLoadError("Temporary profile failure", true);
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

test("an unavailable initial refresh stays recoverable and a reconnect restores the account", async () => {
  let unavailable = true;
  const h = setup({
    restore: async () => {
      if (unavailable) throw new Error("Temporary Auth failure");
      return session();
    },
  });
  h.auth.handleEvent("INITIAL_SESSION", null);
  assert.equal(h.state().loading, true, "the null event alone does not declare a logout");
  await h.auth.restore();
  assert.equal(h.state().user, null);
  assert.equal(h.state().canRetry, true);
  unavailable = false;
  await h.auth.retry();
  assert.equal(h.state().user, student);
  assert.equal(h.state().canRetry, false);
  assert.equal(h.passwordCalls(), 0);
});

test("genuinely missing credentials finish restoration signed out", async () => {
  const h = setup({ restore: async () => null });
  await h.auth.restore();
  assert.deepEqual(h.state(), { user: null, loading: false, error: null, canRetry: false });
});

test("late restoration and failure cannot undo logout, preview, or another login", async () => {
  for (const action of ["logout", "preview", "login"] as const) {
    const pending = deferred<Session | null>();
    const h = setup({ restore: () => pending.promise });
    const restoring = h.auth.restore();
    if (action === "logout") h.auth.handleEvent("SIGNED_OUT", null);
    if (action === "preview") h.auth.clear(student);
    if (action === "login") await h.auth.signIn("test@example.invalid", "password");
    pending.reject(new Error("Late failure"));
    await restoring;
    assert.equal(h.state().user, action === "logout" ? null : student);
    assert.equal(h.state().canRetry, false);
  }
});

test("remount starts new restoration even while a disposed read is pending", async () => {
  const old = deferred<Session | null>();
  let calls = 0;
  const h = setup({ restore: () => (++calls === 1 ? old.promise : Promise.resolve(session())) });
  const prior = h.auth.restore();
  h.auth.dispose();
  h.auth.activate(null);
  await h.auth.restore();
  old.resolve(null);
  await prior;
  assert.equal(h.state().user, student);
  assert.equal(calls, 2);
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function setup(overrides: Partial<Parameters<typeof createAuthSession>[0]> = {}) {
  let state = initialAuthState;
  let profileCalls = 0;
  let passwordCalls = 0;
  const auth = createAuthSession({
    loadProfile: async () => {
      profileCalls++;
      return student;
    },
    authenticate: async () => {
      passwordCalls++;
      auth.handleEvent("SIGNED_IN", session());
      return session();
    },
    delay: async () => {},
    ...overrides,
    publish: (next) => {
      state = next;
    },
  });
  auth.activate(null);
  return {
    auth,
    state: () => state,
    profileCalls: () => profileCalls,
    passwordCalls: () => passwordCalls,
  };
}

test("saved profile details survive an older pending read and never modify another account", async () => {
  const profile = deferred<PortalUser>();
  let calls = 0;
  const h = setup({ loadProfile: async () => (++calls === 1 ? student : profile.promise) });
  await h.auth.signIn("test@example.invalid", "password");
  h.auth.handleEvent("TOKEN_REFRESHED", session(student.id, "new-token"));
  await flush();
  h.auth.updateProfile(student.id, { name: "New Name", initials: "NN", birthDate: "2000-02-29" });
  profile.resolve(student);
  await flush();
  assert.equal(h.state().user?.name, "New Name");
  assert.equal(h.state().user?.birthDate, "2000-02-29");
  h.auth.clear({ ...student, id: "another-account" });
  h.auth.updateProfile(student.id, { name: "Late Save", initials: "LS", birthDate: null });
  assert.equal(h.state().user?.name, student.name);
});

test("a changed birth date is published when the session profile is reloaded", async () => {
  let birthDate: string | null = null;
  const h = setup({ loadProfile: async () => ({ ...student, birthDate }) });
  await h.auth.signIn("test@example.invalid", "password");
  birthDate = "2000-02-29";
  h.auth.handleEvent("TOKEN_REFRESHED", session(student.id, "new-token"));
  await flush();
  assert.equal(h.state().user?.birthDate, birthDate);
});

test("password login and its SIGNED_IN event load the profile only once", async () => {
  const h = setup();
  assert.equal(await h.auth.signIn("test@example.invalid", "password"), student);
  assert.equal(h.profileCalls(), 1);
  assert.equal(h.passwordCalls(), 1);
  assert.deepEqual(h.state(), { user: student, loading: false, error: null, canRetry: false });
  h.auth.handleEvent("INITIAL_SESSION", null);
  assert.equal(h.state().user, student, "late initial restoration cannot undo login");
});

test("initial restoration and simultaneous same-session notifications share one request", async () => {
  const profile = deferred<PortalUser>();
  let calls = 0;
  const h = setup({
    loadProfile: () => {
      calls++;
      return profile.promise;
    },
  });
  h.auth.handleEvent("INITIAL_SESSION", session());
  h.auth.handleEvent("SIGNED_IN", session());
  await flush();
  assert.equal(calls, 1);
  assert.equal(h.state().loading, true);
  profile.resolve(student);
  await flush();
  assert.equal(h.state().user, student);
  assert.equal(h.state().loading, false);
});

test("a temporary first profile failure retries without authenticating twice", async () => {
  let calls = 0;
  const h = setup({
    loadProfile: async () => {
      if (++calls === 1) throw unavailable();
      return student;
    },
  });
  await h.auth.signIn("test@example.invalid", "password");
  assert.equal(calls, 2);
  assert.equal(h.passwordCalls(), 1);
  assert.equal(h.state().user, student);
});

test("refocusing revalidates access without replacing an unchanged user object", async () => {
  let calls = 0;
  const h = setup({
    loadProfile: async () => {
      calls++;
      return { ...student };
    },
  });
  h.auth.handleEvent("INITIAL_SESSION", session());
  await flush();
  const original = h.state().user;
  h.auth.handleEvent("SIGNED_IN", session());
  await flush();
  assert.equal(calls, 2, "profile access is still checked on refocus");
  assert.equal(h.state().user, original, "unchanged profiles must not reload portal effects");
});

test("changed profile fields are published during session revalidation", async () => {
  let profile = { ...student };
  const h = setup({ loadProfile: async () => ({ ...profile }) });
  h.auth.handleEvent("INITIAL_SESSION", session());
  await flush();
  const original = h.state().user;
  profile = { ...student, name: "Updated Student", email: "updated@example.invalid" };
  h.auth.handleEvent("TOKEN_REFRESHED", session(student.id, "new-token"));
  await flush();
  assert.notEqual(h.state().user, original);
  assert.deepEqual(h.state().user, profile);
});

test("persistent temporary failure offers profile-only retry with the existing session", async () => {
  let failing = true;
  const h = setup({
    loadProfile: async () => {
      if (failing) throw unavailable();
      return student;
    },
  });
  await assert.rejects(
    h.auth.signIn("test@example.invalid", "password"),
    /Temporary profile failure/,
  );
  assert.equal(h.state().user, null);
  assert.equal(h.state().loading, false);
  assert.equal(h.state().canRetry, true);
  failing = false;
  await h.auth.retry();
  assert.equal(h.state().user, student);
  assert.equal(h.state().error, null);
  assert.equal(h.passwordCalls(), 1);
});

test("background refresh failures retain the current account", async () => {
  let failing = false;
  const h = setup({
    loadProfile: async () => {
      if (failing) throw unavailable();
      return student;
    },
  });
  await h.auth.signIn("test@example.invalid", "password");
  failing = true;
  h.auth.handleEvent("TOKEN_REFRESHED", session(student.id, "refreshed"));
  await flush();
  assert.equal(h.state().user, student);
  assert.equal(h.state().loading, false);
  assert.equal(h.state().canRetry, true);
});

test("inactive profiles block access without retrying", async () => {
  let inactive = false,
    calls = 0;
  const h = setup({
    loadProfile: async () => {
      calls++;
      if (inactive) throw new ProfileLoadError("Account inactive", false);
      return student;
    },
  });
  await h.auth.signIn("test@example.invalid", "password");
  inactive = true;
  h.auth.handleEvent("TOKEN_REFRESHED", session(student.id, "refreshed"));
  await flush();
  assert.equal(calls, 2);
  assert.deepEqual(h.state(), {
    user: null,
    loading: false,
    error: "Account inactive",
    canRetry: false,
  });
});

test("a different account never inherits the previous user's access on profile failure", async () => {
  const h = setup({
    loadProfile: async (next) => {
      if (next.user.id !== student.id) throw unavailable();
      return student;
    },
  });
  await h.auth.signIn("test@example.invalid", "password");
  h.auth.handleEvent("SIGNED_IN", session("another-user"));
  assert.equal(h.state().user, null);
  await flush();
  assert.equal(h.state().user, null);
});

test("a profile response arriving after logout cannot restore the user", async () => {
  const profile = deferred<PortalUser>();
  const h = setup({ loadProfile: () => profile.promise });
  h.auth.handleEvent("INITIAL_SESSION", session());
  await flush();
  h.auth.handleEvent("SIGNED_OUT", null);
  profile.resolve(student);
  await flush();
  assert.deepEqual(h.state(), { user: null, loading: false, error: null, canRetry: false });
});

test("an old request's failure cannot erase a newer successful login", async () => {
  const oldProfile = deferred<PortalUser>();
  const h = setup({
    loadProfile: (next) =>
      next.access_token === "old" ? oldProfile.promise : Promise.resolve(student),
  });
  h.auth.handleEvent("INITIAL_SESSION", session(student.id, "old"));
  await flush();
  await h.auth.signIn("test@example.invalid", "password");
  oldProfile.reject(new ProfileLoadError("Old request failed", false));
  await flush();
  assert.equal(h.state().user, student);
  assert.equal(h.state().error, null);
});

test("preview invalidates pending live profiles and ignores live auth events", async () => {
  const profile = deferred<PortalUser>();
  const h = setup({ loadProfile: () => profile.promise });
  h.auth.handleEvent("INITIAL_SESSION", session());
  await flush();
  const preview = { ...student, id: "preview" };
  h.auth.clear(preview);
  h.auth.handleEvent("SIGNED_OUT", null);
  profile.resolve(student);
  await flush();
  assert.equal(h.state().user, preview);
});

test("starting in preview still allows live login and subsequent logout events", async () => {
  const h = setup();
  h.auth.clear({ ...student, id: "preview" });
  await h.auth.signIn("test@example.invalid", "password");
  assert.equal(h.state().user, student);
  h.auth.handleEvent("SIGNED_OUT", null);
  assert.equal(h.state().user, null);
});

test("unmount cancels queued profile work and retries", async () => {
  const pause = deferred<void>();
  let calls = 0;
  const h = setup({
    loadProfile: async () => {
      calls++;
      throw unavailable();
    },
    delay: (ms) => (ms ? pause.promise : Promise.resolve()),
  });
  h.auth.handleEvent("INITIAL_SESSION", session());
  await flush();
  h.auth.dispose();
  pause.resolve();
  await flush();
  assert.equal(calls, 1);
});

test("logout during password authentication ignores its eventual success", async () => {
  const result = deferred<Session>();
  const h = setup({ authenticate: () => result.promise });
  const login = h.auth.signIn("test@example.invalid", "password");
  const rejected = assert.rejects(login, /cancelled/);
  h.auth.handleEvent("SIGNED_OUT", null);
  result.resolve(session());
  await rejected;
  assert.equal(h.profileCalls(), 0);
  assert.equal(h.state().user, null);
});

test("invalid credentials leave a usable login form", async () => {
  const h = setup({
    authenticate: async () => {
      throw new Error("Invalid credentials");
    },
  });
  await assert.rejects(h.auth.signIn("test@example.invalid", "wrong"), /Invalid credentials/);
  assert.equal(h.state().loading, false);
  assert.equal(h.state().canRetry, false);
  assert.equal(h.profileCalls(), 0);
});

test("profile recovery retries only temporary JWT validation failures", async () => {
  const clockSkew = { code: "PGRST303", message: "JWT issued at future" };
  for (const status of [0, 408, 429, 500, 503])
    assert.equal(isRetryableProfileFailure(status, null), true);
  assert.equal(isRetryableProfileFailure(401, clockSkew), true);
  for (const [status, error] of [
    [401, { code: "PGRST303", message: "JWT expired" }],
    [401, { code: "PGRST301", message: "JWT issued at future" }],
    [401, null],
    [403, clockSkew],
    [406, null],
  ] as const)
    assert.equal(isRetryableProfileFailure(status, error), false);

  let calls = 0;
  const tokens: string[] = [];
  const h = setup({
    loadProfile: async (next) => {
      tokens.push(next.access_token);
      if (++calls === 1)
        throw new ProfileLoadError(
          "Your account profile could not be loaded.",
          isRetryableProfileFailure(401, clockSkew),
        );
      return student;
    },
  });
  assert.equal(await h.auth.signIn("test@example.invalid", "password"), student);
  assert.equal(calls, 2);
  assert.equal(h.passwordCalls(), 1);
  assert.equal(
    tokens[0],
    tokens[1],
    "retry the existing token rather than minting another future token",
  );
  assert.equal(h.state().canRetry, false);
});
