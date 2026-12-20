import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const text = readFileSync(new URL("../.github/workflows/community-worker-gate.yml", import.meta.url), "utf8");

/**
 * Danh sách `paths` dưới `on.<event>` (đọc theo chữ: repo không có YAML parser; event ở cột 2, `paths:` ở cột 4).
 * Chỉ lấy item của block `paths`, bỏ list khác cùng event (`branches`, `paths-ignore`, …).
 */
function pathsOf(source, event) {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line === `  ${event}:`);
  assert.notEqual(start, -1, `thiếu on.${event}`);
  const out = [];
  let inPaths = false;
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "" || /^\s*#/.test(line)) continue;
    const indent = line.search(/\S/);
    if (indent <= 2) break;
    if (indent === 4) {
      inPaths = /^ {4}paths:\s*$/.test(line);
      continue;
    }
    if (!inPaths) continue;
    const match = line.match(/^\s+-\s+(?:"([^"]+)"|'([^']+)'|([^#\n]+?))\s*(?:#.*)?$/);
    assert.ok(match, `paths item không đọc được: ${line}`);
    out.push((match[1] ?? match[2] ?? match[3]).trim());
  }
  return out;
}

/** Đổi một mẫu lọc path GitHub Actions thành regex: `*` không khớp `/`, `**` khớp mọi ký tự, `?`/`+` lượng từ ký tự trước. */
function githubPatternToRegExp(pattern) {
  let source = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "*") {
      if (pattern[i + 1] === "*") {
        source += ".*";
        i += 1;
      } else {
        source += "[^/]*";
      }
      continue;
    }
    if (char === "?") {
      source += "?";
      continue;
    }
    if (char === "+") {
      source += "+";
      continue;
    }
    if (char === "[") {
      const end = pattern.indexOf("]", i + 1);
      assert.notEqual(end, -1, `mẫu paths thiếu ']': ${pattern}`);
      source += pattern.slice(i, end + 1);
      i = end;
      continue;
    }
    source += /[\\^$+.()|{}]/.test(char) ? `\\${char}` : char;
  }
  return new RegExp(`${source}$`);
}

function patternMatches(file, pattern) {
  return githubPatternToRegExp(pattern).test(file);
}

/**
 * Một file có được `paths` nhận không. GitHub xét lần lượt: mẫu dương khớp thì nhận, mẫu `!` khớp thì loại,
 * mẫu dương khớp sau đó thì nhận lại. Không mẫu nào khớp thì file không kích hoạt workflow.
 */
function pathIncluded(file, patterns) {
  let included = false;
  for (const raw of patterns) {
    const negated = raw.startsWith("!");
    const pattern = negated ? raw.slice(1) : raw;
    if (patternMatches(file, pattern)) included = !negated;
  }
  return included;
}

/** File đại diện cho một mẫu, kể cả glob phủ định, để so phủ giữa pull_request và push. */
function samplesOf(pattern) {
  const raw = pattern.startsWith("!") ? pattern.slice(1) : pattern;
  if (raw.endsWith("/**")) {
    const root = raw.slice(0, -3);
    return [`${root}/probe-file`, `${root}/nested/probe-file`];
  }
  if (raw.includes("*") || raw.includes("?") || raw.includes("+") || raw.includes("[")) {
    return [raw.replaceAll("**", "probe").replaceAll("*", "probe")];
  }
  return [raw];
}

const MANDATORY_INPUTS = [
  "community-worker/src/index.ts",
  "js/recruit-tracker-store.js",
  "tsconfig.json",
  "pnpm-lock.yaml",
  ".node-version",
];

function trackedFiles() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
}

/** File PR nhận mà push bỏ: file bắt buộc, file git đang theo dõi, mẫu PR, và đại diện từng glob phủ định của push. */
function uncoveredPushInputs(pr, push, files = trackedFiles()) {
  const candidates = new Set([...MANDATORY_INPUTS, ...files]);
  for (const pattern of pr) {
    for (const sample of samplesOf(pattern)) candidates.add(sample);
  }
  for (const pattern of push.filter((entry) => entry.startsWith("!"))) {
    for (const sample of samplesOf(pattern)) candidates.add(sample);
  }
  return [...candidates].filter((file) => pathIncluded(file, pr) && !pathIncluded(file, push)).sort();
}

test("community-worker gate: push lên main theo dõi đủ mọi đầu vào mà pull_request theo dõi (#105)", () => {
  const pr = pathsOf(text, "pull_request");
  const push = pathsOf(text, "push");
  for (const file of MANDATORY_INPUTS) {
    assert.ok(pathIncluded(file, pr), `pull_request.paths không phủ ${file}`);
    assert.ok(pathIncluded(file, push), `push.paths không phủ ${file}`);
  }
  assert.deepEqual(uncoveredPushInputs(pr, push), [], "push.paths thiếu đầu vào có ở pull_request.paths");
});

test("push phủ định subtree nguồn Worker thì coverage #105 phải đỏ (#210)", () => {
  const mutant = text.replace(
    '  push:\n    branches: [main]\n    paths:\n      - "community-worker/**"\n',
    '  push:\n    branches: [main]\n    paths:\n      - "community-worker/**"\n      - "!community-worker/src/**"\n',
  );
  assert.notEqual(mutant, text, "không gắn được mutant !community-worker/src/** vào push.paths");
  const uncovered = uncoveredPushInputs(pathsOf(mutant, "pull_request"), pathsOf(mutant, "push"));
  assert.ok(
    uncovered.includes("community-worker/src/index.ts"),
    `coverage phải bắt community-worker/src/index.ts, nhận được: ${uncovered.join(", ")}`,
  );
});

test("parser paths chỉ đọc block paths, bỏ list khác dưới on.<event> (#210)", () => {
  const fixture = [
    "on:",
    "  pull_request:",
    "    branches:",
    "      - main",
    "      - develop",
    "    paths:",
    '      - "community-worker/**"',
    "      - js/recruit-tracker-store.js",
    "    paths-ignore:",
    '      - "docs/**"',
    "  push:",
    "    branches:",
    "      - main",
    "    paths:",
    '      - "community-worker/**"',
    '      - "!community-worker/docs/**"',
    "",
  ].join("\n");
  assert.deepEqual(pathsOf(fixture, "pull_request"), ["community-worker/**", "js/recruit-tracker-store.js"]);
  assert.deepEqual(pathsOf(fixture, "push"), ["community-worker/**", "!community-worker/docs/**"]);
});

test("paths phủ định: !pattern loại file đã khớp mẫu dương, mẫu dương sau đó nhận lại (#210)", () => {
  const excludeDocs = ["community-worker/**", "!community-worker/docs/**"];
  assert.equal(pathIncluded("community-worker/src/index.ts", excludeDocs), true);
  assert.equal(pathIncluded("community-worker/docs/readme.md", excludeDocs), false);
  assert.equal(pathIncluded("js/recruit-tracker-store.js", excludeDocs), false);

  const reincluded = ["community-worker/**", "!community-worker/docs/**", "community-worker/docs/keep.md"];
  assert.equal(pathIncluded("community-worker/docs/keep.md", reincluded), true);
  assert.equal(pathIncluded("community-worker/docs/readme.md", reincluded), false);

  const excludeThenBroader = ["community-worker/**", "!community-worker/**", "community-worker/src/**"];
  assert.equal(pathIncluded("community-worker/src/index.ts", excludeThenBroader), true);
  assert.equal(pathIncluded("community-worker/migrations/0001.sql", excludeThenBroader), false);
});
