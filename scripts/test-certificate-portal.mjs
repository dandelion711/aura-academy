// Synthetic browser fixtures; every Supabase request is intercepted. No live writes.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("Local Supabase URL is required for intercepted fixtures.");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-certificate-browser";
mkdirSync(output, { recursive: true });
const student = "10000000-0000-4000-8000-000000000001",
  teacher = "20000000-0000-4000-8000-000000000001",
  course = "30000000-0000-4000-8000-000000000001";
const template = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Course completion",
  title: "Certificate of Completion",
  statement:
    "This certifies that the student named below has successfully completed the course of study described in this certificate.",
  required_fields: [],
};
const initialCertificate = {
  id: "40000000-0000-4000-8000-000000000001",
  student_id: student,
  class_id: course,
  template_id: template.id,
  title: template.title,
  credential_code: "AB-ENG-12345",
  verification_token: "50000000-0000-4000-8000-000000000001",
  language_code: "ENG",
  document_language: "English",
  issued_at: "2026-09-01T12:00:00Z",
  revoked_at: null,
  revocation_reason: null,
  issuer: {
    name: "Emma Wilson",
    email: "emma@example.invalid",
    phone: "+1 555 0100",
    position: "Senior Teacher",
  },
  details: {
    student_name: "Alex Morgan",
    awarding_organization: "Aura Academy",
    qualification: "English B2",
    starts_on: "2026-06-01",
    ends_on: "2026-08-31",
    hours: 120,
    issue_date: "2026-09-01",
    course_name: "English B2 · Academic communication",
    statement: template.statement,
    final_score: 92,
    midterm_score: 80,
    exam_score: 90,
    performance_score: 100,
    midterm_weight: 20,
    final_weight: 40,
    performance_weight: 40,
  },
};
async function checkTabAlignment(page) {
  const aligned = await page.locator(".cert-side nav").evaluate((nav) => {
    const labels = nav.querySelector(".cert-selection").children;
    return Array.from(nav.querySelectorAll("button")).every((button, i) =>
      ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight"].every(
        (key) => button[key] === labels[i][key],
      ),
    );
  });
  assert.ok(aligned, "The sliding selection must align with every tab");
}

// Observe the new record's entrance from the first frame. A snapshot after
// Playwright waits for the next control to settle can miss the whole animation.
async function checkProgressMotion(page, reduced) {
  await page.evaluate(() => {
    window.progressMotion = new Promise((resolve) => {
      const sample = () => {
        const record = document.querySelector(".cert-content article:has([data-motion-progress])");
        const entrance = record?.getAnimations()[0];
        if (!entrance) return requestAnimationFrame(sample);
        const selection = document.querySelector(".cert-selection");
        resolve({
          moves: entrance.effect.getKeyframes().some((frame) => frame.transform),
          fills: record.querySelector("[data-motion-progress]").getAnimations().length > 0,
          slides: selection
            .getAnimations()
            .some((animation) => animation.transitionProperty === "clip-path"),
        });
      };
      requestAnimationFrame(sample);
    });
  });
  await page.getByRole("button", { name: "Course progress", exact: true }).click();
  await page.locator(".cert-content article [data-motion-progress]").first().waitFor();
  const motion = await page.evaluate(() =>
    Promise.race([
      window.progressMotion,
      new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
    ]),
  );
  assert.deepEqual(motion, { moves: !reduced, fills: !reduced, slides: !reduced });
  await page.getByRole("button", { name: "My certificates", exact: true }).click();
  await page.locator(".cert-award").first().waitFor();
}

const browser = await chromium.launch({
  headless: true,
  channel: process.env.AURA_BROWSER_CHANNEL || "chrome",
});
const errors = [];
try {
  for (const role of ["student", "teacher", "admin", "public"]) {
    const certificates = [structuredClone(initialCertificate)],
      templates = [template],
      requests =
        role === "teacher" || role === "admin"
          ? [
              {
                id: "request-1",
                certificate_id: initialCertificate.id,
                requester_name: "Hiring Manager",
                organization: "Example Institution",
                email: "hr@example.invalid",
                purpose: "Verify qualification for employment",
                papers: ["midterm", "final"],
                status: "pending",
                staff_note: "",
                created_at: "2026-09-02T12:00:00Z",
              },
            ]
          : [];
    if (role === "student")
      certificates.push({
        ...structuredClone(initialCertificate),
        id: "40000000-0000-4000-8000-000000000002",
        class_id: "30000000-0000-4000-8000-000000000003",
        credential_code: "AB-ENG-99999",
        issued_at: "2026-10-01T12:00:00Z",
        verification_token: "50000000-0000-4000-8000-000000000002",
        details: { ...initialCertificate.details, course_name: "English C1 · Advanced" },
      });
    const evaluations = [];
    const extraStudent = "10000000-0000-4000-8000-000000000002";
    const extraCourse = "30000000-0000-4000-8000-000000000004";
    let includeExtraCourse = false;
    let evaluationReads = 0;
    const submittedPayloads = [];
    let failEvaluation = false;
    let assessment = {
      class_id: course,
      student_id: student,
      midterm_evaluation_required: false,
      final_evaluation_required: false,
      midterm_evaluation_waiver_confirmed: true,
      midterm_score: 80,
      final_score: 90,
      performance_score: 100,
      midterm_url: "https://example.invalid/midterm",
      final_url: "https://example.invalid/final",
      performance_url: "https://example.invalid/performance",
      feedback: "Excellent progress in academic communication.",
    };
    let grading = {
      class_id: course,
      midterm_weight: 20,
      final_weight: 40,
      performance_weight: 40,
    };
    const profile = {
      id: role === "student" ? student : teacher,
      role,
      full_name: role === "student" ? "Alex Morgan" : "Emma Wilson",
      email: `${role}@example.invalid`,
      status: "active",
    };
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      locale: "en-GB",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${role}: ${e.message}`));
    await context.route(`${backend}/**`, async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        table = url.pathname.split("/").at(-1),
        body = req.postData() ? req.postDataJSON() : {};
      const send = (data) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" },
          body: JSON.stringify(data),
        });
      if (req.method() === "OPTIONS") return send({});
      if (table === "profiles") return send(profile);
      if (table === "certificate_directory")
        return send({
          courses: [
            {
              id: course,
              name: "English B2 · Academic communication",
              language: "English",
              language_code: "ZHO",
              level: "B2",
              status: "active",
              starts_on: "2026-06-01",
              ends_on: "2026-08-31",
            },
            {
              id: "30000000-0000-4000-8000-000000000002",
              name: "Draft course",
              language: "English",
              level: "A1",
              status: "draft",
              starts_on: "2026-09-01",
              ends_on: "2026-12-01",
            },
            ...(includeExtraCourse
              ? [
                  {
                    id: extraCourse,
                    name: "Mandarin A2",
                    language: "Chinese",
                    language_code: "ZHO",
                    status: "active",
                    level: "A2",
                  },
                ]
              : []),
          ],
          people: [
            { id: student, full_name: "Alex Morgan" },
            ...(includeExtraCourse ? [{ id: extraStudent, full_name: "River Lin" }] : []),
          ],
          enrollments: [
            { class_id: course, student_id: student },
            ...(includeExtraCourse ? [{ class_id: extraCourse, student_id: extraStudent }] : []),
          ],
        });
      if (table === "verify_certificate")
        return send(
          certificates.find((c) =>
            [c.credential_code, c.verification_token].includes(body.lookup),
          ) ?? null,
        );
      if (table === "search_certificate_languages")
        return send(
          [
            { code: "ENG", name: "English" },
            { code: "ZHO", name: "Chinese" },
            { code: "RUS", name: "Russian" },
          ].filter((item) =>
            `${item.code} ${item.name}`.toLowerCase().includes(String(body.p_query).toLowerCase()),
          ),
        );
      if (table === "request_examination_papers") {
        assert.deepEqual(body.papers, ["midterm", "final"]);
        requests.push(body);
        return send("60000000-0000-4000-8000-000000000001");
      }
      if (table === "student_course_assessments" || table === "staff_course_assessments") {
        const result = { ...assessment };
        for (const component of ["midterm", "final"]) {
          result[`${component}_available`] =
            assessment[`${component}_score`] !== null || Boolean(assessment[`${component}_url`]);
          result[`${component}_evaluation_completed`] = evaluations.some(
            (e) => e.component === component,
          );
          if (
            table === "student_course_assessments" &&
            assessment[`${component}_evaluation_required`] &&
            !result[`${component}_evaluation_completed`]
          ) {
            result[`${component}_score`] = null;
            result[`${component}_url`] = "";
            result.feedback = "";
          }
        }
        return send([
          result,
          ...(includeExtraCourse
            ? [{ ...result, class_id: extraCourse, student_id: extraStudent }]
            : []),
        ]);
      }
      if (table === "submit_teacher_evaluation") {
        assert.equal(Object.hasOwn(body, "student_id"), false);
        assert.equal(Object.hasOwn(body, "p_student"), false);
        submittedPayloads.push(body);
        if (failEvaluation) {
          failEvaluation = false;
          return route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ message: "Synthetic evaluation save failure" }),
          });
        }
        evaluations.push({
          id: `anonymous-${evaluations.length + 1}`,
          evaluation_id: `${String(evaluations.length + 1).padStart(2, "0")}-AB12C`,
          submission_number: evaluations.length + 1,
          submitted_on: "2026-10-10",
          class_id: body.p_class,
          component: body.p_component,
          attitude: body.p_attitude,
          content: body.p_content,
          methodology: body.p_methodology,
          results: body.p_results,
          liked: body.p_liked,
          improvements: body.p_improvements,
        });
        return send(null);
      }
      if (table === "teacher_evaluations") {
        assert.equal(role, "admin", "Only admins fetch response data");
        evaluationReads++;
        return send(evaluations);
      }
      if (table === "course_assessments") {
        if (req.method() === "POST") assessment = { ...assessment, ...body };
        return send([assessment]);
      }
      if (table === "course_grading") {
        if (req.method() === "POST") grading = { ...grading, ...body };
        return send([grading]);
      }
      if (table === "certificate_templates") {
        if (req.method() === "POST") templates.push({ ...body, id: "new-template" });
        return send(templates);
      }
      if (table === "examination_requests") {
        if (req.method() === "PATCH") {
          Object.assign(requests[0], body);
          return send([{ id: requests[0].id }]);
        }
        return send(requests);
      }
      if (table === "certificate_evidence")
        return send([
          {
            id: initialCertificate.id,
            midterm_url: assessment.midterm_url,
            final_url: assessment.final_url,
            performance_url: assessment.performance_url,
          },
        ]);
      if (table === "certificates") {
        if (req.method() === "POST") {
          const c = {
            ...initialCertificate,
            ...body,
            title: template.title,
            credential_code: "CD-ENG-67890",
            details: { ...initialCertificate.details, ...body.details },
          };
          certificates.push(c);
          return send(c);
        }
        if (req.method() === "PATCH") {
          Object.assign(certificates[0], body);
          return send([{ id: certificates[0].id }]);
        }
        if (req.method() === "DELETE") {
          const c = certificates.shift();
          return send([{ id: c.id }]);
        }
        return send(certificates);
      }
      if (table === "logout") return send({});
      throw new Error(`Unmocked backend request: ${req.method()} ${url.pathname}`);
    });
    if (role !== "public")
      await context.addInitScript(
        ({ backend, profile }) => {
          const storageKey = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              access_token: `e30.${btoa(JSON.stringify({ sub: profile.id, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 }))}.test`,
              refresh_token: "fixture",
              expires_at: Math.floor(Date.now() / 1000) + 3600,
              expires_in: 3600,
              token_type: "bearer",
              user: {
                id: profile.id,
                email: profile.email,
                aud: "authenticated",
                app_metadata: { role: profile.role },
                user_metadata: {},
                created_at: new Date().toISOString(),
              },
            }),
          );
        },
        { backend, profile },
      );
    await page.goto(`${origin}/certificates`);
    await page.getByRole("heading", { name: "Certificates", exact: true }).waitFor();
    await page.locator(".cert-header .aura-menu-language .lg-button:not([inert])").waitFor();
    assert.equal(await page.locator(".cert-header > .cert-material").count(), 0);
    if (role === "teacher" || role === "admin") {
      await page.getByRole("button", { name: /Paper requests/ }).click();
      await checkTabAlignment(page);
      await page.getByLabel("Search requests").fill("Hiring AB-ENG");
      await page.getByRole("combobox", { name: "Status" }).selectOption("pending");
      await page.getByRole("button", { name: "Review request" }).click();
      assert.equal(
        await page.getByRole("link", { name: "Open Final exam record" }).getAttribute("href"),
        "https://example.invalid/final",
      );
      await page.getByRole("dialog").getByRole("combobox").selectOption("reviewing");
      await page
        .getByLabel("Internal review / delivery notes")
        .fill("Verifying requester authorization.");
      await page.getByRole("button", { name: "Save request status" }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(requests[0].status, "reviewing");
      await page.getByText("No matching requests.").waitFor();
      await page.getByRole("button", { name: "Reset filters" }).click();
      await page.getByRole("button", { name: "Review request" }).waitFor();
      await page.getByRole("button", { name: "Course progress", exact: true }).click();
    }
    if (role === "public") {
      await page.getByRole("heading", { name: "Your academic records" }).waitFor();
      await page.screenshot({ path: `${output}/public.png`, fullPage: true });
      await page
        .getByLabel("Certificate serial number")
        .fill("https://example.org/verify/AB-ENG-12345");
      await page.getByRole("button", { name: "Verify certificate" }).click();
      await page.locator("#invalid-serial").waitFor();
      await page.getByLabel("Certificate serial number").fill(" ab-eng-12345 ");
      await page.getByRole("button", { name: "Verify certificate" }).click();
      await page.getByRole("heading", { name: "Certificate of Completion", exact: true }).waitFor();
      assert.equal(
        await page.locator("main [data-certificate-course]").innerText(),
        `${initialCertificate.details.course_name} · English`,
      );
      assert.equal(
        (await page
          .locator("svg")
          .filter({ has: page.locator("path") })
          .count()) > 0,
        true,
      );
      await page.screenshot({ path: `${output}/verification-desktop.png`, fullPage: true });
      const courseColor = () =>
        page.locator("main [data-certificate-course]").evaluate((el) => getComputedStyle(el).color);
      const ink = await courseColor();
      await page.emulateMedia({ colorScheme: "dark" });
      assert.equal(await courseColor(), ink, "The paper document keeps its ink color in dark mode");
      await page.screenshot({ path: `${output}/verification-dark.png`, fullPage: true });
      await page.emulateMedia({ colorScheme: "light" });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
      );
      await page.screenshot({ path: `${output}/verification-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1050 });
      assert.equal(
        await page.locator("main [data-verification-link]").getAttribute("href"),
        `https://aura-academy.uk/verify/${initialCertificate.verification_token}`,
      );
      assert.match(await page.locator("main .certificate-document").innerText(), /Emma Wilson/);
      assert.match(
        await page.locator("main .certificate-document").innerText(),
        /emma@example.invalid/,
      );
      await page.evaluate(() => {
        window.print = () => {
          throw new Error("Print dialog must not be used");
        };
      });
      let preparedPdf;
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1050 });
        const link = page.getByRole("link", { name: "Download PDF", exact: true });
        await link.waitFor();
        assert.match(await link.getAttribute("href"), /^blob:/);
        assert.equal(await link.getAttribute("download"), "AB-ENG-12345.pdf");
        const downloaded = page.waitForEvent("download");
        await page.getByRole("link", { name: "Download PDF", exact: true }).click();
        const file = await downloaded;
        assert.equal(file.suggestedFilename(), "AB-ENG-12345.pdf");
        const path = `${output}/certificate-${width}.pdf`;
        await file.saveAs(path);
        const bytes = readFileSync(path);
        if (preparedPdf) assert.deepEqual(bytes, preparedPdf, "Mobile uses the same prepared PDF");
        preparedPdf = bytes;
        assert.ok(
          (bytes.toString("latin1").match(/\/Subtype \/Image/g) ?? []).length >= 2,
          "PDF embeds background and content layers",
        );
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        assert.match(bytes.toString("latin1"), /\/Count 1\b/);
        assert.match(bytes.toString("latin1"), /https:\/\/aura-academy\.uk\/verify\//);
      }
      // Exercise Chinese artwork through the same public verification workflow.
      certificates[0].language_code = "zh";
      certificates[0].details.course_name = "Chinese · Intermediate communication";
      certificates[0].details.qualification = "HSK 4";
      await page.reload();
      await page.getByRole("heading", { name: "Certificate of Completion", exact: true }).waitFor();
      assert.match(
        await page.locator("main .certificate-art").getAttribute("src"),
        /chinese-background/,
      );
      assert.equal(
        await page.locator("main [data-certificate-course]").innerText(),
        "Chinese · Intermediate communication · Chinese",
      );
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page
        .locator("main .certificate-document")
        .screenshot({ path: `${output}/chinese-certificate.png` });
      const chineseDownload = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download PDF", exact: true }).click();
      await (await chineseDownload).saveAs(`${output}/chinese-certificate.pdf`);
      await page.getByLabel("Your name", { exact: true }).fill("Hiring Manager");
      await page.getByLabel("Organization").fill("Example Institution");
      await page.getByLabel("Work email").fill("hr@example.invalid");
      await page.getByLabel("Purpose of request").fill("Verify qualification for employment");
      await page.getByLabel("I confirm I am authorized").check();
      await page.getByRole("button", { name: "Submit request" }).click();
      await page.getByText("Request received", { exact: true }).waitFor();
      assert.equal(requests.length, 1);
      certificates[0].revoked_at = "2026-09-30T00:00:00Z";
      certificates[0].revocation_reason = "Issued in error";
      await page
        .getByLabel("Certificate serial number")
        .fill(`https://aura-academy.uk/verify/${initialCertificate.verification_token}`);
      await page.getByRole("button", { name: "Verify certificate" }).click();
      await page.locator("main .certificate-document").getByRole("alert").waitFor();
      assert.match(await page.locator("main .certificate-document").innerText(), /Revoked on/);
      assert.match(await page.locator("main .certificate-document").innerText(), /Issued in error/);
      await page.goto(`${origin}/verify/UNKNOWN`);
      await page.getByRole("heading", { name: "Certificate not found" }).waitFor();
    } else {
      if (role === "student") {
        await page
          .getByRole("link", { name: /View certificate/ })
          .first()
          .waitFor();
        const serials = async () =>
          page.locator(".certificate-record .font-mono").allTextContents();
        assert.deepEqual(await serials(), ["AB-ENG-99999", "AB-ENG-12345"]);
        await page.getByText("English C1 · Advanced · English", { exact: true }).waitFor();
        await page.getByRole("combobox", { name: "Sort by" }).selectOption("old");
        assert.deepEqual(await serials(), ["AB-ENG-12345", "AB-ENG-99999"]);
        await page.getByRole("combobox", { name: "Sort by" }).selectOption("new");
        await page.getByRole("combobox", { name: "Status" }).selectOption("Revoked");
        await page.getByText("No certificates match your search.").waitFor();
        await page.getByRole("button", { name: "Reset filters" }).click();
        assert.deepEqual(await serials(), ["AB-ENG-99999", "AB-ENG-12345"]);
        await page.screenshot({ path: `${output}/all-certificates-desktop.png`, fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        await page.screenshot({ path: `${output}/all-certificates-mobile.png`, fullPage: true });
        await checkTabAlignment(page);
        await checkProgressMotion(page, false);
        await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
        await checkProgressMotion(page, true);
        await page.screenshot({ path: `${output}/student-dark.png`, fullPage: true });
        await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
        await page.evaluate(() => localStorage.setItem("aura-portal-appearance", "classic"));
        await page.reload();
        await page.locator(".cert-classic .certificate-record").first().waitFor();
        await page.getByLabel("Search certificates").fill("Advanced");
        assert.deepEqual(await serials(), ["AB-ENG-99999"]);
        await page.evaluate(() => localStorage.removeItem("aura-portal-appearance"));
        await page.setViewportSize({ width: 1440, height: 1050 });
        // Old links with a cohort filter must still show all certificates.
        await page.goto(`${origin}/certificates?tab=certificates&cohort=${course}`);
        await page.getByText("AB-ENG-99999", { exact: true }).waitFor();
        assert.deepEqual(await serials(), ["AB-ENG-99999", "AB-ENG-12345"]);
        await page.locator(".cert-filters .lg-input").waitFor();
        await page.getByLabel("Search certificates").fill("Advanced alex");
        assert.deepEqual(await serials(), ["AB-ENG-99999"]);
        await page.evaluate(() =>
          Object.defineProperty(navigator, "clipboard", {
            value: { writeText: async (value) => (window.copiedLink = value) },
          }),
        );
        const copyButton = page.getByRole("button", { name: "Copy verification link" });
        const copySize = await copyButton.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
        await copyButton.click();
        const copied = page.getByRole("button", { name: "Link copied" });
        await copied.waitFor();
        assert.deepEqual(
          await copied.evaluate((el) => [el.offsetWidth, el.offsetHeight]),
          copySize,
        );
        assert.equal(
          await copied.locator(".cert-copy-label > [aria-hidden=false] svg").isVisible(),
          true,
        );
        assert.equal(
          await page.evaluate(() => window.copiedLink),
          `https://aura-academy.uk/verify/${certificates[1].verification_token}`,
        );
        await page.getByRole("button", { name: "Course progress", exact: true }).click();
      }
      await page
        .getByRole("heading", { name: "English B2 · Academic communication", exact: true })
        .waitFor();
      assert.match(await page.locator("main").innerText(), /92/);
      if (role !== "teacher")
        assert.equal(
          await page.getByRole("button", { name: "Issue certificate", exact: true }).count(),
          0,
        );
      await page.screenshot({ path: `${output}/${role}-desktop.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
      );
      await page.screenshot({ path: `${output}/${role}-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1050 });
      if (role === "teacher" || role === "admin") {
        if (role === "admin") {
          await page.getByRole("button", { name: "Teacher evaluations", exact: true }).click();
          await page.getByText("No evaluations yet", { exact: true }).waitFor();
          assert.equal(
            await page.getByRole("button", { name: "Export CSV", exact: true }).isDisabled(),
            true,
          );
        }
        evaluations.push({
          class_id: course,
          id: "anonymous-1",
          evaluation_id: "01-AB12C",
          submission_number: 1,
          submitted_on: "2026-10-10",
          component: "midterm",
          attitude: 20,
          content: 20,
          methodology: 40,
          results: 20,
          liked: "Practical lessons",
          improvements: "More speaking practice",
        });
        await page.reload();
        if (role === "admin") {
          await page.getByRole("button", { name: "Teacher evaluations", exact: true }).click();
          await page.getByText("More speaking practice", { exact: false }).waitFor();
          assert.equal(await page.getByText("40 / 40", { exact: true }).count(), 1);
          await page.getByRole("heading", { name: "01-AB12C" }).waitFor();
          await page.getByText("2026-10-10", { exact: true }).waitFor();
          assert.equal(await page.getByText("Alex Morgan", { exact: true }).count(), 0);
          const downloadPromise = page.waitForEvent("download");
          await page.getByRole("button", { name: "Export CSV", exact: true }).click();
          const download = await downloadPromise;
          const csv = readFileSync(await download.path(), "utf8");
          assert.ok(csv.includes('"Evaluation ID","Submission date"'));
          assert.ok(csv.includes('"01-AB12C","2026-10-10"'));
          assert.ok(csv.includes('"40"'));
          assert.ok(!csv.includes(student) && !csv.includes("Alex Morgan"));
          await page.screenshot({
            path: `${output}/anonymous-evaluations-admin.png`,
            fullPage: true,
          });
          await page
            .getByRole("combobox", { name: "Course", exact: true })
            .selectOption("30000000-0000-4000-8000-000000000002");
          await page.getByText("No evaluations yet", { exact: true }).waitFor();
          assert.equal(
            await page.getByRole("button", { name: "Export CSV", exact: true }).isDisabled(),
            true,
          );
          await page.getByRole("combobox", { name: "Course", exact: true }).selectOption(course);
          await page.getByRole("heading", { name: "01-AB12C" }).waitFor();
          await page.setViewportSize({ width: 390, height: 844 });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
          );
          await page.screenshot({
            path: `${output}/anonymous-evaluations-admin-mobile.png`,
            fullPage: true,
          });
          await page.setViewportSize({ width: 1440, height: 1050 });
        } else {
          assert.equal(
            await page.getByRole("button", { name: "Teacher evaluations", exact: true }).count(),
            0,
          );
          assert.equal(await page.getByText("More speaking practice", { exact: false }).count(), 0);
          await page.goto(`${origin}/certificates?tab=evaluations`);
          await page.getByRole("heading", { name: "Certificates", exact: true }).waitFor();
          assert.equal(await page.getByText("More speaking practice", { exact: false }).count(), 0);
          assert.equal(evaluationReads, 0);
        }
        await page.getByRole("button", { name: "Course progress", exact: true }).click();
      }
      if (role === "admin") {
        includeExtraCourse = true;
        await page.goto(`${origin}/certificates?tab=progress`);
        await page.getByRole("button", { name: "Record assessments", exact: true }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("combobox", { name: "Student", exact: true }).waitFor();
        await dialog.getByRole("button", { name: "Close" }).click();
        const actions = page
          .locator(".certificate-record")
          .filter({ hasText: "River Lin" })
          .locator("footer");
        await actions.getByRole("button", { name: "Edit scores" }).waitFor();
        await actions.getByRole("button", { name: "Grading weights" }).click();
        assert.equal(
          await dialog.getByRole("combobox", { name: "Course", exact: true }).inputValue(),
          extraCourse,
        );
        await dialog.getByRole("button", { name: "Close" }).click();
        includeExtraCourse = false;
      }
      if (role === "teacher") {
        await page.getByRole("button", { name: "Grading weights", exact: true }).click();
        assert.equal(await page.getByRole("option", { name: "Draft course" }).count(), 0);
        await page.getByLabel("Midterm exam (%)").fill("10");
        await page.getByLabel("Final exam (%)").fill("80");
        await page.getByLabel("Performance (%)").fill("10");
        await page.getByRole("button", { name: "Save course weights" }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(grading.final_weight, 80);
        await page.getByRole("button", { name: "Record assessments" }).click();
        assert.equal(await page.getByRole("option", { name: "Draft course" }).count(), 0);
        await page
          .getByRole("group", { name: "Final exam · 80%" })
          .getByLabel("Score", { exact: true })
          .fill("95");
        for (const component of ["Midterm exam", "Final exam", "Performance"])
          await page
            .getByRole("group", { name: new RegExp(component) })
            .getByLabel("Original record link (optional)")
            .fill("");
        const finalRequirement = page
          .getByRole("group", { name: "Final exam · 80%" })
          .getByRole("checkbox");
        assert.equal(
          await finalRequirement.isChecked(),
          false,
          "Final evaluation is optional by default",
        );
        const approval = page.getByLabel(
          "I confirm that an administrator has approved disabling this requirement.",
        );
        await approval.uncheck();
        await page.getByRole("button", { name: "Save assessment", exact: true }).click();
        assert.equal(
          assessment.final_score,
          90,
          "Disabling midterm evaluation needs approval confirmation",
        );
        await approval.check();
        await page.getByRole("button", { name: "Save assessment", exact: true }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(assessment.final_score, 95);
        assert.equal(assessment.final_url, "");
        assessment.midterm_evaluation_required = true;
        assessment.final_evaluation_required = true;
        evaluations.length = 0;
        await page.reload();
        await page.getByRole("button", { name: "Issue certificate", exact: true }).click();
        assert.equal(
          await page
            .getByText(
              "The student must complete required teacher evaluations before certificate issuance",
              { exact: true },
            )
            .count(),
          0,
          "Pending evaluations do not warn against certificate issuance",
        );
        assert.equal(await page.getByRole("option", { name: "Draft course" }).count(), 0);
        assert.equal(await page.getByLabel("Institution address").count(), 0);
        assert.equal(await page.getByLabel("Place of issue").count(), 0);
        assert.equal(await page.getByLabel("Issue date").count(), 1);
        assert.equal(
          await page
            .getByRole("combobox", { name: "Course language · ISO 639-1 list" })
            .inputValue(),
          "Chinese (ZHO)",
          "Issuance uses the saved cohort language rather than guessing from its name",
        );
        await page
          .getByRole("combobox", { name: "Course language · ISO 639-1 list" })
          .fill("English");
        await page.getByRole("option", { name: /English ENG/ }).click();
        await page.getByLabel("Total study hours").fill("120");
        await page.getByLabel("I have checked the details").check();
        await page.getByRole("button", { name: "Issue English certificate" }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(certificates.length, 2);
        assert.equal(certificates[1].language_code, "ENG");
        assert.equal(certificates[1].details.issue_date, new Date().toISOString().slice(0, 10));
        assert.equal(evaluations.length, 0, "Issuance does not fabricate evaluation responses");
        assert.equal(assessment.midterm_evaluation_required, true);
        assert.equal(assessment.final_evaluation_required, true);
        await page.getByRole("button", { name: "Templates", exact: true }).click();
        await page.getByRole("button", { name: "Add template", exact: true }).click();
        await page.getByLabel("Template name", { exact: true }).fill("Diploma");
        await page.getByLabel("Document title").fill("Diploma in Language Studies");
        await page.getByLabel("Award statement").fill("Has completed the programme of study.");
        await page.getByLabel("Additional required fields").fill("Accreditation body");
        await page.getByLabel("All template text is in English.").check();
        await page.getByRole("button", { name: "Create template" }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(templates.length, 2);
        await page.getByLabel("Search templates").fill("Diploma");
        await page.getByRole("button", { name: "Use template" }).click();
        const dialog = page.getByRole("dialog");
        assert.equal(
          await dialog.getByRole("combobox", { name: "Template", exact: true }).inputValue(),
          "new-template",
        );
        await dialog.getByRole("button", { name: "Close" }).click();
        includeExtraCourse = true;
        await page.goto(`${origin}/certificates?tab=progress`);
        await page.getByRole("button", { name: /Ready to issue/ }).click();
        assert.equal(await page.locator(".certificate-record").count(), 1);
        await page.getByRole("button", { name: "Issue for this student" }).click();
        assert.equal(
          await dialog.getByRole("combobox", { name: "Course", exact: true }).inputValue(),
          extraCourse,
        );
        assert.equal(
          await dialog.getByRole("combobox", { name: "Student", exact: true }).inputValue(),
          extraStudent,
        );
        await dialog.getByRole("button", { name: "Close" }).click();
        await page.getByRole("button", { name: "Edit scores" }).click();
        assert.equal(
          await dialog.getByRole("combobox", { name: "Course", exact: true }).inputValue(),
          extraCourse,
        );
        assert.equal(
          await dialog.getByRole("combobox", { name: "Student", exact: true }).inputValue(),
          extraStudent,
        );
        await dialog.getByRole("button", { name: "Close" }).click();
        includeExtraCourse = false;
      }
      await page
        .getByRole("button", {
          name: role === "student" ? "My certificates" : "All certificates",
          exact: true,
        })
        .click();
      await page.getByText("AB-ENG-12345", { exact: true }).waitFor();
      if (role === "admin") {
        await page.getByRole("button", { name: "Issue certificate", exact: true }).waitFor();
        await page.getByRole("button", { name: "Copy link", exact: true }).waitFor();
        const revoke = page.getByRole("button", { name: "Revoke certificate", exact: true });
        await revoke.click();
        assert.equal(certificates[0].revoked_at ?? null, null);
        const dialog = page.getByRole("dialog");
        await page.getByLabel("Revocation reason").fill("Issued in error");
        await dialog.getByRole("button", { name: "Revoke certificate", exact: true }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(certificates[0].revocation_reason, "Issued in error");
        await page.getByText("Issued in error", { exact: true }).waitFor();
        assert.equal(await revoke.count(), 0);
      } else
        assert.equal(
          await page.getByRole("button", { name: "Revoke certificate", exact: true }).count(),
          0,
        );
    }
    if (role === "student") {
      assessment = {
        ...assessment,
        midterm_score: null,
        final_score: null,
        performance_score: null,
        midterm_url: "",
        final_url: "",
        performance_url: "",
        midterm_evaluation_required: true,
      };
      await page.goto(`${origin}/certificates?tab=progress`);
      await page.getByText("No records yet", { exact: true }).first().waitFor();
      assert.equal(await page.getByText("No records yet", { exact: true }).count(), 3);
      assert.equal(await page.getByRole("button", { name: "Evaluate teacher" }).count(), 0);
      assessment = {
        ...assessment,
        midterm_score: 0,
        midterm_url: "https://example.invalid/midterm",
        final_score: 90,
        final_url: "https://example.invalid/final",
        performance_score: 100,
      };
      await page.reload();
      await page.getByRole("button", { name: "Evaluate teacher" }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Midterm exam", exact: true }).count(), 0);
      assert.equal(await page.getByRole("link", { name: "Final exam", exact: true }).count(), 1);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: "Evaluate teacher" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByText("Your evaluation is anonymous", { exact: true }).waitFor();
      await dialog.getByText(/Only administrators can view your answers/).waitFor();
      assert.equal(
        await dialog.getByText("Your evaluation is anonymous", { exact: true }).evaluate((el) => {
          const bounds = el.getBoundingClientRect();
          return bounds.top >= 0 && bounds.bottom <= innerHeight;
        }),
        true,
        "Anonymity notice is in view before students start answering",
      );
      await page.screenshot({
        path: `${output}/evaluation-anonymous-intro-mobile.png`,
        fullPage: true,
      });
      assert.equal(
        await dialog
          .getByRole("heading", { name: "Teacher evaluation", exact: true })
          .evaluate((el) => el === document.activeElement),
        true,
        "Opening the form starts at the introduction",
      );
      const fields = dialog.getByRole("spinbutton");
      assert.equal(await fields.count(), 4);
      assert.equal(await dialog.locator("textarea").count(), 2);
      await dialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click({ noWaitAfter: true });
      assert.equal(evaluations.length, 0, "Empty required fields cannot submit");
      await dialog.getByRole("spinbutton", { name: "Teaching attitude", exact: true }).fill("1.5");
      await dialog.getByRole("spinbutton", { name: "Course content", exact: true }).fill("20");
      await dialog
        .getByRole("spinbutton", { name: "Teaching methodology", exact: true })
        .fill("40");
      await dialog
        .getByRole("spinbutton", { name: "Teaching effectiveness", exact: true })
        .fill("20");
      await dialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click({ noWaitAfter: true });
      assert.equal(evaluations.length, 0, "Fractional values cannot submit");
      await dialog.getByRole("spinbutton", { name: "Teaching attitude", exact: true }).fill("21");
      await dialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click({ noWaitAfter: true });
      assert.equal(evaluations.length, 0, "Out-of-range values cannot submit");
      await dialog.getByRole("spinbutton", { name: "Teaching attitude", exact: true }).fill("0");
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.screenshot({ path: `${output}/evaluation-en-mobile.png`, fullPage: true });
      failEvaluation = true;
      await dialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click({ noWaitAfter: true });
      await dialog.getByRole("alert").waitFor();
      assert.equal(
        await dialog
          .getByRole("spinbutton", { name: "Teaching attitude", exact: true })
          .inputValue(),
        "0",
      );
      assert.equal(evaluations.length, 0, "Failed save must keep exam locked");
      await dialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click({ noWaitAfter: true });
      await dialog.waitFor({ state: "hidden" });
      await page.getByRole("link", { name: "Midterm exam", exact: true }).waitFor();
      assert.deepEqual(submittedPayloads.at(-1), {
        p_class: course,
        p_component: "midterm",
        p_attitude: 0,
        p_content: 20,
        p_methodology: 40,
        p_results: 20,
        p_liked: "",
        p_improvements: "",
      });
      await page.reload();
      await page.getByRole("link", { name: "Midterm exam", exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Evaluate teacher" }).count(), 0);
      await page.setViewportSize({ width: 1440, height: 1050 });
    }
    console.log(`${role}: browser workflow passed`);
    // Portal chrome and requests localize; the issued document remains English.
    await page.goto(`${origin}/certificates`);
    await page.getByRole("heading", { name: "Certificates", exact: true }).waitFor();
    await page.getByText("Loading your account…", { exact: true }).waitFor({ state: "hidden" });
    if (role !== "public")
      await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
    await page.locator(".cert-header .aura-menu-language .lg-button:not([inert])").waitFor();
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("menuitem", { name: "Русский" }).click();
    await page.getByRole("heading", { name: "Сертификаты", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Сертификаты", exact: true }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "ru-RU");
    if (role === "student") {
      assessment.final_evaluation_required = true;
      await page.goto(`${origin}/certificates?tab=progress`);
      await page.getByRole("button", { name: "Оценить преподавателя" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByText("Ваша оценка анонимна", { exact: true }).waitFor();
      await dialog
        .getByRole("spinbutton", { name: "Отношение к преподаванию", exact: true })
        .fill("20");
      await dialog.getByRole("spinbutton", { name: "Содержание курса", exact: true }).fill("20");
      await dialog
        .getByRole("spinbutton", { name: "Методика преподавания", exact: true })
        .fill("40");
      await dialog.getByRole("spinbutton", { name: "Результаты обучения", exact: true }).fill("20");
      assert.equal(
        await dialog
          .getByText("Обязательное поле · Введите целое число от 0 до 20", { exact: true })
          .count(),
        3,
      );
      assert.equal(
        await dialog
          .getByText("Обязательное поле · Введите целое число от 0 до 40", { exact: true })
          .count(),
        1,
      );
      await dialog
        .getByLabel(
          "Какие стороны курса и преподавания оказались наиболее удачными? (необязательно)",
        )
        .fill("Практические занятия");
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.screenshot({ path: `${output}/evaluation-ru-mobile.png`, fullPage: true });
      await dialog
        .getByRole("button", { name: "Отправить оценку и посмотреть результаты" })
        .click();
      await dialog.waitFor({ state: "hidden" });
      await page.getByRole("link", { name: "Итоговый экзамен", exact: true }).waitFor();
      assert.equal(evaluations.length, 2, "Final requires its own evaluation");
      assert.equal(evaluations[1].component, "final");
      assert.equal(evaluations[1].liked, "Практические занятия");
    }
    if (role === "public") {
      // Restore an active fixture so the Russian paper-request form is available.
      certificates[0].revoked_at = null;
      certificates[0].revocation_reason = null;
      await page.goto(`${origin}/verify/${initialCertificate.verification_token}`);
      await page.getByRole("link", { name: "Скачать PDF", exact: true }).waitFor();
      assert.equal(await page.locator("main .certificate-document").getAttribute("lang"), "en");
      assert.match(
        await page.locator("main .certificate-document").innerText(),
        /Certificate of Completion/,
      );
      await page
        .getByRole("heading", { name: "Запросить оригиналы экзаменационных работ", exact: true })
        .waitFor();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const dimensions = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    assert.ok(dimensions[0] <= dimensions[1] + 1, `${role}: Russian certificate portal overflow`);
    await page.screenshot({ path: `${output}/${role}-ru-mobile.png`, fullPage: true });
    if (role === "admin") {
      // Scope-only check: no learning backend is used by certificate fixtures.
      await page.route(`${backend}/**`, (route) =>
        /\/auth\/|\/profiles$/.test(new URL(route.request().url()).pathname)
          ? route.fallback()
          : route.fulfill({
              status: 503,
              contentType: "application/json",
              body: JSON.stringify({ error: "Synthetic scope check" }),
            }),
      );
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.goto(`${origin}/portal`);
      await page.getByText("Overview", { exact: true }).first().waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "en-GB");
      assert.equal(await page.getByRole("button", { name: "Язык", exact: true }).count(), 0);
    }
    if (role === "student") {
      await page.goto(`${origin}/certificates`);
      await page.locator(".cert-header .aura-menu-language .lg-button:not([inert])").waitFor();
      await page.getByRole("button", { name: "Язык", exact: true }).click();
      await page.getByRole("menuitem", { name: "简体中文" }).click();
      await page.getByRole("button", { name: "复制验证链接" }).first().waitFor();
      await page.setViewportSize({ width: 320, height: 740 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `${output}/student-zh.png`, fullPage: true });
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(`Screenshots: ${output}`);
} catch (error) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      console.error(
        "Failed page:",
        page.url(),
        (await page.locator("body").innerText()).slice(0, 4000),
      );
      await page.screenshot({ path: `${output}/failure.png`, fullPage: true });
    }
  console.error("Page errors:", errors);
  throw error;
} finally {
  await browser.close();
}
