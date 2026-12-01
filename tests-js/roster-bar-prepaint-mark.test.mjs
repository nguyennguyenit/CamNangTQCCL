// Dự đoán kho trước khi vẽ (`rosterPrepaintMark`, script bảo vệ của Đội chuẩn) phải ra cùng kết luận "có kho / chưa có kho" với
// `readOwnedRoster` mà app.js dùng khi kho tới; lệch thì thanh kho dựng sẵn sai dạng và danh sách bị đẩy (#181).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { rosterPrepaintMark } from "../src/lib/roster-bar-prepaint-mark.js";
import { ssrStaleGuardScript } from "../src/lib/team-section-ssr.js";
import { readOwnedRoster } from "../js/roster-list-coverage.js";
import { CLOUD_STORAGE_KEY, MAIN_BOX_ID, emptyCloudState, mergeLocal } from "../js/roster-cloud-store.js";
import { createRosterIdResolver } from "../js/roster-id-resolve.js";
import { ROSTER_SCAN_STORAGE_KEY } from "../js/roster-scan-state.js";

const SESSION_KEY = "tqccl:community-session";
const KEYS = { session: SESSION_KEY, cloud: CLOUD_STORAGE_KEY, scan: ROSTER_SCAN_STORAGE_KEY, mainBox: MAIN_BOX_ID, sortKey: "xep", sortValue: "de-rap" };
const USER = "u-alice";
const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const dicts = { heroesDict: read("data/heroes-dict.json"), tacticsDict: read("data/tactics.json") };
const hero = dicts.heroesDict.find((row) => row?.viet)?.viet;
const scan = { ownedHeroes: [{ name: hero }], ownedTactics: [], lockedTeams: [], confirmed: true };
const cloudOf = (state) => JSON.stringify({ userId: state.userId, cursor: state.cursor, pulledKinds: state.pulledKinds, records: state.records, dirty: state.dirty, rejected: state.rejected });
const { state: cloudState } = mergeLocal(emptyCloudState(USER), { ...scan, tacticOverrides: [] }, createRosterIdResolver(dicts), { now: 1_700_000_000_000 });
const deletedCloud = { ...cloudState, records: Object.fromEntries(Object.entries(cloudState.records).map(([key, record]) => [key, record.kind === "owned" ? { ...record, deleted: true } : record])) };

const storageOf = (entries) => ({ getItem: (key) => (Object.hasOwn(entries, key) ? entries[key] : null) });

test("dấu dựng sẵn của thanh kho khớp kết luận có kho / chưa có kho của readOwnedRoster", () => {
  const cases = [
    ["máy trống", {}],
    ["khách có kho local", { [ROSTER_SCAN_STORAGE_KEY]: JSON.stringify(scan) }],
    ["khách, kho local chỉ có tên rỗng", { [ROSTER_SCAN_STORAGE_KEY]: JSON.stringify({ ownedHeroes: [{ name: "  " }], ownedTactics: [] }) }],
    ["khách, kho local hỏng", { [ROSTER_SCAN_STORAGE_KEY]: "{không phải JSON" }],
    ["khách, chỉ có cache cloud còn sót", { [CLOUD_STORAGE_KEY]: cloudOf(cloudState) }],
    ["đăng nhập, có cache cloud", { [SESSION_KEY]: "1", [CLOUD_STORAGE_KEY]: cloudOf(cloudState) }],
    ["đăng nhập, cache cloud chỉ còn bản xoá", { [SESSION_KEY]: "1", [CLOUD_STORAGE_KEY]: cloudOf(deletedCloud) }],
    ["đăng nhập, chỉ có kho local", { [SESSION_KEY]: "1", [ROSTER_SCAN_STORAGE_KEY]: JSON.stringify(scan) }],
    ["đăng nhập, cache cloud hỏng", { [SESSION_KEY]: "1", [CLOUD_STORAGE_KEY]: "{không phải JSON" }],
  ];
  for (const [label, entries] of cases) {
    const storage = storageOf(entries);
    const signed = Object.hasOwn(entries, SESSION_KEY);
    const owned = readOwnedRoster(storage, { userId: signed ? USER : null }) !== null;
    const expected = owned ? (signed ? "ready cloud" : "ready") : (signed ? "signed" : "");
    assert.equal(rosterPrepaintMark(storage, "", KEYS), expected, label);
  }
});

test("dấu dựng sẵn ghi `sorted` khi URL sắp theo kho, chỉ với máy có kho; storage bị chặn thì giữ bản mặc định", () => {
  const owned = storageOf({ [ROSTER_SCAN_STORAGE_KEY]: JSON.stringify(scan) });
  assert.equal(rosterPrepaintMark(owned, "?kho=rap-duoc&xep=de-rap", KEYS), "ready sorted");
  assert.equal(rosterPrepaintMark(owned, "?xep=khac", KEYS), "ready");
  assert.equal(rosterPrepaintMark(storageOf({}), "?xep=de-rap", KEYS), "");
  assert.equal(rosterPrepaintMark({ getItem: () => { throw new Error("SecurityError"); } }, "", KEYS), "");
});

/** Chạy script bảo vệ thật của `section` (chuỗi inline trong HTML dựng sẵn) trên storage giả; trả `data-ssr-roster` nó gắn lên mount. */
function guardRosterMark(section, entries, search = "") {
  const mount = { dataset: {} };
  vm.runInNewContext(ssrStaleGuardScript(section), {
    URLSearchParams,
    URL,
    location: { search, pathname: "/doi-chuan/", href: `https://tqccl.com/doi-chuan/${search}` },
    history: { state: null },
    localStorage: storageOf(entries),
    sessionStorage: { getItem: () => null },
    document: { getElementById: (id) => (id === `section-${section}` ? mount : null) },
  });
  return mount.dataset.ssrRoster;
}

test("script bảo vệ thật của Đội chuẩn (mã của rosterPrepaintMark chèn inline, khoá storage do build truyền) gắn đúng dấu kho; Đội khác không gắn", () => {
  const local = { [ROSTER_SCAN_STORAGE_KEY]: JSON.stringify(scan) };
  assert.equal(guardRosterMark("team-chuan", {}), undefined, "máy trống: bản dựng sẵn mặc định, không dấu");
  assert.equal(guardRosterMark("team-chuan", local), "ready");
  assert.equal(guardRosterMark("team-chuan", local, "?kho=rap-duoc&xep=de-rap"), "ready sorted");
  assert.equal(guardRosterMark("team-chuan", { [SESSION_KEY]: "1", [CLOUD_STORAGE_KEY]: cloudOf(cloudState) }), "ready cloud");
  assert.equal(guardRosterMark("team-chuan", { [SESSION_KEY]: "1" }), "signed");
  assert.equal(guardRosterMark("team-khac", local), undefined);
});
