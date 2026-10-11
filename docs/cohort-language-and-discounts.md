# Cohort language and setup discounts

Streamlined cohort creation requires an explicit Course language selection in Details. It starts blank and uses the same 183 ISO language entries as certificate issuance. Review shows the selected language. The course stores its three-letter `languageCode`; the relational projection resolves its official name for certificate progress. The existing Edit details form can change the language later. Historical courses without this property retain their existing class language.

Certificate issuance prefills its language field from the saved course code. Historical records without a code still require a manual certificate language choice. The certificate document remains in English; the selected code identifies the language studied.

Teachers set the full cohort price, then enter each student's discounted price. Blank student prices use the full cohort price and explicit zero gives free tuition. Student prices must not exceed the full cohort price. All discount percentages are calculated automatically from those prices and rounded to the nearest whole number. Percentage and fixed-reduction inputs are no longer available; billing uses the exact entered price, never the rounded percentage.

Legacy price agreements and booked charges retain their amounts. Existing stored percentage discounts remain readable for historical billing, but new pricing commands reject percentage discounts. Regression checks cover all five purchase models, inherited and free tuition, nearest-whole-number rounding, and rejected percentage input.
