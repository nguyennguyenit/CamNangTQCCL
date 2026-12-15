import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/community-worker-deploy.yml", import.meta.url), "utf8");
const steps = workflow.split(/\n(?= {6}- )/).filter((step) => step.startsWith("      - "));
const indexOf = (pattern) => steps.findIndex((step) => pattern.test(step));

test("community-worker deploy: typecheck → test → kiểm migration D1 → deploy, không bước nào bỏ qua lỗi", () => {
  const order = [
    indexOf(/run: pnpm run typecheck/),
    indexOf(/run: pnpm test/),
    indexOf(/wrangler d1 migrations list tqccl-community --remote/),
    indexOf(/wrangler deploy/),
  ];
  assert.ok(order.every((i) => i !== -1), `thiếu bước: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, `sai thứ tự: ${order}`);
  assert.doesNotMatch(workflow, /continue-on-error|\|\| true/);
  assert.doesNotMatch(steps[order[2]], /^\s+if:/m);
  assert.match(steps[order[2]], /grep -q "No migrations to apply"/);
});

test("community-worker deploy: không tự áp migration lên D1 production", () => {
  assert.doesNotMatch(workflow, /migrations apply/);
  // Chỉ được nhắc lệnh trong comment hoặc chuỗi hướng dẫn (echo), không được chạy.
  assert.doesNotMatch(workflow, /^\s*(?:-\s*)?(?:run:\s*)?(?:pnpm (?:run )?db:migrate|pnpm exec wrangler d1 migrations apply)/m);
});

test("community-worker deploy: token lấy từ secret riêng, build tip của main, không huỷ deploy đang chạy", () => {
  assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_WORKERS_API_TOKEN \}\}/);
  assert.match(workflow, /ref: main/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /push:\n {4}branches: \[main\]\n {4}paths:\n(?: {6}- "[^"]+"\n)*? {6}- "community-worker\/\*\*"/);
  assert.match(workflow, /workflow_dispatch:/);
});
