import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { ANALYTICS_CONFIG } from "../js/config.js";
import {
  CONSENT_STATE_PROPERTY,
  CONSENT_STORAGE_KEY,
  CONSENT_TTL_MS,
  CONSENT_VERSION,
  applyConsent,
  deleteAnalyticsCookies,
  getConsent,
  isAdminPath,
  isAnalyticsEnabled,
  parseStoredConsent,
  sanitizeParams,
  setConsent,
  track,
} from "../js/analytics.js";
import { initConsentBanner } from "../js/consent-banner.js";
import { ANALYTICS_LOADER_CONFIG, ANALYTICS_LOADER_SCRIPT } from "../src/lib/analytics-loader.ts";

const ID = ANALYTICS_CONFIG.measurementId;
const NOW = 1_800_000_000_000;

/**
 * Cửa sổ giả: location + localStorage (có thể chặn) + document.cookie có jar thật + head ghi lại script được thêm.
 * `applied: 'granted'` dựng trạng thái mà script <head> để lại khi đã cấp quyền từ lựa chọn đã lưu.
 */
function fakeWindow(url, { stored = null, gtag = false, failStorage = false, cookies = {}, applied = null } = {}) {
  const { hostname, pathname, href } = new URL(url);
  const store = new Map(stored === null ? [] : [[CONSENT_STORAGE_KEY, stored]]);
  const jar = new Map(Object.entries(cookies));
  const cookieWrites = [];
  const calls = [];
  const win = {
    location: { hostname, pathname, href },
    localStorage: {
      getItem(key) {
        if (failStorage) throw new Error("storage blocked");
        return store.get(key) ?? null;
      },
      setItem(key, value) {
        if (failStorage) throw new Error("storage blocked");
        store.set(key, value);
      },
      removeItem(key) {
        if (failStorage) throw new Error("storage blocked");
        store.delete(key);
      },
    },
    document: {
      get cookie() {
        return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
      },
      set cookie(line) {
        cookieWrites.push(line);
        const [pair] = line.split(";");
        const name = pair.split("=")[0].trim();
        if (/expires=Thu, 01 Jan 1970/u.test(line)) jar.delete(name);
        else jar.set(name, pair.split("=")[1] ?? "");
      },
      head: {
        appended: [],
        appendChild(node) {
          this.appended.push(node);
          return node;
        },
      },
      createElement: (tag) => ({ tag, async: false, src: "" }),
    },
  };
  if (gtag) win.gtag = (...args) => calls.push(args);
  if (applied) win[CONSENT_STATE_PROPERTY] = applied;
  return { win, store, jar, cookieWrites, calls };
}

/** Chạy hàm với `window` toàn cục giả (track/isAnalyticsEnabled mặc định đọc `window`). */
function withWindow(win, run) {
  globalThis.window = win;
  try {
    return run();
  } finally {
    delete globalThis.window;
  }
}

const json = (value) => JSON.parse(JSON.stringify(value));

test("parseStoredConsent chỉ nhận lựa chọn đúng phiên bản, đúng giá trị và còn hạn 12 tháng", () => {
  const parse = (value) => parseStoredConsent(typeof value === "string" ? value : JSON.stringify(value), NOW, CONSENT_TTL_MS, CONSENT_VERSION);
  assert.equal(parse({ v: 1, choice: "granted", at: NOW }), "granted");
  assert.equal(parse({ v: 1, choice: "denied", at: NOW - 1000 }), "denied");
  assert.equal(parse({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS }), "granted", "đúng mốc hạn vẫn hợp lệ");
  assert.equal(parse({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS - 1 }), null, "quá 12 tháng thì hỏi lại");
  assert.equal(CONSENT_TTL_MS, 365 * 24 * 60 * 60 * 1000);
  assert.equal(parse({ v: 2, choice: "granted", at: NOW }), null);
  assert.equal(parse({ v: 1, choice: "maybe", at: NOW }), null);
  assert.equal(parse({ v: 1, choice: "granted" }), null);
  assert.equal(parse({ v: 1, choice: "granted", at: "hôm qua" }), null);
  for (const raw of ["{hỏng", "null", "[]", '"granted"', "123"]) assert.equal(parse(raw), null, raw);
  assert.equal(parseStoredConsent(null, NOW, CONSENT_TTL_MS, CONSENT_VERSION), null);
  assert.equal(parseStoredConsent(undefined, NOW, CONSENT_TTL_MS, CONSENT_VERSION), null);
});

test("isAdminPath nhận /quan-tri/ ở mọi locale và chỉ chúng", () => {
  for (const path of ["/quan-tri/", "/quan-tri", "/quan-tri/x", "/zh/quan-tri/", "/zh/quan-tri", "/ja/quan-tri/", "/ja/quan-tri/y/"]) {
    assert.equal(isAdminPath(path), true, path);
  }
  for (const path of ["/", "/zh/", "/doi-chuan/", "/quan-tri-vien/", "/zh/doi-chuan/quan-tri/", "/ja/", "", null, undefined]) {
    assert.equal(isAdminPath(path), false, String(path));
  }
});

test("isAnalyticsEnabled cần đúng host, không phải trang quản trị và gtag đã được dựng", () => {
  const enabled = (url, gtag = true) => isAnalyticsEnabled(fakeWindow(url, { gtag }).win);
  assert.equal(enabled("https://tqccl.com/doi-chuan/"), true);
  assert.equal(enabled("https://tqccl.com/doi-chuan/", false), false);
  for (const host of ["localhost", "127.0.0.1", "tqccl.pages.dev", "www.tqccl.com", "preview.tqccl.pages.dev", "tqccl.com.evil.test"]) {
    assert.equal(enabled(`https://${host}/doi-chuan/`), false, host);
  }
  for (const path of ["/quan-tri/", "/zh/quan-tri/", "/ja/quan-tri/"]) assert.equal(enabled(`https://tqccl.com${path}`), false, path);
  assert.equal(isAnalyticsEnabled(null), false);
  assert.equal(isAnalyticsEnabled(undefined), false);
  assert.equal(isAnalyticsEnabled({}), false);
});

test("track import được trong Node và là no-op khi không có window", () => {
  assert.equal(typeof window, "undefined");
  assert.doesNotThrow(() => track("search", { search_term: "x" }));
});

test("track chỉ gửi sự kiện search khi đã đồng ý; sự kiện khác đi khi chưa chọn hoặc từ chối, không đi khi storage không đọc được hay sau khi hết hạn", () => {
  const send = (options, name, params) => {
    const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, ...options });
    withWindow(page.win, () => track(name, params));
    return page.calls;
  };
  const search = { search_term: "kiếm", lookup_group: "heroes" };
  const content = { content_type: "heroes", content_id: "hero:ma-sieu" };
  const states = {
    "chưa chọn": {},
    "từ chối": { stored: JSON.stringify({ v: 1, choice: "denied", at: Date.now() }) },
    "sai phiên bản": { stored: JSON.stringify({ v: 2, choice: "granted", at: Date.now() }) },
    "dữ liệu hỏng": { stored: "{hỏng" },
  };
  for (const [label, options] of Object.entries(states)) {
    assert.deepEqual(send(options, "search", search), [], `search bị bỏ khi ${label}`);
    assert.deepEqual(send(options, "select_content", content), [["event", "select_content", content]], `sự kiện khác vẫn đi khi ${label}`);
  }
  // Storage không đọc được: không có "granted" đã lưu đọc được, không sự kiện nào đi.
  assert.deepEqual(send({ failStorage: true }, "search", search), [], "search bị bỏ khi storage bị chặn");
  assert.deepEqual(send({ failStorage: true }, "select_content", content), [], "sự kiện khác cũng bị bỏ khi storage bị chặn");
  assert.deepEqual(send({ stored: grant() }, "search", search), [["event", "search", search]], "đã đồng ý thì search đi");
  const expired = { stored: grant(Date.now() - CONSENT_TTL_MS - 60_000) };
  const revoked = [["consent", "update", { analytics_storage: "denied" }]];
  assert.deepEqual(send(expired, "search", search), revoked, "search hết hạn không gửi chữ, chỉ thu hồi");
  assert.deepEqual(send(expired, "select_content", content), revoked, "sự kiện khác cũng không đi sau khi hết hạn");
});

test("B07 (#205 vòng 4): đọc storage ném lỗi thì không có hit nào (search lẫn feedback) và gtag đang granted bị hạ", () => {
  const variants = {
    // Tab khác đã ghi denied; tab này đọc ném lỗi (ghi/xoá vẫn được).
    "đọc ném lỗi": (page) => {
      page.win.localStorage.getItem = () => {
        throw Object.assign(new Error("blocked"), { name: "SecurityError" });
      };
    },
    "storage bị chặn hoàn toàn": null,
  };
  for (const applied of [null, "granted"]) {
    for (const [label, breakRead] of Object.entries(variants)) {
      const name = `gtag=${applied}/${label}`;
      const stored = JSON.stringify({ v: 1, choice: "denied", at: Date.now() });
      const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, applied, stored, failStorage: !breakRead });
      breakRead?.(page);
      withWindow(page.win, () => {
        track("feedback", { feedback_type: "bug" });
        track("search", { search_term: "synthetic-test" });
        track("select_content", { content_type: "heroes", content_id: "hero:ma-sieu" });
      });
      assert.deepEqual(page.calls.filter(([kind]) => kind === "event"), [], `${name}: không có hit nào`);
      assert.notEqual(page.win[CONSENT_STATE_PROPERTY], "granted", `${name}: gtag không giữ granted`);
      assert.equal(getConsent(page.win), null, `${name}: getConsent trả null`);
    }
  }
});

test("track chỉ gọi gtag('event', …) trên trang bật GA, với tham số đã làm sạch", () => {
  const prod = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true });
  withWindow(prod.win, () =>
    track("select_content", {
      content_type: "heroes",
      content_id: "hero:ma-sieu",
      team_count: 5,
      ok: false,
      nan: Number.NaN,
      inf: Number.POSITIVE_INFINITY,
      nothing: null,
      missing: undefined,
      nested: { email: "a@b.c" },
      list: ["a"],
      fn: () => 1,
      long: "x".repeat(300),
    }));
  assert.equal(prod.calls.length, 1);
  const [command, name, params] = prod.calls[0];
  assert.deepEqual([command, name], ["event", "select_content"]);
  assert.deepEqual({ ...params, long: params.long.length }, { content_type: "heroes", content_id: "hero:ma-sieu", team_count: 5, ok: false, long: 100 });

  withWindow(prod.win, () => track("feedback"));
  assert.deepEqual(prod.calls[1], ["event", "feedback", {}], "tham số mặc định là {}");
  withWindow(prod.win, () => track("", { a: 1 }));
  withWindow(prod.win, () => track(null, { a: 1 }));
  assert.equal(prod.calls.length, 2, "tên rỗng/không phải chuỗi bị bỏ");

  const silent = [
    "http://localhost:4174/tra-cuu/",
    "https://tqccl.pages.dev/tra-cuu/",
    "https://www.tqccl.com/tra-cuu/",
    "https://tqccl.com/quan-tri/",
    "https://tqccl.com/zh/quan-tri/",
    "https://tqccl.com/ja/quan-tri/",
  ];
  for (const url of silent) {
    // Đã đồng ý nhưng host/trang không bật GA: không sự kiện nào đi, kể cả search.
    const page = fakeWindow(url, { gtag: true, stored: grant() });
    withWindow(page.win, () => {
      track("select_content", { content_type: "heroes", content_id: "hero:ma-sieu" });
      track("search", { search_term: "kiếm", lookup_group: "heroes" });
    });
    assert.deepEqual(page.calls, [], url);
  }
  const noGtag = fakeWindow("https://tqccl.com/tra-cuu/", { stored: grant() });
  assert.doesNotThrow(() => withWindow(noGtag.win, () => track("search", { search_term: "kiếm" })));
});

test("track không bao giờ ném lỗi, kể cả khi gtag hay tham số làm hỏng", () => {
  const throwing = fakeWindow("https://tqccl.com/tra-cuu/");
  throwing.win.gtag = () => {
    throw new Error("gtag hỏng");
  };
  assert.doesNotThrow(() => withWindow(throwing.win, () => track("filter_change", { filter: "view", filter_value: "bang" })));
  const hostile = fakeWindow("https://tqccl.com/tra-cuu/", { gtag: true });
  const params = {};
  Object.defineProperty(params, "boom", { enumerable: true, get() { throw new Error("getter hỏng"); } });
  assert.doesNotThrow(() => withWindow(hostile.win, () => track("filter_change", params)));
  assert.doesNotThrow(() => withWindow({ location: null }, () => track("search")));
});

test("sanitizeParams giữ chuỗi, số hữu hạn và boolean", () => {
  assert.deepEqual(sanitizeParams({ a: "x", b: 1, c: true, d: null, e: undefined, f: {}, g: [], h: Number.NaN, i: 0, j: "" }), { a: "x", b: 1, c: true, i: 0, j: "" });
  assert.deepEqual(sanitizeParams(null), {});
});

test("setConsent ghi lựa chọn, báo Consent Mode chỉ với analytics_storage và getConsent đọc lại", () => {
  const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true });
  assert.equal(getConsent(page.win, NOW), null);
  assert.equal(setConsent("granted", page.win, NOW), true);
  assert.deepEqual(JSON.parse(page.store.get(CONSENT_STORAGE_KEY)), { v: 1, choice: "granted", at: NOW });
  assert.deepEqual(page.calls, [["consent", "update", { analytics_storage: "granted" }]]);
  assert.equal(getConsent(page.win, NOW + 1000), "granted");
  assert.equal(getConsent(page.win, NOW + CONSENT_TTL_MS + 1), null, "hết hạn sau 12 tháng");

  assert.equal(setConsent("denied", page.win, NOW + 5), true);
  assert.equal(getConsent(page.win, NOW + 6), "denied");
  assert.deepEqual(page.calls.at(-1), ["consent", "update", { analytics_storage: "denied" }]);
  for (const call of page.calls) assert.deepEqual(Object.keys(call[2]), ["analytics_storage"], "quảng cáo không bao giờ được cấp");
});

test("setConsent từ chối giá trị lạ và trang không bật GA, không ghi gì", () => {
  const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true });
  assert.equal(setConsent("maybe", page.win, NOW), false);
  assert.equal(setConsent(undefined, page.win, NOW), false);
  assert.equal(page.store.size, 0);
  assert.deepEqual(page.calls, []);
  for (const url of ["http://localhost:4174/", "https://tqccl.com/quan-tri/", "https://tqccl.pages.dev/"]) {
    const off = fakeWindow(url, { gtag: true });
    assert.equal(setConsent("granted", off.win, NOW), false, url);
    assert.equal(off.store.size, 0, url);
    assert.deepEqual(off.calls, [], url);
  }
});

test("storage bị chặn: denied vẫn áp cho lần xem này, granted không lưu được thì chưa đồng ý; getConsent trả null", () => {
  const denied = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, failStorage: true });
  assert.equal(getConsent(denied.win, NOW), null);
  assert.equal(setConsent("denied", denied.win, NOW), true);
  assert.deepEqual(denied.calls, [["consent", "update", { analytics_storage: "denied" }]]);

  const granted = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, failStorage: true });
  assert.equal(setConsent("granted", granted.win, NOW), false, "granted chỉ có hiệu lực khi đã nằm trong storage");
  assert.deepEqual(granted.calls, [], "không báo granted cho gtag");
  assert.equal(getConsent(granted.win, NOW), null);
});

test("rút lại đồng ý xoá cookie _ga* ở mọi biến thể domain và giữ cookie khác", () => {
  const page = fakeWindow("https://tqccl.com/doi-chuan/", {
    gtag: true,
    cookies: { _ga: "GA1.1.1.2", [`_ga_${ID.slice(2)}`]: "GS2.1.s1", _gid: "x", _gat: "1", session: "keep", ga: "keep2" },
  });
  deleteAnalyticsCookies(page.win);
  assert.deepEqual([...page.jar.keys()].sort(), ["_gat", "_gid", "ga", "session"]);
  const domains = new Set(page.cookieWrites.map((line) => line.match(/;domain=([^;]*)/u)?.[1] ?? "(host)"));
  assert.deepEqual([...domains].sort(), ["(host)", ".tqccl.com", "tqccl.com"]);
  assert.ok(page.cookieWrites.every((line) => /path=\//u.test(line) && /expires=Thu, 01 Jan 1970/u.test(line)));

  const again = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, cookies: { _ga: "1", _ga_X: "2", keep: "3" } });
  assert.equal(setConsent("denied", again.win, NOW), true);
  assert.deepEqual([...again.jar.keys()], ["keep"], "Từ chối xoá cookie GA");
  const kept = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, cookies: { _ga: "1" } });
  setConsent("granted", kept.win, NOW);
  assert.deepEqual([...kept.jar.keys()], ["_ga"], "Đồng ý không xoá cookie");
  const applied = fakeWindow("https://tqccl.com/", { gtag: true, cookies: { _ga: "1" } });
  applyConsent("denied", applied.win);
  assert.deepEqual([...applied.jar.keys()], [], "applyConsent denied cũng xoá cookie");
  assert.doesNotThrow(() => deleteAnalyticsCookies({}));
  assert.doesNotThrow(() => deleteAnalyticsCookies(null));
});

test("getConsent xoá hẳn lựa chọn hết hạn: gỡ analyticsConsent và cookie _ga*", () => {
  const expiredAt = NOW - CONSENT_TTL_MS - 1;
  const page = fakeWindow("https://tqccl.com/doi-chuan/", {
    gtag: true,
    stored: JSON.stringify({ v: 1, choice: "granted", at: expiredAt }),
    cookies: { _ga: "GA1.1.1.2", [`_ga_${ID.slice(2)}`]: "GS2.1.s1", session: "keep" },
  });
  assert.equal(getConsent(page.win, NOW), null);
  assert.equal(page.store.has(CONSENT_STORAGE_KEY), false, "khoá analyticsConsent bị xoá");
  assert.deepEqual([...page.jar.keys()], ["session"], "cookie _ga* bị xoá, cookie khác còn");

  const denied = fakeWindow("https://tqccl.com/doi-chuan/", {
    gtag: true,
    stored: JSON.stringify({ v: 1, choice: "denied", at: expiredAt }),
    cookies: { _ga: "left-over" },
  });
  assert.equal(getConsent(denied.win, NOW), null);
  assert.equal(denied.store.has(CONSENT_STORAGE_KEY), false, "lựa chọn từ chối hết hạn cũng bị xoá");
  assert.deepEqual([...denied.jar.keys()], []);

  const valid = fakeWindow("https://tqccl.com/doi-chuan/", {
    gtag: true,
    stored: JSON.stringify({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS }),
    cookies: { _ga: "1" },
  });
  assert.equal(getConsent(valid.win, NOW), "granted", "đúng mốc hạn vẫn còn hiệu lực");
  assert.equal(valid.store.has(CONSENT_STORAGE_KEY), true);
  assert.deepEqual([...valid.jar.keys()], ["_ga"]);

  const broken = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, stored: "{hỏng", cookies: { _ga: "1" } });
  assert.equal(getConsent(broken.win, NOW), null);
  assert.equal(broken.store.get(CONSENT_STORAGE_KEY), "{hỏng", "dữ liệu hỏng không phải lựa chọn hết hạn nên không bị xoá");
  assert.deepEqual([...broken.jar.keys()], ["_ga"]);
});

test("cấu hình loader lấy id và host từ js/config.js, đủ đường dẫn quản trị của mọi locale", () => {
  assert.match(ID, /^G-[A-Z0-9]{6,}$/u);
  assert.deepEqual([...ANALYTICS_LOADER_CONFIG.hosts], ["tqccl.com"]);
  assert.deepEqual([...ANALYTICS_LOADER_CONFIG.adminPaths], ["/quan-tri/", "/zh/quan-tri/", "/ja/quan-tri/"]);
  assert.equal(ANALYTICS_LOADER_CONFIG.storageKey, "analyticsConsent");
  assert.equal(ANALYTICS_LOADER_CONFIG.ttlMs, CONSENT_TTL_MS);
  assert.equal(ANALYTICS_LOADER_CONFIG.version, 1);
  assert.equal(ANALYTICS_LOADER_CONFIG.stateProperty, CONSENT_STATE_PROPERTY);
  assert.ok(ANALYTICS_LOADER_SCRIPT.includes(ID));
  assert.doesNotMatch(ANALYTICS_LOADER_SCRIPT, /=>|\bconst\b|\blet\b|`/u, "script inline giữ cú pháp ES5");
});

/** Chạy đúng chuỗi script inline trong vm với cửa sổ giả; trả `dataLayer` (đã chuẩn hoá thành JSON) và script được thêm. */
function runLoader(url, options = {}) {
  const page = fakeWindow(url, options);
  vm.runInNewContext(ANALYTICS_LOADER_SCRIPT, { window: page.win });
  return {
    page,
    gtag: typeof page.win.gtag,
    entries: page.win.dataLayer ? json(page.win.dataLayer.map((entry) => Array.from(entry))) : null,
    scripts: page.win.document.head.appended,
  };
}

const grant = (at = Date.now()) => JSON.stringify({ v: 1, choice: "granted", at });

test("loader trên tqccl.com: consent mặc định từ chối → js → config (không tự gửi page_view) → page_view tường minh → nạp gtag.js", () => {
  const url = "https://tqccl.com/doi-chuan/?utm_source=newsletter&gclid=abc123";
  const { entries, scripts, gtag } = runLoader(`${url}#tqccl-migrate=abc`);
  assert.equal(gtag, "function");
  assert.deepEqual(entries.map((entry) => entry.slice(0, 2)), [["consent", "default"], ["js", entries[1][1]], ["config", ID], ["event", "page_view"]]);
  assert.deepEqual(entries[0][2], { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", wait_for_update: 500 });
  assert.match(entries[1][1], /^\d{4}-\d{2}-\d{2}T/u, "gtag('js', new Date())");
  assert.deepEqual(entries[2][2], { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  assert.deepEqual(entries[3][2], { page_location: url }, "URL chụp ở <head>, giữ utm_*/gclid mà js/app.js gỡ sau đó, bỏ #fragment như gtag.js");
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].tag, "script");
  assert.equal(scripts[0].async, true);
  assert.equal(scripts[0].src, `https://www.googletagmanager.com/gtag/js?id=${ID}`);
});

test("loader áp lựa chọn đã lưu: chỉ granted còn hạn mới gửi update, ngay sau mặc định và trước config", () => {
  const granted = runLoader("https://tqccl.com/doi-chuan/", { stored: grant() });
  assert.deepEqual(granted.entries.map((entry) => entry.slice(0, 2)).map((pair) => pair.join(":")), ["consent:default", "consent:update", `js:${granted.entries[2][1]}`, `config:${ID}`, "event:page_view"]);
  assert.deepEqual(granted.entries[1][2], { analytics_storage: "granted" }, "ad_* không bao giờ được cấp");
  assert.equal(granted.page.win[CONSENT_STATE_PROPERTY], "granted", "script <head> ghi lại quyền đã cấp cho js/analytics.js");

  const none = [
    ["denied", JSON.stringify({ v: 1, choice: "denied", at: Date.now() })],
    ["hết hạn", grant(Date.now() - CONSENT_TTL_MS - 60_000)],
    ["sai phiên bản", JSON.stringify({ v: 2, choice: "granted", at: Date.now() })],
    ["hỏng", "{hỏng"],
    ["trống", null],
  ];
  for (const [label, stored] of none) {
    const result = runLoader("https://tqccl.com/doi-chuan/", { stored });
    assert.equal(result.entries.filter((entry) => entry[0] === "consent" && entry[1] === "update").length, 0, label);
    assert.equal(result.entries.length, 4, label);
    assert.equal(result.page.win[CONSENT_STATE_PROPERTY], undefined, label);
  }
});

test("at ở tương lai không làm lựa chọn còn hạn mãi", () => {
  // So với mốc NOW cố định cho parseStoredConsent; phần chạy getConsent/loader dùng giờ thật (loader gọi Date.now()), nên
  // mốc tương lai ở đó lấy tương đối theo giờ thật để test không đỏ theo lịch.
  const soonFixed = JSON.stringify({ v: 1, choice: "granted", at: NOW + 1 });
  const soon = JSON.stringify({ v: 1, choice: "granted", at: Date.now() + 60_000 });
  const far = JSON.stringify({ v: 1, choice: "denied", at: NOW + CONSENT_TTL_MS * 40 });
  assert.equal(parseStoredConsent(soonFixed, NOW, CONSENT_TTL_MS, CONSENT_VERSION), null, "at vừa mới ở tương lai");
  assert.equal(parseStoredConsent(far, NOW, CONSENT_TTL_MS, CONSENT_VERSION), null, "at rất xa ở tương lai");
  assert.equal(parseStoredConsent(far, NOW + CONSENT_TTL_MS * 40 - 1, CONSENT_TTL_MS, CONSENT_VERSION), null, "còn ở tương lai thì vẫn không hợp lệ");
  assert.equal(parseStoredConsent(JSON.stringify({ v: 1, choice: "granted", at: NOW }), NOW, CONSENT_TTL_MS, CONSENT_VERSION), "granted", "đúng thời điểm hiện tại vẫn hợp lệ");

  const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, stored: soon, cookies: { _ga: "1" } });
  assert.equal(getConsent(page.win), null);
  assert.equal(page.store.get(CONSENT_STORAGE_KEY), soon, "mốc tương lai không đi vào nhánh dọn lựa chọn hết hạn");
  assert.deepEqual([...page.jar.keys()], ["_ga"]);

  const loaded = runLoader("https://tqccl.com/doi-chuan/", { stored: soon });
  assert.equal(loaded.entries.filter((entry) => entry[0] === "consent" && entry[1] === "update").length, 0, "script <head> không cấp quyền");
});

test("loader vẫn dựng gtag khi storage bị chặn (mặc định từ chối)", () => {
  const result = runLoader("https://tqccl.com/doi-chuan/", { failStorage: true });
  assert.equal(result.entries.length, 4);
  assert.equal(result.entries[0][1], "default");
  assert.equal(result.scripts.length, 1);
});

test("loader không dựng gì ngoài domain chính và trên trang quản trị", () => {
  for (const url of [
    "http://localhost:4174/doi-chuan/",
    "http://127.0.0.1:4174/doi-chuan/",
    "https://tqccl.pages.dev/doi-chuan/",
    "https://www.tqccl.com/doi-chuan/",
    "https://tqccl.com.evil.test/doi-chuan/",
    "https://tqccl.com/quan-tri/",
    "https://tqccl.com/quan-tri",
    "https://tqccl.com/zh/quan-tri/",
    "https://tqccl.com/ja/quan-tri/",
  ]) {
    const result = runLoader(url, { stored: grant() });
    assert.equal(result.entries, null, url);
    assert.equal(result.gtag, "undefined", url);
    assert.deepEqual(result.scripts, [], url);
  }
});

test("loader giữ dataLayer có sẵn và không bao giờ ném lỗi vào trang", () => {
  const page = fakeWindow("https://tqccl.com/doi-chuan/");
  page.win.dataLayer = [["set", "x"]];
  vm.runInNewContext(ANALYTICS_LOADER_SCRIPT, { window: page.win });
  assert.deepEqual(json(page.win.dataLayer[0]), ["set", "x"]);
  assert.equal(page.win.dataLayer.length, 5);
  for (const win of [{}, { location: null }, { location: { hostname: "tqccl.com", pathname: "/" } }]) {
    assert.doesNotThrow(() => vm.runInNewContext(ANALYTICS_LOADER_SCRIPT, { window: win }));
  }
});

/** DOM giả vừa đủ cho initConsentBanner: phần tử có hidden/thuộc tính/addEventListener/focus, <html> có style + thuộc tính. */
function fakeDom(url, options) {
  const page = fakeWindow(url, options);
  const listeners = [];
  const state = { active: null };
  const element = (extra = {}) => ({
    hidden: true,
    focused: 0,
    handlers: {},
    attrs: new Map(),
    addEventListener(type, handler) {
      this.handlers[type] = handler;
    },
    focus() {
      this.focused += 1;
      state.active = this;
    },
    setAttribute(name, value) {
      this.attrs.set(name, String(value));
    },
    removeAttribute(name) {
      this.attrs.delete(name);
    },
    getAttribute(name) {
      return this.attrs.get(name) ?? null;
    },
    ...extra,
  });
  const choiceButton = element();
  const banner = element({ offsetHeight: 90, contains: (node) => node === banner || node === choiceButton });
  const opener = element({ attrs: new Map([["aria-expanded", "false"]]) });
  const main = element();
  const root = {
    attrs: new Map(),
    props: new Map(),
    setAttribute(name, value) {
      this.attrs.set(name, value);
    },
    removeAttribute(name) {
      this.attrs.delete(name);
    },
    style: {
      setProperty: (name, value) => root.props.set(name, value),
      removeProperty: (name) => root.props.delete(name),
    },
  };
  const doc = {
    documentElement: root,
    get activeElement() {
      return state.active;
    },
    getElementById: (id) => ({ "consent-banner": banner, "main-content": main })[id] ?? null,
    querySelectorAll: (selector) => (selector === "[data-consent-open]" ? [opener] : []),
  };
  page.win.addEventListener = (type, handler, options) => listeners.push([type, handler, options]);
  /** Bấm một nút trong thanh; `focused` mô phỏng trình duyệt có focus nút vừa bấm (Safari thì không). */
  const press = (choice, { focused = true } = {}) => {
    state.active = focused ? choiceButton : null;
    banner.handlers.click({ target: { closest: (selector) => (selector === "[data-consent-choice]" ? { dataset: { consentChoice: choice } } : null) } });
  };
  return { ...page, doc, banner, opener, main, root, listeners, state, press };
}

test("initConsentBanner: trang không bật GA giữ thanh và nút ẩn", () => {
  for (const url of ["http://localhost:4174/", "https://tqccl.com/quan-tri/"]) {
    const dom = fakeDom(url, { gtag: true });
    assert.equal(initConsentBanner({ doc: dom.doc, win: dom.win }), null, url);
    assert.equal(dom.banner.hidden, true, url);
    assert.equal(dom.opener.hidden, true, url);
  }
  const noLoader = fakeDom("https://tqccl.com/", { gtag: false });
  assert.equal(initConsentBanner({ doc: noLoader.doc, win: noLoader.win }), null, "chưa có gtag thì không hỏi đồng ý");
  assert.equal(initConsentBanner({ doc: { getElementById: () => null }, win: fakeWindow("https://tqccl.com/", { gtag: true }).win }), null);
});

test("initConsentBanner: hỏi khi chưa có lựa chọn, không cướp focus, ghi chiều cao cho CSS, nút footer báo thanh đang mở", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
  assert.ok(initConsentBanner({ doc: dom.doc, win: dom.win }));
  assert.equal(dom.banner.hidden, false);
  assert.equal(dom.banner.focused, 0);
  assert.equal(dom.opener.hidden, false);
  assert.equal(dom.opener.getAttribute("aria-expanded"), "true");
  assert.equal(dom.root.attrs.get("data-consent-banner"), "open");
  assert.equal(dom.root.props.get("--consent-banner-height"), "90px");
});

test("initConsentBanner: Từ chối/Đồng ý ghi lựa chọn, ẩn thanh, gỡ dấu hiệu trên <html> và đưa focus tới vùng nội dung chính", () => {
  for (const choice of ["denied", "granted"]) {
    const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
    initConsentBanner({ doc: dom.doc, win: dom.win });
    dom.press(choice);
    assert.equal(dom.banner.hidden, true);
    assert.equal(dom.root.attrs.has("data-consent-banner"), false);
    assert.equal(dom.root.props.has("--consent-banner-height"), false);
    assert.equal(dom.opener.getAttribute("aria-expanded"), "false");
    assert.deepEqual(dom.calls, [["consent", "update", { analytics_storage: choice }]]);
    assert.equal(JSON.parse(dom.store.get(CONSENT_STORAGE_KEY)).choice, choice);
    assert.equal(dom.opener.focused, 0, "lần hỏi đầu không có nút để trả focus");
    assert.equal(dom.main.focused, 1, "nút vừa bấm biến mất: focus tới vùng nội dung chính, không rơi về <body>");
    assert.equal(dom.main.getAttribute("tabindex"), "-1");
    dom.main.handlers.blur();
    assert.equal(dom.main.getAttribute("tabindex"), null, "tabindex tạm được gỡ khi focus đi chỗ khác");
  }
});

test("initConsentBanner: focus không nằm trong thanh (Safari không focus nút khi bấm) thì không kéo focus đi đâu", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  dom.press("denied", { focused: false });
  assert.equal(dom.banner.hidden, true);
  assert.equal(dom.main.focused, 0);
  assert.equal(dom.main.getAttribute("tabindex"), null);
});

test("initConsentBanner: lựa chọn còn hạn giữ thanh ẩn; nút footer mở lại, focus vào thanh rồi trả về nút", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted" });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  assert.equal(dom.banner.hidden, true);
  assert.equal(dom.opener.hidden, false, "nút Cài đặt cookie vẫn hiện để đổi lựa chọn");
  assert.equal(dom.opener.getAttribute("aria-expanded"), "false");

  dom.opener.handlers.click();
  assert.equal(dom.banner.hidden, false);
  assert.equal(dom.banner.focused, 1);
  assert.equal(dom.opener.getAttribute("aria-expanded"), "true");
  dom.opener.handlers.click();
  assert.equal(dom.banner.hidden, true, "bấm lại nút khi thanh đang mở thì đóng, không ép chọn");
  assert.equal(dom.opener.getAttribute("aria-expanded"), "false");
  assert.equal(dom.opener.focused, 1);
  dom.opener.handlers.click();
  assert.equal(dom.banner.hidden, false);
  dom.press("denied");
  assert.equal(dom.banner.hidden, true);
  assert.equal(dom.opener.getAttribute("aria-expanded"), "false");
  assert.equal(dom.opener.focused, 2);
  assert.equal(dom.main.focused, 0, "đã có nút để trả focus thì không chuyển tới vùng nội dung chính");
  assert.equal(JSON.parse(dom.store.get(CONSENT_STORAGE_KEY)).choice, "denied");
});

test("initConsentBanner: Escape đóng thanh đang mở và trả focus về nút đã mở, không đổi lựa chọn", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted" });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  const keydown = dom.listeners.find(([type]) => type === "keydown");
  assert.equal(typeof keydown?.[1], "function", "thanh lắng nghe phím Escape");
  assert.equal(keydown[2], true, "pha capture, trước listener bubble của menu điều hướng");
  const press = (key) => {
    const event = {
      key,
      defaultPrevented: false,
      stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    keydown[1](event);
    return event;
  };

  const ignored = press("Escape");
  assert.equal(dom.banner.hidden, true, "Escape khi thanh đang đóng không làm gì");
  assert.equal(ignored.defaultPrevented, false);
  assert.equal(ignored.stopped, false, "thanh đang đóng thì không nuốt Escape của menu");
  assert.equal(dom.opener.focused, 0);

  dom.opener.handlers.click();
  assert.equal(dom.banner.hidden, false);
  const stored = dom.store.get(CONSENT_STORAGE_KEY);
  press("Enter");
  assert.equal(dom.banner.hidden, false, "phím khác không đóng thanh");
  const closing = press("Escape");
  assert.equal(closing.defaultPrevented, true);
  assert.equal(closing.stopped, true, "thanh đang mở thì nuốt Escape, menu điều hướng không đóng theo");
  assert.equal(dom.banner.hidden, true);
  assert.equal(dom.opener.focused, 1, "focus trả về nút đã mở thanh");
  assert.equal(dom.opener.getAttribute("aria-expanded"), "false");
  assert.equal(dom.root.attrs.has("data-consent-banner"), false);
  assert.equal(dom.root.props.has("--consent-banner-height"), false);
  assert.equal(dom.store.get(CONSENT_STORAGE_KEY), stored, "Escape không ghi lựa chọn");
  assert.deepEqual(dom.calls, [], "Escape không báo Consent Mode");
  assert.equal(dom.main.focused, 0);

  dom.doc.querySelector = () => ({ open: true });
  dom.opener.handlers.click();
  assert.equal(dom.banner.hidden, false);
  press("Escape");
  assert.equal(dom.banner.hidden, false, "hộp thoại đang mở thì Escape để hộp thoại xử lý");
  dom.doc.querySelector = () => null;
  press("Escape");
  assert.equal(dom.banner.hidden, true);

  const first = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
  initConsentBanner({ doc: first.doc, win: first.win });
  assert.equal(first.banner.hidden, false);
  first.state.active = first.banner;
  first.listeners.find(([type]) => type === "keydown")[1]({ key: "Escape", preventDefault() {}, stopPropagation() {} });
  assert.equal(first.banner.hidden, true, "lần hỏi đầu Escape cũng đóng thanh");
  assert.equal(first.main.focused, 1, "focus đang trong thanh thì chuyển tới vùng nội dung chính");
  assert.equal(first.store.has(CONSENT_STORAGE_KEY), false, "Escape không ghi lựa chọn mới");
});

test("initConsentBanner: bỏ qua click ngoài hai nút và đổi lựa chọn từ tab khác thì áp theo", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  dom.banner.handlers.click({ target: { closest: () => null } });
  assert.equal(dom.banner.hidden, false);
  assert.deepEqual(dom.calls, []);

  const storage = dom.listeners.find(([type]) => type === "storage")[1];
  storage({ key: "theme" });
  assert.equal(dom.banner.hidden, false, "khóa khác bị bỏ qua");
  dom.store.set(CONSENT_STORAGE_KEY, grant());
  storage({ key: CONSENT_STORAGE_KEY });
  assert.equal(dom.banner.hidden, true);
  assert.equal(dom.opener.getAttribute("aria-expanded"), "false");
  assert.deepEqual(dom.calls, [["consent", "update", { analytics_storage: "granted" }]]);
});

test("cùng tab: track phát hiện consent hết hạn thì thu hồi và không gửi sự kiện, không cần sự kiện storage", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted", cookies: { _ga: "1", session: "keep" } });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  assert.equal(dom.banner.hidden, true);
  dom.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "granted", at: Date.now() - CONSENT_TTL_MS - 1 }));
  withWindow(dom.win, () => {
    track("filter_change", { filter: "view", filter_value: "bang" });
    track("search", { search_term: "kiếm", lookup_group: "heroes" });
    track("select_content", { content_type: "heroes", content_id: "hero:ma-sieu" });
  });
  assert.equal(dom.banner.hidden, false, "thanh hiện lại ngay trên tab phát hiện hết hạn");
  assert.deepEqual(dom.calls.filter((call) => call[0] === "event"), [], "không còn sự kiện sau khi hết hạn");
  assert.deepEqual(dom.calls.filter((call) => call[0] === "consent"), [["consent", "update", { analytics_storage: "denied" }]]);
  assert.equal(dom.store.has(CONSENT_STORAGE_KEY), false);
  assert.deepEqual([...dom.jar.keys()], ["session"]);
});

test("initConsentBanner: tab khác xoá consent hết hạn thì thu hồi granted và hỏi lại", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted", cookies: { _ga: "1", session: "keep" } });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  assert.equal(dom.banner.hidden, true);
  assert.deepEqual(dom.calls, [], "script <head> đã áp granted: không gửi lại");

  dom.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "granted", at: Date.now() - CONSENT_TTL_MS - 1 }));
  dom.listeners.find(([type]) => type === "storage")[1]({ key: CONSENT_STORAGE_KEY });
  assert.equal(dom.banner.hidden, false, "hết hạn thì hỏi lại");
  assert.equal(dom.opener.getAttribute("aria-expanded"), "true");
  assert.deepEqual(dom.calls, [["consent", "update", { analytics_storage: "denied" }]], "tab đang granted phải bị thu hồi");
  assert.equal(dom.store.has(CONSENT_STORAGE_KEY), false);
  assert.deepEqual([...dom.jar.keys()], ["session"]);

  const cleared = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted", cookies: { _ga: "1", session: "keep" } });
  initConsentBanner({ doc: cleared.doc, win: cleared.win });
  cleared.store.delete(CONSENT_STORAGE_KEY);
  cleared.listeners.find(([type]) => type === "storage")[1]({ key: CONSENT_STORAGE_KEY });
  assert.equal(cleared.banner.hidden, false, "khóa đã bị xoá thì cũng hỏi lại");
  assert.deepEqual(cleared.calls, [["consent", "update", { analytics_storage: "denied" }]]);
  assert.deepEqual([...cleared.jar.keys()], ["session"], "thu hồi xoá cookie _ga* còn sót");
});

test("initConsentBanner: dựng lại từ bfcache áp lựa chọn đã đổi ở trang khác, và không gửi lại lựa chọn gtag đã áp", () => {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true });
  initConsentBanner({ doc: dom.doc, win: dom.win });
  assert.deepEqual(dom.listeners.map(([type]) => type).sort(), ["keydown", "pageshow", "storage"]);
  const pageshow = dom.listeners.find(([type]) => type === "pageshow")[1];
  dom.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "denied", at: Date.now() }));
  pageshow({ persisted: false });
  assert.equal(dom.banner.hidden, false, "tải mới (không phải bfcache) thì không làm gì");
  pageshow({ persisted: true });
  assert.equal(dom.banner.hidden, true);
  assert.deepEqual(dom.calls, [["consent", "update", { analytics_storage: "denied" }]]);

  const applied = fakeDom("https://tqccl.com/doi-chuan/", { gtag: true, stored: grant(), applied: "granted" });
  initConsentBanner({ doc: applied.doc, win: applied.win });
  applied.listeners.find(([type]) => type === "pageshow")[1]({ persisted: true });
  applied.listeners.find(([type]) => type === "storage")[1]({ key: null });
  assert.deepEqual(applied.calls, [], "gtag đã áp granted từ script <head>: không gửi update thừa");
});

/**
 * Trang thật: script <head> chạy trên DOM giả với lựa chọn "granted" còn hạn, gtag là hàng đợi dataLayer của chính loader.
 * Trả hàm đọc các lần báo consent và các sự kiện đã vào dataLayer.
 */
function loadedPage() {
  const dom = fakeDom("https://tqccl.com/doi-chuan/", { stored: grant(), cookies: { _ga: "GA1.1.1.2", [`_ga_${ID.slice(2)}`]: "GS2.1.s1", session: "keep" } });
  vm.runInNewContext(ANALYTICS_LOADER_SCRIPT, { window: dom.win });
  const entries = () => json(dom.win.dataLayer.map((entry) => Array.from(entry)));
  const consent = () => entries().filter((entry) => entry[0] === "consent" && entry[1] === "update").map((entry) => entry[2]);
  const events = () => entries().filter((entry) => entry[0] === "event").map((entry) => entry[1]);
  assert.deepEqual(consent(), [{ analytics_storage: "granted" }], "script <head> đã cấp quyền");
  return { ...dom, consent, events };
}

const trackAll = (win) => withWindow(win, () => {
  track("filter_change", { filter: "view", filter_value: "bang" });
  track("select_content", { content_type: "heroes", content_id: "hero:ma-sieu" });
});

test("tab khác xoá khóa sau script <head> nhưng trước khi module chạy: khởi tạo thu hồi quyền đã cấp", () => {
  const page = loadedPage();
  page.store.delete(CONSENT_STORAGE_KEY);
  initConsentBanner({ doc: page.doc, win: page.win });
  assert.deepEqual(page.consent(), [{ analytics_storage: "granted" }, { analytics_storage: "denied" }], "gtag bị hạ về denied dù không có sự kiện storage");
  assert.deepEqual([...page.jar.keys()], ["session"], "cookie _ga* bị xoá");
  assert.equal(page.banner.hidden, false, "hỏi lại");
  trackAll(page.win);
  assert.deepEqual(page.events(), ["page_view"], "không sự kiện nào đi sau khi thu hồi");

  // Sự kiện storage tới muộn (nếu có) không gửi lại denied.
  page.listeners.find(([type]) => type === "storage")[1]({ key: CONSENT_STORAGE_KEY });
  assert.deepEqual(page.consent(), [{ analytics_storage: "granted" }, { analytics_storage: "denied" }]);
  assert.equal(page.banner.hidden, false);
});

test("tab đã khởi tạo, khóa bị tab khác xoá và sự kiện storage chưa tới: track thu hồi trước khi gửi", () => {
  const page = loadedPage();
  initConsentBanner({ doc: page.doc, win: page.win });
  assert.equal(page.banner.hidden, true);
  page.store.delete(CONSENT_STORAGE_KEY);
  trackAll(page.win);
  assert.deepEqual(page.events(), ["page_view"], "không sự kiện nào đi khi storage không còn lựa chọn granted");
  assert.deepEqual(page.consent(), [{ analytics_storage: "granted" }, { analytics_storage: "denied" }]);
  assert.deepEqual([...page.jar.keys()], ["session"]);
  assert.equal(page.banner.hidden, false, "thanh hiện lại ngay, không chờ storage");
  page.listeners.find(([type]) => type === "storage")[1]({ key: CONSENT_STORAGE_KEY });
  assert.equal(page.consent().length, 2, "sự kiện storage tới sau không báo thêm");

  // Tab khác đổi sang Từ chối, sự kiện storage chưa tới: lần đọc kế tiếp hạ gtag ngay.
  const denied = loadedPage();
  initConsentBanner({ doc: denied.doc, win: denied.win });
  denied.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "denied", at: Date.now() }));
  assert.equal(withWindow(denied.win, () => getConsent()), "denied");
  assert.deepEqual(denied.consent(), [{ analytics_storage: "granted" }, { analytics_storage: "denied" }]);
  assert.deepEqual([...denied.jar.keys()], ["session"]);
});

test("so-rồi-xoá: tab khác ghi lựa chọn mới giữa lúc đọc và lúc thu hồi thì không xoá nhầm và theo lựa chọn mới (#203 B02)", () => {
  const expired = JSON.stringify({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS - 1 });
  for (const [label, stored, applied] of [["bản ghi hết hạn", expired, null], ["khóa trống khi gtag đang granted", null, "granted"]]) {
    for (const fresh of ["granted", "denied"]) {
      const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, stored, applied, cookies: { _ga: "GA1.1.1.2" } });
      const freshRaw = JSON.stringify({ v: 1, choice: fresh, at: NOW });
      const getItem = page.win.localStorage.getItem;
      let reads = 0;
      page.win.localStorage.getItem = (key) => {
        const value = getItem(key);
        // Tab A ghi lựa chọn mới ngay sau lần đọc đầu tiên của tab B.
        if ((reads += 1) === 1) page.store.set(CONSENT_STORAGE_KEY, freshRaw);
        return value;
      };
      const choice = getConsent(page.win, NOW);
      assert.equal(page.store.get(CONSENT_STORAGE_KEY), freshRaw, `${label}/${fresh}: lựa chọn mới của tab khác còn nguyên`);
      assert.equal(choice, fresh, `${label}/${fresh}: theo lựa chọn mới`);
      if (fresh === "granted") assert.equal(page.calls.length, 0, `${label}: không hạ gtag khi tab khác vừa đồng ý`);
    }
  }

  // Không có ai ghi chen: vẫn thu hồi và gỡ bản ghi hết hạn như cũ.
  const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, stored: expired });
  assert.equal(getConsent(page.win, NOW), null);
  assert.equal(page.store.has(CONSENT_STORAGE_KEY), false);
  assert.deepEqual(json(page.calls), [["consent", "update", { analytics_storage: "denied" }]]);
});

test("setConsent ghi hỏng (quota) nhưng đọc được: denied giữ tới khi storage đổi, không tự thu hồi; granted không lưu được là chưa đồng ý (#203 N01)", () => {
  const quotaPage = (stored = null, applied = null) => {
    const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, stored, applied });
    page.win.localStorage.setItem = () => {
      throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
    };
    return page;
  };
  const sent = (page) => page.calls.filter(([kind]) => kind === "event").map(([, name]) => name);
  const consent = (page) => json(page.calls.filter(([kind]) => kind === "consent"));

  // Từ chối: giữ ở tab này dù khóa trống, lần track sau không thu hồi gì thêm.
  const page = quotaPage();
  assert.equal(setConsent("denied", page.win, NOW), true);
  assert.equal(getConsent(page.win, NOW), "denied", "khóa trống vì ghi hỏng: vẫn là denied");
  withWindow(page.win, () => track("search", { search_term: "kiếm" }));
  assert.deepEqual(sent(page), []);
  assert.deepEqual(consent(page), [["consent", "update", { analytics_storage: "denied" }]], "chỉ một lần báo denied");
  // Tab khác ghi lựa chọn mới: theo storage.
  page.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "granted", at: NOW }));
  assert.equal(getConsent(page.win, NOW), "granted");

  // Đồng ý mà storage đầy: chưa đồng ý, kể cả khi gtag đang granted từ trước.
  for (const applied of [null, "granted"]) {
    const quota = quotaPage(null, applied);
    assert.equal(setConsent("granted", quota.win, NOW), false, `gtag=${applied}: granted không lưu được`);
    assert.equal(getConsent(quota.win, NOW), null, `gtag=${applied}: chưa đồng ý`);
    withWindow(quota.win, () => track("search", { search_term: "kiếm" }));
    assert.deepEqual(sent(quota).filter((name) => name === "search"), [], `gtag=${applied}: không gửi chữ tự do`);
    assert.notEqual(quota.win[CONSENT_STATE_PROPERTY], "granted", `gtag=${applied}: gtag không giữ granted`);
    assert.ok(!consent(quota).some(([, , value]) => value.analytics_storage === "granted"), `gtag=${applied}: không báo granted`);
  }

  // Storage đang giữ bản ghi hết hạn lúc ghi hỏng và cũng không gỡ được: denied ghim vào đó, không thu hồi; tab khác gỡ
  // bản ghi đó thì theo storage (chưa chọn), gtag vẫn denied.
  const expired = JSON.stringify({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS - 1 });
  const stale = quotaPage(expired);
  const removeItem = stale.win.localStorage.removeItem;
  stale.win.localStorage.removeItem = () => {
    throw new Error("storage blocked");
  };
  assert.equal(setConsent("denied", stale.win, NOW), true);
  stale.win.localStorage.removeItem = removeItem;
  assert.equal(getConsent(stale.win, NOW), "denied", "bản ghi hết hạn còn nguyên như lúc ghi hỏng: giữ denied của tab này");
  stale.store.delete(CONSENT_STORAGE_KEY);
  assert.equal(getConsent(stale.win, NOW), null);
  assert.equal(stale.win[CONSENT_STATE_PROPERTY], "denied");
});

/** Chạy `run(clock)` với `Date.now` giả chung cho mọi tab (như đồng hồ hệ điều hành); `clock.now` tiến tay. */
function withClock(start, run) {
  const realNow = Date.now;
  const clock = { now: start };
  Date.now = () => clock.now;
  try {
    return run(clock);
  } finally {
    Date.now = realNow;
  }
}

test("so-rồi-xoá theo nội dung: lựa chọn tab khác ghi chen không bị xoá dù `at` lớn hơn `now` đã chụp", () => {
  const expired = JSON.stringify({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS - 1 });
  const starts = [["bản ghi hết hạn", expired, null], ["khóa trống khi gtag đang granted", null, "granted"], ["dữ liệu hỏng khi gtag đang granted", "{hỏng", "granted"]];
  for (const [label, stored, applied] of starts) {
    for (const fresh of ["granted", "denied"]) {
      // Tab kia ghi bằng cùng đồng hồ, sau khi tab này đã chụp `now`: đồng hồ đã tiến tới `at` của bản ghi (bằng, hơn 1 ms
      // hay hơn hẳn `now` đã chụp), nên bản ghi không ở tương lai so với lần đọc lại.
      for (const offset of [0, 1, 1000]) {
        const name = `${label}/${fresh}/at=now+${offset}`;
        withClock(NOW, (clock) => {
          const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, stored, applied, cookies: { _ga: "GA1.1.1.2" } });
          const freshRaw = JSON.stringify({ v: 1, choice: fresh, at: NOW + offset });
          const getItem = page.win.localStorage.getItem;
          let reads = 0;
          page.win.localStorage.getItem = (key) => {
            const value = getItem(key);
            if ((reads += 1) === 1) {
              clock.now = NOW + offset;
              page.store.set(CONSENT_STORAGE_KEY, freshRaw);
            }
            return value;
          };
          const choice = getConsent(page.win, NOW);
          assert.equal(page.store.get(CONSENT_STORAGE_KEY), freshRaw, `${name}: lựa chọn mới còn nguyên trong storage`);
          assert.equal(choice, fresh, `${name}: theo lựa chọn mới`);
          if (fresh === "granted") {
            assert.deepEqual(page.calls, [], `${name}: không hạ gtag khi tab khác vừa đồng ý`);
            assert.deepEqual([...page.jar.keys()], ["_ga"], `${name}: không xoá cookie`);
          } else if (applied === "granted") {
            assert.equal(page.win[CONSENT_STATE_PROPERTY], "denied", `${name}: tab khác từ chối thì gtag về denied`);
          }
        });
      }
    }
  }

  // Mốc tương lai không do ghi chen (đã nằm sẵn trong storage) vẫn bị từ chối và dọn như cũ khi gtag đang granted.
  const future = JSON.stringify({ v: 1, choice: "granted", at: NOW + 1 });
  const page = fakeWindow("https://tqccl.com/doi-chuan/", { gtag: true, stored: future, applied: "granted" });
  assert.equal(getConsent(page.win, NOW), null);
  assert.equal(page.store.has(CONSENT_STORAGE_KEY), false);
  assert.equal(page.win[CONSENT_STATE_PROPERTY], "denied");
});

test("bản ghi `at` = đồng hồ + 1 ms là chưa đồng ý ở cả lần đọc đầu lẫn lần đọc lại (không dung sai)", () => {
  const search = (page) => page.calls.filter(([kind, name]) => kind === "event" && name === "search");
  for (const applied of [null, "granted"]) {
    for (const ahead of [1, 1000]) {
      withClock(NOW, (clock) => {
        const name = `gtag=${applied}/at=+${ahead} ms`;
        // Lần đọc đầu: bản ghi đã nằm sẵn.
        const first = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, applied, stored: JSON.stringify({ v: 1, choice: "granted", at: NOW + ahead }) });
        assert.equal(getConsent(first.win), null, `${name}: lần đọc đầu`);
        withWindow(first.win, () => track("search", { search_term: "kiếm" }));
        assert.deepEqual(search(first), [], `${name}: lần đọc đầu không gửi search`);

        // Lần đọc lại: bản ghi hết hạn bị tab khác thay bằng bản ghi tương lai ngay sau lần đọc đầu.
        const raced = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, applied, stored: JSON.stringify({ v: 1, choice: "granted", at: NOW - CONSENT_TTL_MS - 1 }) });
        const getItem = raced.win.localStorage.getItem;
        let reads = 0;
        raced.win.localStorage.getItem = (key) => {
          const value = getItem(key);
          if ((reads += 1) === 1) {
            clock.now += 1;
            raced.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: "granted", at: clock.now + ahead }));
          }
          return value;
        };
        withWindow(raced.win, () => track("search", { search_term: "kiếm" }));
        assert.ok(reads >= 2, `${name}: đã đọc lại sau ghi chen`);
        assert.deepEqual(search(raced), [], `${name}: lần đọc lại không gửi search`);
        assert.equal(getConsent(raced.win), null, `${name}: lần đọc lại vẫn chưa đồng ý`);
        assert.notEqual(raced.win[CONSENT_STATE_PROPERTY], "granted", `${name}: gtag không giữ granted`);
      });
    }
  }
});

test("setConsent ghi hỏng (quota) khi storage còn bản ghi cũ còn hạn: denied vừa bấm thắng bản ghi cũ, granted không lưu được thì chưa đồng ý", () => {
  const sent = (page) => page.calls.filter(([kind]) => kind === "event").map(([, name]) => name);
  for (const removable of [true, false]) {
    for (const [old, picked] of [["granted", "denied"], ["denied", "granted"]]) {
      const name = `cũ ${old} → bấm ${picked}${removable ? "" : " (không gỡ được bản ghi cũ)"}`;
      const oldRaw = JSON.stringify({ v: 1, choice: old, at: NOW - 1000 });
      const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, stored: oldRaw, applied: old === "granted" ? "granted" : null });
      page.win.localStorage.setItem = () => {
        throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
      };
      if (!removable) {
        page.win.localStorage.removeItem = () => {
          throw new Error("storage blocked");
        };
      }
      // denied: thắng bản ghi cũ. granted: không lưu được nên không có hiệu lực, chỉ còn bản ghi cũ (nếu không gỡ được).
      const effective = picked === "denied" ? "denied" : removable ? null : old;
      assert.equal(setConsent(picked, page.win, NOW), picked === "denied", name);
      for (const at of [NOW, NOW + 1, NOW + 60_000]) {
        assert.equal(getConsent(page.win, at), effective, `${name}: getConsent ở +${at - NOW} ms`);
      }
      assert.notEqual(page.win[CONSENT_STATE_PROPERTY], "granted", `${name}: gtag không giữ granted`);
      withWindow(page.win, () => track("search", { search_term: "kiếm" }));
      assert.deepEqual(sent(page), [], `${name}: không gửi search`);
      assert.equal(page.store.get(CONSENT_STORAGE_KEY) ?? null, removable ? null : oldRaw,
        `${name}: bản ghi cũ trái lựa chọn vừa bấm bị gỡ để lần tải sau không đọc nhầm`);

      // Tab khác ghi lựa chọn mới sau đó: storage đổi nên theo storage.
      page.store.set(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, choice: old, at: NOW + 2 }));
      assert.equal(getConsent(page.win, NOW + 3), old, `${name}: tab khác đổi storage thì theo storage`);
    }
  }

  // setItem lỗi lần đầu vì đầy nhưng gỡ bản ghi cũ xong thì ghi được: storage giữ đúng lựa chọn mới.
  const page = fakeWindow("https://tqccl.com/tra-cuu/tuong/", { gtag: true, stored: JSON.stringify({ v: 1, choice: "granted", at: NOW - 1000 }) });
  const setItem = page.win.localStorage.setItem;
  page.win.localStorage.setItem = (key, value) => {
    if (page.store.has(key)) throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
    setItem(key, value);
  };
  assert.equal(setConsent("denied", page.win, NOW), true);
  assert.deepEqual(JSON.parse(page.store.get(CONSENT_STORAGE_KEY)), { v: 1, choice: "denied", at: NOW });
  assert.equal(getConsent(page.win, NOW), "denied");
});

/**
 * Cửa sổ của probe trong review vòng 2 (#205): mọi cửa sổ dùng chung một biến storage `shared.raw` (như hai tab cùng
 * origin), gtag ghi lại lệnh, script <head> đã áp "granted".
 */
function probeWindow(shared) {
  const calls = [];
  const win = {
    location: { hostname: "tqccl.com", pathname: "/" },
    [CONSENT_STATE_PROPERTY]: "granted",
    localStorage: {
      getItem: () => shared.raw,
      setItem: (key, value) => {
        shared.raw = value;
      },
      removeItem: () => {
        shared.raw = null;
      },
    },
    gtag: (...args) => calls.push(args),
  };
  return { win, calls, searches: () => calls.filter(([kind, name]) => kind === "event" && name === "search") };
}

test("B03 (#205 vòng 2): bản ghi granted có `at` ở tương lai ghi chen giữa hai lần đọc không mở khoá search", () => {
  const now = Date.now();
  const rec = (choice, at) => JSON.stringify({ v: 1, choice, at });
  for (const ahead of [40 * CONSENT_TTL_MS, 60_000, 5_000, 1000, 1]) withClock(now, () => {
    const shared = { raw: rec("granted", now - CONSENT_TTL_MS - 1) };
    const tab = probeWindow(shared);
    const future = rec("granted", now + ahead);
    let reads = 0;
    tab.win.localStorage.getItem = () => {
      const seen = shared.raw;
      if ((reads += 1) === 1) shared.raw = future;
      return seen;
    };
    withWindow(tab.win, () => track("search", { search_term: "synthetic-test" }));
    assert.deepEqual(tab.searches(), [], `at +${ahead} ms: không gửi chữ tự do`);
    assert.equal(tab.win[CONSENT_STATE_PROPERTY], "denied", `at +${ahead} ms: gtag bị hạ về denied`);
    assert.equal(getConsent(tab.win), null, `at +${ahead} ms: vẫn chưa đồng ý ở lần đọc sau`);
  });
});

test("B04 (#205 vòng 2): tab khác ghi denied giữa lúc gỡ bản ghi cũ và ghi lại khi quota lỗi thì denied thắng", () => {
  const now = Date.now();
  const shared = { raw: JSON.stringify({ v: 1, choice: "denied", at: now - 1000 }) };
  const tabA = probeWindow(shared);
  const tabB = probeWindow(shared);
  let attempts = 0;
  tabA.win.localStorage.setItem = () => {
    if ((attempts += 1) === 2) setConsent("denied", tabB.win, Date.now());
    throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
  };
  setConsent("granted", tabA.win, now);
  assert.equal(JSON.parse(shared.raw).choice, "denied", "storage giữ lựa chọn mới hơn của tab B");
  assert.equal(getConsent(tabA.win), "denied", "tab A theo lựa chọn mới hơn, không giữ granted chưa lưu");
  withWindow(tabA.win, () => track("search", { search_term: "synthetic-test" }));
  assert.deepEqual(tabA.searches(), [], "không gửi chữ tự do");
  assert.equal(tabA.win[CONSENT_STATE_PROPERTY], "denied");
});

test("B05 (#205 vòng 3): granted không lưu được không gửi chữ tự do sau khi tab khác ghi denied rồi xoá khóa, sự kiện storage chưa tới", () => {
  const shared = { raw: null };
  const make = () => {
    const calls = [];
    const win = {
      location: { hostname: "tqccl.com", pathname: "/" },
      document: { cookie: "" },
      localStorage: {
        getItem: () => shared.raw,
        setItem: (key, value) => {
          shared.raw = value;
        },
        removeItem: () => {
          shared.raw = null;
        },
      },
      addEventListener() {},
      gtag: (...args) => calls.push(args),
    };
    return { win, calls };
  };
  const tabA = make();
  const tabB = make();
  tabA.win.localStorage.setItem = () => {
    throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
  };
  setConsent("granted", tabA.win);
  setConsent("denied", tabB.win);
  tabB.win.localStorage.removeItem(CONSENT_STORAGE_KEY);
  assert.equal(shared.raw, null);
  assert.equal(getConsent(tabA.win), null, "tab A chưa đồng ý");
  withWindow(tabA.win, () => track("search", { search_term: "synthetic-test" }));
  assert.deepEqual(tabA.calls.filter(([kind, name]) => kind === "event" && name === "search"), [], "không gửi chữ tự do");
  assert.notEqual(tabA.win[CONSENT_STATE_PROPERTY], "granted");
});
