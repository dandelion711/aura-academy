import { test } from "node:test";
import assert from "node:assert/strict";
import { authenticatedRead } from "./authenticated-read.ts";
import { portalRequestError } from "./request-error.ts";

const unauthorized = () => portalRequestError({ message: "Sign in", code: "HTTP 401" }, "Courses");

test("an unauthorized read recovers authentication and retries once", async () => {
  let reads = 0;
  let recoveries = 0;
  const result = await authenticatedRead(
    async () => {
      if (++reads === 1) throw unauthorized();
      return "snapshot";
    },
    async () => {
      recoveries++;
    },
  );
  assert.equal(result, "snapshot");
  assert.equal(reads, 2);
  assert.equal(recoveries, 1);
});

test("a revoked session failure is preserved without repeatedly retrying", async () => {
  let reads = 0;
  await assert.rejects(
    authenticatedRead(
      async () => {
        reads++;
        throw unauthorized();
      },
      async () => {
        throw new Error("Session not found");
      },
    ),
    /Session not found/,
  );
  assert.equal(reads, 1);
});

test("a second unauthorized response ends recovery rather than looping", async () => {
  let reads = 0;
  let recoveries = 0;
  await assert.rejects(
    authenticatedRead(
      async () => {
        reads++;
        throw unauthorized();
      },
      async () => {
        recoveries++;
      },
    ),
    /Sign in/,
  );
  assert.equal(reads, 2);
  assert.equal(recoveries, 1);
});

test("permission and network errors are not mistaken for expired authentication", async () => {
  let recoveries = 0;
  for (const code of ["HTTP 403", "HTTP 500", ""]) {
    const failure = portalRequestError({ message: "Unavailable", code }, "Courses");
    await assert.rejects(
      authenticatedRead(
        async () => {
          throw failure;
        },
        async () => {
          recoveries++;
        },
      ),
      (error) => error === failure,
    );
  }
  assert.equal(recoveries, 0);
});
