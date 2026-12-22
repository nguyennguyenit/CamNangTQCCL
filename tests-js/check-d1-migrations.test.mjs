import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { appliedMigrationNames, compareMigrations, localMigrationNames } from "../scripts/check-d1-migrations.mjs";

const script = new URL("../scripts/check-d1-migrations.mjs", import.meta.url).pathname;
const wranglerJson = (names) => JSON.stringify([{ results: names.map((name, i) => ({ name, id: i + 1 })), success: true, meta: {} }]);

test("appliedMigrationNames đọc output `wrangler d1 execute --json`, sai dạng thì ném lỗi", () => {
  assert.deepEqual(appliedMigrationNames(wranglerJson(["0001_a.sql", "0002_b.sql"])), ["0001_a.sql", "0002_b.sql"]);
  for (const bad of ["{}", "[]", '[{"success":false,"results":[]}]', '[{"results":[{"id":1}]}]', '[{"error":"x"}]']) {
    assert.throws(() => appliedMigrationNames(bad), bad);
  }
  assert.throws(() => appliedMigrationNames("not json"));
});

test("compareMigrations: pending = chưa áp dụng, unknown = production có mà bản deploy không có", () => {
  assert.deepEqual(compareMigrations({ local: ["1.sql", "2.sql"], applied: ["1.sql", "2.sql"] }), { pending: [], unknown: [] });
  assert.deepEqual(compareMigrations({ local: ["1.sql", "2.sql", "3.sql"], applied: ["1.sql", "2.sql"] }), { pending: ["3.sql"], unknown: [] });
  assert.deepEqual(compareMigrations({ local: ["1.sql"], applied: ["1.sql", "2.sql"] }), { pending: [], unknown: ["2.sql"] });
});

test("localMigrationNames khớp đúng tập file .sql của community-worker/migrations", () => {
  const dir = new URL("../community-worker/migrations", import.meta.url).pathname;
  const names = localMigrationNames(dir);
  assert.ok(names.includes("0001_better_auth.sql") && names.includes("0012_community_season_catalog.sql"));
  assert.deepEqual(names, readdirSync(dir).filter((name) => name.endsWith(".sql")).sort());
});

test("CLI: exit 0 khi khớp; exit 1 khi pending, unknown hoặc JSON hỏng", () => {
  const dir = mkdtempSync(join(tmpdir(), "d1-migrations-"));
  const migrations = join(dir, "migrations");
  mkdirSync(migrations);
  for (const name of ["0001_a.sql", "0002_b.sql", "README.md"]) writeFileSync(join(migrations, name), "");
  const run = (json) => {
    const file = join(dir, "applied.json");
    writeFileSync(file, json);
    return spawnSync(process.execPath, [script, "--migrations-dir", migrations, "--applied-json", file], {
      encoding: "utf8",
      env: { ...process.env, GITHUB_STEP_SUMMARY: "" },
    });
  };
  assert.equal(run(wranglerJson(["0001_a.sql", "0002_b.sql"])).status, 0);
  const pending = run(wranglerJson(["0001_a.sql"]));
  assert.equal(pending.status, 1);
  assert.match(pending.stdout, /0002_b\.sql/);
  const unknown = run(wranglerJson(["0001_a.sql", "0002_b.sql", "0003_c.sql"]));
  assert.equal(unknown.status, 1);
  assert.match(unknown.stdout, /0003_c\.sql/);
  assert.equal(run('{"error":{"text":"Authentication error"}}').status, 1);
});
