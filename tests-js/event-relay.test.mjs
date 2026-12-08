// js/event-relay.js (#159): module lõi gửi sự kiện GA4 qua cầu nối nạp động js/analytics.js, nên file analytics bị chặn
// thì module lõi vẫn nạp. Kiểm: không module lõi nào import tĩnh analytics.js; sự kiện gửi trước khi nạp xong được xếp
// hàng và gửi đúng thứ tự; sau khi nạp thì gửi ngay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const STATIC_ANALYTICS_IMPORT = /^\s*import\s[^;]*?from\s*['"]\.\/analytics\.js['"]/mu;
// Chỉ phần đo lường được import tĩnh: thanh đồng ý cần API đồng ý của analytics.js, và chính analytics.js.
const ANALYTICS_SIDE = new Set(["analytics.js", "consent-banner.js"]);

test("module lõi trong js/ không import tĩnh ./analytics.js; chỉ đi qua ./event-relay.js", () => {
  const offenders = readdirSync(new URL("js/", root))
    .filter((name) => name.endsWith(".js") && !ANALYTICS_SIDE.has(name))
    .filter((name) => STATIC_ANALYTICS_IMPORT.test(readFileSync(new URL(`js/${name}`, root), "utf8")));
  assert.deepEqual(offenders, []);
  const relay = readFileSync(new URL("js/event-relay.js", root), "utf8");
  assert.doesNotMatch(relay, STATIC_ANALYTICS_IMPORT);
  assert.match(relay, /import\(\s*['"]\.\/analytics\.js['"]\s*\)/u);
});

test("track xếp hàng trước khi analytics.js nạp xong, gửi đúng thứ tự; sau đó gửi ngay", async () => {
  const calls = [];
  // Storage đọc được, chưa có lựa chọn đồng ý (như trình duyệt): js/analytics.js đọc `window.localStorage` trước mỗi lần gửi.
  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window = { location: { hostname: "tqccl.com", pathname: "/doi-chuan/" }, localStorage, gtag: (...args) => calls.push(args) };
  try {
    const { track, analyticsReady } = await import("../js/event-relay.js");
    const params = { filter: "season", filter_value: "s1" };
    track("filter_change", params);
    track("donate_open");
    params.filter_value = "đã-đổi-sau-khi-gọi";
    await analyticsReady;
    assert.deepEqual(calls, [
      ["event", "filter_change", { filter: "season", filter_value: "s1" }],
      ["event", "donate_open", {}],
    ]);
    track("suggest_teams", { season: "s1", team_count: 3 });
    assert.deepEqual(calls.at(-1), ["event", "suggest_teams", { season: "s1", team_count: 3 }]);
  } finally {
    delete globalThis.window;
  }
});
