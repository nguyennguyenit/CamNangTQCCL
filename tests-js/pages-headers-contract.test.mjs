import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { DEFAULT_LOCALE, LOCALE_PREFIX, SITE_LOCALES } from "../js/i18n.js";
import { PUBLIC_ARTIFACTS } from "../src/lib/public-artifact-manifest.mjs";

const headersPath = new URL("../public/_headers", import.meta.url);
const robotsPath = new URL("../public/robots.txt", import.meta.url);
const redirectsPath = new URL("../public/_redirects", import.meta.url);
const cachePolicy = "public, max-age=0, must-revalidate";
/** Đích Quay lại của trang chi tiết đọc referrer cùng origin (Cmd/Ctrl/middle-click, tab mới); chính sách phải nằm trong repo chứ không chỉ ở Cloudflare. */
const referrerPolicy = "strict-origin-when-cross-origin";
/** HSTS bước 1 (#193): một ngày, chưa includeSubDomains, chưa preload. Nâng mức phải sửa cả hằng này và có quyết định riêng. */
const strictTransportSecurity = "max-age=86400";
/**
 * Tiền tố của mọi locale đã khai bảng ở `js/i18n.js`, kể cả locale chưa nối vào `SITE_LOCALES`: `_headers`,
 * `robots.txt` và `_redirects` là file tĩnh nên có luật cho locale sắp bật từ trước, đúng cả khi 2 hay 3 locale bật.
 */
const LOCALE_PREFIXES = Object.keys(LOCALE_PREFIX).filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => LOCALE_PREFIX[locale]);
const expectedRules = [
  "/*",
  "/",
  "/index.html",
  ...LOCALE_PREFIXES.map((prefix) => `${prefix}/*`),
  "/doi-chuan/*",
  "/doi-khac/*",
  "/khai-hoang/*",
  "/cung-ton/*",
  "/tra-cuu/*",
  "/theo-doi-chieu-mo/*",
  "/soi-doi-tu-anh/*",
  "/goi-y-doi-tu-kho/*",
  "/chien-bao/*",
  "/doi-cong-dong/*",
  "/doi-cua-toi/*",
  "/quan-tri/*",
  "/chinh-sach-bao-mat/*",
  "/dieu-khoan-su-dung/*",
  "/quy-tac-cong-dong/*",
  "/mien-tru-trach-nhiem/*",
  "/lien-he/*",
  "/bai-viet/*",
  "/rss.xml",
  "/llms.txt",
  "/llms-full.txt",
  "/llms/*",
  "/my-teams-source-index.json",
  "/404.html",
  "/js/*",
  "/css/*",
  "/fonts/*",
  "/heroes/*",
  "/data/*",
  "/favicon.png",
  "/og-image.png",
  "/logo.png",
  "/logo-cam-nang.svg",
  "/donate-qr.png",
];

function parseHeaders(source) {
  const rules = new Map();
  let activePath;
  for (const [index, rawLine] of source.split(/\r?\n/).entries()) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      activePath = line;
      assert.ok(activePath.startsWith("/"), `line ${index + 1}: path must start with /`);
      assert.ok(!rules.has(activePath), `line ${index + 1}: duplicate path`);
      rules.set(activePath, new Map());
      continue;
    }
    assert.ok(activePath, `line ${index + 1}: header has no path`);
    const match = line.trim().match(/^([^:]+):\s*(.+)$/);
    assert.ok(match, `line ${index + 1}: malformed header`);
    const name = match[1].toLowerCase();
    assert.ok(!rules.get(activePath).has(name), `line ${index + 1}: duplicate header`);
    rules.get(activePath).set(name, match[2]);
  }
  return rules;
}

function ruleMatches(rule, path) {
  if (!rule.endsWith("*")) return rule === path;
  return path.startsWith(rule.slice(0, -1));
}

function headerFor(rules, path, name) {
  const matched = [...rules]
    .filter(([rule]) => ruleMatches(rule, path))
    .map(([, headers]) => headers.get(name))
    .filter(Boolean);
  return matched.at(-1);
}

const policyFor = (rules, path) => headerFor(rules, path, "cache-control");

function visibleVersion({ policy, cachedVersion, deployedVersion, canRevalidate }) {
  if (!cachedVersion) return deployedVersion;
  const directives = new Set(policy.split(",").map((part) => part.trim()));
  if (directives.has("max-age=0") && directives.has("must-revalidate")) {
    return canRevalidate ? deployedVersion : null;
  }
  return cachedVersion;
}

test("_headers has exact mutable-asset revalidation rules", async () => {
  const rules = parseHeaders(await readFile(headersPath, "utf8"));
  assert.deepEqual([...rules.keys()], expectedRules);
  for (const [rule, headers] of rules) {
    // `/*` chỉ mang Referrer-Policy và HSTS (không phải luật cache); mọi luật còn lại chỉ mang đúng chính sách cache.
    assert.deepEqual(
      Object.fromEntries(headers),
      rule === "/*" ? { "referrer-policy": referrerPolicy, "strict-transport-security": strictTransportSecurity } : { "cache-control": cachePolicy },
      rule,
    );
  }
});

test("_headers đặt Referrer-Policy cho mọi route để trang chi tiết quay lại danh sách bằng referrer cùng origin", async () => {
  const rules = parseHeaders(await readFile(headersPath, "utf8"));
  assert.equal(rules.get("/*")?.get("referrer-policy"), referrerPolicy);
  // `/*` khớp mọi đường dẫn: shell, trang mục, trang chi tiết đội ở mọi bản ngôn ngữ.
  for (const path of ["/", "/doi-chuan/", "/doi-chuan/pk-s24-tu-ma-phi-hung/", "/doi-khac/hoang-ma-thuong/", "/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/",
    ...LOCALE_PREFIXES.flatMap((prefix) => [`${prefix}/`, `${prefix}/doi-chuan/pk-s24-tu-ma-phi-hung/`, `${prefix}/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/`])]) {
    assert.equal(headerFor(rules, path, "referrer-policy"), referrerPolicy, `${path} phải có Referrer-Policy`);
  }
  // Một nguồn duy nhất: không luật nào khác thêm hay ghi đè Referrer-Policy.
  assert.deepEqual([...rules].filter(([, headers]) => headers.has("referrer-policy")).map(([rule]) => rule), ["/*"]);
});

test("_headers bật HSTS bước 1 cho mọi route: max-age 1 ngày, chưa includeSubDomains, chưa preload (#193)", async () => {
  const rules = parseHeaders(await readFile(headersPath, "utf8"));
  const value = rules.get("/*")?.get("strict-transport-security");
  assert.equal(value, strictTransportSecurity);
  const directives = value.split(";").map((part) => part.trim().toLowerCase());
  assert.ok(!directives.includes("includesubdomains"), "chưa includeSubDomains");
  assert.ok(!directives.includes("preload"), "chưa preload");
  assert.ok(Number(directives.find((part) => part.startsWith("max-age="))?.slice(8)) <= 86400, "không nhảy thẳng lên max-age dài");
  for (const path of ["/", "/doi-chuan/", "/tra-cuu/tuong/luu-bi/", "/rss.xml", "/js/app.js", ...LOCALE_PREFIXES.map((prefix) => `${prefix}/`)]) {
    assert.equal(headerFor(rules, path, "strict-transport-security"), strictTransportSecurity, path);
  }
  // Một nguồn duy nhất: không luật nào khác thêm hay ghi đè HSTS.
  assert.deepEqual([...rules].filter(([, headers]) => headers.has("strict-transport-security")).map(([rule]) => rule), ["/*"]);
});

test("_headers covers every published shell and mutable raw asset", async () => {
  const rules = parseHeaders(await readFile(headersPath, "utf8"));
  const publicPaths = [
    "/",
    "/index.html",
    "/favicon.png",
    "/og-image.png",
    "/logo.png",
    "/logo-cam-nang.svg",
    "/donate-qr.png",
    ...PUBLIC_ARTIFACTS.map((artifact) => `/${artifact.kind}/${artifact.sourceBasename}`),
    "/fonts/be-vietnam-pro-400-latin.woff2",
    "/fonts/noto-serif-display-700-vietnamese.woff2",
    "/fonts/OFL.txt",
    "/heroes/tao-ngang.webp",
    "/data/recommended/current.json",
    `/data/recommended/${"1".repeat(64)}/manifest.json`,
    `/data/recommended/${"1".repeat(64)}/details-s-${"2".repeat(64)}.json`,
    "/404.html",
    "/doi-chuan/pk-s24-tu-ma-phi-hung/",
    "/doi-chuan/pk-s24-tu-ma-phi-hung/index.html",
    "/doi-khac/hoang-ma-thuong/",
    "/doi-khac/hoang-ma-thuong/index.html",
    "/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/",
    "/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/index.html",
    // Trang cộng đồng (noindex) vẫn là HTML tĩnh phải revalidate.
    ...["chien-bao", "doi-cong-dong", "doi-cua-toi", "quan-tri"].flatMap((page) => [`/${page}/`, `/${page}/index.html`]),
    // Trang đội cộng đồng dựng lúc build: cùng luật `/doi-cong-dong/*` và `/<locale>/*`.
    "/doi-cong-dong/3f2c-team/",
    "/doi-cong-dong/3f2c-team/index.html",
    ...LOCALE_PREFIXES.map((prefix) => `${prefix}/doi-cong-dong/3f2c-team/`),
    // Trang chính sách (bảo mật là URL khai với màn hình đồng ý OAuth của Google).
    ...["chinh-sach-bao-mat", "dieu-khoan-su-dung", "quy-tac-cong-dong", "mien-tru-trach-nhiem", "lien-he"]
      .flatMap((page) => [`/${page}/`, `/${page}/index.html`]),
    // Mọi trang mục mới đều phải revalidate như nhau.
    ...["doi-chuan", "doi-khac", "cung-ton", "khai-hoang", "tra-cuu", "theo-doi-chieu-mo", "soi-doi-tu-anh", "goi-y-doi-tu-kho"]
      .flatMap((section) => [`/${section}/`, `/${section}/index.html`]),
    // Blog: danh sách, bài (mọi locale), feed và llms.txt đổi mỗi lần xuất bản.
    "/bai-viet/",
    "/bai-viet/cach-danh-dat/index.html",
    ...LOCALE_PREFIXES.flatMap((prefix) => [`${prefix}/bai-viet/`, `${prefix}/bai-viet/kai-huang/`, `${prefix}/rss.xml`]),
    "/rss.xml",
    "/llms.txt",
    "/llms-full.txt",
    "/llms/doi-chuan/pk-s24.txt",
    "/llms/tra-cuu/tuong.txt",
    // Chỉ mục hash nguồn của Đội của tôi đổi cùng mỗi lần phát hành dữ liệu đội.
    "/my-teams-source-index.json",
    // Mỗi bản có tiền tố (zh, ja…): Landing, trang mục, ba họ trang chi tiết và trang cộng đồng dưới cùng một quy tắc.
    ...LOCALE_PREFIXES.flatMap((prefix) => [
      `${prefix}/`,
      `${prefix}/index.html`,
      ...["doi-chuan", "doi-khac", "cung-ton", "khai-hoang", "tra-cuu", "theo-doi-chieu-mo", "soi-doi-tu-anh", "goi-y-doi-tu-kho", "chien-bao", "doi-cong-dong", "doi-cua-toi", "quan-tri", "chinh-sach-bao-mat", "dieu-khoan-su-dung", "quy-tac-cong-dong", "mien-tru-trach-nhiem", "lien-he"]
        .flatMap((section) => [`${prefix}/${section}/`, `${prefix}/${section}/index.html`]),
      `${prefix}/doi-chuan/pk-s24-tu-ma-phi-hung/index.html`,
      `${prefix}/doi-khac/hoang-ma-thuong/`,
      `${prefix}/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/index.html`,
    ]),
  ];
  for (const path of publicPaths) {
    assert.equal(policyFor(rules, path), cachePolicy, `${path} must revalidate`);
  }
  for (const path of ["/pipeline/private.py", "/worker/src/index.ts", "/tests/example.py", "/plans/plan.md"]) {
    assert.equal(policyFor(rules, path), undefined, `${path} must not match a public rule`);
  }
  // The retired route family is no longer a published detail page, so no rule may claim it.
  for (const path of ["/teams/recommended/team-epoddo/", "/teams/legacy/team-intro-4/", "/teams/"]) {
    assert.equal(policyFor(rules, path), undefined, `${path} must not match a public rule`);
  }
});

test("cache policy models fresh clients and whole-artifact rollback", async () => {
  const rules = parseHeaders(await readFile(headersPath, "utf8"));
  const policy = policyFor(rules, "/js/app.js");
  assert.equal(visibleVersion({
    policy,
    cachedVersion: null,
    deployedVersion: "current",
    canRevalidate: true,
  }), "current");
  assert.equal(visibleVersion({
    policy,
    cachedVersion: "failed",
    deployedVersion: "known-good",
    canRevalidate: true,
  }), "known-good");
  assert.equal(visibleVersion({
    policy,
    cachedVersion: "failed",
    deployedVersion: "known-good",
    canRevalidate: false,
  }), null);
});

test("mọi locale có tiền tố đã khai bảng (kể cả chưa bật) đều có luật; mọi locale đang bật đều đã khai bảng", () => {
  assert.ok(LOCALE_PREFIXES.includes("/zh"));
  for (const locale of SITE_LOCALES) assert.equal(typeof LOCALE_PREFIX[locale], "string", `${locale} chưa khai LOCALE_PREFIX`);
});

test("robots.txt chặn trang quản trị của mọi locale ở mọi nhóm bot", async () => {
  const groups = (await readFile(robotsPath, "utf8")).trim().split(/\n\s*\n/u)
    .map((block) => block.split("\n"))
    .filter((lines) => lines[0].startsWith("User-agent:"));
  assert.ok(groups.length >= 5);
  for (const group of groups) {
    assert.deepEqual(group.slice(1), [
      "Allow: /",
      "Disallow: /quan-tri/",
      ...LOCALE_PREFIXES.map((prefix) => `Disallow: ${prefix}/quan-tri/`),
      "Disallow: /api/",
    ], group[0]);
  }
});

test("_redirects có luật cho mọi tiền tố locale (bộ sinh Python giữ danh sách tiền tố khớp LOCALE_PREFIX)", async () => {
  const rules = (await readFile(redirectsPath, "utf8")).split("\n").filter((line) => line && !line.startsWith("#"));
  const base = rules.filter((line) => !LOCALE_PREFIXES.some((prefix) => line.startsWith(`${prefix}/`)));
  assert.ok(base.length > 0, "_redirects không có luật bản Việt");
  assert.equal(rules.length, base.length * (LOCALE_PREFIXES.length + 1), "mỗi luật bản Việt có đúng một luật cho mỗi tiền tố");
  for (const line of base) {
    const [from, to, status] = line.split(" ");
    for (const prefix of LOCALE_PREFIXES) {
      assert.ok(rules.includes(`${prefix}${from} ${prefix}${to} ${status}`), `${prefix}: thiếu luật cho ${from}`);
    }
  }
});
