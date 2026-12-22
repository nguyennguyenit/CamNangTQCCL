import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/community-worker-deploy.yml", import.meta.url), "utf8");
const steps = workflow.split(/\n(?= {6}- )/).filter((step) => step.startsWith("      - "));
const indexOf = (pattern) => steps.findIndex((step) => pattern.test(step));
const jobHeader = workflow.slice(workflow.indexOf("  deploy:\n"), workflow.indexOf("    steps:\n"));

test("community-worker deploy: typecheck → test → so migration D1 (chỉ đọc) → deploy, không bước nào bỏ qua lỗi", () => {
  const order = [
    indexOf(/run: pnpm run typecheck/),
    indexOf(/run: pnpm test/),
    indexOf(/wrangler d1 execute tqccl-community --remote --json[\s\\]*--command "SELECT name FROM d1_migrations/),
    indexOf(/wrangler deploy/),
  ];
  assert.ok(order.every((i) => i !== -1), `thiếu bước: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, `sai thứ tự: ${order}`);
  assert.doesNotMatch(workflow, /continue-on-error|\|\| true/);
  const check = steps[order[2]];
  assert.doesNotMatch(check, /^\s+if:/m);
  assert.match(check, /node \.\.\/scripts\/check-d1-migrations\.mjs --migrations-dir migrations --applied-json/);
  // `migrations list` chạy CREATE TABLE IF NOT EXISTS d1_migrations (một lệnh ghi); không dùng.
  assert.doesNotMatch(workflow, /^[^#\n]*wrangler d1 migrations list/m);
});

test("community-worker deploy: không tự áp migration lên D1 production", () => {
  assert.doesNotMatch(workflow, /migrations apply/);
  // Chỉ được nhắc lệnh trong comment hoặc chuỗi hướng dẫn (echo), không được chạy.
  assert.doesNotMatch(workflow, /^\s*(?:-\s*)?(?:run:\s*)?(?:pnpm (?:run )?db:migrate|pnpm exec wrangler d1 migrations apply)/m);
});

test("community-worker deploy: token chỉ ở bước cần, lấy từ secret riêng", () => {
  assert.doesNotMatch(jobHeader, /CLOUDFLARE_API_TOKEN/, "token không được đặt ở env cấp job");
  const withToken = steps.filter((step) => /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_WORKERS_API_TOKEN \}\}/.test(step));
  assert.deepEqual(
    withToken.map((step) => step.match(/- name: (.+)/)?.[1]),
    ["Require Cloudflare token", "Check D1 migrations", "Deploy Worker"],
  );
  assert.equal((workflow.match(/secrets\./g) ?? []).length, 3);
});

test("community-worker deploy: tip của main, không huỷ deploy đang chạy, có công tắc tắt tự deploy", () => {
  assert.match(workflow, /ref: main/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /push:\n {4}branches: \[main\]\n {4}paths:\n(?: {6}- "[^"]+"\n)*? {6}- "community-worker\/\*\*"/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(jobHeader, /if: github\.event_name == 'workflow_dispatch' \|\| vars\.COMMUNITY_WORKER_AUTODEPLOY != 'off'/);
});
