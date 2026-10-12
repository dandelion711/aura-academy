import assert from "node:assert/strict";
import { test } from "node:test";
import { generateStudentPassword, studentAccountReady } from "./student-credentials.ts";
import {
  canonicalStudentSignInUrl,
  studentLoginMessage,
  studentSignInUrl,
} from "./student-login-message.ts";

test("copied login details are exactly three lines, without instructions or extra URLs", () => {
  const token = "a".repeat(43);
  assert.equal(
    studentLoginMessage(
      { email: "student@example.invalid", password: "sample-password" },
      `http://localhost:8080/sign-in#token=${token}`,
    ),
    `Login: student@example.invalid\nPassword: sample-password\nhttps://aura-academy.uk/sign-in#token=${token}`,
  );
});

test("shared student links always use the production domain, including previously cached local links", () => {
  const token = "b".repeat(43);
  const expected = `https://aura-academy.uk/sign-in#token=${token}`;
  assert.equal(studentSignInUrl(token), expected);
  for (const origin of [
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://192.168.1.7:8080",
    "https://preview.example.invalid",
    "https://aura-academy.uk",
  ]) {
    assert.equal(canonicalStudentSignInUrl(`${origin}/sign-in#token=${token}`), expected);
  }
  assert.throws(() => canonicalStudentSignInUrl("http://localhost:8080/sign-in"));
});

test("generated student passwords have readable groups, all character classes, and fresh randomness", () => {
  const passwords = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const password = generateStudentPassword();
    assert.match(password, /^[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}$/);
    assert.match(password, /[a-z]/);
    assert.match(password, /[A-Z]/);
    assert.match(password, /[2-9]/);
    assert.ok(!passwords.has(password));
    passwords.add(password);
  }
});

test("account creation needs a name, usable email, and a password of at least eight characters", () => {
  const account = {
    name: "New Student",
    email: " student@example.invalid ",
    password: "my-password",
  };
  assert.ok(studentAccountReady(account));
  for (const values of [
    { name: " " },
    { email: "" },
    { email: "invalid" },
    { email: "a b@example.invalid" },
    { password: "short" },
  ]) {
    assert.equal(studentAccountReady({ ...account, ...values }), false);
  }
  assert.ok(studentAccountReady({ ...account, password: "12345678" }));
});
