# Cohort language and setup discounts

Streamlined cohort creation requires an explicit Course language selection in Details. It starts blank and uses the same 183 ISO language entries as certificate issuance. Review shows the selected language. The course stores its three-letter `languageCode`; the relational projection resolves its official name for certificate progress. The existing Edit details form can change the language later. Historical courses without this property retain their existing class language.

Certificate issuance prefills its language field from the saved course code. Historical records without a code still require a manual certificate language choice. The certificate document remains in English; the selected code identifies the language studied.

Discounts were already supported in Payments → Student prices & payments → Discount for [student] (%). The percentage applies to the student's custom price, or shared tuition if their price is blank. Existing validation allows 0–100% with at most two decimal places. No additional discount mechanism was introduced.

Regression checks confirm discounts reduce actual charges across lesson, hourly, monthly, package and whole-course pricing, including custom prices and 100% discounts. Browser fixtures confirm that AED 100 with a 10% discount produces AED 90 charges and that language selection survives interrupted-save retries and reloading into Edit details. Tests intercept backend requests and do not create production accounts or receipts.

Validation passed: 290 unit tests, 76 targeted SQL assertions, 43 course database integration assertions, TypeScript, Deno checks for both backend functions, formatting, production build, and deployment dry run. Cohort and certificate browser workflows passed, including mobile layouts and certificate language prefilling. A rolled-back hosted query confirmed Chinese is projected correctly. Hosted security advisor findings match the baseline.

The tested migration is recorded remotely and locally as `20261005163142_course_language_projection.sql`. Backend functions are ACTIVE at course-platform version 10 and course-maintenance version 8, with their previous authentication settings preserved. Cloudflare version `3853fc1a-57f8-40e4-8aaa-986f4ce4f176` contains this change. The frontend release was built from the prior published source plus this task's changes, excluding concurrent unrelated edits.
