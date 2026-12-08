// js/event-relay.js: sự kiện mang chữ người dùng gõ (`search`) là fail-closed trong relay: ghi nhận trước khi js/analytics.js
// nạp xong thì bỏ luôn, không xếp hàng, không phát lại, bất kể lựa chọn đồng ý lúc đó hay đổi sau (kể cả từ tab khác).
// Mỗi test nạp một bản relay mới (query khác nhau) để có hàng đợi riêng, trước khi analytics nạp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONSENT_STATE_PROPERTY, setConsent } from "../js/analytics.js";
import { createSearchTracker } from "../js/lookup-search-tracking.js";

let instance = 0;

/** Cửa sổ GA bật (đúng host, có gtag); `stored`/`applied` dựng sẵn lựa chọn như script <head> sau khi áp. */
function fakeWindow({ stored = null, applied = null } = {}) {
  const store = new Map();
  if (stored) store.set("analyticsConsent", JSON.stringify({ v: 1, choice: stored, at: Date.now() }));
  const calls = [];
  const win = {
    location: { hostname: "tqccl.com", pathname: "/tra-cuu/" },
    gtag: (...args) => calls.push(args),
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    document: { cookie: "" },
  };
  if (applied) win[CONSENT_STATE_PROPERTY] = applied;
  return { win, events: () => calls.filter(([kind]) => kind === "event").map(([, name, params]) => [name, params]) };
}

/** Relay mới cho cửa sổ `win`; trả `{ track, analyticsReady }` khi analytics.js chưa nạp xong vào relay này. */
async function freshRelay(win) {
  globalThis.window = win;
  instance += 1;
  return import(`../js/event-relay.js?consent-case=${instance}`);
}

const SEARCH = { search_term: "lưu bị", lookup_group: "heroes" };

for (const [label, state] of [
  ["chưa đồng ý", {}],
  ["đã từ chối", { stored: "denied", applied: "denied" }],
]) {
  test(`${label}: search ghi lúc đó không bị gửi khi Đồng ý trước lúc analytics.js nạp xong`, async () => {
    const { win, events } = fakeWindow(state);
    try {
      const { track, analyticsReady } = await freshRelay(win);
      track("search", SEARCH);
      track("donate_open");
      // Người dùng bấm Đồng ý (thanh đồng ý import tĩnh analytics.js) trong lúc import động của relay còn chờ.
      assert.equal(setConsent("granted", win), true);
      await analyticsReady;
      assert.deepEqual(events(), [["donate_open", {}]], "chỉ sự kiện không mang chữ tự do được flush");
      track("search", { search_term: "tào tháo", lookup_group: "heroes" });
      assert.deepEqual(events().at(-1), ["search", { search_term: "tào tháo", lookup_group: "heroes" }]);
      assert.equal(events().filter(([name]) => name === "search").length, 1, "từ khóa cũ không được phát lại");
    } finally {
      delete globalThis.window;
    }
  });
}

test("chưa đồng ý suốt: search không bao giờ được gửi, kể cả sau khi analytics.js nạp xong", async () => {
  const { win, events } = fakeWindow();
  try {
    const { track, analyticsReady } = await freshRelay(win);
    track("search", SEARCH);
    await analyticsReady;
    track("search", { search_term: "tào tháo", lookup_group: "heroes" });
    assert.deepEqual(events(), []);
  } finally {
    delete globalThis.window;
  }
});

test("đã đồng ý từ đầu: search trước khi analytics.js nạp xong bị bỏ, sự kiện khác vẫn xếp hàng; sau đó search gửi ngay", async () => {
  const { win, events } = fakeWindow({ stored: "granted", applied: "granted" });
  try {
    const { track, analyticsReady } = await freshRelay(win);
    const params = { filter: "season", filter_value: "s1" };
    track("search", SEARCH);
    track("filter_change", params);
    track("donate_open");
    params.filter_value = "đã-đổi-sau-khi-gọi";
    assert.deepEqual(events(), [], "chưa nạp xong thì còn trong hàng đợi");
    await analyticsReady;
    assert.deepEqual(events(), [
      ["filter_change", { filter: "season", filter_value: "s1" }],
      ["donate_open", {}],
    ]);
    track("search", SEARCH);
    assert.deepEqual(events().at(-1), ["search", SEARCH]);
  } finally {
    delete globalThis.window;
  }
});

test("search trước khi analytics.js sẵn sàng thì không có hit nào được gửi (tab khác từ chối rồi đồng ý lại)", async () => {
  // Tab này giữ cờ "granted"; tab khác ghi "denied" vào localStorage lúc người dùng gõ, rồi ghi lại "granted" trước khi
  // import động của relay xong. Từ khóa gõ lúc đã từ chối không được rời trình duyệt.
  const { win, events } = fakeWindow({ stored: "granted", applied: "granted" });
  const otherTab = (choice) => win.localStorage.setItem("analyticsConsent", JSON.stringify({ v: 1, choice, at: Date.now() }));
  try {
    const { track, analyticsReady } = await freshRelay(win);
    let fire;
    const tracker = createSearchTracker({ group: "tuong", report: track, setTimer: (fn) => ((fire = fn), 1) });
    otherTab("denied");
    tracker.input("gõ-lúc-đã-từ-chối");
    fire();
    otherTab("granted");
    await analyticsReady;
    assert.deepEqual(events(), []);
  } finally {
    delete globalThis.window;
  }
});
