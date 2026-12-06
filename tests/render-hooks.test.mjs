import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

// A hook declared after an early return changes the hook count between the first render and a
// later one. React throws (#310, "Rendered more hooks than during the previous render") and the
// page renders nothing: that is how every online game route went blank in production while the
// whole suite passed. tests/render-smoke.test.mjs renders each route, which catches the crash;
// this test catches the cause in every file before it is even committed.

const root = new URL("../src/", import.meta.url).pathname;

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (path.endsWith(".tsx") || path.endsWith(".ts")) out.push(path);
  }
  return out;
}

const hookName = /^use[A-Z]\w*$/;

function containsHookCall(node, sourceFile) {
  let found = null;
  const visit = (child) => {
    if (found) return;
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression) && hookName.test(child.expression.text)) {
      found = child.expression.text;
      return;
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

function returnsEarly(statement) {
  if (ts.isReturnStatement(statement)) return true;
  if (ts.isIfStatement(statement)) {
    const then = statement.thenStatement;
    if (ts.isReturnStatement(then)) return true;
    if (ts.isBlock(then)) return then.statements.some((s) => ts.isReturnStatement(s));
  }
  return false;
}

/** Hook calls that sit at a function body's top level below an early return in that same body. */
export function hooksBelowEarlyReturn(fileName, source) {
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const findings = [];

  const checkBody = (body) => {
    const statements = [...body.statements];
    // The trailing statement is the rendered result; only statements after an early return and
    // before the end matter, so a final `return <jsx/>` is not itself a violation.
    const last = statements[statements.length - 1];
    let earlyAt = -1;
    for (let i = 0; i < statements.length; i += 1) {
      const statement = statements[i];
      if (statement === last) break;
      if (returnsEarly(statement)) { earlyAt = i; break; }
    }
    if (earlyAt < 0) return;
    // A hook inside the early-return branch itself is the same bug from the other side: it runs on
    // the loading render and not on the loaded one, so the hook count changes either way.
    const branch = statements[earlyAt];
    const branchHook = ts.isIfStatement(branch) ? containsHookCall(branch.thenStatement, sourceFile) : null;
    if (branchHook) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(branch.getStart(sourceFile));
      findings.push({ line: line + 1, hook: branchHook, returnLine: line + 1, text: branch.getText(sourceFile).split("\n")[0].slice(0, 80), inBranch: true });
    }
    for (let i = earlyAt + 1; i < statements.length; i += 1) {
      const hook = containsHookCall(statements[i], sourceFile);
      if (hook) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(statements[i].getStart(sourceFile));
        const { line: returnLine } = sourceFile.getLineAndCharacterOfPosition(statements[earlyAt].getStart(sourceFile));
        findings.push({ line: line + 1, hook, returnLine: returnLine + 1, text: statements[i].getText(sourceFile).split("\n")[0].slice(0, 80) });
      }
    }
  };

  const visit = (node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node)) && node.body && ts.isBlock(node.body)) {
      checkBody(node.body);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return findings;
}

test("the detector flags a hook moved below an early return", () => {
  const broken = [
    "export function Page() {",
    "  const [x] = useState(0);",
    "  if (loading) return <p>loading</p>;",
    "  useEffect(() => {}, []);",
    "  return <p>{x}</p>;",
    "}",
  ].join("\n");
  const found = hooksBelowEarlyReturn("probe.tsx", broken);
  assert.equal(found.length, 1, "expected the moved useEffect to be flagged");
  assert.equal(found[0].hook, "useEffect");
  assert.equal(found[0].line, 4);
});

test("the detector ignores a hook above the early return and a return inside a callback", () => {
  const fine = [
    "export function Page() {",
    "  const [x] = useState(0);",
    "  useEffect(() => {}, []);",
    "  if (!x) return <p>none</p>;",
    "  const go = () => { if (!x) return; console.log(1); };",
    "  return <p onClick={go}>{x}</p>;",
    "}",
  ].join("\n");
  assert.deepEqual(hooksBelowEarlyReturn("probe.tsx", fine), []);
});

test("no component in src declares a hook below an early return", () => {
  const problems = [];
  for (const file of walk(root)) {
    const findings = hooksBelowEarlyReturn(file, readFileSync(file, "utf8"));
    for (const f of findings) {
      problems.push(
        f.inBranch
          ? `${relative(root, file)}:${f.line} ${f.hook} runs only inside the early-return branch on line ${f.returnLine} - ${f.text}`
          : `${relative(root, file)}:${f.line} ${f.hook} sits below the early return on line ${f.returnLine} - ${f.text}`,
      );
    }
  }
  assert.deepEqual(problems, [], `a hook below an early return crashes the page on its second render:\n${problems.join("\n")}`);
});
