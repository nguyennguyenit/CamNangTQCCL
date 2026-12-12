import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import {
  PUBLIC_ARTIFACTS,
  artifactEntriesFor,
  validatePublicArtifactManifest,
} from "../src/lib/public-artifact-manifest.mjs";
import {
  lookupPublicationSnapshot,
  readPublicArtifact,
  seasonArtifactHashes,
  validatePublicArtifactTree,
  websiteDisplayPublicationSnapshot,
} from "../src/lib/root-static-artifacts.ts";
import { teamDetailCatalog } from "../src/lib/team-detail-routes.ts";
import { LEGACY_VARIANT_GUARD_SCRIPT } from "../src/lib/legacy-variant-guard.ts";
import { DEFAULT_LOCALE, LOCALE_OG, LOCALE_PREFIX, localeFromPath, localePath, pick, stripLocale } from "../js/i18n.js";
import { ANALYTICS_CONFIG } from "../js/config.js";
import { HREFLANG, SITE_LOCALES } from "../src/lib/locale-routes.ts";
import { lookupDetailRoutes } from "../src/lib/lookup-detail-routes.ts";
import { lookupBuildCorpus } from "../src/lib/lookup-pages.ts";
import { effectVersions, lookupDisplayName } from "../js/lookup-detail.js";
import {
  GET as sitemapGet,
  SITEMAP_MIME,
  sitemapDocument,
  sitemapLocations,
  blogSitemapRoutes,
  mirroredSitemapPaths,
  mirroredSitemapRoutes,
} from "../src/pages/sitemap.xml.ts";
import { ADMIN_ANALYTICS_MARKER, COMMUNITY_PAGES, cloudflareEmailObfuscationTargets, htmlElements, htmlTag, internalLinksWithReturnQuery, verifyAstroDist, verifyLanguageSwitcher } from "../scripts/verify-astro-dist.mjs";
import { jsonLd } from "../src/lib/blog-posts.ts";
import { articleJsonLd, blogIndexJsonLd, llmsDocument, rssDocument } from "../src/lib/blog-seo.ts";
import { assertFrontendShellContract, assertNoCloudflareEmailTargets, cskhAnchors } from "./frontend-shell-contract-assertions.mjs";
import { catalogDoc, heroesDoc, tacticsDoc } from "./fixtures/lookup-bundle-fixtures.mjs";
import { communityTeamSitemapRoutes } from "../src/pages/sitemap.xml.ts";
import { canonicalTeamPath, communityTeamPath, validateTeamsExport } from "../src/lib/community-teams.ts";
import { teamAuthorName } from "../src/lib/community-team-pages.ts";
import { communityTeamJsonLd } from "../src/lib/structured-data.ts";

const projectRoot = new URL("../", import.meta.url);

const jsonBytes = (value) => Buffer.from(`${JSON.stringify(value)}\n`);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const LEGACY_TEAM_ID = "team-intro-0";
const LEGACY_HANDLE = "vinh-quang-thuong";
/** Phương án admitted + đủ dữ liệu của đội gốc mẫu: chỉ đội gốc có phương án như vậy mới có trang Đội khác. */
const LEGACY_VARIANT_ID = `v-${"a".repeat(64)}`;
const LEGACY_ROUTE_SEGMENT = LEGACY_HANDLE;

const KHAIHOANG_TEAM_ID = "gia-cat-khac-sp-ma-sieu-phap-chinh";
const KHAIHOANG_HANDLE = KHAIHOANG_TEAM_ID;
const KHAIHOANG_ROUTE_SEGMENT = KHAIHOANG_HANDLE;
const KHAIHOANG_TITLE = "Gia Cát Khác · SP Mã Siêu · Pháp Chính";

const FIXTURE_ORIGIN = "https://tqccl.com";

/**
 * The fixture dist mirrors the built sitemap: the root page plus every catalog route, XML-escaped. Một mục là
 * URL trần hoặc `{loc, pair: [href theo thứ tự SITE_LOCALES]}` — trang có bản gương khai một `xhtml:link` cho mỗi locale + x-default.
 */
const fixtureSitemapXml = (entries) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.map((entry) => {
  const { loc, pair } = typeof entry === "string" ? { loc: entry, pair: null } : entry;
  const links = pair
    ? [...SITE_LOCALES.map((locale, index) => [HREFLANG[locale], pair[index]]), ["x-default", pair[0]]]
      .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>\n`).join("")
    : "";
  return `  <url>\n    <loc>${loc}</loc>\n${links}  </url>`;
}).join("\n")}
</urlset>
`;

/** Bản Việt của một đường dẫn và bản Trung dưới `/zh`. */
const zhPathOf = (viPath) => (viPath === "/" ? "/zh/" : `/zh${viPath}`);
/** Bản của một đường dẫn ở mọi locale đang bật (thứ tự `SITE_LOCALES`): output thật có một trang cho mỗi locale. */
const localizedPathsOf = (viPath) => SITE_LOCALES.map((locale) => localePath(viPath, locale));
/** Số URL sitemap cho mỗi locale: mọi route có bản gương + trang danh sách blog (chưa kể trang mùa). */
const SITEMAP_ROUTES_PER_LOCALE = 3008;

/** Nhóm mục sitemap (một cho mỗi locale) của một route có bản gương; `/` (Landing) được xếp riêng ở đầu. */
const mirroredEntries = (viPaths) => viPaths.flatMap((viPath) => {
  const pair = localizedPathsOf(viPath).map((path) => `${FIXTURE_ORIGIN}${path}`);
  return pair.map((loc) => ({ loc, pair }));
});
/** Thư mục dist của một locale (bản mặc định ở gốc, bản khác dưới tiền tố). */
const localeDistDir = (distDir, locale) => (LOCALE_PREFIX[locale] ? join(distDir, LOCALE_PREFIX[locale].slice(1)) : distDir);

/** Sitemap như generator phát: root trước, rồi mọi mục còn lại theo thứ tự URL. */
const orderedSitemap = (entries) => {
  const locOf = (entry) => (typeof entry === "string" ? entry : entry.loc);
  const root = entries.filter((entry) => locOf(entry) === `${FIXTURE_ORIGIN}/`);
  const rest = entries.filter((entry) => locOf(entry) !== `${FIXTURE_ORIGIN}/`).sort((a, b) => (locOf(a) < locOf(b) ? -1 : 1));
  return fixtureSitemapXml([...root, ...rest]);
};

/** Nhóm chuyển ngôn ngữ như layout phát: một link mỗi locale, bản đang xem `aria-current`, bản khác `data-lang-switch`. */
const languageSwitcherHtml = (locale, viPath) => `<nav class="lang-switcher" data-lang-switcher>${SITE_LOCALES.map((target) => (target === locale
  ? `<a class="lang-switch" href="${localePath(viPath, target)}" hreflang="${HREFLANG[target]}" aria-current="page" data-lang-current>${target}</a>`
  : `<a class="lang-switch" href="${localePath(viPath, target)}" hreflang="${HREFLANG[target]}" data-lang-switch>${target}</a>`)).join("")}</nav>`;

/** `<html lang>`, bộ hreflang và hai nhóm chuyển ngôn ngữ (header + menu mobile) mà verifier đòi ở mọi trang có bản gương. */
const pairHead = (locale, viPath) => [
  `<html lang="${HREFLANG[locale]}">`,
  ...SITE_LOCALES.map((target) => `<link rel="alternate" hreflang="${HREFLANG[target]}" href="${FIXTURE_ORIGIN}${localePath(viPath, target)}">`),
  `<link rel="alternate" hreflang="x-default" href="${FIXTURE_ORIGIN}${viPath}">`,
  languageSwitcherHtml(locale, viPath),
  languageSwitcherHtml(locale, viPath),
].join("");

const FIXTURE_ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${FIXTURE_ORIGIN}/sitemap.xml\n`;

const FIXTURE_HEADERS = "/\n  Cache-Control: max-age=0\n";
const FIXTURE_REDIRECTS = "/tra-cuu/chien-phap/cu/ /tra-cuu/chien-phap/moi/ 301\n";

/** Output blog đúng như build sinh ra từ một tập bài (rỗng khi không có API). */
async function writeBlogOutputs(distDir, posts = []) {
  for (const lang of SITE_LOCALES) {
    const prefix = localeDistDir(distDir, lang);
    const own = posts.filter((post) => post.lang === lang);
    await mkdir(join(prefix, "bai-viet"), { recursive: true });
    await writeFile(
      join(prefix, "bai-viet", "index.html"),
      `<!doctype html><script type="application/ld+json">${jsonLd(blogIndexJsonLd(lang, own, FIXTURE_ORIGIN))}</script>\n`,
    );
    await writeFile(join(prefix, "rss.xml"), rssDocument(lang, own, FIXTURE_ORIGIN));
  }
  await writeFile(join(distDir, "llms.txt"), llmsDocument(posts, FIXTURE_ORIGIN, { files: [], full: "", fullPath: "/llms-full.txt", groups: [] }));
}

/** Tám trang mục tĩnh của mô hình đường dẫn mới; 5 trang đầu có phạm vi mùa. `/tra-cuu/` là mục lục tĩnh (không app). */
const SECTION_PAGE_SPECS = [
  { path: "doi-chuan", section: "team-chuan", season: true },
  { path: "doi-khac", section: "team-khac", season: true },
  { path: "cung-ton", section: "coexist", season: true },
  { path: "khai-hoang", section: "khaihoang", season: false },
  { path: "tra-cuu", section: "lookup", season: false, hub: true },
  { path: "theo-doi-chieu-mo", section: "recruit-tracker", season: false },
  { path: "soi-doi-tu-anh", section: "analyze", season: false },
  { path: "goi-y-doi-tu-kho", section: "roster-recommend", season: false },
];
/** Tám trang nhóm Tra cứu (URL công khai), mỗi trang nạp app.js với nhóm của nó. */
const LOOKUP_GROUP_SPECS = [
  ["tuong", "heroes", "hero:luu-bi"],
  ["chien-phap", "tactics", "tactic:phong-thi-tran"],
  ["trang-bi", "equipment", "equipment:thanh-long-dao"],
  ["quan-su", "advisors", "advisor:tuan-uc"],
  ["cai-tao-binh-chung", "troop-mods", "troop-mod:ho-bao-ky"],
  ["cong-trinh", "buildings", "building:thai-hoc"],
  ["binh-thu", "books", "book:di-truc-bao-oan"],
  ["ky-luoc", "qilue", "qilue-card:bo-tri-thap-dien"],
].map(([slug, group, sampleId]) => ({ path: `tra-cuu/${slug}`, section: "lookup", season: false, group, sampleId }));
const LOOKUP_GROUP_PATHS = LOOKUP_GROUP_SPECS.map(({ path }) => `/${path}/`);
/** Trang nội dung tĩnh có bản gương (các trang chính sách): được index, canonical theo ngôn ngữ. */
const STATIC_PAGE_PATHS = ["/dieu-khoan-su-dung/", "/chinh-sach-bao-mat/", "/quy-tac-cong-dong/", "/mien-tru-trach-nhiem/", "/lien-he/"];
const staticPageHtml = (locale, viPath) =>
  `<!doctype html>${pairHead(locale, viPath)}<link rel="canonical" href="${FIXTURE_ORIGIN}${localePath(viPath, locale)}"><body>\n`;
const SECTION_LOCATIONS = SECTION_PAGE_SPECS.map(({ path }) => `${FIXTURE_ORIGIN}/${path}/`);
/** Trang danh sách blog của mọi locale luôn có và là bản dịch của nhau. */
const BLOG_INDEX_ENTRIES = mirroredEntries(["/bai-viet/"]);
/** Mọi mục sitemap của fixture: Landing, 8 trang mục, 8 trang nhóm Tra cứu, trang tĩnh, 2 trang chi tiết (mỗi route hai ngôn ngữ) và blog. */
const FIXTURE_SITEMAP_ENTRIES = [
  ...mirroredEntries(["/", ...SECTION_PAGE_SPECS.map(({ path }) => `/${path}/`), ...LOOKUP_GROUP_PATHS, ...STATIC_PAGE_PATHS, `/doi-khac/${LEGACY_ROUTE_SEGMENT}/`, `/khai-hoang/${KHAIHOANG_ROUTE_SEGMENT}/`]),
  ...BLOG_INDEX_ENTRIES,
];
const SEASON_MARKER = {
  "heroes-dict": `sha256:${"0".repeat(64)}`,
  tactics: `sha256:${"0".repeat(64)}`,
};

/** Khung lọc dựng sẵn tối thiểu quanh danh sách Đội chuẩn / Đội khác (thanh công cụ + sidebar lọc) mà verifier đòi. */
const PRERENDERED_SHELL = { toolbar: '<div class="reference-toolbar"></div>', filters: '<aside class="reference-filters collapsed"></aside>' };

/** Nội dung đội dựng sẵn tối thiểu mà verifier đòi ở bốn trang danh sách đội (vân tay publication ở `website`). */
const PRERENDERED_SECTION_BODY = {
  "team-chuan": `<h1 class="reference-title">Đội chuẩn</h1>${PRERENDERED_SHELL.toolbar}${PRERENDERED_SHELL.filters}<div class="reference-view" data-ssr-signature="[]"><article class="reference-team-card"><a data-team-detail-link href="/doi-chuan/x/"></a></article></div>`,
  "team-khac": `<h1 class="reference-title">Đội khác</h1>${PRERENDERED_SHELL.toolbar}${PRERENDERED_SHELL.filters}<div class="reference-view" data-ssr-signature="[]"><article class="reference-team-card"><a data-team-detail-link href="/doi-khac/x/"></a></article></div>`,
  coexist: '<h1 class="reference-title">Cùng Tồn</h1><div class="coexist-group-view" data-ssr-signature="[]"><article class="coexist-team-card"></article></div>',
  khaihoang: '<div class="khaihoang"><h1 class="reference-title">Khai hoang</h1><article class="kh-card"><a class="kh-title-link" href="/khai-hoang/x/"></a></article></div>',
};

/**
 * Script bảo vệ chống nháy tối thiểu mà verifier đòi làm CON ĐẦU của mount dựng sẵn (bản thật do `ssrStaleGuardScript` sinh): nằm sau mount
 * thì phần HTML đã stream về hiện ở trạng thái mặc định cho tới khi cả danh sách về.
 */
const PRERENDERED_GUARD = '<script>(function(c){try{document.getElementById(c.id).dataset.ssrStale="";}catch(e){}})({});</script>';

/** Thân chi tiết dựng sẵn tối thiểu mà verifier đòi ở mọi trang chi tiết đội. */
const PRERENDERED_DETAIL_BODY = '<div id="team-detail-body" data-prerendered><section><h2>Đội hình</h2></section></div>';

/** Trang mục trong fixture mang đúng payload mà verifier khóa theo bảng của phase. */
function sectionPageHtml({ path, locale, section, season, group, sampleId, registry, pin, seasonHashes, website }) {
  return [
    `<!doctype html>${pairHead(locale, `/${path}/`)}<body data-page-section="${section}"${group ? ` data-lookup-group="${group}"` : ""}>`,
    `<section id="section-${section}" class="section active"${PRERENDERED_SECTION_BODY[section] && website ? ` data-ssr-source="${website.pin.sha256}"` : ""}>`,
    PRERENDERED_SECTION_BODY[section] ? `${PRERENDERED_GUARD}${PRERENDERED_SECTION_BODY[section]}` : "",
    group ? `<button type="button" class="lookup-card-button" data-lookup-id="${sampleId}"></button>` : "",
    "</section>",
    season ? '<div id="season-controls"></div>' : "",
    `<script id="team-route-handles" type="application/json">${JSON.stringify(registry)}</script>`,
    `<script id="lookup-route-handles" type="application/json">{}</script>`,
    `<script id="recommended-publication" type="application/json">${JSON.stringify(pin)}</script>`,
    season ? `<script id="season-artifact-hashes" type="application/json">${JSON.stringify(seasonHashes)}</script>` : "",
    group === "books" ? `<script type="application/json" id="lookup-books-hash">"sha256:${"0".repeat(64)}"</script>` : "",
    '<script type="module" src="/js/app.js"></script>',
    "\n",
  ].join("");
}

/** Mục lục Tra cứu: tĩnh, chỉ script chuyển tiếp link cũ và thẻ link tới 8 trang nhóm; không app.js. */
const lookupHubHtml = (locale) => [
  `<!doctype html>${pairHead(locale, "/tra-cuu/")}<head><script id="lookup-hub-redirect">(function(){})();</script></head><body>`,
  ...LOOKUP_GROUP_SPECS.map(({ path, group }) =>
    `<a class="lookup-hub-card" href="${LOCALE_PREFIX[locale]}/${path}/" data-group="${group}"></a>`),
  "\n",
].join("");

/** Mọi trang chi tiết đội mang khối cộng đồng (chiến báo + bình luận) và entry của nó. */
const COMMUNITY_MOUNT_HTML = '<section id="community-root"></section><script type="module" src="/js/community-page.js"></script>';
/** Trang cộng đồng tĩnh: noindex, không canonical, chỉ mount + entry riêng. */
const communityPageHtml = (mount, entry) =>
  `<!doctype html><head><meta name="robots" content="noindex"></head><div ${mount}></div><script type="module" src="${entry}"></script>\n`;

/** Landing chỉ còn script chuyển tiếp hash cũ (bản Việt); không payload, không app.js. */
const LANDING_HTML = `<!doctype html>${pairHead("vi", "/")}<body><script id="legacy-route-redirect">(function(){})();</script>\n`;
const landingHtml = (locale) => (locale === DEFAULT_LOCALE ? LANDING_HTML : `<!doctype html>${pairHead(locale, "/")}<body>\n`);

/** 404 duy nhất của Pages: khối Việt, một khối ẩn cho mỗi locale có tiền tố và script chọn khối theo tiền tố. */
const NOT_FOUND_HTML = `<!doctype html><head><meta name="robots" content="noindex"></head><h1 id="not-found-title">Không tìm thấy trang</h1>${SITE_LOCALES.filter((locale) => LOCALE_PREFIX[locale]).map((locale) => `<section data-not-found="${locale}" lang="${HREFLANG[locale]}" hidden><h1 id="not-found-title-${locale}">${locale}</h1></section>`).join("")}<script id="not-found-locale">(function(){var L=${JSON.stringify(Object.fromEntries(SITE_LOCALES.filter((locale) => LOCALE_PREFIX[locale]).map((locale) => [locale, { prefix: LOCALE_PREFIX[locale] }])))};})();</script>\n`;

/** Font self-host là thư mục public tĩnh; fixture dist phải có bản sao byte-equal ở cả hai phía. */
async function writeStaticFonts(projectDir, distDir) {
  const source = await readdir(new URL("public/fonts/", projectRoot));
  assert.ok(source.includes("OFL.txt"), "public/fonts phải kèm giấy phép OFL");
  await mkdir(join(projectDir, "public", "fonts"), { recursive: true });
  await mkdir(join(distDir, "fonts"), { recursive: true });
  for (const name of source) {
    const bytes = await readFile(new URL(`public/fonts/${name}`, projectRoot));
    await writeFile(join(projectDir, "public", "fonts", name), bytes);
    await writeFile(join(distDir, "fonts", name), bytes);
  }
  // Chân dung tướng tự lưu (`public/heroes`) là thư mục tĩnh thứ hai; fixture dùng file giả, không phụ thuộc ảnh thật.
  await mkdir(join(projectDir, "public", "heroes"), { recursive: true });
  await mkdir(join(distDir, "heroes"), { recursive: true });
  await writeFile(join(projectDir, "public", "heroes", "sample.webp"), "RIFF-sample");
  await writeFile(join(distDir, "heroes", "sample.webp"), "RIFF-sample");
  // Ảnh báo cáo của nhật ký thực chiến Khai hoang (`public/khai-hoang-log`) là thư mục tĩnh thứ ba.
  await mkdir(join(projectDir, "public", "khai-hoang-log"), { recursive: true });
  await mkdir(join(distDir, "khai-hoang-log"), { recursive: true });
  await writeFile(join(projectDir, "public", "khai-hoang-log", "sample.webp"), "RIFF-log");
  await writeFile(join(distDir, "khai-hoang-log", "sample.webp"), "RIFF-log");
}

/** Ảnh tĩnh của public (favicon, ảnh chia sẻ og:image, logo, logo chữ, QR ủng hộ) được copy nguyên byte như Astro làm. */
async function writeStaticImages(projectDir, distDir) {
  for (const name of ["favicon.png", "og-image.png", "logo.png", "logo-cam-nang.svg", "donate-qr.png"]) {
    const bytes = await readFile(new URL(`public/${name}`, projectRoot));
    await writeFile(join(projectDir, "public", name), bytes);
    await writeFile(join(distDir, name), bytes);
  }
}

/** Head metadata is read back by attribute so tag order never decides the contract. */
const tagAttribute = (tag, name) => tag?.match(new RegExp(`${name}=["']([^"']*)["']`, "u"))?.[1] ?? null;
const linkHref = (html, rel) => tagAttribute(html.match(new RegExp(`<link[^>]+rel=["']${rel}["'][^>]*>`, "u"))?.[0], "href");
const metaContent = (html, key) => tagAttribute(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "u"))?.[0], "content");

/** robots.txt, the sitemap and every canonical are locked to the single configured origin. */
async function configuredSite() {
  const source = await readFile(new URL("../astro.config.mjs", import.meta.url), "utf8");
  const match = source.match(/site:\s*["'](https?:\/\/[^"']+)["']/u);
  assert.ok(match, "astro.config.mjs must declare an absolute site origin");
  return match[1];
}

/** Hash nguồn cố định của fixture và payload lưu đội tối thiểu mà trang chi tiết nhúng (khớp chỉ mục nguồn của fixture). */
const MY_TEAMS_HASH = "0123456789abcdef";
const savePayloadHtml = (kind, key) =>
  `<script type="application/json" id="team-save-payload">${jsonLd({ schema: 1, kind, items: { "": { defaultGroup: "ghep-team", draft: { source: { kind, key, contentHash: MY_TEAMS_HASH } }, unresolved: [] } } })}</script>`;

async function writeRecommendedFixture(projectDir, distDir, { legacyTeamsHash } = {}) {
  const generationId = "1".repeat(64);
  const scope = `s-${"2".repeat(64)}`;
  const sourceRoot = join(projectDir, "src", "data", "recommended-reference");
  const generation = join(sourceRoot, generationId);
  const output = join(distDir, "data", "recommended", generationId);
  await mkdir(generation, { recursive: true });
  await mkdir(output, { recursive: true });
  const teamsBytes = jsonBytes([{
    id: LEGACY_TEAM_ID,
    source: "team-intro",
    name: "Đội gốc",
    nickname: null,
    heroes: [{ name: "Tuân Úc", tactics: [], books: [], alternatives: [], note: null }],
    counters: { good: [], avoid: [] },
    notes: null,
  }]);
  await mkdir(join(projectDir, "data"), { recursive: true });
  await writeFile(join(projectDir, "data", "teams.json"), teamsBytes);
  const payloads = {
    "seasons.json": jsonBytes({ schemaVersion: 1, seasonOptions: [], scopes: [] }),
    "index.json": jsonBytes({ schemaVersion: 1, records: [] }),
    "other-teams.json": jsonBytes({ schemaVersion: 1, records: [{ legacyTeamId: LEGACY_TEAM_ID, legacyVariantId: LEGACY_VARIANT_ID, dataComplete: true }] }),
    "hero-summaries.json": jsonBytes({ schemaVersion: 1, provenance: {
      catalogSha256: `sha256:${"0".repeat(64)}`,
      recommendedJoin: "heroes[].nameRaw ↔ chinese|aliases", otherJoin: "holders[].nameRaw ↔ hanViet",
      unmatchedSlots: { recommended: 0, other: 0 }, ambiguousSlots: { recommended: 0, other: 0 },
    }, summaries: {} }),
    "tactic-summaries.json": jsonBytes({schemaVersion:1,provenance:{tacticCatalogSha256:`sha256:${"0".repeat(64)}`,heroCatalogSha256:`sha256:${"0".repeat(64)}`,recommendedJoin:"heroes[].tacticSlotsRaw ↔ chinese|aliases",otherJoin:"holders[].tacticSlotsRaw ↔ viet|hanViet",unmatchedSlots:{recommended:0,other:0},ambiguousSlots:{recommended:0,other:0}},summaries:{}}),
    [`details-${scope}.json`]: jsonBytes({ schemaVersion: 1, records: [] }),
  };
  const files = Object.fromEntries(Object.entries(payloads).map(([name, bytes]) => [name, { sha256: sha256(bytes), bytes: bytes.length }]));
  for (const [name, bytes] of Object.entries(payloads)) {
    await writeFile(join(generation, name), bytes);
    await writeFile(join(output, name), bytes);
  }
  const manifest = jsonBytes({
    schemaVersion: 1,
    generationId,
    dedupKeyVersion: 1,
    allowedScopeKeys: [scope],
    files,
    legacyTeamsHash: legacyTeamsHash ?? `sha256:${sha256(teamsBytes)}`,
  });
  await writeFile(join(generation, "manifest.json"), manifest);
  await writeFile(join(output, "manifest.json"), manifest);
  const current = jsonBytes({ schemaVersion: 1, generationId, manifestSha256: sha256(manifest) });
  await writeFile(join(sourceRoot, "current.json"), current);
  await mkdir(join(distDir, "data", "recommended"), { recursive: true });
  await writeFile(join(distDir, "data", "recommended", "current.json"), current);
  const pin = { schemaVersion: 1, generationId, manifestSha256: sha256(manifest) };
  const registry = {
    r: {},
    l: { [LEGACY_TEAM_ID]: LEGACY_HANDLE },
    k: { [KHAIHOANG_TEAM_ID]: KHAIHOANG_HANDLE },
  };
  for (const locale of SITE_LOCALES) {
    await mkdir(localeDistDir(distDir, locale), { recursive: true });
    await writeFile(join(localeDistDir(distDir, locale), "index.html"), landingHtml(locale));
  }
  for (const locale of SITE_LOCALES) {
    for (const spec of [...SECTION_PAGE_SPECS, ...LOOKUP_GROUP_SPECS]) {
      const dir = join(localeDistDir(distDir, locale), spec.path);
      await mkdir(dir, { recursive: true });
      await writeFile(
        join(dir, "index.html"),
        spec.hub ? lookupHubHtml(locale) : sectionPageHtml({ ...spec, locale, registry, pin, seasonHashes: SEASON_MARKER }),
      );
    }
  }
  for (const locale of SITE_LOCALES) {
    for (const viPath of STATIC_PAGE_PATHS) {
      const dir = join(localeDistDir(distDir, locale), viPath.slice(1, -1));
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "index.html"), staticPageHtml(locale, viPath));
    }
  }
  await writeFile(join(distDir, "404.html"), NOT_FOUND_HTML);
  for (const { htmlPath, mount, entry } of COMMUNITY_PAGES) {
    await mkdir(join(distDir, dirname(htmlPath)), { recursive: true });
    await writeFile(join(distDir, htmlPath), communityPageHtml(mount, entry));
  }
  // The route cutover reads its frozen handles from the ledger of the same project root.
  await mkdir(join(projectDir, "pipeline"), { recursive: true });
  const khaiHoangBytes = jsonBytes({ teams: [{ id: KHAIHOANG_TEAM_ID, title: KHAIHOANG_TITLE }] });
  await writeFile(join(projectDir, "data", "khaihoang.json"), khaiHoangBytes);
  const ledger = {
    schemaVersion: 3,
    generationId,
    legacyTeamsSha256: `sha256:${sha256(teamsBytes)}`,
    khaihoangSha256: `sha256:${sha256(khaiHoangBytes)}`,
    note: "Handle URL đã review; gán một lần, không suy lại từ displayNameVi.",
    handles: {
      recommended: {},
      legacy: { [LEGACY_TEAM_ID]: LEGACY_HANDLE },
      khaihoang: { [KHAIHOANG_TEAM_ID]: KHAIHOANG_HANDLE },
    },
    recommendedSeasons: {},
    retiredRecommended: {},
  };
  await writeFile(join(projectDir, "pipeline", "team-route-handles.json"), jsonBytes(ledger));
  // robots.txt is a static public artifact; the sitemap is derived from the same frozen catalog.
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "robots.txt"), FIXTURE_ROBOTS);
  await writeFile(join(distDir, "robots.txt"), FIXTURE_ROBOTS);
  const sitemap = orderedSitemap(FIXTURE_SITEMAP_ENTRIES);
  await writeFile(join(distDir, "sitemap.xml"), sitemap);
  await writeBlogOutputs(distDir);
  await writeFile(join(distDir, "my-teams-source-index.json"), `${JSON.stringify({ [`khaihoang:${KHAIHOANG_TEAM_ID}`]: MY_TEAMS_HASH, [`legacy:${LEGACY_TEAM_ID}`]: MY_TEAMS_HASH, [`legacy:${LEGACY_TEAM_ID}~${LEGACY_VARIANT_ID}`]: MY_TEAMS_HASH })}\n`);
  // Trang chi tiết có bản ở mọi locale cùng pin identity dưới thư mục tiền tố.
  for (const locale of SITE_LOCALES) {
    const base = localeDistDir(distDir, locale);
    await mkdir(join(base, "doi-khac", LEGACY_ROUTE_SEGMENT), { recursive: true });
    await writeFile(
      join(base, "doi-khac", LEGACY_ROUTE_SEGMENT, "index.html"),
      `<!doctype html>${pairHead(locale, `/doi-khac/${LEGACY_ROUTE_SEGMENT}/`)}<article id="team-detail-root" data-legacy-team-id="${LEGACY_TEAM_ID}" data-legacy-variant-id="${LEGACY_VARIANT_ID}" data-legacy-teams-sha256="sha256:${sha256(teamsBytes)}" data-generation-id="${generationId}" data-manifest-sha256="${sha256(manifest)}">${PRERENDERED_DETAIL_BODY}<script>${LEGACY_VARIANT_GUARD_SCRIPT}</script></article>${savePayloadHtml("legacy", LEGACY_TEAM_ID)}<script type="module" src="/js/team-detail.js"></script>${COMMUNITY_MOUNT_HTML}\n`,
    );
    await mkdir(join(base, "khai-hoang", KHAIHOANG_ROUTE_SEGMENT), { recursive: true });
    await writeFile(
      join(base, "khai-hoang", KHAIHOANG_ROUTE_SEGMENT, "index.html"),
      `<!doctype html>${pairHead(locale, `/khai-hoang/${KHAIHOANG_ROUTE_SEGMENT}/`)}<article id="team-detail-root" data-family="khaihoang" data-khaihoang-team-id="${KHAIHOANG_TEAM_ID}" data-khaihoang-sha256="sha256:${sha256(khaiHoangBytes)}">${PRERENDERED_DETAIL_BODY}</article>${savePayloadHtml("khaihoang", KHAIHOANG_TEAM_ID)}<script type="module" src="/js/khaihoang-detail.js"></script>${COMMUNITY_MOUNT_HTML}\n`,
    );
  }
  return { ledger, generationId, manifest, sitemap };
}

test("season bundle publishes exactly five sidecars with the shared resolver", async () => {
  assert.deepEqual(artifactEntriesFor("data").filter((entry) => entry.routeParam.startsWith("season-")).map((entry) => entry.routeParam).sort(), ["season-content-links", "season-evidence", "season-registry", "season-team-configs", "season-team-evaluations"]);
  assert.ok(artifactEntriesFor("js").some((entry) => entry.routeParam === "season-context"));
});

test("seasonal registry and evidence routes are explicit runtime artifacts", async () => {
  const seasonal = artifactEntriesFor("data").filter((entry) =>
    ["season-registry", "season-evidence"].includes(entry.routeParam));
  assert.deepEqual(seasonal.map((entry) => entry.routeParam).sort(), ["season-evidence", "season-registry"]);
  for (const entry of seasonal) {
    assert.equal(entry.publicationClass, "runtime");
    assert.equal(entry.mimeType, "application/json; charset=utf-8");
    assert.ok(Array.isArray(JSON.parse(await readFile(new URL(`data/${entry.sourceBasename}`, projectRoot), "utf8"))));
  }
});

test("season sidecars without manifest entries reject source inventory", async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), "tqccl-season-inventory-"));
  t.after(async () => {
    await import("node:fs/promises").then(({ rm }) => rm(rootDir, { recursive: true, force: true }));
  });
  await mkdir(join(rootDir, "data"));
  for (const name of ["season-registry", "season-evidence"]) {
    await writeFile(join(rootDir, "data", `${name}.json`), "[]\n");
  }
  await assert.rejects(validatePublicArtifactTree({ rootDir, manifest: [], kinds: ["data"] }), /source set mismatch/i);
});

test("manifest explicitly classifies every published root artifact", async () => {
  const expectedByKind = {};
  for (const kind of ["js", "css", "data"]) {
    const directory = new URL(`${kind}/`, projectRoot);
    const names = (await import("node:fs/promises"))
      .readdir(directory)
      .then((entries) => entries
        .filter((entry) => kind !== "data" || entry !== "sgsdeck")
        .sort());
    expectedByKind[kind] = await names;
  }

  validatePublicArtifactManifest(PUBLIC_ARTIFACTS);
  for (const kind of ["js", "css", "data"]) {
    const entries = artifactEntriesFor(kind);
    assert.deepEqual(
      entries.map((entry) => entry.sourceBasename).sort(),
      expectedByKind[kind],
    );
    assert.equal(new Set(entries.map((entry) => entry.routeParam)).size, entries.length);
    assert.ok(entries.every((entry) => !entry.routeParam.includes(".")));
  }

  const dataClasses = Object.fromEntries(
    artifactEntriesFor("data").map((entry) => [entry.sourceBasename, entry.publicationClass]),
  );
  for (const name of [
    "teams.json",
    "coexist.json",
    "khaihoang.json",
    "tactics.json",
    "heroes-dict.json",
    "books-dict.json",
    "team-tier.json",
  ]) {
    assert.equal(dataClasses[name], "runtime");
  }
  assert.equal(dataClasses["facets.json"], "legacy-public/build-input");
  assert.equal(dataClasses["tactics-generic.json"], "legacy-public/build-input");
});

test("manifest rejects route collisions, extension mistakes, and unknown kinds", () => {
  const valid = {
    kind: "data",
    routeParam: "teams",
    sourceBasename: "teams.json",
    publicationClass: "runtime",
    mimeType: "application/json; charset=utf-8",
  };

  assert.throws(
    () => validatePublicArtifactManifest([valid, { ...valid }]),
    /duplicate/i,
  );
  assert.throws(
    () => validatePublicArtifactManifest([{ ...valid, routeParam: "teams.json" }]),
    /extensionless/i,
  );
  assert.throws(
    () => validatePublicArtifactManifest([{ ...valid, kind: "private" }]),
    /kind/i,
  );
  assert.throws(
    () => validatePublicArtifactManifest([{ ...valid, sourceBasename: "../teams.json" }]),
    /basename/i,
  );
});

test("artifact reader returns exact bytes and rejects unknown, missing, and symlink sources", async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), "tqccl-astro-artifacts-"));
  t.after(async () => {
    await import("node:fs/promises").then(({ rm }) => rm(rootDir, { recursive: true, force: true }));
  });
  await mkdir(join(rootDir, "data"));
  await writeFile(join(rootDir, "data", "fixture.json"), "{\"ok\":true}\n");
  const manifest = [{
    kind: "data",
    routeParam: "fixture",
    sourceBasename: "fixture.json",
    publicationClass: "runtime",
    mimeType: "application/json; charset=utf-8",
  }];

  const artifact = await readPublicArtifact({
    kind: "data",
    routeParam: "fixture",
    rootDir,
    manifest,
  });
  assert.equal(artifact.bytes.toString(), "{\"ok\":true}\n");
  assert.equal(artifact.mimeType, "application/json; charset=utf-8");

  await assert.rejects(
    readPublicArtifact({ kind: "data", routeParam: "unknown", rootDir, manifest }),
    /not allowlisted/i,
  );
  await writeFile(join(rootDir, "outside.json"), "{}");
  await symlink(join(rootDir, "outside.json"), join(rootDir, "data", "fixture-link.json"));
  await assert.rejects(
    readPublicArtifact({
      kind: "data",
      routeParam: "fixture-link",
      rootDir,
      manifest: [{ ...manifest[0], routeParam: "fixture-link", sourceBasename: "fixture-link.json" }],
    }),
    /symlink|regular file/i,
  );
  await assert.rejects(
    readPublicArtifact({
      kind: "data",
      routeParam: "missing",
      rootDir,
      manifest: [{ ...manifest[0], routeParam: "missing", sourceBasename: "missing.json" }],
    }),
    /missing|ENOENT/i,
  );
});

test("artifact tree rejects symlinked directories and source-set drift", async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), "tqccl-astro-tree-"));
  const outsideDir = await mkdtemp(join(tmpdir(), "tqccl-astro-outside-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await Promise.all([
      rm(rootDir, { recursive: true, force: true }),
      rm(outsideDir, { recursive: true, force: true }),
    ]);
  });
  await writeFile(join(outsideDir, "fixture.json"), "{}\n");
  await symlink(
    `../${outsideDir.split("/").at(-1)}`,
    join(rootDir, "data"),
    "dir",
  );
  const manifest = [{
    kind: "data",
    routeParam: "fixture",
    sourceBasename: "fixture.json",
    publicationClass: "runtime",
    mimeType: "application/json; charset=utf-8",
  }];
  await assert.rejects(
    validatePublicArtifactTree({ rootDir, manifest, kinds: ["data"] }),
    /real directory|escapes/i,
  );

  const driftRoot = await mkdtemp(join(tmpdir(), "tqccl-astro-drift-"));
  t.after(async () => {
    await import("node:fs/promises").then(({ rm }) =>
      rm(driftRoot, { recursive: true, force: true }));
  });
  await mkdir(join(driftRoot, "data"));
  await writeFile(join(driftRoot, "data", "fixture.json"), "{}\n");
  await writeFile(join(driftRoot, "data", "unexpected.json"), "{}\n");
  await assert.rejects(
    validatePublicArtifactTree({ rootDir: driftRoot, manifest, kinds: ["data"] }),
    /source set mismatch/i,
  );
});

test("artifact tree accepts only the optional private SGSDeck data subtree", async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), "tqccl-astro-private-data-"));
  const outsideDir = await mkdtemp(join(tmpdir(), "tqccl-astro-private-outside-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await Promise.all([
      rm(rootDir, { recursive: true, force: true }),
      rm(outsideDir, { recursive: true, force: true }),
    ]);
  });
  await mkdir(join(rootDir, "data"));
  await writeFile(join(rootDir, "data", "fixture.json"), "{}\n");
  const manifest = [{
    kind: "data",
    routeParam: "fixture",
    sourceBasename: "fixture.json",
    publicationClass: "runtime",
    mimeType: "application/json; charset=utf-8",
  }];

  await mkdir(join(rootDir, "data", "sgsdeck"));
  await writeFile(join(rootDir, "data", "sgsdeck", "manifest.json"), "{}\n");
  await validatePublicArtifactTree({ rootDir, manifest, kinds: ["data"] });

  await mkdir(join(rootDir, "data", "other-private"));
  await assert.rejects(
    validatePublicArtifactTree({ rootDir, manifest, kinds: ["data"] }),
    /source set mismatch/i,
  );
  await import("node:fs/promises").then(({ rm }) =>
    rm(join(rootDir, "data", "other-private"), { recursive: true, force: true }));

  await import("node:fs/promises").then(({ rm }) =>
    rm(join(rootDir, "data", "sgsdeck"), { recursive: true, force: true }));
  await writeFile(join(rootDir, "data", "sgsdeck"), "not a directory\n");
  await assert.rejects(
    validatePublicArtifactTree({ rootDir, manifest, kinds: ["data"] }),
    /private artifact subtree|real directory/i,
  );

  await import("node:fs/promises").then(({ rm }) => rm(join(rootDir, "data", "sgsdeck")));
  await symlink(outsideDir, join(rootDir, "data", "sgsdeck"), "dir");
  await assert.rejects(
    validatePublicArtifactTree({ rootDir, manifest, kinds: ["data"] }),
    /private artifact subtree|real directory|escapes/i,
  );
});

test("dist verifier rejects missing, unexpected, and symlinked output", async (t) => {
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-astro-verify-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-astro-verify-dist-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await Promise.all([
      rm(projectDir, { recursive: true, force: true }),
      rm(distDir, { recursive: true, force: true }),
    ]);
  });
  const manifest = [{
    kind: "data",
    routeParam: "fixture",
    sourceBasename: "fixture.json",
    publicationClass: "runtime",
    mimeType: "application/json; charset=utf-8",
  }];
  await mkdir(join(projectDir, "data"));
  await mkdir(join(projectDir, "public"));
  await mkdir(join(distDir, "data"));
  await writeFile(join(projectDir, "data", "fixture.json"), "{}\n");
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "index.html"), "<!doctype html>\n");
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);

  await assert.rejects(
    verifyAstroDist({
      projectRoot: new URL(`file://${projectDir}/`),
      distDir: new URL(`file://${distDir}/`),
      manifest,
    }),
    /missing: data\/fixture\.json/i,
  );

  await writeFile(join(distDir, "data", "fixture.json"), "{}\n");
  await writeFile(join(distDir, "unexpected.txt"), "private\n");
  await assert.rejects(
    verifyAstroDist({
      projectRoot: new URL(`file://${projectDir}/`),
      distDir: new URL(`file://${distDir}/`),
      manifest,
    }),
    /unexpected: unexpected\.txt/i,
  );

  const { rm } = await import("node:fs/promises");
  await rm(join(distDir, "unexpected.txt"));
  await writeFile(join(distDir, "_headers"), "tampered\n");
  await assert.rejects(
    verifyAstroDist({
      projectRoot: new URL(`file://${projectDir}/`),
      distDir: new URL(`file://${distDir}/`),
      manifest,
    }),
    /control artifact bytes differ/i,
  );
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await symlink(join(projectDir, "data", "fixture.json"), join(distDir, "fixture-link.json"));
  await assert.rejects(
    verifyAstroDist({
      projectRoot: new URL(`file://${projectDir}/`),
      distDir: new URL(`file://${distDir}/`),
      manifest,
    }),
    /must not contain symlinks/i,
  );
});

test("dist verifier admits exactly the catalog team pages, the 404 and no stale publication", async (t) => {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-astro-teams-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-astro-teams-dist-"));
  t.after(async () => {
    await Promise.all([
      rm(projectDir, { recursive: true, force: true }),
      rm(distDir, { recursive: true, force: true }),
    ]);
  });
  const manifest = [];
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  const fixture = await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({
    projectRoot: new URL(`file://${projectDir}/`),
    distDir: new URL(`file://${distDir}/`),
    manifest,
  });

  const result = await verify();
  assert.ok(result.files.includes(`doi-khac/${LEGACY_ROUTE_SEGMENT}/index.html`));
  assert.ok(result.files.includes("404.html"));
  assert.ok(!result.files.some((file) => file.startsWith("teams/")));
  // Registry mùa rỗng: không có trang mùa nào; một trang mùa lạc vào dist là file thừa (cả hai ngôn ngữ).
  for (const stray of ["doi-chuan/pk-s24/index.html", "zh/doi-chuan/pk-s24/index.html"]) {
    await mkdir(dirname(join(distDir, stray)), { recursive: true });
    await writeFile(join(distDir, stray), "<!doctype html>\n");
    await assert.rejects(verify(), new RegExp(`unexpected: ${stray.replaceAll("/", "\\/").replace(".", "\\.")}`, "i"), stray);
    await rm(join(distDir, stray));
    await rm(dirname(join(distDir, stray)), { recursive: true });
  }
  await verify();
  await writeFile(join(distDir, "sitemap.xml"), fixture.sitemap.replaceAll(FIXTURE_ORIGIN, "https://wrong.example"));
  await assert.rejects(verify(), /sitemap.*generated document/i);
  await writeFile(join(distDir, "sitemap.xml"), fixture.sitemap.replace("</loc>", "?q=wrong</loc>"));
  await assert.rejects(verify(), /sitemap.*generated document/i);
  await writeFile(join(distDir, "sitemap.xml"), fixture.sitemap.replace("</urlset>", "<broken></urlset>"));
  await assert.rejects(verify(), /sitemap.*generated document/i);
  await writeFile(join(distDir, "sitemap.xml"), fixture.sitemap);
  const validNotFound = await readFile(join(distDir, "404.html"), "utf8");
  await writeFile(join(distDir, "404.html"), validNotFound.replace('<meta name="robots" content="noindex">', ""));
  await assert.rejects(verify(), /404.*noindex/i);
  await writeFile(
    join(distDir, "404.html"),
    validNotFound.replace(
      "</head>",
      '<link rel="canonical" href="https://tqccl.com/404/"><meta property="og:url" content="https://tqccl.com/404/"></head>',
    ),
  );
  await assert.rejects(verify(), /404.*canonical|404.*og:url/i);
  await writeFile(join(distDir, "404.html"), validNotFound);

  await rm(join(distDir, "404.html"));
  await assert.rejects(verify(), /missing: 404\.html/i);
  await writeFile(join(distDir, "404.html"), validNotFound);

  // The verifier's inventory is the ledger's frozen segment, not a path it re-derives.
  const relocated = { ...fixture.ledger, handles: { ...fixture.ledger.handles, legacy: { [LEGACY_TEAM_ID]: "hoang-ma-thuong" } } };
  await writeFile(join(projectDir, "pipeline", "team-route-handles.json"), jsonBytes(relocated));
  await assert.rejects(verify(), /missing: doi-khac\/hoang-ma-thuong\/index\.html/i);
  await assert.rejects(verify(), /unexpected: doi-khac\/vinh-quang-thuong\/index\.html/i);
  await writeFile(join(projectDir, "pipeline", "team-route-handles.json"), jsonBytes(fixture.ledger));

  // A relocated Khai hoang handle moves that page too: the frozen segment is the inventory.
  const relocatedKhaiHoang = { ...fixture.ledger, handles: { ...fixture.ledger.handles, khaihoang: { [KHAIHOANG_TEAM_ID]: "khai-hoang-doi-ten" } } };
  await writeFile(join(projectDir, "pipeline", "team-route-handles.json"), jsonBytes(relocatedKhaiHoang));
  // Danh sách sắp theo đường dẫn: bản có tiền tố đứng trước bản Việt khi tiền tố nhỏ hơn theo thứ tự chữ.
  await assert.rejects(verify(), /missing: (?:[^;]*, )?khai-hoang\/khai-hoang-doi-ten\/index\.html/i);
  await assert.rejects(verify(), /unexpected: (?:[^;]*, )?khai-hoang\/gia-cat-khac-sp-ma-sieu-phap-chinh\/index\.html/i);
  await writeFile(join(projectDir, "pipeline", "team-route-handles.json"), jsonBytes(fixture.ledger));

  // Every Khai hoang page pins its own identity, its source hash and its own entry.
  const khaiHoangPagePath = join(distDir, "khai-hoang", KHAIHOANG_ROUTE_SEGMENT, "index.html");
  const validKhaiHoangPage = await readFile(khaiHoangPagePath, "utf8");
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace(`data-khaihoang-team-id="${KHAIHOANG_TEAM_ID}"`, 'data-khaihoang-team-id="team-doi-ten"'));
  await assert.rejects(verify(), /lacks its validated pin/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace(/data-khaihoang-sha256="[^"]+"/u, `data-khaihoang-sha256="sha256:${"0".repeat(64)}"`));
  await assert.rejects(verify(), /lacks its validated pin/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace('src="/js/khaihoang-detail.js"', 'src="/js/app.js"'));
  await assert.rejects(verify(), /does not load its own entry|boots the root application/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage);

  // Thân chi tiết phải dựng sẵn trong HTML: thiếu thân, ẩn thân, hoặc còn câu chờ/đòi JavaScript đều làm hỏng build.
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace(PRERENDERED_DETAIL_BODY, '<div id="team-detail-body" hidden></div>'));
  await assert.rejects(verify(), /lacks its prerendered body/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace(PRERENDERED_DETAIL_BODY, `<div id="team-detail-status">Đang tải chi tiết…</div>${PRERENDERED_DETAIL_BODY}`));
  await assert.rejects(verify(), /waiting or JavaScript-required state/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage.replace(PRERENDERED_DETAIL_BODY, `${PRERENDERED_DETAIL_BODY}<noscript><p>Trang chi tiết cần JavaScript</p></noscript>`));
  await assert.rejects(verify(), /waiting or JavaScript-required state/i);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage);

  // Bốn trang danh sách đội phải mang đội mặc định dựng sẵn, đúng một h1 và không đòi JavaScript.
  for (const [pagePath, mutate, expected] of [
    ["doi-chuan", (html) => html.replace(PRERENDERED_SECTION_BODY["team-chuan"], ""), /lacks its prerendered default content/i],
    // Có danh sách mà thiếu khung lọc dựng sẵn: bố cục sẽ nhảy khi app.js boot.
    ["zh/doi-chuan", (html) => html.replace(PRERENDERED_SHELL.toolbar, ""), /lacks its prerendered default content \(class="reference-toolbar"\)/i],
    ["doi-khac", (html) => html.replace(PRERENDERED_SHELL.filters, ""), /lacks its prerendered default content \(class="reference-filters\)/i],
    ["zh/khai-hoang", (html) => html.replace(PRERENDERED_SECTION_BODY.khaihoang, ""), /lacks its prerendered default content/i],
    ["cung-ton", (html) => html.replace(PRERENDERED_SECTION_BODY.coexist, `${PRERENDERED_SECTION_BODY.coexist}<h1>Hai</h1>`), /exactly one h1/i],
    ["doi-khac", (html) => html.replace(PRERENDERED_SECTION_BODY["team-khac"], `${PRERENDERED_SECTION_BODY["team-khac"]}<noscript><p>Mục này cần JavaScript để hiển thị nội dung.</p></noscript>`), /waiting or JavaScript-required text/i],
    // Script bảo vệ chống nháy phải là con đầu của mount: đặt sau mount (hoặc thiếu) thì phần HTML đã stream về hiện sai trạng thái trước khi nó chạy.
    ["doi-chuan", (html) => html.replace(PRERENDERED_GUARD, "").replace("</section>", `</section>${PRERENDERED_GUARD}`), /stale guard must be the first child of its mount/i],
    ["zh/khai-hoang", (html) => html.replace(PRERENDERED_GUARD, ""), /stale guard must be the first child of its mount/i],
  ]) {
    const sectionPath = join(distDir, ...pagePath.split("/"), "index.html");
    const validSection = await readFile(sectionPath, "utf8");
    await writeFile(sectionPath, mutate(validSection));
    await assert.rejects(verify(), expected, pagePath);
    await writeFile(sectionPath, validSection);
  }

  // Hai trang chi tiết cùng <title> hoặc cùng meta description thì tab/kết quả tìm kiếm không phân biệt được.
  const legacyDetailPath = join(distDir, "doi-khac", LEGACY_ROUTE_SEGMENT, "index.html");
  const validLegacyDetail = await readFile(legacyDetailPath, "utf8");
  const withHead = (html, title, description) => html.replace("<!doctype html>", `<!doctype html><head><title>${title}</title><meta name="description" content="${description}"></head>`);
  await writeFile(legacyDetailPath, withHead(validLegacyDetail, "Đội A — Đội khác", "Mô tả A"));
  await writeFile(khaiHoangPagePath, withHead(validKhaiHoangPage, "Đội B — Khai hoang", "Mô tả B"));
  await verify();
  await writeFile(khaiHoangPagePath, withHead(validKhaiHoangPage, "Đội A — Đội khác", "Mô tả B"));
  await assert.rejects(verify(), /duplicate <title>.*Đội A — Đội khác/i);
  await writeFile(khaiHoangPagePath, withHead(validKhaiHoangPage, "Đội B — Khai hoang", "Mô tả A"));
  await assert.rejects(verify(), /duplicate meta description.*Mô tả A/i);
  await writeFile(legacyDetailPath, validLegacyDetail);
  await writeFile(khaiHoangPagePath, validKhaiHoangPage);

  await mkdir(join(distDir, "doi-khac", "team-khong-co"), { recursive: true });
  await writeFile(join(distDir, "doi-khac", "team-khong-co", "index.html"), "<!doctype html>\n");
  await assert.rejects(verify(), /unexpected: doi-khac\/team-khong-co\/index\.html/i);
  await rm(join(distDir, "doi-khac", "team-khong-co"), { recursive: true });

  // A page still emitted under the retired route family is not part of the inventory.
  await mkdir(join(distDir, "teams", "legacy", LEGACY_TEAM_ID), { recursive: true });
  await writeFile(join(distDir, "teams", "legacy", LEGACY_TEAM_ID, "index.html"), "<!doctype html>\n");
  await assert.rejects(verify(), /unexpected: teams\/legacy\/team-intro-0\/index\.html/i);
  await rm(join(distDir, "teams"), { recursive: true });

  // Each legacy publication pin is independently enforced while identity/raw pins remain valid.
  const legacyPagePath = join(distDir, "doi-khac", LEGACY_ROUTE_SEGMENT, "index.html");
  const validLegacyPage = await readFile(legacyPagePath, "utf8");
  await writeFile(legacyPagePath, validLegacyPage.replace(/\sdata-generation-id="[^"]+"/, ""));
  await assert.rejects(verify(), /lacks its validated pin/i);
  await writeFile(
    legacyPagePath,
    validLegacyPage.replace(/data-manifest-sha256="[^"]+"/, `data-manifest-sha256="${"0".repeat(64)}"`),
  );
  await assert.rejects(verify(), /lacks its validated pin/i);
  // Trang chi tiết thiếu khối cộng đồng, hay trang cộng đồng bị index, đều làm hỏng build.
  await writeFile(legacyPagePath, validLegacyPage.replace('<section id="community-root"></section>', ""));
  await assert.rejects(verify(), /lacks its community section/i);
  await writeFile(legacyPagePath, validLegacyPage);
  const adminPath = join(distDir, "quan-tri", "index.html");
  const validAdmin = await readFile(adminPath, "utf8");
  await writeFile(adminPath, validAdmin.replace('<meta name="robots" content="noindex">', ""));
  await assert.rejects(verify(), /community page must declare robots=noindex/i);
  await writeFile(adminPath, validAdmin);
  // Khu quản trị không nạp Google Analytics: script gtag hay id đo lọt vào HTML đều làm hỏng build (deploy chỉ chạy `verify`).
  await writeFile(adminPath, `${validAdmin}<script>window.dataLayer = [];</script>`);
  await assert.rejects(verify(), /admin console must carry no analytics/i);
  await writeFile(adminPath, `${validAdmin}<span>${ANALYTICS_CONFIG.measurementId}</span>`);
  await assert.rejects(verify(), /admin console must carry no analytics/i);
  await writeFile(adminPath, validAdmin);
  // Đội của tôi (vi + zh) là trang cộng đồng noindex: bỏ noindex hoặc bỏ mount/entry đều làm hỏng build.
  const myTeamsPath = join(distDir, "zh", "doi-cua-toi", "index.html");
  const validMyTeams = await readFile(myTeamsPath, "utf8");
  await writeFile(myTeamsPath, validMyTeams.replace('<meta name="robots" content="noindex">', ""));
  await assert.rejects(verify(), /community page must declare robots=noindex.*doi-cua-toi/i);
  await writeFile(myTeamsPath, validMyTeams.replace('id="my-teams"', 'id="other"'));
  await assert.rejects(verify(), /doi-cua-toi/i);
  await writeFile(myTeamsPath, validMyTeams);
  // Chính sách bảo mật là URL khai với Google OAuth: phải index được và canonical đúng bản ngôn ngữ.
  const privacyZhPath = join(distDir, "zh", "chinh-sach-bao-mat", "index.html");
  const validPrivacyZh = await readFile(privacyZhPath, "utf8");
  await writeFile(privacyZhPath, validPrivacyZh.replace("<body>", '<meta name="robots" content="noindex"><body>'));
  await assert.rejects(verify(), /static page must stay indexable/i);
  await writeFile(privacyZhPath, validPrivacyZh.replace(`rel="canonical" href="${FIXTURE_ORIGIN}/zh/`, `rel="canonical" href="${FIXTURE_ORIGIN}/`));
  await assert.rejects(verify(), /static page lacks its own canonical/i);
  await writeFile(privacyZhPath, validPrivacyZh);
  // Tra cứu: mục lục tĩnh không được nạp app, trang nhóm phải có trang đầu dựng sẵn, và thiếu trang nhóm nào cũng hỏng build.
  const hubPath = join(distDir, "tra-cuu", "index.html");
  const validHub = await readFile(hubPath, "utf8");
  await writeFile(hubPath, `${validHub}<script type="module" src="/js/app.js"></script>`);
  await assert.rejects(verify(), /lookup hub must not boot the root application/i);
  await writeFile(hubPath, validHub.replace('href="/tra-cuu/binh-thu/"', 'href="/tra-cuu/?group=books"'));
  await assert.rejects(verify(), /lookup hub lacks its card for \/tra-cuu\/binh-thu\//i);
  await writeFile(hubPath, validHub);
  const zhTacticsPath = join(distDir, "zh", "tra-cuu", "chien-phap", "index.html");
  const validZhTactics = await readFile(zhTacticsPath, "utf8");
  await writeFile(zhTacticsPath, validZhTactics.replace(/<button[^>]*data-lookup-id=[^>]*><\/button>/u, ""));
  await assert.rejects(verify(), /lookup group page lacks its prerendered first page/i);
  await writeFile(zhTacticsPath, validZhTactics);
  const buildingsPath = join(distDir, "tra-cuu", "cong-trinh", "index.html");
  const validBuildings = await readFile(buildingsPath, "utf8");
  await rm(dirname(buildingsPath), { recursive: true });
  await assert.rejects(verify(), /missing: tra-cuu\/cong-trinh\/index\.html/i);
  await mkdir(dirname(buildingsPath));
  await writeFile(buildingsPath, validBuildings);
  await verify();
  await rm(join(distDir, "chien-bao"), { recursive: true });
  await assert.rejects(verify(), /missing: chien-bao\/index\.html/i);

  // A selected publication built from different raw originals must fail the build.
  const stale = await mkdtemp(join(tmpdir(), "tqccl-astro-teams-stale-"));
  const staleDist = await mkdtemp(join(tmpdir(), "tqccl-astro-teams-stale-dist-"));
  t.after(async () => {
    await Promise.all([
      rm(stale, { recursive: true, force: true }),
      rm(staleDist, { recursive: true, force: true }),
    ]);
  });
  await writeRecommendedFixture(stale, staleDist, { legacyTeamsHash: `sha256:${"9".repeat(64)}` });
  await assert.rejects(
    verifyAstroDist({
      projectRoot: new URL(`file://${stale}/`),
      distDir: new URL(`file://${staleDist}/`),
      manifest,
    }),
    /legacy teams hash/i,
  );
});

test("built dist is allowlisted and every emitted asset is byte-identical", async () => {
  const result = await verifyAstroDist({
    projectRoot: new URL("../", import.meta.url),
    distDir: new URL("../dist/", import.meta.url),
  });

  assert.equal(result.assetCount, PUBLIC_ARTIFACTS.length);
  assert.ok(result.files.includes("index.html"));
  assert.ok(result.files.includes("_headers"));
  assert.ok(result.files.includes("_redirects"));
  // Font self-host đi kèm giấy phép và nằm trong allowlist dist.
  assert.ok(result.files.includes("fonts/be-vietnam-pro-400-latin.woff2"));
  assert.ok(result.files.includes("fonts/OFL.txt"));
  // The Khai hoang page ships with its own entry: both must exist in the emitted dist.
  assert.ok(result.files.includes("js/khaihoang-detail.js"));
  assert.ok(result.files.includes("khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/index.html"));
  // Mọi trang mùa của Đội chuẩn (vi + zh) nằm trong allowlist và có mặt trong dist.
  const { seasonPages } = await import("../src/lib/season-pages.ts");
  const { pages: seasonPageList } = await seasonPages();
  assert.ok(seasonPageList.length > 10);
  for (const page of seasonPageList) {
    assert.ok(result.files.includes(page.htmlPath), `thiếu ${page.htmlPath}`);
    assert.ok(result.files.includes(`zh/${page.htmlPath}`), `thiếu zh/${page.htmlPath}`);
  }
  assert.equal(result.unexpectedFiles.length, 0);
  assert.deepEqual(
    await readFile(new URL("../dist/_headers", import.meta.url)),
    await readFile(new URL("../public/_headers", import.meta.url)),
  );
  assert.deepEqual(
    await readFile(new URL("../dist/_redirects", import.meta.url)),
    await readFile(new URL("../public/_redirects", import.meta.url)),
  );
  const html = await readFile(new URL("../dist/doi-chuan/index.html", import.meta.url), "utf8");
  assertFrontendShellContract(html, {
    stylesheetPattern: /<link[^>]+rel=["']stylesheet["'][^>]+href=["']\/css\/styles\.css["']/,
    scriptPattern: /<script[^>]+type=["']module["'][^>]+src=["']\/js\/app\.js["'][^>]*><\/script>/,
    section: "team-chuan",
  });
  assert.doesNotMatch(html, /_astro\//);
  // Landing là trang riêng: không nạp app.js, chỉ có script chuyển tiếp hash cũ.
  const landing = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(landing, /_astro\//);
  assert.match(landing, /id=["']legacy-route-redirect["']/);
  // Script chặn phải chứa nguyên thân hàm thuần của js/legacy-routes.js, không phải bản sao rời.
  assert.match(landing, /function resolveLegacyRoute\(/);
  assert.match(landing, /addEventListener\(['"]hashchange['"]/);
  assert.doesNotMatch(landing, /src=["']\/js\/app\.js["']/);
  assert.doesNotMatch(landing, /id=["']team-route-handles["']/);
  assert.doesNotMatch(landing, /id=["']season-artifact-hashes["']/);
  // Landing chỉ có một h1 (tiêu đề hero); tên thương hiệu ở header là span, không phải h1 thứ hai.
  assert.equal((landing.match(/<h1\b/g) ?? []).length, 1);
  assert.match(landing, /<span class="brand-text"><span class="site-title">/);
  // Panel menu thả là danh sách link (disclosure) nên không khai aria-haspopup.
  assert.doesNotMatch(landing, /aria-haspopup/);
  assert.doesNotMatch(html, /aria-haspopup/);
  // Nguồn gốc QR (lệnh sinh + phiên bản qrcode) phải ra dist trong comment ngay đầu SVG;
  // frontmatter của DownloadQr.astro không được build xuất ra nên không tính.
  const qrProvenance = landing.match(/class="landing-qr-frame"[^>]*>\s*<svg\b[^>]*>\s*<!--([\s\S]*?)-->/)?.[1] ?? "";
  assert.ok(
    qrProvenance.includes('npx --yes qrcode@1.5.4 -t svg "https://tqccl.onelink.me/qmz6/qifw0r4t?af_qr=true"'),
    "QR SVG in dist/index.html lacks the generation command comment",
  );
  assert.match(qrProvenance, /qrcode@1\.5\.4/);
  // Mô tả /doi-chuan/ không nhắc bộ lọc điểm (đã bỏ từ Phase 5) và không nêu tên SGSDeck (nguồn ghi chung).
  const doiChuanDescription = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  assert.ok(doiChuanDescription, "/doi-chuan/ phải có meta description");
  assert.doesNotMatch(doiChuanDescription, /SGSDeck|điểm/i);
});

test("built dist declares canonical, article metadata, robots and the catalog sitemap", async () => {
  const site = await configuredSite();
  const origin = new URL(site).origin;
  // tqccl.com là domain chính: canonical, og, sitemap và robots đều trỏ về đây.
  assert.equal(origin, "https://tqccl.com");
  const rootHref = new URL("/", origin).href;
  const read = (relative) => readFile(new URL(`../dist/${relative}`, import.meta.url), "utf8");
  const catalog = await teamDetailCatalog();

  const index = await read("index.html");
  assert.equal(linkHref(index, "canonical"), rootHref);
  assert.equal(metaContent(index, "og:url"), rootHref);
  assert.equal(metaContent(index, "og:type"), "website");

  for (const entry of [catalog.recommended[0], catalog.legacy[0], catalog.khaiHoang[0]]) {
    assert.ok(entry, "the catalog must publish all three detail families");
    // Canonical theo ngôn ngữ: bản Trung trỏ chính URL `/zh/…` của nó, không gộp về bản Việt.
    for (const [htmlPath, routePath] of [[entry.htmlPath, entry.routePath], [`zh/${entry.htmlPath}`, zhPathOf(entry.routePath)]]) {
      const html = await read(htmlPath);
      const canonical = new URL(routePath, origin).href;
      assert.equal(linkHref(html, "canonical"), canonical, htmlPath);
      assert.equal(metaContent(html, "og:url"), canonical, htmlPath);
      assert.equal(metaContent(html, "og:type"), "article", htmlPath);
    }
  }

  const notFound = await read("404.html");
  assert.equal(metaContent(notFound, "robots"), "noindex");
  assert.equal(linkHref(notFound, "canonical"), null);
  assert.equal(metaContent(notFound, "og:url"), null);

  const robots = await read("robots.txt");
  assert.deepEqual(
    await readFile(new URL("../dist/robots.txt", import.meta.url)),
    await readFile(new URL("../public/robots.txt", import.meta.url)),
  );
  // Mỗi nhóm (mọi bot + bot AI khai tường minh) cho phép toàn site, chỉ chặn trang quản trị và API.
  const groups = robots.split(/\n\s*\n/u).map((block) => block.split(/\r?\n/u).filter(Boolean));
  const sitemapLine = groups.pop();
  assert.deepEqual(sitemapLine, [`Sitemap: ${rootHref}sitemap.xml`]);
  assert.deepEqual(groups.map((group) => group[0]), ["User-agent: *", "User-agent: GPTBot", "User-agent: ClaudeBot", "User-agent: PerplexityBot", "User-agent: Google-Extended"]);
  for (const group of groups) {
    // `robots.txt` tĩnh: chặn trang quản trị của mọi locale đã khai bảng, kể cả locale chưa bật.
    const localeAdmins = Object.keys(LOCALE_PREFIX).filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => `Disallow: ${LOCALE_PREFIX[locale]}/quan-tri/`);
    assert.deepEqual(group.slice(1), ["Allow: /", "Disallow: /quan-tri/", ...localeAdmins, "Disallow: /api/"], group[0]);
  }

  const sitemap = await read("sitemap.xml");
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/u);
  const locations = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, location]) => location);
  // Release baseline: Landing, 8 trang mục, 8 trang nhóm Tra cứu, 4 trang chính sách, 1681 Recommended, 255 Đội khác (phương án admitted
  // + đủ dữ liệu; 188 đội gốc còn lại là handle tạm ẩn, không có trang), 20 Khai hoang,
  // 1029 trang riêng mục Tra cứu (263 tướng, 423 chiến pháp, 59 quân sư sau đợt theo client Global; 5 phương lược + 40 thẻ kỳ lược
  // PK-S27) — mỗi route một trang cho mỗi locale — và trang danh sách blog của mỗi locale (build không khai COMMUNITY_API_ORIGIN nên chưa có bài).
  const lookupRoutes = await lookupDetailRoutes();
  assert.equal(lookupRoutes.entries.length, 1029);
  // + trang mùa Đội chuẩn: mỗi mùa có đội một trang, kể cả mùa hiện tại, mỗi locale (mùa 0 đội không có).
  const { seasonPages } = await import("../src/lib/season-pages.ts");
  const { pages: seasonPageList } = await seasonPages();
  assert.ok(seasonPageList.length > 10);
  assert.equal(locations.length, SITE_LOCALES.length * (SITEMAP_ROUTES_PER_LOCALE + seasonPageList.length));
  assert.deepEqual(
    locations,
    [rootHref, ...[
      ...localizedPathsOf("/").slice(1),
      ...[
        ...SECTION_PAGE_SPECS.map(({ path }) => `/${path}/`),
        ...LOOKUP_GROUP_PATHS,
        ...STATIC_PAGE_PATHS,
        ...[...catalog.recommended, ...catalog.legacy, ...catalog.khaiHoang].map((entry) => entry.routePath),
        ...lookupRoutes.entries.map((entry) => entry.path),
        ...seasonPageList.map((page) => page.routePath),
        "/bai-viet/",
      ].flatMap(localizedPathsOf),
    ].sort().map((path) => new URL(path, origin).href)],
  );
  for (const location of locations) {
    const url = new URL(location);
    assert.equal(url.origin, origin, location);
    assert.equal(url.pathname.startsWith("/teams/"), false, location);
  }
  // Đội của tôi: trang cộng đồng noindex, không vào sitemap, có trong COMMUNITY_PAGES với mount + entry riêng.
  for (const htmlPath of ["doi-cua-toi/index.html", "zh/doi-cua-toi/index.html"]) {
    const page = COMMUNITY_PAGES.find((candidate) => candidate.htmlPath === htmlPath);
    assert.deepEqual([page?.mount, page?.entry], ['id="my-teams"', "/js/my-teams.js"], htmlPath);
    assert.equal(metaContent(await read(htmlPath), "robots"), "noindex", htmlPath);
  }
  assert.equal(locations.some((location) => location.includes("doi-cua-toi")), false);
});

test("every canonical page declares its own-language site name, locale and an absolute og:image shipped in dist", async () => {
  const origin = new URL(await configuredSite()).origin;
  const sitemap = await readFile(new URL("../dist/sitemap.xml", import.meta.url), "utf8");
  const pages = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, location]) => new URL(location).pathname);
  const images = new Set();
  for (const pathname of pages) {
    const html = await readFile(new URL(`../dist${pathname}index.html`, import.meta.url), "utf8");
    assert.ok(linkHref(html, "canonical"), pathname);
    const locale = localeFromPath(pathname);
    assert.equal(metaContent(html, "og:site_name"), pick(locale, "Cẩm Nang Game Tam Quốc Chí - Chiến Lược", "三国志战略版攻略手册", "三國志 真戦 攻略手帳"), pathname);
    assert.equal(metaContent(html, "og:locale"), LOCALE_OG[locale], pathname);
    assert.ok(html.includes(`<html lang="${HREFLANG[locale]}"`), pathname);
    const image = metaContent(html, "og:image");
    assert.ok(image, `${pathname} lacks og:image`);
    const url = new URL(image);
    assert.equal(url.origin, origin, pathname);
    images.add(url.pathname);
  }
  for (const pathname of images) {
    const info = await stat(new URL(`../dist${pathname}`, import.meta.url));
    assert.ok(info.isFile() && info.size > 0, `${pathname} must ship in dist`);
  }
});

test("#192 dist thật: không trang HTML nào còn mailto/email để Cloudflare viết thành /cdn-cgi/l/email-protection; CSKH ở menu thả, menu mobile, footer trỏ trang Liên hệ", async () => {
  const distDir = new URL("../dist/", import.meta.url);
  const pages = (await readdir(distDir, { recursive: true })).filter((path) => path.endsWith(".html"));
  assert.ok(pages.length > 1500, `only ${pages.length} HTML pages`);
  const offenders = [];
  for (const path of pages) {
    const html = await readFile(new URL(path, distDir), "utf8");
    for (const target of cloudflareEmailObfuscationTargets(html)) offenders.push(`${path}: ${target}`);
  }
  assert.deepEqual(offenders.slice(0, 20), [], `${offenders.length} chỗ Cloudflare sẽ che email`);

  const cskhLabel = { vi: "Chăm sóc khách hàng", zh: "客服", ja: "カスタマーサポート" };
  for (const locale of SITE_LOCALES) {
    const contactHref = localePath("/lien-he/", locale);
    for (const path of ["index.html", "doi-chuan/index.html", "chinh-sach-bao-mat/index.html", "404.html"]) {
      if (path === "404.html" && locale !== DEFAULT_LOCALE) continue;
      const file = locale === DEFAULT_LOCALE ? path : `${locale}/${path}`;
      const html = await readFile(new URL(file, distDir), "utf8");
      assertNoCloudflareEmailTargets(html, file);
      const anchors = cskhAnchors(html, cskhLabel[locale]).filter((tag) => !/data-lang/.test(tag));
      assert.equal(anchors.length, 3, `${file}: CSKH phải có ở menu thả, menu mobile và footer`);
      for (const tag of anchors) assert.match(tag, new RegExp(`^<a\\b[^>]*href="${contactHref}"`), `${file}: ${tag}`);
    }
    // Trang Liên hệ giữ đường liên hệ thật: nút mở form góp ý, email CSKH nhà phát hành chỉ ghép ở trình duyệt.
    const contactFile = `${contactHref.slice(1)}index.html`;
    const contact = await readFile(new URL(contactFile, distDir), "utf8");
    assertNoCloudflareEmailTargets(contact, contactFile);
    assert.match(contact, /<button[^>]*data-feedback-open[^>]*aria-controls="feedback-dialog"/u, contactFile);
    assert.match(contact, /data-contact-email data-user="s3g\.service" data-domain="thienthuonghoa\.com"[^>]*>s3g\.service \[at\] thienthuonghoa\.com</u, contactFile);
    assert.match(contact, /<script type="module" src="\/js\/contact-email\.js"><\/script>/u, contactFile);
  }
  // Câu liên hệ của trang chính sách trỏ trang Liên hệ thay cho hộp thư.
  const terms = await readFile(new URL("dieu-khoan-su-dung/index.html", distDir), "utf8");
  assert.match(terms, /<a href="\/lien-he\/">trang Liên hệ<\/a>/u);
});

/** Mục "Quyền của bạn và yêu cầu xoá dữ liệu" của trang bảo mật đã dựng, theo locale. */
async function privacyDeletionSection(locale) {
  const file = locale === DEFAULT_LOCALE ? "chinh-sach-bao-mat/index.html" : `${locale}/chinh-sach-bao-mat/index.html`;
  const html = await readFile(new URL(`../dist/${file}`, import.meta.url), "utf8");
  const section = html.match(/<section aria-labelledby="privacy-yeu-cau-xoa">([\s\S]*?)<\/section>/u)?.[1];
  assert.ok(section, `${file}: thiếu mục yêu cầu xoá dữ liệu`);
  return { file, html, section };
}

test("#192 chính sách bảo mật: yêu cầu xoá xác định chủ tài khoản bằng phiên đăng nhập, không bằng ô email tự khai của form", async () => {
  // Ô email của form góp ý sửa được (js/feedback.js) và API nhận cả khách: không được là bằng chứng chủ tài khoản.
  const selfFilledEmailAsProof = { vi: /email tài khoản để chúng tôi đối chiếu/u, zh: /账号邮箱供我们核对/u, ja: /本人確認に使用します/u };
  const sessionAccount = {
    vi: /mã tài khoản của phiên đăng nhập[\s\S]*Ô email trong form chỉ là địa chỉ để trả lời[\s\S]*không dùng để xác minh chủ tài khoản/u,
    zh: /登录会话的账号编号[\s\S]*邮箱栏仅作为回复地址[\s\S]*不用于核实账号归属/u,
    ja: /セッションのアカウント ID[\s\S]*メールアドレス欄は返信先にすぎず[\s\S]*アカウント所有者の確認には使用しません/u,
  };
  for (const locale of SITE_LOCALES) {
    const { file, section } = await privacyDeletionSection(locale);
    assert.doesNotMatch(section, selfFilledEmailAsProof[locale], file);
    assert.match(section, sessionAccount[locale], file);
  }
});

test("#192 chính sách bảo mật: tài khoản bị khoá hoặc đang xoá (không đăng nhập được) vẫn có kênh email quản trị, xác nhận qua Gmail của tài khoản", async () => {
  const lockedAccount = { vi: /không đăng nhập được \(tài khoản bị khoá hoặc đang chờ xoá\)/u, zh: /无法登录（账号被封禁或正在等待删除）/u, ja: /ログインできない場合（アカウントが停止中または削除待ちの場合）/u };
  const ownerConfirmation = { vi: /gửi thư xác nhận tới đúng địa chỉ Gmail đã lưu của tài khoản/u, zh: /向该账号已保存的 Gmail 地址发送确认邮件/u, ja: /登録された Gmail アドレス宛てに確認メール/u };
  for (const locale of SITE_LOCALES) {
    const { file, html, section } = await privacyDeletionSection(locale);
    assertNoCloudflareEmailTargets(html, file);
    assert.match(section, lockedAccount[locale], file);
    assert.match(section, /<strong data-contact-email data-user="nguyennlt\.ncc" data-domain="gmail\.com" translate="no">nguyennlt\.ncc \[at\] gmail\.com<\/strong><span data-contact-email-hint>/u, file);
    assert.match(section, ownerConfirmation[locale], file);
    assert.match(html, /<script type="module" src="\/js\/contact-email\.js"><\/script>/u, file);
  }
});

test("#202 chính sách bảo mật: thư xác nhận qua email có mã dùng một lần, hạn trả lời và ghi nhật ký quản trị", async () => {
  const oneTimeCode = {
    vi: /mã ngẫu nhiên dùng một lần và có hạn trả lời 7 ngày[\s\S]*ghi việc xoá vào nhật ký quản trị/u,
    zh: /一次性随机验证码，回复期限为 7 天[\s\S]*在管理日志中记录此次删除/u,
    ja: /使い捨てのランダムな確認コード[\s\S]*返信期限は 7 日間[\s\S]*削除を管理ログに記録/u,
  };
  for (const locale of SITE_LOCALES) {
    const { file, section } = await privacyDeletionSection(locale);
    assert.match(section, oneTimeCode[locale], file);
  }
});

test("#202 trang Liên hệ: câu xoá dữ liệu nhắc đăng nhập trước và link tới mục yêu cầu xoá của chính sách bảo mật", async () => {
  const signInFirst = { vi: /đăng nhập bằng tài khoản Google đó trước khi gửi form/u, zh: /请先用该 Google 账号登录再提交表单/u, ja: /Google アカウントでログインしてからフォームを送信/u };
  for (const locale of SITE_LOCALES) {
    const contactHref = localePath("/lien-he/", locale);
    const file = `${contactHref.slice(1)}index.html`;
    const html = await readFile(new URL(`../dist/${file}`, import.meta.url), "utf8");
    assert.match(html, signInFirst[locale], file);
    const href = `${localePath("/chinh-sach-bao-mat/", locale)}#privacy-yeu-cau-xoa`;
    assert.ok(html.includes(`<a href="${href}">`), `${file}: thiếu link ${href}`);
    // Đích của link tồn tại trên trang chính sách cùng ngôn ngữ.
    const { section } = await privacyDeletionSection(locale);
    assert.ok(section.length > 0);
  }
});

test("#192 verifier: mailto, email thô và link /cdn-cgi/l/email-protection trong HTML bị báo; chữ đã che thì không", () => {
  assert.deepEqual(cloudflareEmailObfuscationTargets('<a href="mailto:a@b.vn">thư</a>'), ["mailto:a@b.vn", "a@b.vn"]);
  assert.deepEqual(cloudflareEmailObfuscationTargets("<p>Liên hệ s3g.service@thienthuonghoa.com</p>"), ["s3g.service@thienthuonghoa.com"]);
  assert.deepEqual(cloudflareEmailObfuscationTargets('<a href="/cdn-cgi/l/email-protection#abc">x</a>'), ["/cdn-cgi/l/email-protection#abc"]);
  assert.deepEqual(cloudflareEmailObfuscationTargets('<p>s3g.service [at] thienthuonghoa.com</p><a href="https://www.youtube.com/@tamquocchi-chienluoc">YouTube</a><img src="/heroes/a@2x">'), []);
});

test("every built page runs the host bridge as the first head script", async () => {
  const distDir = new URL("../dist/", import.meta.url);
  const pages = (await readdir(distDir, { recursive: true })).filter((path) => path.endsWith(".html"));
  assert.ok(pages.length > 1500, `only ${pages.length} HTML pages`);
  const sources = new Set();
  for (const path of pages) {
    const html = await readFile(new URL(path, distDir), "utf8");
    const head = html.match(/<head>([\s\S]*?)<\/head>/u)?.[1] ?? "";
    const first = htmlElements(head, "script")[0];
    assert.ok(first, `${path} has no head script`);
    assert.match(first[1], /\bid="host-bridge"/u, `${path}: the first head script must be the host bridge`);
    const scriptAt = head.search(new RegExp(`<${htmlTag("script")}\\b`, "u"));
    assert.ok(scriptAt >= 0 && scriptAt < head.indexOf('rel="stylesheet"'), path);
    sources.add(first[2]);
  }
  assert.equal(sources.size, 1, "every page must ship the same bridge");
  const [source] = sources;

  // Chạy đúng byte đã build trong cửa sổ giả: host cũ mang dữ liệu đi, host chính nhận lại.
  const fakeWindow = (href, entries) => {
    const url = new URL(href);
    const store = new Map(Object.entries(entries));
    const calls = [];
    return {
      store,
      calls,
      window: {
        localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
        location: { hostname: url.hostname, pathname: url.pathname, search: url.search, hash: url.hash, replace: (to) => calls.push(to) },
        history: { replaceState: (_state, _title, to) => calls.push(to) },
      },
    };
  };
  const legacy = fakeWindow("https://tqccl.pages.dev/theo-doi-chieu-mo/?a=1#x", { tqcclRecruitTracker: "{}", other: "no" });
  vm.runInNewContext(source, { window: legacy.window });
  assert.equal(legacy.calls.length, 1);
  assert.match(legacy.calls[0], /^https:\/\/tqccl\.com\/theo-doi-chieu-mo\/\?a=1#tqccl-migrate=/u);
  const primary = fakeWindow(legacy.calls[0], {});
  vm.runInNewContext(source, { window: primary.window });
  assert.deepEqual(primary.calls, ["/theo-doi-chieu-mo/?a=1#x"]);
  assert.deepEqual(Object.fromEntries(primary.store), { tqcclRecruitTracker: "{}" });
  for (const href of ["https://preview.tqccl.pages.dev/", "http://127.0.0.1:4174/", "http://localhost:4321/"]) {
    const other = fakeWindow(href, { theme: "dark" });
    vm.runInNewContext(source, { window: other.window });
    assert.deepEqual(other.calls, [], href);
  }
});

test("every built page except the admin console ships the analytics loader right after the host bridge, with the consent banner", async () => {
  const distDir = new URL("../dist/", import.meta.url);
  const pages = (await readdir(distDir, { recursive: true })).filter((path) => path.endsWith(".html"));
  assert.ok(pages.length > 1500, `only ${pages.length} HTML pages`);
  const adminPages = new Set(SITE_LOCALES.map((locale) => `${localePath("/quan-tri/", locale).slice(1)}index.html`));
  const seenAdmin = new Set();
  const sources = new Set();
  for (const path of pages) {
    const html = await readFile(new URL(path, distDir), "utf8");
    if (adminPages.has(path)) {
      // Khu quản trị không nạp GA: HTML không có gtag, thanh đồng ý, nút cookie hay id đo (SiteLayout `analytics={false}`).
      seenAdmin.add(path);
      assert.doesNotMatch(html, ADMIN_ANALYTICS_MARKER, `${path}: the admin console must carry no analytics`);
      assert.ok(!html.includes(ANALYTICS_CONFIG.measurementId), `${path}: the admin console must not carry the measurement id`);
      continue;
    }
    const head = html.match(/<head>([\s\S]*?)<\/head>/u)?.[1] ?? "";
    const scripts = htmlElements(head, "script");
    assert.match(scripts[0]?.[1] ?? "", /\bid="host-bridge"/u, `${path}: the host bridge stays the first head script`);
    assert.match(scripts[1]?.[1] ?? "", /\bid="analytics-loader"/u, `${path}: the analytics loader must be the second head script`);
    assert.equal((html.match(/id="analytics-loader"/gu) ?? []).length, 1, path);
    sources.add(scripts[1][2]);
    assert.match(html, /<div id="consent-banner"[^>]*\brole="region"[^>]*\baria-label="[^"]+"[^>]*\bhidden\b/u, `${path}: missing the consent banner`);
    assert.match(html, /<button[^>]*\bdata-consent-open\b[^>]*\baria-controls="consent-banner"[^>]*\baria-expanded="false"[^>]*\bhidden\b/u, `${path}: missing the cookie settings button`);
    assert.match(html, new RegExp(`<${htmlTag("script")}[^>]*type="module"[^>]*src="/js/consent-banner\\.js"`, "u"), `${path}: missing the consent banner module`);
    assert.match(html, /<p class="consent-banner-text"><span data-consent-text>[^<]+<\/span> <a href="[^"]*\/chinh-sach-bao-mat\/" data-consent-privacy>/u, `${path}: the banner must link the privacy policy`);
  }
  assert.deepEqual([...seenAdmin].sort(), [...adminPages].sort(), "every locale's admin console is built");
  assert.equal(sources.size, 1, "every page must ship the same loader");
  const [source] = sources;

  // Chạy đúng byte đã build trong cửa sổ giả: chỉ domain chính dựng gtag, lựa chọn đã lưu được áp trước config, và lượt xem
  // trang đầu được gửi tường minh với URL ở <head> (kể cả utm_*/gclid mà js/app.js gỡ sau đó).
  const run = (href, stored = null) => {
    const url = new URL(href);
    const appended = [];
    const window = {
      location: { hostname: url.hostname, pathname: url.pathname, href: url.href },
      localStorage: { getItem: (key) => (key === "analyticsConsent" ? stored : null) },
      document: { head: { appendChild: (node) => appended.push(node) }, createElement: (tag) => ({ tag }) },
    };
    vm.runInNewContext(source, { window });
    return {
      entries: window.dataLayer ? JSON.parse(JSON.stringify(window.dataLayer.map((entry) => Array.from(entry)))) : null,
      appended,
    };
  };
  const shape = (entries) => entries.map(([command, kind]) => (command === "consent" ? `${command}:${kind}` : command));
  const landing = "https://tqccl.com/doi-chuan/?utm_source=newsletter&gclid=abc123";
  const fresh = run(landing);
  assert.deepEqual(shape(fresh.entries), ["consent:default", "js", "config", "event"]);
  assert.deepEqual(fresh.entries[0][2], { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", wait_for_update: 500 });
  assert.match(fresh.entries[2][1], /^G-[0-9A-Z]{8,}$/u);
  assert.deepEqual(fresh.entries[2][2], { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  assert.deepEqual(fresh.entries[3], ["event", "page_view", { page_location: landing }]);
  assert.equal(fresh.appended.length, 1);
  assert.equal(fresh.appended[0].src, `https://www.googletagmanager.com/gtag/js?id=${fresh.entries[2][1]}`);
  const granted = run("https://tqccl.com/zh/doi-chuan/", JSON.stringify({ v: 1, choice: "granted", at: Date.now() }));
  assert.deepEqual(shape(granted.entries), ["consent:default", "consent:update", "js", "config", "event"]);
  assert.deepEqual(granted.entries[1][2], { analytics_storage: "granted" });
  for (const href of ["http://127.0.0.1:4174/", "http://localhost:4321/", "https://tqccl.pages.dev/", "https://www.tqccl.com/", "https://tqccl.com/quan-tri/", "https://tqccl.com/ja/quan-tri/"]) {
    const off = run(href, JSON.stringify({ v: 1, choice: "granted", at: Date.now() }));
    assert.equal(off.entries, null, href);
    assert.deepEqual(off.appended, [], href);
  }
});

test("sitemap endpoint publishes exactly the root page plus the catalog routes", async () => {
  const site = await configuredSite();
  const origin = new URL(site).origin;
  const catalog = await teamDetailCatalog();
  const lookupRoutes = await lookupDetailRoutes();
  const { seasonPages } = await import("../src/lib/season-pages.ts");
  const { pages: seasonPageList } = await seasonPages();
  const response = await sitemapGet({ site: new URL(site) });

  assert.equal(response.headers.get("content-type"), SITEMAP_MIME);
  const xml = await response.text();
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/u);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/u);
  assert.doesNotMatch(xml, /<changefreq>|<priority>/u);

  const locations = [...xml.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, location]) => location);
  // Mỗi route bản Việt có bản cùng đường dẫn dưới tiền tố của mọi locale khác (Landing, 8 trang mục, 8 trang nhóm Tra cứu, trang tĩnh, 3 họ chi tiết đội, 1029 trang riêng mục Tra cứu).
  const mirrored = [
    "/",
    ...SECTION_PAGE_SPECS.map(({ path }) => `/${path}/`),
    ...LOOKUP_GROUP_PATHS,
    ...STATIC_PAGE_PATHS,
    ...[...catalog.recommended, ...catalog.legacy, ...catalog.khaiHoang].map((entry) => entry.routePath),
    ...lookupRoutes.entries.map((entry) => entry.path),
    ...seasonPageList.map((page) => page.routePath),
  ];
  const routePaths = [...mirrored, "/bai-viet/"].flatMap(localizedPathsOf).filter((path) => path !== "/");
  assert.equal(catalog.recommended.length, 1681);
  assert.equal(catalog.legacy.length, 255);
  assert.equal(catalog.hiddenLegacy.length, 188);
  assert.equal(catalog.khaiHoang.length, 20);
  assert.equal(lookupRoutes.entries.length, 1029);
  assert.equal(locations.length, SITE_LOCALES.length * (SITEMAP_ROUTES_PER_LOCALE + seasonPageList.length));
  assert.deepEqual(
    locations,
    [new URL("/", origin).href, ...routePaths.sort().map((path) => new URL(path, origin).href)],
  );
  // Mọi URL có bản gương khai đủ bộ hreflang trỏ cặp trang, x-default là bản Việt.
  const urls = xml.split("<url>").slice(1);
  for (const block of urls) {
    const loc = block.match(/<loc>([^<]*)<\/loc>/u)[1];
    const viPath = stripLocale(new URL(loc).pathname);
    const alternates = [...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/gu)].map(([, lang, href]) => `${lang} ${href}`);
    assert.deepEqual(alternates, [
      ...SITE_LOCALES.map((locale) => `${HREFLANG[locale]} ${new URL(localePath(viPath, locale), origin).href}`),
      `x-default ${new URL(viPath, origin).href}`,
    ], loc);
  }
  assert.equal(new Set(locations).size, locations.length);
  assert.equal(locations.filter((location) => new URL(location).pathname.startsWith("/teams/")).length, 0);
});

test("sitemap endpoint fails closed on a missing origin, duplicates and the retired family", async () => {
  await assert.rejects(sitemapGet({ site: undefined }), /origin/iu);
  await assert.rejects(sitemapGet({ site: new URL("file:///tmp/site") }), /http/iu);
  assert.throws(() => sitemapLocations("not a url", ["/"]), /origin/iu);
  assert.throws(() => sitemapLocations(FIXTURE_ORIGIN, ["/doi-chuan/a/", "/doi-chuan/a/"]), /duplicate/iu);
  assert.throws(() => sitemapLocations(FIXTURE_ORIGIN, ["/teams/legacy/team-intro-0/"]), /retired/iu);
});

test("sitemap XML escapes loc metacharacters", () => {
  // `&` and `'` survive URL normalization in a path, so the emitted text must escape them.
  const xml = sitemapDocument(FIXTURE_ORIGIN, ["/doi-chuan/a&b'c/"]);
  assert.match(xml, /<loc>https:\/\/tqccl\.com\/doi-chuan\/a&amp;b&apos;c\/<\/loc>/u);
  assert.doesNotMatch(xml, /&(?!amp;|lt;|gt;|quot;|apos;)/u);
});

test("sitemap dates blog posts and each blog index by its newest post", () => {
  const xml = sitemapDocument(FIXTURE_ORIGIN, blogSitemapRoutes([
    { path: "/bai-viet/cu/", lang: "vi", updatedAt: "2026-09-01T00:00:00.000Z" },
    { path: "/bai-viet/moi/", lang: "vi", updatedAt: "2026-09-20T08:00:00.000Z" },
  ]));
  const entry = (path) => xml.match(new RegExp(`<loc>${FIXTURE_ORIGIN}${path}</loc>\\n(?:    <lastmod>([^<]+)</lastmod>\\n)?`, "u"));
  assert.equal(entry("/bai-viet/")[1], "2026-09-20T08:00:00.000Z");
  assert.equal(entry("/bai-viet/cu/")[1], "2026-09-01T00:00:00.000Z");
  // Bản zh chưa có bài: trang danh sách vẫn được publish nhưng không có ngày sửa.
  assert.ok(entry("/zh/bai-viet/"));
  assert.equal(entry("/zh/bai-viet/")[1], undefined);
});

test("sitemap pairs translated blog posts through every locale version and leaves single-language posts alone", () => {
  const versions = { vi: "/bai-viet/mua-moi/", zh: "/zh/bai-viet/xin-saiji/" };
  const xml = sitemapDocument(FIXTURE_ORIGIN, blogSitemapRoutes([
    { path: versions.vi, lang: "vi", updatedAt: "2026-09-20T08:00:00.000Z", translationPaths: versions },
    { path: versions.zh, lang: "zh", updatedAt: "2026-09-21T08:00:00.000Z", translationPaths: versions },
    { path: "/bai-viet/don-ngu/", lang: "vi", updatedAt: "2026-09-22T08:00:00.000Z", translationPaths: { vi: "/bai-viet/don-ngu/" } },
  ]));
  const block = (path) => xml.match(new RegExp(`<url>\\n    <loc>${FIXTURE_ORIGIN}${path}</loc>\\n[^]*?</url>`, "u"))?.[0] ?? "";
  for (const path of Object.values(versions)) {
    const links = [...block(path).matchAll(/hreflang="([^"]+)" href="([^"]+)"/gu)].map(([, lang, href]) => [lang, href]);
    assert.deepEqual(links, [
      ["vi", `${FIXTURE_ORIGIN}${versions.vi}`],
      ["zh-Hans", `${FIXTURE_ORIGIN}${versions.zh}`],
      ["x-default", `${FIXTURE_ORIGIN}${versions.vi}`],
    ], path);
  }
  assert.ok(block("/bai-viet/don-ngu/"));
  assert.doesNotMatch(block("/bai-viet/don-ngu/"), /xhtml:link/u);
});

/** Một bài đã render tối thiểu cho fixture dist (các trường mà JSON-LD, RSS và llms.txt dùng). */
const FIXTURE_POST = {
  id: "p1", slug: "cach-danh-dat", lang: "vi", translationKey: null, title: "Cách đánh đất", description: "Mẹo đánh đất cấp 6.",
  bodyMarkdown: "Nội dung", faq: [], tags: ["khai hoang"], coverImage: null, author: { name: "Nguyên" },
  publishedAt: "2026-09-10T00:00:00.000Z", updatedAt: "2026-09-12T00:00:00.000Z", createdAt: "2026-09-09T00:00:00.000Z",
  path: "/bai-viet/cach-danh-dat/", html: "<p>Nội dung</p>", headings: [], readingMinutes: 1,
};

test("dist verifier admits blog posts only with consistent JSON-LD, index, feed and dated sitemap", async (t) => {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-blog-project-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-blog-dist-"));
  t.after(() => Promise.all([rm(projectDir, { recursive: true, force: true }), rm(distDir, { recursive: true, force: true })]));
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({
    projectRoot: new URL(`file://${projectDir}/`),
    distDir: new URL(`file://${distDir}/`),
    manifest: [],
  });
  await verify();

  const postHtml = (data) => `<!doctype html><link rel="canonical" href="${FIXTURE_ORIGIN}${FIXTURE_POST.path}"><script type="application/ld+json">${jsonLd(data)}</script>\n`;
  await mkdir(join(distDir, "bai-viet", FIXTURE_POST.slug), { recursive: true });
  await writeFile(join(distDir, "bai-viet", FIXTURE_POST.slug, "index.html"), postHtml(articleJsonLd(FIXTURE_POST, FIXTURE_ORIGIN)));
  // Bài mới trong dist mà danh sách, feed, sitemap chưa nhắc tới là output lệch.
  await assert.rejects(verify(), /Blog index does not list/u);
  await writeBlogOutputs(distDir, [FIXTURE_POST]);
  await assert.rejects(verify(), /sitemap/iu);
  const detailPaths = [`/doi-khac/${LEGACY_ROUTE_SEGMENT}/`, `/khai-hoang/${KHAIHOANG_ROUTE_SEGMENT}/`];
  await writeFile(join(distDir, "sitemap.xml"), sitemapDocument(FIXTURE_ORIGIN, [
    ...mirroredSitemapRoutes(mirroredSitemapPaths(detailPaths)),
    ...blogSitemapRoutes([FIXTURE_POST]),
  ]));
  await verify();

  // JSON-LD sai ngôn ngữ hoặc thiếu hẳn đều bị từ chối.
  await writeFile(join(distDir, "bai-viet", FIXTURE_POST.slug, "index.html"), postHtml({ ...articleJsonLd(FIXTURE_POST, FIXTURE_ORIGIN), inLanguage: "en" }));
  await assert.rejects(verify(), /BlogPosting JSON-LD/u);
  await writeFile(join(distDir, "bai-viet", FIXTURE_POST.slug, "index.html"), "<!doctype html><p>bài</p>\n");
  await assert.rejects(verify(), /BlogPosting JSON-LD/u);
});

test("dist verifier locks the emitted sitemap to the catalog route set", async (t) => {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-sitemap-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-sitemap-dist-"));
  t.after(async () => {
    await Promise.all([
      rm(projectDir, { recursive: true, force: true }),
      rm(distDir, { recursive: true, force: true }),
    ]);
  });
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({
    projectRoot: new URL(`file://${projectDir}/`),
    distDir: new URL(`file://${distDir}/`),
    manifest: [],
  });

  await verify();
  const root = `${FIXTURE_ORIGIN}/`;
  const detail = `${FIXTURE_ORIGIN}/doi-khac/${LEGACY_ROUTE_SEGMENT}/`;
  const khaiHoang = `${FIXTURE_ORIGIN}/khai-hoang/${KHAIHOANG_ROUTE_SEGMENT}/`;
  const locOf = (entry) => entry.loc;
  // Generator: root trước, rồi toàn bộ route (trang mục + chi tiết, mỗi route hai ngôn ngữ) đã sort.
  const complete = orderedSitemap(FIXTURE_SITEMAP_ENTRIES);
  const without = (location) => orderedSitemap(FIXTURE_SITEMAP_ENTRIES.filter((entry) => locOf(entry) !== location));
  const rejected = {
    "the root page is missing": fixtureSitemapXml(FIXTURE_SITEMAP_ENTRIES.filter((entry) => locOf(entry) !== root).sort((a, b) => (a.loc < b.loc ? -1 : 1))),
    "a section page is missing": without(SECTION_LOCATIONS[0]),
    "a Chinese section page is missing": without(`${FIXTURE_ORIGIN}/zh/doi-chuan/`),
    "the Chinese Landing is missing": without(`${FIXTURE_ORIGIN}/zh/`),
    "a legacy route is missing": without(detail),
    "a Chinese legacy route is missing": without(`${FIXTURE_ORIGIN}/zh/doi-khac/${LEGACY_ROUTE_SEGMENT}/`),
    "a Khai hoang route is missing": without(khaiHoang),
    "a blog index is missing": without(`${FIXTURE_ORIGIN}/zh/bai-viet/`),
    "a page loses its hreflang alternates": orderedSitemap(FIXTURE_SITEMAP_ENTRIES.map((entry) => (entry.loc === detail ? entry.loc : entry))),
    "the retired family is published": orderedSitemap([...FIXTURE_SITEMAP_ENTRIES, `${FIXTURE_ORIGIN}/teams/legacy/${LEGACY_TEAM_ID}/`]),
    "a URL is published twice": orderedSitemap([...FIXTURE_SITEMAP_ENTRIES, khaiHoang]),
  };
  for (const [label, xml] of Object.entries(rejected)) {
    await writeFile(join(distDir, "sitemap.xml"), xml);
    await assert.rejects(verify(), /sitemap/i, label);
  }
  await writeFile(join(distDir, "sitemap.xml"), complete);
  await verify();

  // A shell or payload served as sitemap.xml is not a sitemap.
  await writeFile(join(distDir, "sitemap.xml"), "<!doctype html>\n");
  await assert.rejects(verify(), /sitemap/i);
  await writeFile(join(distDir, "sitemap.xml"), complete);
  await verify();

  // robots.txt stays a byte-identical copy of its reviewed source.
  await writeFile(join(distDir, "robots.txt"), "User-agent: *\nDisallow: /\n");
  await assert.rejects(verify(), /robots\.txt/i);
});

const LOOKUP_FILES = ["heroes-dict.json", "lookup-catalog.json", "lookup-manifest.json", "tactics.json"];
const SEASON_SIDECARS = ["season-registry", "season-evidence", "season-team-configs", "season-team-evaluations", "season-content-links"];
const dataEntry = (routeParam) => ({
  kind: "data",
  routeParam,
  sourceBasename: `${routeParam}.json`,
  publicationClass: "runtime",
  mimeType: "application/json; charset=utf-8",
});

/** Bundle Tra cứu hợp lệ trọn vẹn (verifier chạy `validateLookupBundle` trên bộ đã phát). */
async function writeLookupBundle(dataDir, overrides = {}) {
  const payloads = {
    "heroes-dict.json": jsonBytes(heroesDoc()),
    "tactics.json": jsonBytes(tacticsDoc()),
    "lookup-catalog.json": jsonBytes(catalogDoc()),
    ...overrides,
  };
  const files = {};
  for (const name of Object.keys(payloads).sort()) files[name] = sha256(payloads[name]);
  const manifest = {
    schemaVersion: 1,
    generationId: `lookup:${sha256(Buffer.from(`${JSON.stringify(files)}\n`))}`,
    files,
  };
  payloads["lookup-manifest.json"] = jsonBytes(manifest);
  await mkdir(dataDir, { recursive: true });
  for (const [name, bytes] of Object.entries(payloads)) await writeFile(join(dataDir, name), bytes);
  return { payloads, manifest };
}

async function lookupRoot(t, prefix) {
  const rootDir = await mkdtemp(join(tmpdir(), prefix));
  t.after(async () => {
    await import("node:fs/promises").then(({ rm }) => rm(rootDir, { recursive: true, force: true }));
  });
  const bundle = await writeLookupBundle(join(rootDir, "data"));
  return { rootDir, ...bundle };
}

test("manifest adds the lookup modules and data artifacts without dropping completed entries", () => {
  const byRoute = Object.fromEntries(PUBLIC_ARTIFACTS.map((entry) => [`${entry.kind}/${entry.routeParam}`, entry]));
  for (const routeParam of ["lookup-data", "unified-lookup", "lookup-detail", "recommended-reference-state", "recommended-reference-render", "app"]) {
    assert.equal(byRoute[`js/${routeParam}`]?.publicationClass, "runtime", `js/${routeParam}`);
  }
  for (const routeParam of ["lookup-catalog", "lookup-manifest", "heroes-dict", "tactics", ...SEASON_SIDECARS]) {
    const entry = byRoute[`data/${routeParam}`];
    assert.equal(entry?.publicationClass, "runtime", `data/${routeParam}`);
    assert.equal(entry.mimeType, "application/json; charset=utf-8");
    assert.equal(entry.sourceBasename, `${routeParam}.json`);
  }
  validatePublicArtifactManifest(PUBLIC_ARTIFACTS);
});

test("lookup publication snapshot returns the verified four-file bundle", async (t) => {
  const { rootDir, payloads, manifest } = await lookupRoot(t, "tqccl-lookup-snapshot-");
  const snapshot = await lookupPublicationSnapshot({ rootDir });

  assert.equal(snapshot.generationId, manifest.generationId);
  assert.deepEqual(snapshot.manifest, manifest);
  assert.deepEqual(Object.keys(snapshot.files).sort(), LOOKUP_FILES);
  for (const [name, bytes] of Object.entries(payloads)) {
    assert.deepEqual(Buffer.from(snapshot.files[name]), bytes);
  }
  assert.deepEqual(await lookupPublicationSnapshot({ rootDir }), snapshot);
});

test("lookup publication snapshot rejects incoherent, incomplete and symlinked bundles", async (t) => {
  const cases = {
    "tampered payload": async (dataDir) => writeFile(join(dataDir, "tactics.json"), jsonBytes([{ id: "tactic:mixed" }])),
    "digest rewritten in manifest": async (dataDir) => {
      const manifest = JSON.parse(await readFile(join(dataDir, "lookup-manifest.json"), "utf8"));
      manifest.files["heroes-dict.json"] = "0".repeat(64);
      await writeFile(join(dataDir, "lookup-manifest.json"), jsonBytes(manifest));
    },
    "generation id not derived from digests": async (dataDir) => {
      const manifest = JSON.parse(await readFile(join(dataDir, "lookup-manifest.json"), "utf8"));
      manifest.generationId = `lookup:${"1".repeat(64)}`;
      await writeFile(join(dataDir, "lookup-manifest.json"), jsonBytes(manifest));
    },
    "missing catalog payload": async (dataDir) => {
      await import("node:fs/promises").then(({ rm }) => rm(join(dataDir, "lookup-catalog.json")));
    },
    "manifest declaring itself": async (dataDir) => {
      const manifest = JSON.parse(await readFile(join(dataDir, "lookup-manifest.json"), "utf8"));
      manifest.files["lookup-manifest.json"] = "0".repeat(64);
      await writeFile(join(dataDir, "lookup-manifest.json"), jsonBytes(manifest));
    },
    "symlinked payload": async (dataDir, outsideDir) => {
      const { rm } = await import("node:fs/promises");
      const planted = join(outsideDir, "heroes-dict.json");
      await writeFile(planted, jsonBytes([{ id: "hero:outside" }]));
      await rm(join(dataDir, "heroes-dict.json"));
      await symlink(planted, join(dataDir, "heroes-dict.json"));
    },
  };
  for (const [label, mutate] of Object.entries(cases)) {
    const { rootDir } = await lookupRoot(t, "tqccl-lookup-invalid-");
    const outsideDir = await mkdtemp(join(tmpdir(), "tqccl-lookup-outside-"));
    t.after(async () => {
      await import("node:fs/promises").then(({ rm }) => rm(outsideDir, { recursive: true, force: true }));
    });
    await mutate(join(rootDir, "data"), outsideDir);
    await assert.rejects(lookupPublicationSnapshot({ rootDir }), /lookup/i, label);
  }
});

test("season hashes and data routes serve the pinned lookup generation", async (t) => {
  const { rootDir, payloads, manifest } = await lookupRoot(t, "tqccl-lookup-pin-");
  const dataDir = join(rootDir, "data");
  const names = [...SEASON_SIDECARS, "teams", "coexist", "books-dict"];
  for (const name of names) await writeFile(join(dataDir, `${name}.json`), jsonBytes([]));
  const artifactManifest = [...names, "heroes-dict", "tactics", "lookup-catalog", "lookup-manifest"].map(dataEntry);

  const hashes = await seasonArtifactHashes({ rootDir, manifest: artifactManifest });
  assert.equal(hashes["heroes-dict"], `sha256:${manifest.files["heroes-dict.json"]}`);
  assert.equal(hashes["tactics"], `sha256:${manifest.files["tactics.json"]}`);

  await writeFile(join(dataDir, "heroes-dict.json"), jsonBytes([{ id: "hero:promoted-mid-build" }]));
  const rehashed = await seasonArtifactHashes({ rootDir, manifest: artifactManifest });
  assert.deepEqual(rehashed, hashes);
  const served = await readPublicArtifact({ kind: "data", routeParam: "heroes-dict", rootDir, manifest: artifactManifest });
  assert.deepEqual(Buffer.from(served.bytes), payloads["heroes-dict.json"]);
});

test("dist verifier byte-locks the self-hosted font directory", async (t) => {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-fonts-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-fonts-dist-"));
  t.after(async () => {
    await Promise.all([
      rm(projectDir, { recursive: true, force: true }),
      rm(distDir, { recursive: true, force: true }),
    ]);
  });
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({
    projectRoot: new URL(`file://${projectDir}/`),
    distDir: new URL(`file://${distDir}/`),
    manifest: [],
  });

  const result = await verify();
  assert.ok(result.staticFileCount >= 16, "mọi file font + giấy phép phải nằm trong allowlist dist");
  assert.ok(result.files.includes("fonts/OFL.txt"));

  // Sửa nội dung một file font trong dist là lệch byte với nguồn đã review.
  await writeFile(join(distDir, "fonts", "OFL.txt"), "tampered\n");
  await assert.rejects(verify(), /fonts\/OFL\.txt/i);
  await writeStaticFonts(projectDir, distDir);

  // File lạ trong dist/fonts không được lọt qua allowlist.
  await writeFile(join(distDir, "fonts", "extra.woff2"), "x");
  await assert.rejects(verify(), /unexpected: fonts\/extra\.woff2/i);
  await rm(join(distDir, "fonts", "extra.woff2"));

  // Thiếu một file font đã publish cũng chặn.
  await rm(join(distDir, "fonts", "OFL.txt"));
  await assert.rejects(verify(), /missing: fonts\/OFL\.txt/i);

  // Chân dung tướng tự lưu cũng nằm trong allowlist: file lạ hoặc lệch byte đều bị chặn.
  await writeStaticFonts(projectDir, distDir);
  await verify();
  await writeFile(join(distDir, "heroes", "extra.webp"), "x");
  await assert.rejects(verify(), /unexpected: heroes\/extra\.webp/i);
  await rm(join(distDir, "heroes", "extra.webp"));
  await writeFile(join(distDir, "heroes", "sample.webp"), "tampered");
  await assert.rejects(verify(), /heroes\/sample\.webp/i);
});

async function lookupDistFixture(t) {
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-lookup-dist-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-lookup-dist-out-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await Promise.all([rm(projectDir, { recursive: true, force: true }), rm(distDir, { recursive: true, force: true })]);
  });
  const { payloads, manifest } = await writeLookupBundle(join(projectDir, "data"));
  await mkdir(join(distDir, "data"), { recursive: true });
  for (const [name, bytes] of Object.entries(payloads)) await writeFile(join(distDir, "data", name), bytes);
  await mkdir(join(projectDir, "public"), { recursive: true });
  const headers = "/\n  Cache-Control: max-age=0\n";
  await writeFile(join(projectDir, "public", "_headers"), headers);
  await writeFile(join(distDir, "_headers"), headers);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  // Pin mùa sống ở mọi trang mục có phạm vi mùa, ở mọi locale; fixture phải đổi đồng bộ mọi trang.
  const marker = async (hashes) => {
    for (const pagePath of SECTION_PAGE_SPECS.filter((entry) => entry.season)
      .flatMap((spec) => SITE_LOCALES.map((locale) => join(localeDistDir(distDir, locale), spec.path, "index.html")))) {
      const html = await readFile(pagePath, "utf8");
      const stripped = html.replace(/<script id="season-artifact-hashes"[^>]*>[^<]*<\/script>\n?/, "");
      await writeFile(pagePath, `${stripped.trimEnd()}<script id="season-artifact-hashes" type="application/json">${JSON.stringify(hashes)}</script>\n`);
    }
  };
  await marker({
    "heroes-dict": `sha256:${manifest.files["heroes-dict.json"]}`,
    tactics: `sha256:${manifest.files["tactics.json"]}`,
  });
  return {
    projectDir,
    distDir,
    payloads,
    manifest,
    marker,
    verify: () => verifyAstroDist({
      projectRoot: new URL(`file://${projectDir}/`),
      distDir: new URL(`file://${distDir}/`),
      manifest: ["heroes-dict", "tactics", "lookup-catalog", "lookup-manifest"].map(dataEntry),
    }),
  };
}

test("dist verifier accepts one lookup generation across HTML, routes and emitted bytes", async (t) => {
  const fixture = await lookupDistFixture(t);
  const result = await fixture.verify();
  assert.equal(result.lookupGenerationId, fixture.manifest.generationId);
  assert.equal(result.unexpectedFiles.length, 0);
});

test("nhóm chuyển ngôn ngữ: mỗi trang có hai nhóm, đủ mọi locale theo thứ tự, đúng một bản đang xem", () => {
  for (const locale of SITE_LOCALES) {
    const html = pairHead(locale, "/doi-chuan/");
    assert.doesNotThrow(() => verifyLanguageSwitcher(html, "x.html", locale), locale);
    const other = SITE_LOCALES.find((code) => code !== locale);
    assert.throws(() => verifyLanguageSwitcher(html, "x.html", other), /wrong current language/u, `${locale} đánh dấu sai bản`);
    const oneGroup = html.replace(/<nav\b[^>]*data-lang-switcher[\s\S]*?<\/nav>/u, "");
    assert.throws(() => verifyLanguageSwitcher(oneGroup, "x.html", locale), /switcher groups/u);
    const missing = html.replaceAll(new RegExp(`<a\\b[^>]*hreflang="${HREFLANG[other]}"[^>]*>[^<]*</a>`, "gu"), "");
    assert.throws(() => verifyLanguageSwitcher(missing, "x.html", locale), /in order/u);
    const unmarked = html.replaceAll(' aria-current="page" data-lang-current', "");
    assert.throws(() => verifyLanguageSwitcher(unmarked, "x.html", locale), /wrong current language/u);
  }
});

/** Link nội bộ vi phạm hợp đồng URL sạch của một trang (mặc định `/doi-chuan/`): danh sách `{href, reason}`. */
const badLinks = (html, path = "/doi-chuan/") => internalLinksWithReturnQuery(html, `${FIXTURE_ORIGIN}${path}`);
const reasonsOf = (html, path) => badLinks(html, path).map((link) => link.reason);
const anchorTo = (href, attributes = "") => `<a ${attributes} href="${href}">x</a>`;

test("verifier link: link nội bộ mang `from` bị báo dù che bằng entity, mã hóa phần trăm, host cũ hay link tương đối", () => {
  for (const href of [
    "/doi-chuan/x/?from=%2Fdoi-chuan%2F",
    "/doi-chuan/x/?v=1&amp;from=%2Fdoi-chuan%2F",
    "/doi-chuan/x/?v=1&#38;from=x",
    "/doi-chuan/x/?v=1&#x26;from=x",
    "/doi-chuan/x/?&#102;rom=x",
    "/doi-chuan/x/?&#x66;rom=x",
    "/doi-chuan/x/?&#X66;rom=x",
    "/doi-chuan/x/?f&#114;&#x6f;m=x",
    "/doi-chuan/x/?%66rom=x",
    "/doi-chuan/x/?from",
    "/doi-chuan/x/?from#top",
    "/zh/khai-hoang/x/?variant=v&from=%2Fzh%2Fkhai-hoang%2F",
    // Tương đối và protocol-relative được ghép với URL trang trước khi xét host.
    "?from=x",
    "../doi-khac/x/?from=x",
    "//www.tqccl.com/doi-chuan/x/?from=%2F",
    // Origin của site và hai host cũ chuyển hẳn về nó (`host-bridge`) đều là link nội bộ.
    "https://tqccl.com/doi-chuan/x/?from=%2F",
    "https://www.tqccl.com/doi-chuan/x/?from=%2Fdoi-chuan%2F",
    "https://tqccl.pages.dev/doi-chuan/x/?from=%2Fdoi-chuan%2F",
  ]) {
    assert.deepEqual(reasonsOf(anchorTo(href)), ["from"], href);
  }
  // Báo cáo mang href đã giải mã entity: người đọc thấy đúng thứ trình duyệt sẽ mở.
  assert.deepEqual(badLinks(anchorTo("/doi-chuan/x/?v=1&amp;from=%2F")), [{ href: "/doi-chuan/x/?v=1&from=%2F", reason: "from" }]);
  // Thẻ/thuộc tính viết hoa, nháy đơn, không nháy, xuống dòng và `>` trong giá trị có nháy vẫn là một link.
  for (const html of [
    "<A HREF='/doi-chuan/x/?from=1'>x</A>",
    "<a class=link href=/doi-chuan/x/?from=1>x</a>",
    '<a title="a > b" href="/doi-chuan/x/?from=1">x</a>',
    "<a\n  class=\"c\"\n  href=\"/doi-chuan/x/?from=1\"\n>x</a>",
    '<a href="/doi-chuan/x/?from=1"/>',
    // Trình duyệt dùng thuộc tính `href` đầu tiên.
    '<a href="/doi-chuan/x/?from=1" href="/doi-chuan/x/">x</a>',
  ]) {
    assert.deepEqual(reasonsOf(html), ["from"], html);
  }
  assert.deepEqual(reasonsOf('<a href="/doi-chuan/x/" href="/doi-chuan/x/?from=1">x</a>'), []);
  // Mỗi link vi phạm báo riêng, kể cả nhiều link trong một trang.
  assert.equal(badLinks(`${anchorTo("/doi-chuan/a/?from=1")}<p>giữa</p>${anchorTo("/doi-chuan/b/?from=2")}${anchorTo("/doi-chuan/c/")}`).length, 2);
});

test("verifier link: link tới trang chi tiết có rel noreferrer bị báo vì trang chi tiết cần referrer để quay lại danh sách", () => {
  for (const rel of ["noreferrer", "noopener noreferrer", "NOREFERRER", "external  noreferrer\tnoopener", "&#110;oreferrer"]) {
    for (const href of [
      "/doi-chuan/x/",
      "/doi-khac/x/?v=1",
      "/khai-hoang/x/",
      "/zh/doi-chuan/x/",
      "/ja/khai-hoang/x/?variant=v",
      "https://tqccl.com/doi-chuan/x/",
      "https://www.tqccl.com/doi-khac/x/",
      "https://tqccl.pages.dev/doi-khac/x/",
    ]) {
      assert.deepEqual(reasonsOf(anchorTo(href, `rel="${rel}"`)), ["noreferrer"], `${rel} ${href}`);
    }
  }
  // Một link có đủ hai vi phạm thì báo cả hai.
  assert.deepEqual(reasonsOf(anchorTo("/doi-chuan/x/?from=1", 'rel="noopener noreferrer"')), ["from", "noreferrer"]);
  // Không báo: rel khác, link ngoài, và trang không phải chi tiết (luật chỉ khóa phần làm hỏng nút Quay lại).
  for (const html of [
    anchorTo("/doi-chuan/x/", 'rel="noopener"'),
    anchorTo("/doi-chuan/x/", 'rel="norefererx noreferrers"'),
    anchorTo("/doi-chuan/x/"),
    anchorTo("https://example.com/doi-chuan/x/", 'rel="noopener noreferrer" target="_blank"'),
    anchorTo("https://kazten.com/entry/2026/06/19/180000", 'rel="noopener noreferrer" target="_blank"'),
    anchorTo("/doi-chuan/", 'rel="noreferrer"'),
    anchorTo("/tra-cuu/tuong/", 'rel="noreferrer"'),
  ]) {
    assert.deepEqual(reasonsOf(html), [], html);
  }
});

test("verifier link: link tới trang chi tiết Đội chuẩn/Đội khác mang `variant` bị báo; Khai hoang và trang khác thì không", () => {
  for (const href of [
    "/doi-khac/x/?variant=v-1",
    // Thiếu `/` cuối vẫn là cùng trang chi tiết.
    "/doi-khac/x?variant=v-1",
    "/doi-khac/x/?variant=",
    "/zh/doi-khac/x/?variant=v-1#top",
    "/ja/doi-chuan/x/?variant=1",
    "https://www.tqccl.com/doi-khac/x/?&#118;ariant=v-1",
  ]) {
    assert.deepEqual(reasonsOf(anchorTo(href)), ["variant"], href);
  }
  for (const html of [
    anchorTo("/khai-hoang/x/?variant=v"),
    anchorTo("/ja/khai-hoang/x/?variant=v"),
    anchorTo("/doi-khac/?variant=v-1"),
    anchorTo("/doi-khac/x/y/?variant=v-1"),
    anchorTo("/doi-khac/x/#variant=v-1"),
    anchorTo("https://example.com/doi-khac/x/?variant=v-1"),
  ]) {
    assert.deepEqual(reasonsOf(html), [], html);
  }
});

test("verifier link: không báo link ngoài, hash, `from=` lồng trong giá trị khác hay nằm ngoài thẻ <a> (JSON-LD, data-href, script, style, chú thích)", () => {
  for (const html of [
    anchorTo("https://example.com/?from=x"),
    anchorTo("https://tqccl.com.evil.example/doi-chuan/x/?from=x"),
    anchorTo("https://evil.example/https://tqccl.com/doi-chuan/x/?from=x"),
    // Preview `*.tqccl.pages.dev` và subdomain khác không thuộc host cũ của cầu chuyển domain.
    anchorTo("https://abc123.tqccl.pages.dev/doi-chuan/x/?from=x"),
    anchorTo("https://blog.tqccl.com/doi-chuan/x/?from=x"),
    anchorTo("#?from=x"),
    anchorTo("/doi-chuan/?q=a%3Ffrom%3Db"),
    anchorTo("/doi-chuan/x/?v=1#from=x"),
    anchorTo("/doi-chuan/x/?fromage=1&xfrom=2&from_=3&amp;ffrom=4"),
    anchorTo("/doi-chuan/x/?v=a%20from%3Db"),
    anchorTo("mailto:a@b.vn?subject=from=1"),
    anchorTo("javascript:void(0)"),
    anchorTo("http://["),
    anchorTo(""),
    "<a>chưa có href</a>",
    "<p>?from=x và &amp;from=y là chữ thường</p>",
    '<div data-href="/doi-chuan/x/?from=1" data-team-detail-link="/doi-chuan/x/?from=1">x</div>',
    '<link rel="canonical" href="https://tqccl.com/doi-chuan/x/?from=1">',
    '<abbr href="/doi-chuan/x/?from=1">x</abbr>',
    '<script type="application/ld+json">{"url":"https://tqccl.com/doi-chuan/x/?from=%2F","text":"<a href=\\"/x/?from=1\\">"}</script>',
    "<script>const link = '<a href=\"/doi-chuan/x/?from=1\">x</a>';</script>",
    '<SCRIPT>var a = "<a href=\'/doi-chuan/x/?from=1\'>";</SCRIPT>',
    '<style>a[href*="?from="] { color: red; }</style>',
    '<!-- <a href="/doi-chuan/x/?from=1">x</a> -->',
    // Chữ `<a …>` trong RCDATA không phải thẻ; host đúng nhưng cổng khác là origin khác.
    '<textarea><a href="/doi-chuan/x/?from=1">x</a></textarea>',
    '<title>&lt;a&gt; <a href="/doi-chuan/x/?from=1"></title>',
    anchorTo("https://tqccl.com:8443/doi-chuan/x/?from=x"),
    anchorTo("https://tqccl.com:80/doi-chuan/x/?from=x"),
  ]) {
    assert.deepEqual(badLinks(html), [], html);
  }
  // Nội dung script/chú thích bị bỏ nhưng link thật nằm cạnh vẫn bị bắt.
  assert.deepEqual(reasonsOf(`<script>1</script><!-- c -->${anchorTo("/doi-chuan/x/?from=1")}<style>a{}</style>`), ["from"]);
  // Giá trị không nháy chứa `=` và tên entity viết hoa kiểu HTML cũ vẫn mở URL có `from`.
  for (const html of ["<a href=/doi-chuan/x/?v=1&from=x>x</a>", '<a href="/doi-chuan/x/?v=1&AMP;from=x">x</a>', anchorTo("http://tqccl.com/doi-chuan/x/?from=x")]) {
    assert.deepEqual(reasonsOf(html), ["from"], html);
  }
});

test("dist verifier rejects an internal link that carries from or hides the referrer of a detail page, on every emitted HTML page", async (t) => {
  const fixture = await lookupDistFixture(t);
  await fixture.verify();
  const original = new Map();
  for (const file of ["doi-chuan/index.html", "zh/doi-chuan/index.html", "404.html"]) {
    original.set(file, await readFile(join(fixture.distDir, file), "utf8"));
  }
  const inject = async (file, link) => writeFile(join(fixture.distDir, file), `${original.get(file)}${link}\n`);
  const restore = async (file) => writeFile(join(fixture.distDir, file), original.get(file));
  for (const [file, link, pattern] of [
    ["doi-chuan/index.html", '<a href="/doi-chuan/x/?from=%2Fdoi-chuan%2F">x</a>', /clean-URL contract.*doi-chuan\/index\.html: from \/doi-chuan\/x\/\?from=/u],
    ["zh/doi-chuan/index.html", '<a href="/zh/doi-chuan/x/?v=1&amp;from=%2Fzh%2Fdoi-chuan%2F">x</a>', /zh\/doi-chuan\/index\.html: from \/zh\/doi-chuan\/x\/\?v=1&from=/u],
    ["404.html", '<a href="https://tqccl.pages.dev/doi-khac/x/?&#102;rom=%2F">x</a>', /404\.html: from https:\/\/tqccl\.pages\.dev\/doi-khac\/x\/\?from=/u],
    ["doi-chuan/index.html", '<a href="/khai-hoang/x/" rel="noopener noreferrer">x</a>', /doi-chuan\/index\.html: noreferrer \/khai-hoang\/x\//u],
    ["doi-chuan/index.html", '<a href="/doi-khac/x/?variant=v-1">x</a>', /doi-chuan\/index\.html: variant \/doi-khac\/x\/\?variant=v-1/u],
  ]) {
    await inject(file, link);
    await assert.rejects(fixture.verify(), pattern, `${file} ${link}`);
    await restore(file);
  }
  // Link ngoài mang `from` hoặc rel noreferrer là hợp lệ; trang trở về nguyên trạng thì verifier chạy lại xanh.
  await inject("doi-chuan/index.html", '<a href="https://example.com/?from=x" rel="noopener noreferrer" target="_blank">x</a>');
  await fixture.verify();
  await restore("doi-chuan/index.html");
  await fixture.verify();
});

test("dist verifier pins the Đội khác variant on the detail root and accepts only the narrow variant guard in its body", async (t) => {
  const fixture = await lookupDistFixture(t);
  await fixture.verify();
  const file = join(fixture.distDir, "doi-khac", LEGACY_ROUTE_SEGMENT, "index.html");
  const html = await readFile(file, "utf8");
  const pin = `data-legacy-variant-id="${LEGACY_VARIANT_ID}"`;
  const guard = `<script>${LEGACY_VARIANT_GUARD_SCRIPT}</script>`;
  const oldGuard = "<script>if (new URLSearchParams(location.search).has('variant')) document.getElementById('team-detail-body').hidden = document.getElementById('team-detail-badges').hidden = true;</script>";
  for (const [mutated, pattern] of [
    // Mã phương án chỉ còn trong chú thích, không trên `#team-detail-root`.
    [html.replace(` ${pin}`, "").replace("<article", `<!-- ${pin} --><article`), /lacks its validated pin.*data-legacy-variant-id/u],
    // Guard cũ ẩn mọi `?variant=` (kể cả mã của chính trang) thay cho guard hẹp.
    [html.replace(guard, oldGuard), /unexpected inline scripts/u],
    // Guard hẹp còn nhưng có thêm script ẩn thân.
    [html.replace(guard, `${guard}${oldGuard}`), /unexpected inline scripts/u],
    // Thiếu guard: mã lạ sẽ hiện thân dựng sẵn như thể là biến thể được xin.
    [html.replace(guard, ""), /unexpected inline scripts/u],
    // Tên thuộc tính khác nhưng chứa chuỗi pin: `dataset.legacyVariantId` thành undefined, guard ẩn thân cả với mã của trang.
    [html.replace(` ${pin}`, ` data-backup-${pin}`), /lacks its validated pin.*data-legacy-variant-id/u],
    // Guard trong chú thích hoặc thành dữ liệu (`type` không phải JavaScript): không chạy.
    [html.replace(guard, `<!-- ${guard} -->`), /unexpected inline scripts/u],
    [html.replace(guard, `<script type="application/json">${LEGACY_VARIANT_GUARD_SCRIPT}</script>`), /unexpected inline scripts/u],
    // Guard cũ dưới type lạ mà trình duyệt vẫn chạy (`text/ecmascript`), cạnh guard đúng: ẩn thân cả với mã của trang.
    [html.replace(guard, `${guard}${oldGuard.replace("<script>", '<script type="text/ecmascript">')}`), /unexpected inline scripts/u],
    // `nomodule` làm guard đúng không chạy ở trình duyệt hiện đại: mã lạ hiện thân dựng sẵn.
    [html.replace(guard, `<script nomodule>${LEGACY_VARIANT_GUARD_SCRIPT}</script>`), /unexpected inline scripts/u],
    // Tên thẻ không phân biệt hoa thường: guard cũ viết hoa cạnh guard đúng vẫn chạy và ẩn thân cả với mã của trang.
    [html.replace(guard, `${guard}${oldGuard.replaceAll("<script>", "<SCRIPT>").replaceAll("</script>", "</SCRIPT>")}`), /unexpected inline scripts/u],
    [html.replace(guard, `${guard}${oldGuard.replaceAll("<script>", "<ScRiPt>").replaceAll("</script>", "</sCrIpT>")}`), /unexpected inline scripts/u],
    // Thẻ đóng khác hoa thường với thẻ mở: trình duyệt vẫn đóng phần tử và chạy script.
    [html.replace(guard, `${guard}${oldGuard.replace("</script>", "</SCRIPT>")}`), /unexpected inline scripts/u],
  ]) {
    assert.notEqual(mutated, html);
    await writeFile(file, mutated);
    await assert.rejects(fixture.verify(), pattern);
    await writeFile(file, html);
  }
  await fixture.verify();
});

test("dist verifier rejects a 404 without the hidden block of every prefixed locale", async (t) => {
  const fixture = await lookupDistFixture(t);
  await fixture.verify();
  const notFound = join(fixture.distDir, "404.html");
  const html = await readFile(notFound, "utf8");
  for (const locale of SITE_LOCALES.filter((code) => LOCALE_PREFIX[code])) {
    await writeFile(notFound, html.replace(`data-not-found="${locale}" lang="${HREFLANG[locale]}" hidden`, `data-not-found="${locale}"`));
    await assert.rejects(fixture.verify(), new RegExp(`hidden ${locale} block`, "u"), locale);
  }
  await writeFile(notFound, html.replace('id="not-found-locale"', 'id="x"'));
  await assert.rejects(fixture.verify(), /locale picker script/u);
});

test("dist verifier rejects HTML pinned to an older generation than the emitted routes", async (t) => {
  const fixture = await lookupDistFixture(t);
  await fixture.marker({
    "heroes-dict": `sha256:${sha256(jsonBytes([{ id: "hero:previous-generation" }]))}`,
    tactics: `sha256:${fixture.manifest.files["tactics.json"]}`,
  });
  await assert.rejects(fixture.verify(), /generation|season-artifact-hashes/i);
});

test("dist verifier rejects emitted dictionaries that leave the lookup manifest", async (t) => {
  const fixture = await lookupDistFixture(t);
  const desynced = jsonBytes([{ id: "hero:desynced" }]);
  await writeFile(join(fixture.projectDir, "data", "heroes-dict.json"), desynced);
  await writeFile(join(fixture.distDir, "data", "heroes-dict.json"), desynced);
  await fixture.marker({
    "heroes-dict": `sha256:${sha256(desynced)}`,
    tactics: `sha256:${fixture.manifest.files["tactics.json"]}`,
  });
  await assert.rejects(fixture.verify(), /lookup manifest|generation/i);
});

test("dist verifier still enforces the Recommended publication pin alongside lookup checks", async (t) => {
  const fixture = await lookupDistFixture(t);
  const pagePath = join(fixture.distDir, "doi-chuan", "index.html");
  const html = await readFile(pagePath, "utf8");
  await writeFile(pagePath, html.replace(/"generationId":"[0-9a-f]{64}"/, `"generationId":"${"3".repeat(64)}"`));
  await assert.rejects(fixture.verify(), /Recommended/i);
});

/** Ledger slug của fixture (cùng canonical JSON + digest mà `lookup_route_handles.py` và loader TS dùng). */
const canonicalJson = (value) => (value && typeof value === "object"
  ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`
  : JSON.stringify(value));

/** Dist fixture có đủ bundle Tra cứu + books-dict + ledger: trang nhóm đủ mọi mục, trang riêng từng mục, sitemap có mục. */
async function lookupItemsFixture(t) {
  const fixture = await lookupDistFixture(t);
  const booksBytes = jsonBytes([{ id: "book:di-truc-bao-oan", viet: "Dĩ Trực Báo Oán", hanViet: "Dĩ Trực Báo Oán", chinese: "以直报怨", effect: "效果", effectViet: "Hiệu ứng", effectVersion: "2021-11" }]);
  for (const dir of [join(fixture.projectDir, "data"), join(fixture.distDir, "data")]) await writeFile(join(dir, "books-dict.json"), booksBytes);
  await mkdir(join(fixture.projectDir, "pipeline"), { recursive: true });
  await writeFile(join(fixture.projectDir, "pipeline", "recommended-identity-map.json"), jsonBytes({ entries: [] }));
  const manifest = ["heroes-dict", "tactics", "lookup-catalog", "lookup-manifest", "books-dict"].map(dataEntry);
  // Trang nhóm gốc của fixture (một thẻ mẫu): làm khung để dựng lại với đủ mọi thẻ.
  const baseGroupPages = {};
  for (const locale of SITE_LOCALES) {
    for (const spec of LOOKUP_GROUP_SPECS) {
      baseGroupPages[`${locale}/${spec.group}`] = await readFile(join(localeDistDir(fixture.distDir, locale), spec.path, "index.html"), "utf8");
    }
  }
  const corpus = await lookupBuildCorpus({ rootDir: fixture.projectDir, manifest });
  const handles = Object.fromEntries(Object.entries(corpus.groups).map(([group, rows]) => [group, Object.fromEntries(rows.map((row) => [row.id, row.id.split(":")[1]]))]));
  const ledgerOf = (table) => {
    const retired = Object.fromEntries(Object.keys(table).map((group) => [group, {}]));
    return {
      schemaVersion: 1,
      generationId: fixture.manifest.generationId,
      booksSha256: sha256(booksBytes),
      handlesSha256: createHash("sha256").update(canonicalJson({ handles: table, retired })).digest("hex"),
      note: "fixture",
      handles: table,
      retired,
    };
  };
  const ledgerPath = join(fixture.projectDir, "pipeline", "lookup-route-handles.json");
  await writeFile(ledgerPath, jsonBytes(ledgerOf(handles)));
  const entries = Object.entries(handles).flatMap(([group, table]) => Object.entries(table).map(([id, slug]) => ({ group, id, slug, path: `/tra-cuu/${LOOKUP_GROUP_SPECS.find((spec) => spec.group === group).path.split("/")[1]}/${slug}/` })));
  const itemFile = (locale, entry) => join(localeDistDir(fixture.distDir, locale), ...entry.path.split("/").filter(Boolean), "index.html");
  const itemHtml = (locale, entry, overrides = {}) => {
    const groupHref = `${LOCALE_PREFIX[locale]}/${LOOKUP_GROUP_SPECS.find((spec) => spec.group === entry.group).path}/`;
    const canonical = `${FIXTURE_ORIGIN}${LOCALE_PREFIX[locale]}${entry.path}`;
    return [
      `<!doctype html>${pairHead(locale, entry.path)}<title>${overrides.title ?? `${entry.id} ${locale}`}</title>`,
      `<meta name="description" content="${overrides.description ?? `mô tả ${entry.id} ${locale}`}">`,
      `<link rel="canonical" href="${overrides.canonical ?? canonical}">`,
      `<a class="detail-link detail-back-link" href="${groupHref}">Quay lại</a>`,
      `<section data-lookup-item-root><article data-lookup-item="${entry.id}"><h1>${entry.id}</h1></article></section>`,
      '<script type="module" src="/js/lookup-item-page.js"></script>\n',
    ].join("");
  };
  const groupHtml = (locale, spec, extraId = null) => {
    const ids = [...Object.keys(handles[spec.group]), ...(extraId ? [extraId] : [])];
    return baseGroupPages[`${locale}/${spec.group}`].replace(
      /<button type="button" class="lookup-card-button" data-lookup-id="[^"]*"><\/button>/u,
      ids.map((id) => `<a class="lookup-card-button" href="x" data-lookup-id="${id}"></a>`).join(""),
    );
  };
  const writeAll = async () => {
    for (const locale of SITE_LOCALES) {
      for (const spec of LOOKUP_GROUP_SPECS) {
        await writeFile(join(localeDistDir(fixture.distDir, locale), spec.path, "index.html"), groupHtml(locale, spec));
      }
      for (const entry of entries) {
        await mkdir(dirname(itemFile(locale, entry)), { recursive: true });
        await writeFile(itemFile(locale, entry), itemHtml(locale, entry));
      }
    }
    await writeFile(join(fixture.distDir, "sitemap.xml"), orderedSitemap([...FIXTURE_SITEMAP_ENTRIES, ...mirroredEntries(entries.map((entry) => entry.path))]));
  };
  return {
    ...fixture,
    entries,
    handles,
    ledgerPath,
    ledgerOf,
    itemFile,
    itemHtml,
    groupHtml,
    writeAll,
    verify: () => verifyAstroDist({ projectRoot: new URL(`file://${fixture.projectDir}/`), distDir: new URL(`file://${fixture.distDir}/`), manifest }),
  };
}

test("lookup fixture: books carry a frozen id, and renaming `viet` in the fixture creates no new book route", async (t) => {
  const fixture = await lookupItemsFixture(t);
  const bookIds = fixture.entries.filter((entry) => entry.group === "books").map((entry) => entry.id);
  assert.deepEqual(bookIds, ["book:di-truc-bao-oan"]);
  const renamed = jsonBytes([{ id: "book:di-truc-bao-oan", viet: "Lấy Thẳng Báo Oán", aliases: ["Dĩ Trực Báo Oán"], chinese: "以直报怨", effect: "效果", effectViet: "Hiệu ứng", effectVersion: "2021-11" }]);
  await writeFile(join(fixture.projectDir, "data", "books-dict.json"), renamed);
  const manifest = ["heroes-dict", "tactics", "lookup-catalog", "lookup-manifest", "books-dict"].map(dataEntry);
  const corpus = await lookupBuildCorpus({ rootDir: fixture.projectDir, manifest });
  assert.deepEqual(corpus.groups.books.map((row) => row.id), bookIds);
});

test("dist verifier admits the lookup item pages only with the ledger routes, own metadata and every card prerendered", async (t) => {
  const fixture = await lookupItemsFixture(t);
  assert.deepEqual([...new Set(fixture.entries.map((entry) => entry.group))].sort(), LOOKUP_GROUP_SPECS.map((spec) => spec.group).sort(), "fixture phải phủ đủ tám nhóm");
  // Chưa có trang mục nào: allowlist thiếu file và sitemap thiếu URL.
  await assert.rejects(fixture.verify(), /allowlist mismatch/u);
  await fixture.writeAll();
  const result = await fixture.verify();
  assert.equal(result.unexpectedFiles.length, 0);

  const [first] = fixture.entries;
  const file = fixture.itemFile("vi", first);
  const restore = () => writeFile(file, fixture.itemHtml("vi", first));
  const rejected = {
    "canonical of another page": [fixture.itemHtml("vi", first, { canonical: `${FIXTURE_ORIGIN}/tra-cuu/tuong/khac/` }), /canonical/u],
    "a title shared with another page": [fixture.itemHtml("vi", first, { title: `${fixture.entries[1].id} vi` }), /share a title/u],
    "a description shared with another page": [fixture.itemHtml("vi", first, { description: `mô tả ${fixture.entries[1].id} vi` }), /share a description/u],
    "no profile of its own": [fixture.itemHtml("vi", first).replace(`data-lookup-item="${first.id}"`, 'data-lookup-item="hero:other"'), /prerendered profile/u],
    "two h1": [fixture.itemHtml("vi", first).replace("</article>", "<h1>x</h1></article>"), /exactly one h1/u],
    "the root application booted": [fixture.itemHtml("vi", first).replace("lookup-item-page.js", "app.js"), /only its own script/u],
    "no link back to the group page": [fixture.itemHtml("vi", first).replace(/(class="detail-link detail-back-link" )href="[^"]+"/u, '$1href="/"'), /link back to the group page/u],
    "a description ending in a colon": [fixture.itemHtml("vi", first, { description: "Ám Triều Dũng Động — chiến pháp phẩm A · Chủ động: " }), /dangling colon/u],
    "a description ending in a full-width colon": [fixture.itemHtml("vi", first, { description: "暗潮湧動（战法，品质A·主动）：" }), /dangling colon/u],
    "waiting text": [fixture.itemHtml("vi", first).replace("<h1>", "<h1>Đang tải chi tiết "), /waiting or JavaScript-required/u],
  };
  for (const [label, [html, pattern]] of Object.entries(rejected)) {
    await writeFile(file, html);
    await assert.rejects(fixture.verify(), pattern, label);
  }
  await restore();
  await fixture.verify();

  // Trang mục thiếu hoặc thừa so với ledger.
  const { rm } = await import("node:fs/promises");
  await rm(file);
  await assert.rejects(fixture.verify(), /missing: /u);
  await restore();
  await mkdir(join(fixture.distDir, "tra-cuu", "tuong", "khong-co-trong-ledger"), { recursive: true });
  await writeFile(join(fixture.distDir, "tra-cuu", "tuong", "khong-co-trong-ledger", "index.html"), fixture.itemHtml("vi", first));
  await assert.rejects(fixture.verify(), /unexpected: tra-cuu\/tuong\/khong-co-trong-ledger/u);
  await rm(join(fixture.distDir, "tra-cuu", "tuong", "khong-co-trong-ledger"), { recursive: true });
  await fixture.verify();

  // Trang nhóm phải dựng sẵn đủ mọi mục và mang đúng bảng slug của ledger.
  const spec = LOOKUP_GROUP_SPECS.find((candidate) => candidate.group === first.group);
  const groupFile = join(fixture.distDir, spec.path, "index.html");
  await writeFile(groupFile, fixture.groupHtml("vi", spec, "hero:thua"));
  await assert.rejects(fixture.verify(), /prerender every item/u);
  // Cùng số thẻ nhưng một mục thay bằng mã lạ (một thiếu, một thừa): đếm số lượng không đủ, phải so tập mã.
  await writeFile(groupFile, fixture.groupHtml("vi", spec).replace(`data-lookup-id="${first.id}"`, 'data-lookup-id="hero:thua"'));
  await assert.rejects(fixture.verify(), /prerender every item exactly once/u);
  const otherPage = join(fixture.distDir, ...LOOKUP_GROUP_SPECS.filter((candidate) => candidate.group !== first.group)[0].path.split("/"), "index.html");
  const original = await readFile(otherPage, "utf8");
  await writeFile(groupFile, fixture.groupHtml("vi", spec));
  await writeFile(otherPage, original.replace('id="lookup-route-handles" type="application/json">{}', 'id="lookup-route-handles" type="application/json">{"hero:x":"khac"}'));
  await assert.rejects(fixture.verify(), /route exceptions differ from the ledger/u);
  await writeFile(otherPage, original);
  await writeFile(groupFile, fixture.groupHtml("vi", spec));
  await fixture.verify();

  // Ledger đổi (mục mới chưa cấp slug hoặc sửa tay) không lọt qua.
  const handles = structuredClone(fixture.handles);
  delete handles[first.group][first.id];
  await writeFile(fixture.ledgerPath, jsonBytes(fixture.ledgerOf(handles)));
  await assert.rejects(fixture.verify(), /ledger/iu);
  await writeFile(fixture.ledgerPath, jsonBytes({ ...fixture.ledgerOf(fixture.handles), note: "sửa tay", handlesSha256: "0".repeat(64) }));
  await assert.rejects(fixture.verify(), /handlesSha256/u);
  await writeFile(fixture.ledgerPath, jsonBytes(fixture.ledgerOf(fixture.handles)));
  await fixture.verify();

  // Sitemap phải có đủ mọi trang mục.
  await writeFile(join(fixture.distDir, "sitemap.xml"), orderedSitemap(FIXTURE_SITEMAP_ENTRIES));
  await assert.rejects(fixture.verify(), /sitemap/iu);
});

/* ---------- Trang đội dựng sẵn: người đọc (và crawler) không cần JavaScript ---------- */

const distText = (name) => readFile(new URL(`../dist/${name}`, import.meta.url), "utf8");
const publicJson = async (routeParam) => JSON.parse(Buffer.from((await readPublicArtifact({ kind: "data", routeParam })).bytes).toString("utf8"));
/** Chữ người đọc thấy trong HTML: bỏ script/style/thẻ, giải mã entity cơ bản, gộp khoảng trắng. */
const visibleText = (html) => html
  .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gu, " ")
  .replace(/<[^>]+>/gu, " ")
  .replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&amp;/gu, "&")
  .replace(/\s+/gu, " ");
const withoutVariantPrefix = (name) => String(name).replace(/^(SP|CO|40Y)\s*/u, "").trim();
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/u;
const WAITING_TEXT = /Đang tải chi tiết|正在加载详情|cần JavaScript|需要 JavaScript/u;
const articleOf = (html) => html.match(/<article\b[^>]*id="team-detail-root"[\s\S]*?<\/article>/u)?.[0] ?? "";
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/u)?.[0] ?? "";
const zhPath = (htmlPath) => `zh/${htmlPath}`;

async function resolverZh() {
  const { createRawNameResolver } = await import("../js/website-display.js");
  return createRawNameResolver(...await Promise.all(["heroes-dict", "tactics", "books-dict"].map(publicJson)));
}

/** Tên tướng/chiến pháp/binh thư của một bản ghi Đội chuẩn theo ngôn ngữ trang (nguồn: bản ghi chi tiết thật). */
function recommendedNames(record, locale) {
  const pick = (vi, raw) => (locale === "zh" ? raw : vi);
  const heroes = record.heroes.map((hero) => withoutVariantPrefix(pick(hero.displayNameVi, hero.nameRaw)));
  const tactics = record.heroes.flatMap((hero) => pick(hero.tacticSlotsVi, hero.tacticSlotsRaw) ?? []);
  const books = record.heroes.flatMap((hero) => pick(hero.bookSlotsVi, hero.bookSlotsRaw) ?? []);
  const plain = (value) => typeof value === "string" && value.trim() && !/[\/·()（）]/u.test(value);
  return { heroes: heroes.filter(Boolean), tactics: tactics.filter(plain), books: books.filter(plain) };
}

test("Đội chuẩn: trang chi tiết dựng sẵn có tướng, chiến pháp, binh thư của chính đội, không câu chờ JS (vi + zh)", async () => {
  const catalog = await teamDetailCatalog();
  const website = await websiteDisplayPublicationSnapshot();
  const recordOf = (candidate) => JSON.parse(Buffer.from(website.recommended.files[`details-${candidate.safeScopeKey}.json`]).toString("utf8"))
    .records.find((row) => row.sourceConfigId === candidate.sourceConfigId);
  const full = (record) => ["vi", "zh"].every((locale) => {
    const names = recommendedNames(record, locale);
    return names.heroes.length >= 3 && names.tactics.length && names.books.length;
  });
  const entry = catalog.recommended.find((candidate) => full(recordOf(candidate)));
  assert.ok(entry, "dữ liệu thật phải có ít nhất một đội đủ tướng, chiến pháp, binh thư");
  const record = recordOf(entry);
  for (const locale of ["vi", "zh"]) {
    const html = await distText(locale === "zh" ? zhPath(entry.htmlPath) : entry.htmlPath);
    const body = articleOf(html);
    const text = visibleText(body);
    const names = recommendedNames(record, locale);
    assert.ok(names.heroes.length >= 3 && names.tactics.length && names.books.length, "mẫu thật phải có đủ tướng, chiến pháp, binh thư");
    for (const [kind, values] of Object.entries(names)) {
      for (const value of values) assert.ok(text.includes(value), `${locale} ${entry.routePath}: thiếu ${kind} "${value}" trong HTML dựng sẵn`);
    }
    assert.doesNotMatch(body, WAITING_TEXT, `${locale}: không còn câu chờ/yêu cầu JavaScript`);
    assert.doesNotMatch(body, /id="team-detail-status"/u);
    assert.doesNotMatch(body, /id="team-detail-body"[^>]*\bhidden\b/u);
  }
});

test("Đội khác: trang chi tiết dựng sẵn có tướng, chiến pháp, binh thư của đội gốc (vi + zh)", async () => {
  const catalog = await teamDetailCatalog();
  const teams = await publicJson("teams");
  const resolve = await resolverZh();
  const entry = catalog.legacy.find((candidate) => teams.some((team) => team.id === candidate.legacyTeamId && team.heroes?.length >= 3));
  const team = teams.find((candidate) => candidate.id === entry.legacyTeamId);
  for (const locale of ["vi", "zh"]) {
    const html = await distText(locale === "zh" ? zhPath(entry.htmlPath) : entry.htmlPath);
    const body = articleOf(html);
    const text = visibleText(body);
    const tr = (name) => (locale === "zh" ? resolve(name) : name);
    const heroes = team.heroes.map((hero) => tr(hero.baseName ?? hero.name)).filter(Boolean);
    const tactics = team.heroes.flatMap((hero) => hero.tactics ?? []).map((item) => tr(item.name)).filter(Boolean);
    const books = team.heroes.flatMap((hero) => hero.books ?? []).map((item) => tr(item.name)).filter(Boolean);
    assert.ok(heroes.length && tactics.length && books.length, `${locale}: mẫu phải có tướng, chiến pháp, binh thư tra được`);
    for (const value of [heroes[0], tactics[0], books[0]]) assert.ok(text.includes(withoutVariantPrefix(value)), `${locale} ${entry.routePath}: thiếu "${value}"`);
    assert.doesNotMatch(body, WAITING_TEXT);
    assert.doesNotMatch(body, /id="team-detail-status"/u);
    assert.doesNotMatch(body, /id="team-detail-body"[^>]*\bhidden\b/u);
  }
});

test("Khai hoang: trang chi tiết dựng sẵn có tướng, chiến pháp, điểm và hướng dẫn của đội (vi + zh)", async () => {
  const catalog = await teamDetailCatalog();
  const data = await publicJson("khaihoang");
  const resolve = await resolverZh();
  const entry = catalog.khaiHoang.find((candidate) => data.teams.find((team) => team.id === candidate.khaiHoangTeamId)?.guide?.ratings);
  const team = data.teams.find((candidate) => candidate.id === entry.khaiHoangTeamId);
  for (const locale of ["vi", "zh"]) {
    const html = await distText(locale === "zh" ? zhPath(entry.htmlPath) : entry.htmlPath);
    const body = articleOf(html);
    const text = visibleText(body);
    const tr = (name) => (locale === "zh" ? resolve(name) : name);
    const hero = tr(withoutVariantPrefix(team.heroes[0].name));
    const tactic = team.heroes.flatMap((item) => item.tacticsAfter ?? []).map(tr).find((name) => name && !/[\/·]/u.test(name));
    assert.ok(hero && tactic, `${locale}: mẫu phải có tướng và chiến pháp tra được`);
    assert.ok(text.includes(hero), `${locale} ${entry.routePath}: thiếu tướng ${hero}`);
    assert.ok(text.includes(tactic), `${locale} ${entry.routePath}: thiếu chiến pháp ${tactic}`);
    assert.match(body, /class="kh-ratings\b/u, `${locale}: thanh điểm đánh giá phải dựng sẵn`);
    assert.doesNotMatch(body, WAITING_TEXT);
    assert.doesNotMatch(body, /id="team-detail-status"/u);
    assert.doesNotMatch(body, /id="team-detail-body"[^>]*\bhidden\b/u);
  }
});

test("bốn trang danh sách đội dựng sẵn đội mặc định: tướng + link chi tiết, một h1, không noscript 'cần JavaScript' (vi + zh)", async () => {
  const catalog = await teamDetailCatalog();
  const website = await websiteDisplayPublicationSnapshot();
  const { projectRecommendedRows } = await import("../js/recommended-reference-state.js");
  const seasons = JSON.parse(Buffer.from(website.recommended.files["seasons.json"]).toString("utf8"));
  const indexRecords = JSON.parse(Buffer.from(website.recommended.files["index.json"]).toString("utf8")).records;
  const otherRecords = JSON.parse(Buffer.from(website.recommended.files["other-teams.json"]).toString("utf8")).records;
  const baseState = { query: "", filters: {}, view: "the" };
  const recommendedRow = projectRecommendedRows(indexRecords, { ...baseState, season: seasons.defaultSourceSeasonId }, seasons.displayLabels)[0];
  const otherRow = projectRecommendedRows(otherRecords, { ...baseState, season: "all" }, seasons.displayLabels)[0];
  const khaihoang = await publicJson("khaihoang");
  const khaiEntry = catalog.khaiHoang.find((entry) => entry.khaiHoangTeamId === khaihoang.teams[0].id);
  const recommendedEntry = catalog.recommended.find((entry) => entry.sourceConfigId === recommendedRow.sourceConfigId);
  const otherEntry = catalog.legacy.find((entry) => entry.legacyTeamId === (otherRow.legacyTeamId ?? otherRow.id));
  assert.ok(recommendedEntry && otherEntry && khaiEntry, "mẫu mặc định phải có route chi tiết");

  const resolve = await resolverZh();
  // Cùng Tồn: nhóm đầu của mùa mới nhất (mặc định của URL trống) — tướng của đội đầu phải có trong HTML.
  const seasonUi = await import("../js/season-ui-state.js");
  const { projectSeasonBrowse } = await import("../js/season-context.js");
  const model = await seasonUi.loadSeasonModel(await seasonArtifactHashes(), async (name) => new Uint8Array((await readPublicArtifact({ kind: "data", routeParam: name })).bytes));
  const scenarioId = seasonUi.coexistScenarioIds(model)[0];
  assert.equal(scenarioId, seasonUi.COEXIST_LATEST_SCENARIO_ID, "mùa mặc định của Cùng Tồn là mùa mới nhất");
  const defaultGroup = seasonUi.coexistGroups(projectSeasonBrowse(model, seasonUi.readSeasonQuery(`https://tqccl.invalid/cung-ton/?scenario=${scenarioId}`, model).browse))[0];
  const coexistHeroes = (locale) => defaultGroup.content.teams[0].heroes
    .map((hero) => String(hero.name ?? hero.nameRaw).split(/[\n(（]/u)[0].trim())
    .map((name) => (locale === "zh" && !CJK_RE.test(name) ? resolve(withoutVariantPrefix(name)) : name))
    .filter((name) => name && (locale === "zh" || !CJK_RE.test(name)));
  const cases = [
    { path: "doi-chuan", entry: recommendedEntry, heroes: (locale) => recommendedRow.heroes.map((hero) => locale === "zh" ? hero.nameRaw : hero.displayNameVi) },
    { path: "doi-khac", entry: otherEntry, heroes: (locale) => (otherRow.holders ?? otherRow.heroes).map((hero) => locale !== "zh" ? hero.displayNameVi : CJK_RE.test(hero.nameRaw) ? hero.nameRaw : resolve(withoutVariantPrefix(hero.nameRaw))) },
    { path: "khai-hoang", entry: khaiEntry, heroes: (locale) => khaihoang.teams[0].heroes.map((hero) => locale === "zh" ? resolve(withoutVariantPrefix(hero.name)) : hero.name) },
    { path: "cung-ton", entry: null, heroes: coexistHeroes },
  ];
  for (const locale of ["vi", "zh"]) {
    for (const { path, entry, heroes } of cases) {
      const html = await distText(`${locale === "zh" ? "zh/" : ""}${path}/index.html`);
      const where = `${locale} /${path}/`;
      assert.equal((html.match(/<h1\b/gu) ?? []).length, 1, `${where}: đúng một h1 (không tính noscript)`);
      assert.doesNotMatch(html, /<noscript>[\s\S]*?JavaScript[\s\S]*?<\/noscript>/u, `${where}: không noscript yêu cầu JavaScript`);
      // Thân mục dựng sẵn: từ thẻ mở của mount tới script nạp app.js (script bảo vệ chống nháy là con đầu của mount nên không thể cắt ở `<script` đầu tiên).
      const section = html.match(new RegExp(`<section\\b[^>]*id="section-[a-z-]+"[\\s\\S]*?(?=<${htmlTag("script")}\\b[^>]*\\bsrc="/js/app\\.js")`, "u"))?.[0] ?? "";
      const text = visibleText(section);
      if (entry) {
        const href = `${locale === "zh" ? "/zh" : ""}${entry.routePath}`;
        assert.ok(section.includes(`href="${href}`), `${where}: thiếu link chi tiết ${href}`);
      }
      const names = heroes(locale).filter(Boolean).map(withoutVariantPrefix);
      assert.ok(names.length >= 1, `${where}: mẫu phải có tên tướng`);
      for (const name of names) assert.ok(text.includes(name), `${where}: thiếu tướng ${name}`);
      assert.ok((section.match(/class="hero\b/gu) ?? []).length >= 3 || (section.match(/class="kh-holder\b/gu) ?? []).length >= 3 || /class="[^"]*\bkh-card\b/u.test(section), `${where}: đội mặc định phải có ≥3 tướng`);
    }
  }
});

/* ---------- Tra cứu: trang nhóm đủ mục, trang riêng từng mục (không cần JavaScript) ---------- */

const LOOKUP_ROOT = { vi: "", zh: "zh/" };

test("Tra cứu: mỗi trang nhóm dựng sẵn đủ mọi mục (vi + zh), mỗi thẻ là link tới trang riêng của mục", async () => {
  const corpus = await lookupBuildCorpus();
  const routes = await lookupDetailRoutes();
  let rendered = 0;
  for (const { path, group } of LOOKUP_GROUP_SPECS) {
    const expected = corpus.groups[group].map((row) => row.id);
    assert.ok(expected.length > 0, group);
    for (const locale of ["vi", "zh"]) {
      const html = await distText(`${LOOKUP_ROOT[locale]}${path}/index.html`);
      const ids = [...html.matchAll(/data-lookup-id="([^"]+)"/gu)].map(([, id]) => id);
      // Cải tạo binh chủng xếp thành khối theo binh chủng nên thứ tự hiển thị khác thứ tự nguồn: so tập mã, mỗi mã đúng một lần.
      assert.deepEqual([...ids].sort(), [...expected].sort(), `${locale} ${path}: data-lookup-id phải là đúng mọi mục của nhóm, mỗi mục một lần`);
      for (const id of expected) {
        const href = `${locale === "zh" ? "/zh" : ""}${routes.byId.get(id).path}`;
        assert.ok(html.includes(`href="${href}" data-lookup-id="${id}"`), `${locale} ${path}: thẻ ${id} phải là link ${href}`);
      }
      // Khai báo cho trình duyệt: ngoại lệ slug (hiện rỗng: slug = hậu tố mã) khớp ledger; trang đầu hiện, còn lại chờ "Xem thêm".
      const table = JSON.parse(html.match(/id="lookup-route-handles"[^>]*>([^<]+)<\/script>/u)[1]);
      assert.deepEqual(table, routes.exceptions, `${locale} ${path}`);
      assert.deepEqual(Object.fromEntries(routes.entries.filter((entry) => entry.slug !== entry.id.slice(entry.id.indexOf(":") + 1)).map((entry) => [entry.id, entry.slug])), routes.exceptions, "ngoại lệ = đúng những mục lệch quy tắc hậu tố mã");
      assert.ok(html.includes("document.documentElement.dataset.lookupJs"), `${locale} ${path}: thiếu cờ JavaScript trong head`);
      rendered += ids.length;
    }
  }
  assert.equal(rendered, routes.entries.length * 2);
});

/** Chữ thật của bản ghi mà trang riêng của từng nhóm phải mang: tên + một trường hồ sơ chính (vi + zh). */
function lookupSampleExpectations(group, corpus, locale) {
  const zh = locale === "zh";
  const rows = corpus.groups[group];
  const name = (row) => lookupDisplayName(row.record, row.nameVi, locale);
  if (group === "heroes") {
    // Chiến pháp bản thân của tướng: tên tướng + tên chiến pháp mà hồ sơ nối tới.
    const row = rows.find((candidate) => corpus.byId.get(candidate.record.lookup?.selfTacticId));
    const tactic = corpus.byId.get(row.record.lookup.selfTacticId);
    return { row, texts: [name(row), name(tactic)] };
  }
  if (group === "tactics") {
    const row = rows.find((candidate) => effectVersions(zh ? candidate.record.effect : candidate.record.effectViet)[0]?.paragraphs[0]);
    return { row, texts: [name(row), effectVersions(zh ? row.record.effect : row.record.effectViet)[0].paragraphs[0]] };
  }
  if (group === "books") {
    const row = rows.find((candidate) => candidate.record.effect && candidate.record.effectViet);
    return { row, texts: [name(row), zh ? row.record.effect : row.record.effectViet] };
  }
  if (group === "equipment") {
    const row = rows.find((candidate) => candidate.exclusives?.length);
    return { row, texts: [name(row), lookupDisplayName(row.exclusives[0], row.exclusives[0].nameVi, locale)] };
  }
  if (group === "advisors") {
    const row = rows.find((candidate) => candidate.record.heroIds?.some((id) => corpus.byId.has(id)));
    const hero = corpus.byId.get(row.record.heroIds.find((id) => corpus.byId.has(id)));
    return { row, texts: [name(row), name(hero), ...(zh ? [] : [effectVersions(row.record.effectVi)[0].paragraphs[0]])] };
  }
  if (group === "troop-mods") {
    const row = rows.find((candidate) => candidate.record.appliesToVi);
    return { row, texts: [name(row), ...(zh ? [] : [row.record.appliesToVi.trim()])] };
  }
  if (group === "qilue") {
    // Thẻ kỳ lược: tên client (zh: tên game) + hiệu ứng nguyên văn (zh: bản dịch mang cờ).
    const row = rows.find((candidate) => candidate.id.startsWith("qilue-card:") && candidate.record.effectVi);
    return { row, texts: [name(row), zh ? row.record.effectZh : row.record.effectVi] };
  }
  const row = rows.find((candidate) => candidate.record.summaryVi && candidate.record.levels?.length);
  return { row, texts: [name(row), ...(zh ? [`${row.record.maxLevel}`] : [row.record.summaryVi.trim()])] };
}

test("Tra cứu: trang riêng mẫu của mỗi nhóm có tên và trường hồ sơ chính lấy từ corpus, không cần JavaScript (vi + zh)", async () => {
  const corpus = await lookupBuildCorpus();
  const routes = await lookupDetailRoutes();
  for (const { group } of LOOKUP_GROUP_SPECS) {
    for (const locale of ["vi", "zh"]) {
      const { row, texts } = lookupSampleExpectations(group, corpus, locale);
      const route = routes.byId.get(row.id);
      const html = await distText(`${LOOKUP_ROOT[locale]}${route.path.slice(1)}index.html`);
      // Số cấp in đậm nằm trong thẻ riêng nên so sánh bỏ hết khoảng trắng ở cả hai phía.
      const compact = (value) => String(value).replace(/\s+/gu, "");
      const text = compact(visibleText(mainOf(html)));
      const where = `${locale} ${route.path}`;
      for (const expected of texts) {
        assert.ok(text.includes(compact(expected)), `${where}: thiếu "${expected}" trong HTML dựng sẵn`);
      }
      assert.equal((html.match(/<h1\b/gu) ?? []).length, 1, `${where}: đúng một h1`);
      assert.ok(html.includes(`<h1 class="lookup-dialog-title" id="lookup-dialog-title">${texts[0]}</h1>`) || html.includes(`id="lookup-detail-title">${texts[0]}</h1>`), `${where}: h1 là tên mục`);
      assert.doesNotMatch(html, /Đang tải|正在加载/u, `${where}: không còn câu chờ`);
    }
  }
});

test("Tra cứu: mọi trang riêng (1029 × số locale) có canonical + hreflang của chính nó, title và description duy nhất, link về trang nhóm", async () => {
  const origin = new URL(await configuredSite()).origin;
  const routes = await lookupDetailRoutes();
  const titles = new Set();
  const descriptions = new Set();
  for (const entry of routes.entries) {
    for (const locale of SITE_LOCALES) {
      const viPath = entry.path;
      const path = localePath(viPath, locale);
      const html = await distText(`${path.slice(1)}index.html`);
      assert.equal(linkHref(html, "canonical"), new URL(path, origin).href, path);
      assert.equal(metaContent(html, "og:url"), new URL(path, origin).href, path);
      const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/gu)].map(([, lang, href]) => `${lang} ${href}`);
      assert.deepEqual(alternates, [
        ...SITE_LOCALES.map((other) => `${HREFLANG[other]} ${new URL(localePath(viPath, other), origin).href}`),
        `x-default ${new URL(viPath, origin).href}`,
      ], path);
      const title = html.match(/<title>([^<]+)<\/title>/u)?.[1];
      const description = metaContent(html, "description");
      assert.ok(title && description, path);
      assert.ok(!titles.has(title), `title trùng: ${title}`);
      assert.ok(!descriptions.has(description), `description trùng: ${description}`);
      assert.doesNotMatch(description.trim(), /[:：]$/u, `${path}: description kết thúc bằng dấu hai chấm treo: ${description}`);
      assert.doesNotMatch(description, /Cập nhật[^:：]{0,60}[:：]/u, `${path}: description dùng nhãn phiên bản làm tóm tắt: ${description}`);
      titles.add(title);
      descriptions.add(description);
      const groupHref = `${LOCALE_PREFIX[locale]}/tra-cuu/${entry.path.split("/")[2]}/`;
      assert.ok(html.includes(`class="detail-link detail-back-link" href="${groupHref}"`), `${path}: thiếu link quay lại ${groupHref}`);
    }
  }
  assert.equal(titles.size, routes.entries.length * SITE_LOCALES.length);
});

test("#15 dist verifier: my-teams-source-index.json và payload lưu đội chỉ được nhận khi nhất quán", async (t) => {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-astro-myteams-source-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-astro-myteams-dist-"));
  t.after(() => Promise.all([rm(projectDir, { recursive: true, force: true }), rm(distDir, { recursive: true, force: true })]));
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({ projectRoot: new URL(`file://${projectDir}/`), distDir: new URL(`file://${distDir}/`), manifest: [] });
  const indexPath = join(distDir, "my-teams-source-index.json");
  const validIndex = await readFile(indexPath, "utf8");
  const keyLegacy = `legacy:${LEGACY_TEAM_ID}`;
  const keyKhaiHoang = `khaihoang:${KHAIHOANG_TEAM_ID}`;

  const result = await verify();
  assert.ok(result.files.includes("my-teams-source-index.json"), "file chỉ mục nằm trong allowlist");

  // Thiếu file, không phải JSON, sai hình dạng, khóa/hash sai, khóa chưa sắp, thừa/thiếu khóa so với catalog.
  await rm(indexPath);
  await assert.rejects(verify(), /missing: my-teams-source-index\.json/i);
  const cases = [
    ["{không phải json", /not valid JSON/i],
    ["[]\n", /must be an object/i],
    [JSON.stringify({ [keyKhaiHoang]: "0123456789abcdef", [keyLegacy]: "xyz" }), /invalid hash/i],
    [JSON.stringify({ [keyKhaiHoang]: "0123456789abcdef", "legacy:../x": "0123456789abcdef" }), /invalid key/i],
    [JSON.stringify({ [keyLegacy]: "0123456789abcdef", [keyKhaiHoang]: "0123456789abcdef" }), /not sorted/i],
    [JSON.stringify({ [keyKhaiHoang]: "0123456789abcdef" }), /key set differs.*missing: legacy:/i],
    [JSON.stringify({ [keyKhaiHoang]: "0123456789abcdef", [keyLegacy]: "0123456789abcdef", "legacy:team-lạ": "0123456789abcdef" }), /invalid key/i],
    [JSON.stringify({ [keyKhaiHoang]: "0123456789abcdef", [keyLegacy]: "0123456789abcdef", "legacy:team-la": "0123456789abcdef" }), /key set differs.*unexpected: legacy:team-la/i],
  ];
  for (const [body, expected] of cases) {
    await writeFile(indexPath, body);
    await assert.rejects(verify(), expected, body);
  }
  await writeFile(indexPath, validIndex);
  await verify();

  // Payload của trang: hash lệch chỉ mục, thừa id, thiếu `unresolved`, sai họ, thiếu biến thể đều bị từ chối; chữ `</script>` trong tên không phá thẻ.
  const pagePath = join(distDir, "doi-khac", LEGACY_ROUTE_SEGMENT, "index.html");
  const validPage = await readFile(pagePath, "utf8");
  const payloadOf = (draft, extra = {}, item = { unresolved: [] }) => `<script type="application/json" id="team-save-payload">${jsonLd({ schema: 1, kind: "legacy", items: { "": { defaultGroup: "ghep-team", draft, ...item } }, ...extra })}</script>`;
  const swap = (payload) => writeFile(pagePath, validPage.replace(/<script type="application\/json" id="team-save-payload">[^<]*<\/script>/u, () => payload));
  const source = { kind: "legacy", key: LEGACY_TEAM_ID, contentHash: "0123456789abcdef" };
  await swap(payloadOf({ source: { ...source, contentHash: "fedcba9876543210" } }));
  await assert.rejects(verify(), /differs from the source index/i);
  await swap(payloadOf({ id: "team-abc", source }));
  await assert.rejects(verify(), /must not carry a team id/i);
  await swap(payloadOf({ source }, {}, {}));
  await assert.rejects(verify(), /must list its unresolved items/i);
  await swap(payloadOf({ source: { ...source, kind: "khaihoang" } }));
  await assert.rejects(verify(), /differs from the source index/i);
  await swap(payloadOf({ source }, { kind: "khaihoang" }));
  await assert.rejects(verify(), /wrong shape/i);
  await swap(payloadOf({ source }, { items: {} }));
  await assert.rejects(verify(), /exactly its variants/i);
  await swap('<script type="application/json" id="team-save-payload">{hỏng</script>');
  await assert.rejects(verify(), /invalid save payload/i);
  const hostile = "</script><script>alert(1)</script>";
  const encoded = payloadOf({ name: hostile, source });
  assert.ok(!encoded.slice(encoded.indexOf(">") + 1, encoded.lastIndexOf("</script>")).includes("<"), "jsonLd không để lọt `<` vào thân thẻ");
  await swap(encoded);
  await verify();
  assert.equal(JSON.parse(encoded.match(/id="team-save-payload">([^<]*)</u)[1]).items[""].draft.name, hostile, "đọc lại đúng nguyên văn");
  await writeFile(pagePath, validPage);
  await verify();
});

test("#15 dist thật: payload lưu đội của mọi trang chi tiết parse được và contentHash khớp /my-teams-source-index.json", async () => {
  const catalog = await teamDetailCatalog();
  const index = JSON.parse(await distText("my-teams-source-index.json"));
  assert.ok(Object.keys(index).length >= 1500, "chỉ mục phủ Đội chuẩn, Đội khác, Khai hoang và biến thể");
  assert.ok(Object.values(index).every((hash) => /^[0-9a-f]{16}$/u.test(hash)));
  assert.ok(Object.keys(index).some((key) => /^legacy:[^~]+~v-[0-9a-f]{64}$/u.test(key)), "có khóa biến thể đội khác");
  assert.ok(Object.keys(index).some((key) => /^khaihoang:[^~]+~[a-z0-9-]+$/u.test(key)), "có khóa biến thể Khai hoang");
  const pages = [
    ...catalog.recommended.map((entry) => ({ kind: "recommended", path: entry.htmlPath })),
    ...catalog.legacy.map((entry) => ({ kind: "legacy", path: entry.htmlPath })),
    ...catalog.khaiHoang.map((entry) => ({ kind: "khaihoang", path: entry.htmlPath })),
  ];
  let largestKhaiHoang = { bytes: 0, path: "" };
  let checked = 0;
  for (const { kind, path } of pages) {
    for (const htmlPath of [path, zhPath(path)]) {
      const html = await distText(htmlPath);
      const raw = html.match(/<script type="application\/json" id="team-save-payload">([^<]*)<\/script>/u)?.[1];
      assert.ok(raw, `${htmlPath}: thiếu payload lưu đội`);
      const payload = JSON.parse(raw);
      assert.equal(payload.kind, kind);
      for (const item of Object.values(payload.items)) {
        assert.equal(item.draft.source.contentHash, index[`${kind}:${item.draft.source.key}`], `${htmlPath}: hash lệch chỉ mục`);
        assert.ok(!("id" in item.draft));
        assert.ok(Array.isArray(item.unresolved), `${htmlPath}: payload thiếu unresolved`);
      }
      if (kind === "khaihoang" && !htmlPath.startsWith("zh/") && Buffer.byteLength(html) > largestKhaiHoang.bytes) {
        largestKhaiHoang = { bytes: Buffer.byteLength(html), path: htmlPath };
      }
      checked += 1;
    }
  }
  assert.ok(checked >= 3000, `đã kiểm ${checked} trang`);

  // s27-lp-juma-gong-ay: ghi chú nguồn vượt trần 2000 B, hai dòng cuối bị bỏ khỏi nháp phải nằm trong `unresolved` của payload
  // (thông báo lưu báo "2 mục chưa đối chiếu"), không mất âm thầm.
  const longNotes = catalog.recommended.find((entry) => entry.sourceConfigId === "s27-lp-juma-gong-ay");
  assert.equal(longNotes?.routePath, "/doi-chuan/pk-s27-cu-ma-cung/");
  for (const htmlPath of [longNotes.htmlPath, zhPath(longNotes.htmlPath)]) {
    const payload = JSON.parse((await distText(htmlPath)).match(/<script type="application\/json" id="team-save-payload">([^<]*)<\/script>/u)[1]);
    const { draft, unresolved } = payload.items[""];
    assert.deepEqual(unresolved.map(({ field, reason }) => [field, reason]), [["notes.general", "over-limit"], ["notes.general", "over-limit"]], htmlPath);
    assert.ok(unresolved[0].rawName.startsWith("SP Điêu Thuyền: Chiến pháp thứ hai"), htmlPath);
    assert.ok(unresolved[1].rawName.startsWith("SP Đổng Trác có thể đổi thành SP Lư Thực"), htmlPath);
    for (const item of unresolved) assert.ok(!draft.notes.general.includes(item.rawName), `${htmlPath}: dòng đã bỏ không nằm trong nháp`);
  }
  // Kích thước HTML của trang Khai hoang nhiều biến thể nhất (ghi vào docs/roster-sync.md § Số đo).
  console.log(`# my-teams: trang Khai hoang lớn nhất ${largestKhaiHoang.path} = ${largestKhaiHoang.bytes} B`);
});

/* ---------- Trang đội cộng đồng (/doi-cong-dong/<id>/) ---------- */

const COMMUNITY_TEAMS = validateTeamsExport(JSON.parse(await readFile(new URL("./fixtures/community-teams-export.json", import.meta.url), "utf8")));
const teamById = (id) => COMMUNITY_TEAMS.find((team) => team.id === id);
const LISTING_PATH = "/doi-cong-dong/";
const localeOf = (viPath, locale) => localePath(viPath, locale);

/** Trang đội như component phát: self-canonical + JSON-LD ở bản gốc, canonical về bản gốc và không JSON-LD ở bản gương. */
function teamPageHtml(team, locale, { canonical, blocks, extraHead = "", lang = HREFLANG[locale] } = {}) {
  const original = locale === team.textLang;
  const canonicalHref = canonical ?? `${FIXTURE_ORIGIN}${canonicalTeamPath(team)}`;
  const data = blocks ?? (original
    ? communityTeamJsonLd({
      locale,
      site: FIXTURE_ORIGIN,
      path: canonicalTeamPath(team),
      name: team.title,
      description: "Mô tả",
      createdAt: team.createdAt,
      approvedAt: team.approvedAt,
      authorName: teamAuthorName(team, locale),
      heroes: [],
      faq: [{ q: "Hỏi?", a: "Đáp." }],
    })
    : []);
  return `<!doctype html><html lang="${lang}"><head><link rel="canonical" href="${canonicalHref}">${extraHead}${
    data.map((block) => `<script type="application/ld+json">${jsonLd(block)}</script>`).join("")
  }</head><body><article data-team-static></article><div id="community-teams" class="cm-team-root" data-team-id="${team.id}"></div><script type="module" src="/js/community-teams.js"></script></body>\n`;
}

/** Trang danh sách: dưới ngưỡng noindex + không canonical; từ ngưỡng index + canonical + hreflang. Luôn có link tới mọi đội. */
function listingHtml(teams, locale, indexable) {
  const head = indexable
    ? `${pairHead(locale, LISTING_PATH)}<link rel="canonical" href="${FIXTURE_ORIGIN}${localeOf(LISTING_PATH, locale)}">`
    : `<html lang="${HREFLANG[locale]}"><meta name="robots" content="noindex">`;
  const links = teams.map((team) => `<li><a href="${communityTeamPath(team.id, locale)}">${team.id}</a></li>`).join("");
  return `<!doctype html>${head}<div id="community-teams"><ul>${links}</ul></div><script type="module" src="/js/community-teams.js"></script>\n`;
}

async function communityTeamsFixture(t) {
  const { rm } = await import("node:fs/promises");
  const projectDir = await mkdtemp(join(tmpdir(), "tqccl-community-project-"));
  const distDir = await mkdtemp(join(tmpdir(), "tqccl-community-dist-"));
  t.after(() => Promise.all([rm(projectDir, { recursive: true, force: true }), rm(distDir, { recursive: true, force: true })]));
  await mkdir(join(projectDir, "public"), { recursive: true });
  await writeFile(join(projectDir, "public", "_headers"), FIXTURE_HEADERS);
  await writeFile(join(distDir, "_headers"), FIXTURE_HEADERS);
  await writeFile(join(projectDir, "public", "_redirects"), FIXTURE_REDIRECTS);
  await writeFile(join(distDir, "_redirects"), FIXTURE_REDIRECTS);
  await writeStaticImages(projectDir, distDir);
  await writeStaticFonts(projectDir, distDir);
  await writeRecommendedFixture(projectDir, distDir);
  const verify = () => verifyAstroDist({
    projectRoot: new URL(`file://${projectDir}/`),
    distDir: new URL(`file://${distDir}/`),
    manifest: [],
  });
  const pagePath = (id, locale) => join(localeDistDir(distDir, locale), "doi-cong-dong", id, "index.html");
  const listingPath = (locale) => join(localeDistDir(distDir, locale), "doi-cong-dong", "index.html");
  const writeSitemap = (teams, { routes } = {}) => writeFile(join(distDir, "sitemap.xml"), sitemapDocument(FIXTURE_ORIGIN, [
    ...mirroredSitemapRoutes(mirroredSitemapPaths([`/doi-khac/${LEGACY_ROUTE_SEGMENT}/`, `/khai-hoang/${KHAIHOANG_ROUTE_SEGMENT}/`])),
    ...blogSitemapRoutes([]),
    ...(routes ?? communityTeamSitemapRoutes(teams.map((team) => ({ path: canonicalTeamPath(team), lastmod: team.approvedAt })))),
  ]));
  /** Ghi cả bộ output của một tập đội: một trang mỗi đội cho mỗi locale, trang danh sách theo ngưỡng, sitemap khớp. */
  const writeAll = async (teams, { indexable = teams.length >= 10 } = {}) => {
    await Promise.all(SITE_LOCALES.map((locale) => join(localeDistDir(distDir, locale), "doi-cong-dong")).map((dir) => rm(dir, { recursive: true, force: true })));
    for (const team of teams) {
      for (const locale of SITE_LOCALES) {
        await mkdir(dirname(pagePath(team.id, locale)), { recursive: true });
        await writeFile(pagePath(team.id, locale), teamPageHtml(team, locale));
      }
    }
    for (const locale of SITE_LOCALES) {
      await mkdir(dirname(listingPath(locale)), { recursive: true });
      await writeFile(listingPath(locale), listingHtml(teams, locale, indexable));
    }
    await writeSitemap(teams);
  };
  return { distDir, verify, pagePath, listingPath, writeAll, writeSitemap };
}

test("V1: dist 0 đội — trang danh sách noindex, không có trang đội, sitemap không có /doi-cong-dong/", async (t) => {
  const { verify, writeAll, distDir } = await communityTeamsFixture(t);
  await writeAll([]);
  await verify();
  assert.ok(!(await readFile(join(distDir, "sitemap.xml"), "utf8")).includes("/doi-cong-dong/"));
});

test("V2: hai đội — cặp hợp lệ qua; mọi vi phạm hợp đồng bị từ chối", async (t) => {
  const { verify, writeAll, pagePath, listingPath, writeSitemap, distDir } = await communityTeamsFixture(t);
  const vi = teamById("doi-05");
  const zh = teamById("doi-09");
  assert.equal(vi.textLang, "vi");
  assert.equal(zh.textLang, "zh");
  await writeAll([vi, zh]);
  await verify();
  const reset = () => writeAll([vi, zh]);
  const viUrl = `${FIXTURE_ORIGIN}${canonicalTeamPath(vi)}`;
  const { rm } = await import("node:fs/promises");

  // Thiếu một locale.
  await rm(pagePath(vi.id, "zh"));
  await assert.rejects(verify(), /lacks its locale pair: doi-05/u);
  await reset();
  await verify();

  // Bản zh (gương) tự canonical → hai bản cùng đòi là bản gốc.
  await writeFile(pagePath(vi.id, "zh"), teamPageHtml(vi, "zh", { canonical: `${FIXTURE_ORIGIN}/zh/doi-cong-dong/${vi.id}/` }));
  await assert.rejects(verify(), /canonical/iu);
  await reset();

  // Bản gương canonical sang URL khác bản gốc.
  await writeFile(pagePath(vi.id, "zh"), teamPageHtml(vi, "zh", { canonical: `${FIXTURE_ORIGIN}/doi-cong-dong/khac/` }));
  await assert.rejects(verify(), /canonical/iu);
  await reset();

  // hreflang ở bất kỳ bản nào.
  const hreflang = `<link rel="alternate" hreflang="vi" href="${viUrl}">`;
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { extraHead: hreflang }));
  await assert.rejects(verify(), /hreflang/iu);
  await reset();
  await writeFile(pagePath(vi.id, "zh"), teamPageHtml(vi, "zh", { extraHead: hreflang }));
  await assert.rejects(verify(), /hreflang/iu);
  await reset();

  // noindex trên trang đội.
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { extraHead: '<meta name="robots" content="noindex">' }));
  await assert.rejects(verify(), /noindex/iu);
  await reset();

  // Bản gương mang JSON-LD.
  const originalBlocks = communityTeamJsonLd({
    locale: "vi", site: FIXTURE_ORIGIN, path: canonicalTeamPath(vi), name: vi.title, description: "d", createdAt: vi.createdAt,
    approvedAt: vi.approvedAt, authorName: teamAuthorName(vi, "vi"), heroes: [], faq: [{ q: "q", a: "a" }],
  });
  await writeFile(pagePath(vi.id, "zh"), teamPageHtml(vi, "zh", { blocks: originalBlocks }));
  await assert.rejects(verify(), /JSON-LD/iu);
  await reset();

  // Bản gốc thiếu WebPage/FAQPage, sai url, thiếu tác giả.
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { blocks: [] }));
  await assert.rejects(verify(), /JSON-LD/iu);
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { blocks: originalBlocks.filter((block) => block["@type"] !== "FAQPage") }));
  await assert.rejects(verify(), /JSON-LD/iu);
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { blocks: [{ ...originalBlocks[0], url: `${FIXTURE_ORIGIN}/doi-cong-dong/khac/` }, ...originalBlocks.slice(1)] }));
  await assert.rejects(verify(), /JSON-LD/iu);
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", { blocks: [{ ...originalBlocks[0], author: { "@type": "Person", name: "" } }, ...originalBlocks.slice(1)] }));
  await assert.rejects(verify(), /JSON-LD/iu);
  await reset();

  // aggregateRating ở bất kỳ cấp nào.
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi", {
    blocks: [{ ...originalBlocks[0], isPartOf: { "@type": "VideoGame", aggregateRating: { ratingValue: 5 } } }, ...originalBlocks.slice(1)],
  }));
  await assert.rejects(verify(), /aggregateRating/u);
  await reset();

  // Thiếu mount/entry hoặc nạp app.js.
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi").replace('data-team-id="doi-05"', 'data-team-id="khac"'));
  await assert.rejects(verify(), /mount|entry/iu);
  await writeFile(pagePath(vi.id, "vi"), teamPageHtml(vi, "vi").replace("</body>", '<script type="module" src="/js/app.js"></script></body>'));
  await assert.rejects(verify(), /app\.js|entry/iu);
  await reset();

  // Sitemap có URL bản gương (zh) của đội vi.
  await writeSitemap([vi, zh], {
    routes: communityTeamSitemapRoutes([
      { path: canonicalTeamPath(vi), lastmod: vi.approvedAt },
      { path: `/zh/doi-cong-dong/${vi.id}/`, lastmod: vi.approvedAt },
      { path: canonicalTeamPath(zh), lastmod: zh.approvedAt },
    ]),
  });
  await assert.rejects(verify(), /sitemap/iu);
  await reset();

  // Danh sách thiếu link tới một đội.
  await writeFile(listingPath("vi"), listingHtml([vi], "vi", false));
  await assert.rejects(verify(), /does not link/iu);
  await reset();

  // id sai định dạng trong tên thư mục không phải trang đội hợp lệ → allowlist.
  await mkdir(join(distDir, "doi-cong-dong", "BAD_ID"), { recursive: true });
  await writeFile(join(distDir, "doi-cong-dong", "BAD_ID", "index.html"), "<!doctype html>\n");
  await assert.rejects(verify(), /allowlist mismatch.*doi-cong-dong\/BAD_ID\/index\.html/su);
  await rm(join(distDir, "doi-cong-dong", "BAD_ID"), { recursive: true });
  await verify();
});

test("V3: ngưỡng 10 id duy nhất quyết định danh sách noindex hay index + canonical + hreflang + sitemap", async (t) => {
  const { verify, writeAll, listingPath, writeSitemap } = await communityTeamsFixture(t);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });
  await verify();

  // 10 đội mà danh sách còn noindex.
  await writeFile(listingPath("vi"), listingHtml(COMMUNITY_TEAMS, "vi", false));
  await assert.rejects(verify(), /noindex|canonical/iu);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });

  // Danh sách index nhưng thiếu canonical / thiếu hreflang.
  await writeFile(listingPath("zh"), listingHtml(COMMUNITY_TEAMS, "zh", true).replace(/<link rel="canonical"[^>]*>/u, ""));
  await assert.rejects(verify(), /canonical/iu);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });
  await writeFile(listingPath("vi"), listingHtml(COMMUNITY_TEAMS, "vi", true).replace(/<link rel="alternate" hreflang="x-default"[^>]*>/u, ""));
  await assert.rejects(verify(), /hreflang/iu);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });

  // Danh sách thiếu link tới một đội.
  await writeFile(listingPath("zh"), listingHtml(COMMUNITY_TEAMS.slice(1), "zh", true));
  await assert.rejects(verify(), /does not link/iu);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });

  // Sitemap thiếu cặp danh sách.
  await writeSitemap(COMMUNITY_TEAMS, { routes: COMMUNITY_TEAMS.map((team) => ({ path: canonicalTeamPath(team), lastmod: team.approvedAt })) });
  await assert.rejects(verify(), /sitemap/iu);
  await writeAll(COMMUNITY_TEAMS, { indexable: true });
  await verify();

  // 9 đội mà danh sách index → từ chối; danh sách noindex → qua.
  const nine = COMMUNITY_TEAMS.slice(0, 9);
  await writeAll(nine, { indexable: true });
  await assert.rejects(verify(), /noindex|canonical/iu);
  await writeAll(nine, { indexable: false });
  await verify();
});
