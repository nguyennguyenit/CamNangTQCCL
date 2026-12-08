import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const text = readFileSync(new URL("../.github/workflows/community-worker-gate.yml", import.meta.url), "utf8");

/** Danh sách `paths` dưới `on.<event>` (đọc theo chữ: repo không có YAML parser; event ở cột 2, `paths:` ở cột 4). */
function pathsOf(event) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line === `  ${event}:`);
  assert.notEqual(start, -1, `thiếu on.${event}`);
  const out = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= 2) break;
    const match = line.match(/^\s+- "?([^"\n]+)"?\s*$/);
    if (match) out.push(match[1]);
  }
  return out;
}

test("community-worker gate: push lên main theo dõi đủ mọi đầu vào mà pull_request theo dõi (#105)", () => {
  const pr = pathsOf("pull_request");
  const push = pathsOf("push");
  for (const path of ["community-worker/**", "js/recruit-tracker-store.js", "tsconfig.json", "package-lock.json", ".node-version"]) {
    assert.ok(pr.includes(path), `pull_request.paths thiếu ${path}`);
  }
  assert.deepEqual(pr.filter((path) => !push.includes(path)), [], "push.paths thiếu đầu vào có ở pull_request.paths");
});
