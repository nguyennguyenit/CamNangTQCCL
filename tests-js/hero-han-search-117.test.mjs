import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { buildLookupCorpus, searchLookupGroup } from "../js/unified-lookup.js";

const heroes = JSON.parse(await readFile(new URL("../data/heroes-dict.json", import.meta.url), "utf8"));
const tactics = JSON.parse(await readFile(new URL("../data/tactics.json", import.meta.url), "utf8"));

/** Bốn cách viết cũ trên main vẫn ra đúng tướng; tên chính (`chinese`) là chữ catalog. */
test("cách viết cũ 朱恆 / 諸葛璟 vẫn tìm thấy tướng, không phải tên chính", () => {
  const corpus = buildLookupCorpus({ heroes, tactics });
  const ids = (query) => searchLookupGroup(corpus, { group: "heroes", query, pageSize: 50 }).items.map((item) => item.id);
  assert.deepEqual(ids("朱恆"), ["hero:chu-hang"]);
  assert.deepEqual(ids("朱恒"), ["hero:chu-hang"]);
  assert.deepEqual(ids("諸葛璟"), ["hero:gia-cat-canh"]);
  assert.deepEqual(ids("诸葛璟"), ["hero:gia-cat-canh"]);
  const byId = Object.fromEntries(heroes.map((row) => [row.id, row]));
  assert.equal(byId["hero:chu-hang"].chinese, "朱桓");
  assert.equal(byId["hero:gia-cat-canh"].chinese, "諸葛瑾");
  assert.equal(byId["hero:chu-tuan"].chinese, "朱儁");
  assert.ok(byId["hero:chu-hang"].aliases.includes("朱恆"));
  assert.ok(byId["hero:chu-hang"].aliases.includes("朱恒"));
  assert.ok(byId["hero:gia-cat-canh"].aliases.includes("諸葛璟"));
  assert.ok(byId["hero:gia-cat-canh"].aliases.includes("诸葛璟"));
});
