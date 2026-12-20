#!/usr/bin/env node
// So migration D1 đã áp dụng trên production với file trong `community-worker/migrations/` của bản sắp deploy.
// Dùng trong .github/workflows/community-worker-deploy.yml, trước `wrangler deploy`. Chỉ ĐỌC: danh sách đã áp dụng lấy
// bằng `wrangler d1 execute --json --command "SELECT name FROM d1_migrations ORDER BY id"` (không dùng
// `wrangler d1 migrations list`, vì lệnh đó chạy `CREATE TABLE IF NOT EXISTS d1_migrations` trước).
// Dừng (exit 1) khi:
//   - pending: file migration có trong bản deploy nhưng production chưa áp dụng (Worker mới có thể cần schema mới);
//   - unknown: production đã áp dụng migration mà bản deploy không có (thường là đang giữa quy trình migration làm tay
//     từ một branch; deploy Worker cũ lúc này có thể chạy trên schema mới, ví dụ migration phá bỏ như 0012);
//   - JSON của wrangler không đúng dạng mong đợi.
// Cách dùng: node scripts/check-d1-migrations.mjs --migrations-dir community-worker/migrations --applied-json <file>
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Tên migration đã áp dụng từ output `wrangler d1 execute --json`; ném lỗi nếu sai dạng. */
export function appliedMigrationNames(output) {
  const data = typeof output === "string" ? JSON.parse(output) : output;
  if (!Array.isArray(data) || data.length === 0) throw new Error("output wrangler không phải mảng kết quả");
  const names = [];
  for (const result of data) {
    if (!result || result.success === false || !Array.isArray(result.results)) {
      throw new Error("output wrangler thiếu `results` hoặc báo không thành công");
    }
    for (const row of result.results) {
      if (!row || typeof row.name !== "string" || row.name === "") throw new Error("hàng d1_migrations thiếu `name`");
      names.push(row.name);
    }
  }
  return names;
}

/** `pending`: có trong local, chưa áp dụng. `unknown`: đã áp dụng, local không có. Giữ thứ tự đầu vào. */
export function compareMigrations({ local, applied }) {
  const appliedSet = new Set(applied);
  const localSet = new Set(local);
  return {
    pending: local.filter((name) => !appliedSet.has(name)),
    unknown: applied.filter((name) => !localSet.has(name)),
  };
}

export function localMigrationNames(dir) {
  return readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
}

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1 || !process.argv[index + 1]) throw new Error(`thiếu ${name}`);
  return process.argv[index + 1];
}

function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}

function main() {
  let result;
  try {
    const local = localMigrationNames(arg("--migrations-dir"));
    const applied = appliedMigrationNames(readFileSync(arg("--applied-json"), "utf8"));
    result = compareMigrations({ local, applied });
    console.log(`migration local: ${local.length}, đã áp dụng trên production: ${applied.length}`);
  } catch (error) {
    console.error(`::error::Không đọc được danh sách migration D1: ${error.message}. Không deploy.`);
    summary(["### Dừng deploy: không đọc được danh sách migration D1", "", String(error.message)]);
    process.exit(1);
  }
  const { pending, unknown } = result;
  if (pending.length === 0 && unknown.length === 0) {
    console.log("D1 production khớp migration của bản deploy.");
    return;
  }
  const lines = ["### Dừng deploy: migration D1 production không khớp bản deploy", ""];
  if (pending.length) {
    lines.push("Chưa áp dụng trên production:", "", ...pending.map((name) => `- \`${name}\``), "");
  }
  if (unknown.length) {
    lines.push("Production đã áp dụng nhưng bản deploy không có (đang giữa quy trình migration làm tay?):", "",
      ...unknown.map((name) => `- \`${name}\``), "");
  }
  lines.push("Làm theo mục \"Deploy Worker\" trong docs/community-worker.md rồi chạy lại workflow.");
  summary(lines);
  for (const line of lines) if (line) console.log(line);
  console.error("::error::Migration D1 production không khớp bản deploy; không deploy.");
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
