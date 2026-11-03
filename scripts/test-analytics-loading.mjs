// Structural production-bundle checks; does not launch a browser or contact a backend.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
const dir = path.resolve("dist/client/assets");
const files = readdirSync(dir);
const find = (prefix) => {
  const value = files.find((f) => f.startsWith(prefix + "-") && f.endsWith(".js"));
  assert.ok(value, `Build missing ${prefix}`);
  return value;
};
const staff = find("StaffPortal"),
  analytics = find("AdminAnalytics"),
  chart = find("CashflowChart");
function imports(file) {
  const source = ts.createSourceFile(
    file,
    readFileSync(path.join(dir, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const statics = [],
    dynamics = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      statics.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      ts.isStringLiteral(node.arguments[0])
    )
      dynamics.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return { statics, dynamics };
}
function closure(start) {
  const seen = new Set();
  function walk(file) {
    if (seen.has(file)) return;
    seen.add(file);
    for (const dep of imports(file).statics) {
      const next = path.basename(dep);
      if (existsSync(path.join(dir, next))) walk(next);
    }
  }
  walk(start);
  return seen;
}
const initial = closure(staff);
assert.ok(!initial.has(analytics), "Analytics must not enter the staff startup dependency graph");
assert.ok(!initial.has(chart), "Cash-flow chart must not enter the staff startup dependency graph");
assert.ok(
  imports(staff).dynamics.some((f) => f.endsWith(analytics)),
  "Staff portal must lazy import Analytics",
);
assert.ok(
  imports(analytics).dynamics.some((f) => f.endsWith(chart)),
  "Chart must load separately from Analytics",
);
assert.ok(
  files.some((f) => f.startsWith("AdminAnalytics-") && f.endsWith(".css")),
  "Analytics CSS must be split",
);
const source = readFileSync("src/components/portal/StaffPortal.tsx", "utf8");
assert.equal(
  (source.match(/if \(demoMode \|\| analyticsActive\) return;/g) || []).length,
  2,
  "Analytics must skip both general workspace and homework reads",
);
assert.ok(source.includes('const analyticsActive = role === "admin" && active === "analytics"'));
console.log(
  "PASS: Analytics JS, chart, and CSS are split; neither JS chunk is in the staff startup import graph; workspace and homework reads are gated.",
);
