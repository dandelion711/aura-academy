import test from "node:test";
import assert from "node:assert/strict";
import { operations } from "./forms.ts";
import { actionHelp, guideArticles, referenceArticles, searchGuide } from "./guide.ts";
import { guideArticleIds } from "./guide-ids.ts";

test("route validation accepts exactly the published handbook and reference articles", () => {
  assert.deepEqual([...guideArticleIds].sort(), guideArticles.map((article) => article.id).sort());
});

test("every selectable action and field has a complete guide entry", () => {
  assert.deepEqual(referenceArticles.map((a) => a.id).sort(), operations.map((o) => o.type).sort());
  assert.equal(new Set(guideArticles.map((a) => a.id)).size, guideArticles.length);
  for (const op of operations) {
    const article = referenceArticles.find((a) => a.id === op.type)!;
    assert.ok(actionHelp[op.type].example.length > 25, `${op.type}: practical example`);
    assert.equal(article.title, op.label);
    assert.deepEqual(
      article.fields?.map((f) => f.key),
      op.fields.map((f) => f.key),
    );
    for (const field of article.fields ?? []) {
      assert.ok(field.description.length > 30, `${op.type}.${field.key}: description`);
      for (const choice of field.choices ?? []) {
        assert.ok(field.description.includes(choice), `${op.type}.${field.key}: explain ${choice}`);
      }
    }
  }
});

test("guide search finds field terminology and use cases with category filtering", () => {
  assert.ok(searchGuide("payOriginalTeacher").some((a) => a.id === "session.replace"));
  assert.ok(searchGuide("fortnightly").some((a) => a.id === "plan.set"));
  assert.ok(searchGuide("parent payment", "Payments").some((a) => a.id === "receipt.shared"));
  assert.ok(searchGuide("historical correction").some((a) => a.id === "review"));
  assert.equal(searchGuide("nonexistent-article-xyz").length, 0);
  assert.ok(searchGuide("", "Teachers").every((a) => a.category === "Teachers"));
});
