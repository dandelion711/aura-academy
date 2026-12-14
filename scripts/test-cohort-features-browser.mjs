// Focused certificate feature tests. Every backend request is intercepted.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("Local Supabase URL is required for intercepted fixtures");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-cohort-features";
mkdirSync(output, { recursive: true });
const teacher = "ad100000-0000-4000-8000-000000000001";
const student = "ad100000-0000-4000-8000-000000000002";
const course = "ad200000-0000-4000-8000-000000000001";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const role of ["teacher", "admin", "student"])
    for (const mode of ["performance", "exams", "ungraded"]) {
      const features = {
        classwork: mode === "performance",
        homework: false,
        attendance: false,
        exams: mode === "exams",
      };
      const assessment = {
        class_id: course,
        student_id: student,
        midterm_score: features.exams ? 80 : null,
        final_score: features.exams ? 90 : null,
        performance_score: features.classwork ? 95 : null,
        midterm_url: "",
        final_url: "",
        performance_url: "",
        feedback: "",
        midterm_evaluation_required: false,
        final_evaluation_required: false,
        midterm_evaluation_waiver_confirmed: true,
      };
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.routeWebSocket("**", (socket) => socket.close());
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const profile = {
        id: role === "student" ? student : teacher,
        role,
        status: "active",
        full_name: "Feature Person",
        email: "feature@example.invalid",
      };
      await context.addInitScript(
        ({ profile, backend }) => {
          localStorage.setItem(`aura-install-invitation:${profile.id}`, "never");
          const exp = Math.floor(Date.now() / 1000) + 3600;
          const token = `e30.${btoa(JSON.stringify({ sub: profile.id, role: "authenticated", exp }))}.test`;
          localStorage.setItem(
            `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`,
            JSON.stringify({
              access_token: token,
              refresh_token: "synthetic",
              expires_at: exp,
              expires_in: 3600,
              token_type: "bearer",
              user: {
                id: profile.id,
                email: profile.email,
                aud: "authenticated",
                role: "authenticated",
                app_metadata: {},
                user_metadata: {},
                created_at: new Date().toISOString(),
              },
            }),
          );
        },
        { profile, backend },
      );
      let saved;
      await page.route(`${backend}/**`, async (route) => {
        const request = route.request();
        const table = new URL(request.url()).pathname.split("/").pop();
        const send = (data) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" },
            body: JSON.stringify(data),
          });
        if (request.method() === "OPTIONS") return send({});
        if (table === "profiles") return send(profile);
        if (table === "user")
          return send({
            id: profile.id,
            email: profile.email,
            aud: "authenticated",
            app_metadata: {},
            user_metadata: {},
          });
        if (table === "certificate_directory")
          return send({
            courses: [
              {
                id: course,
                name: "Feature cohort",
                language: "English",
                language_code: "ENG",
                level: "B1",
                status: "active",
                starts_on: "2025-01-01",
                ends_on: "2025-02-01",
                learning_features: features,
              },
            ],
            people: [{ id: student, full_name: "Feature Student" }],
            enrollments: [{ class_id: course, student_id: student }],
          });
        if (table === "student_course_assessments" || table === "staff_course_assessments")
          return send(mode === "ungraded" ? [] : [assessment]);
        if (table === "course_assessments" && request.method() === "POST") {
          saved = request.postDataJSON();
          return send([saved]);
        }
        if (table === "verify_certificate")
          return send({
            id: "ad300000-0000-4000-8000-000000000001",
            title: "Certificate of Completion",
            credential_code: "FT-ENG-12345",
            verification_token: "ad400000-0000-4000-8000-000000000001",
            language_code: "ENG",
            document_language: "English",
            issued_at: "2025-02-01T12:00:00Z",
            revoked_at: null,
            revocation_reason: null,
            issuer: {
              name: "Feature Teacher",
              email: "teacher@example.invalid",
              phone: "",
              position: "Teacher",
            },
            details: {
              student_name: "Feature Student",
              awarding_organization: "Aura Academy",
              qualification: "B1",
              starts_on: "2025-01-01",
              ends_on: "2025-02-01",
              hours: 10,
              issue_date: "2025-02-01",
              course_name: "Feature cohort",
              statement: "Has completed the course.",
              final_score: mode === "ungraded" ? null : mode === "performance" ? 95 : 87,
              midterm_score: assessment.midterm_score,
              exam_score: assessment.final_score,
              performance_score: assessment.performance_score,
              midterm_weight: features.exams ? 33.33 : 0,
              final_weight: features.exams ? 66.67 : 0,
              performance_weight: features.classwork ? 100 : 0,
            },
          });
        if (table === "course_grading") return send([]);
        return send([]);
      });
      await page.goto(`${origin}/certificates?tab=progress`);
      await page.getByRole("heading", { name: "Feature cohort", exact: true }).waitFor();
      if (mode === "ungraded") {
        await page
          .getByText(
            "Scores and exams are disabled for this cohort. Certificates can be issued without grades.",
            { exact: true },
          )
          .waitFor();
        assert.equal(await page.getByText("Final course score", { exact: true }).count(), 0);
      } else {
        const componentNames =
          mode === "performance" ? ["Performance"] : ["Midterm exam", "Final exam"];
        for (const name of componentNames) await page.getByText(new RegExp(`^${name}`)).waitFor();
        const absent = mode === "performance" ? ["Midterm exam", "Final exam"] : ["Performance"];
        for (const name of absent)
          assert.equal(await page.getByText(new RegExp(`^${name}`)).count(), 0);
        await page
          .getByText(`${componentNames.length} of ${componentNames.length} components graded`, {
            exact: true,
          })
          .waitFor();
        await page
          .getByText(mode === "performance" ? /^95\s*\/ 100$/ : /^87\s*\/ 100$/)
          .first()
          .waitFor();
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${role}/${mode}: mobile overflow`,
      );
      if (role !== "student") {
        await page.getByRole("button", { name: "Record assessments", exact: true }).click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        assert.equal(
          await dialog.getByRole("spinbutton").count(),
          mode === "ungraded" ? 0 : mode === "performance" ? 1 : 2,
        );
        if (mode === "performance") {
          await dialog.getByRole("group", { name: "Performance · 100%", exact: true }).waitFor();
          await dialog.getByLabel("Score", { exact: true }).fill("94");
          await dialog.getByRole("button", { name: "Save assessment", exact: true }).click();
          await dialog.waitFor({ state: "hidden" });
          assert.equal(saved.midterm_score, null);
          assert.equal(saved.final_score, null);
          assert.equal(saved.performance_score, 94);
          assert.equal(saved.midterm_evaluation_required, false);
        } else await dialog.getByRole("button", { name: "Close", exact: true }).click();
        if (role === "admin")
          await page.getByRole("button", { name: "All certificates", exact: true }).click();
        await page.getByRole("button", { name: "Issue certificate", exact: true }).click();
        if (mode === "ungraded")
          await page
            .getByRole("dialog")
            .getByText(
              "Scores and exams are disabled for this cohort. Certificates can be issued without grades.",
              { exact: true },
            )
            .waitFor();
        else
          await page
            .getByRole("dialog")
            .getByText(/Final score: (95|87) \/ 100/)
            .waitFor();
        assert.equal(
          await page
            .getByRole("dialog")
            .getByText(/Complete all enabled scores/)
            .count(),
          0,
        );
      }
      await page.screenshot({ path: `${output}/${role}-${mode}.png`, fullPage: true });
      await page.goto(`${origin}/verify/ad400000-0000-4000-8000-000000000001`);
      await page.getByRole("heading", { name: "Certificate of Completion", exact: true }).waitFor();
      await page
        .getByRole("link", { name: "Download PDF", exact: true })
        .waitFor({ timeout: 60000 });
      assert.equal(
        await page.getByText("Final score", { exact: true }).count(),
        mode === "ungraded" ? 0 : 1,
      );
      assert.equal(
        await page.getByRole("checkbox", { name: "Midterm exam", exact: true }).count(),
        features.exams ? 1 : 0,
      );
      assert.equal(
        await page.getByRole("checkbox", { name: "Performance", exact: true }).count(),
        features.classwork ? 1 : 0,
      );
      if (mode === "ungraded")
        assert.equal(
          await page
            .getByRole("heading", { name: "Request original examination papers", exact: true })
            .count(),
          0,
        );
      await page.screenshot({ path: `${output}/${role}-${mode}-certificate.png`, fullPage: true });
      assert.deepEqual(errors, [], `${role}/${mode}: runtime errors`);
      await context.close();
    }
  console.log(
    "Cohort feature browser checks passed: admin/teacher assessment inputs, enabled weights, issuance readiness, student visibility and mobile layout.",
  );
} finally {
  await browser.close();
}
