import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import astroConfig from "../astro.config.mjs";
import { PUBLIC_ARTIFACTS, validatePublicArtifactManifest } from "../src/lib/public-artifact-manifest.mjs";
import { llmsDocuments } from "../src/lib/llms-documents.ts";
import { websiteDisplayPublicationSnapshot } from "../src/lib/root-static-artifacts.ts";
import { recommendedPublicationSnapshot } from "../src/lib/recommended-reference-artifacts.ts";
import { teamDetailCatalog } from "../src/lib/team-detail-routes.ts";
import { LEGACY_VARIANT_GUARD_SCRIPT } from "../src/lib/legacy-variant-guard.ts";
import { seasonPageCatalog, seasonRedirectRules } from "../src/lib/season-pages.ts";
import { lookupDetailRoutes } from "../src/lib/lookup-detail-routes.ts";
import { lookupBuildCorpus } from "../src/lib/lookup-pages.ts";
import {
  LOOKUP_GROUP_PATHS,
  SECTION_PATHS,
  STATIC_PAGE_PATHS,
  blogSitemapRoutes,
  communityTeamSitemapRoutes,
  mirroredSitemapPaths,
  mirroredSitemapRoutes,
  sitemapDocument,
} from "../src/pages/sitemap.xml.ts";
import { communityTeamPath, communityTeamsIndexable } from "../src/lib/community-teams.ts";
import { HREFLANG, SITE_LOCALES, localizedHtmlPath, mirroredAlternates, switchTargets } from "../src/lib/locale-routes.ts";
import { PRERENDERED_TEAM_SECTIONS as TEAM_SSR_SECTIONS } from "../src/lib/team-ssr.ts";
import { validateLookupBundle } from "../js/lookup-data.js";
import { sourceKeyPart, variantKey } from "../js/my-teams-sources.js";
import { mySourceIndex, mySourceIndexJson } from "../src/lib/my-teams-source-index.ts";
import { LOOKUP_GROUP_SLUGS, lookupGroupPath } from "../js/lookup-ids.js";
import { DEFAULT_LOCALE, LOCALE_PREFIX, localePath, stripLocale } from "../js/i18n.js";
import { LEGACY_HOSTS } from "../src/lib/host-bridge.ts";
import { ANALYTICS_CONFIG } from "../js/config.js";
import { EMAIL_ADDRESS_PATTERN } from "../src/lib/cloudflare-safe-email.ts";

/** Mục lục Tra cứu: trang tĩnh, không nạp app; các trang có app là 7 trang mục khác cộng 7 trang nhóm Tra cứu. */
const LOOKUP_HUB_PATH = "/tra-cuu/";
const APP_PAGE_PATHS = [...SECTION_PATHS.filter((path) => path !== LOOKUP_HUB_PATH), ...LOOKUP_GROUP_PATHS];

export const DEPLOYMENT_CONTROL_ARTIFACTS = Object.freeze([
  Object.freeze({ sourcePath: "public/_headers", outputPath: "_headers" }),
  // Redirect 301 của mã chiến pháp đã gộp; sinh bởi pipeline/lookup_route_handles.py.
  Object.freeze({ sourcePath: "public/_redirects", outputPath: "_redirects" }),
]);

export const STATIC_PUBLIC_ARTIFACTS = Object.freeze([
  Object.freeze({ sourcePath: "public/favicon.png", outputPath: "favicon.png" }),
  Object.freeze({ sourcePath: "public/og-image.png", outputPath: "og-image.png" }),
  // Logo sách mở (header, menu, footer, hình mờ hero) — components/SealMark.astro.
  Object.freeze({ sourcePath: "public/logo.png", outputPath: "logo.png" }),
  // Mark chữ "Cẩm Nang" của logo (header, menu, footer bản vi) — components/BrandName.astro.
  Object.freeze({ sourcePath: "public/logo-cam-nang.svg", outputPath: "logo-cam-nang.svg" }),
  // Ảnh QR ủng hộ tác giả (hộp thoại footer); file do chủ site cung cấp.
  Object.freeze({ sourcePath: "public/donate-qr.png", outputPath: "donate-qr.png" }),
  Object.freeze({ sourcePath: "public/robots.txt", outputPath: "robots.txt" }),
]);

/** Thư mục public tĩnh phải được copy nguyên trạng vào dist: danh sách file khớp và từng byte khớp. */
export const STATIC_PUBLIC_DIRECTORIES = Object.freeze([
  Object.freeze({ sourcePath: "public/fonts", outputPath: "fonts" }),
  // Chân dung tướng tự lưu (client Global, không có URL từ xa): `/heroes/<slug>.webp` — xem docs/unified-lookup.md.
  Object.freeze({ sourcePath: "public/heroes", outputPath: "heroes" }),
  // Ảnh báo cáo trận của nhật ký thực chiến Khai hoang (`fieldLog.phases[].battles[].images[].url`).
  Object.freeze({ sourcePath: "public/khai-hoang-log", outputPath: "khai-hoang-log" }),
]);


/** Chữ chờ/đòi JavaScript mà trang đội dựng sẵn không được còn mang (HTML tĩnh phải tự đủ nội dung). */
export const WAITING_OR_JS_REQUIRED = /Đang tải chi tiết|正在加载详情|cần JavaScript|需要 JavaScript/u;

/**
 * Dấu vết Google Analytics mà khu quản trị (`/quan-tri/` ở mọi locale) không được mang: script gtag, thanh đồng ý, nút
 * "Cài đặt cookie" hay id đo. SiteLayout `analytics={false}` giữ chúng ngoài HTML; chốt lại ở đây vì deploy chỉ chạy `verify`.
 */
export const ADMIN_ANALYTICS_MARKER = /gtag|googletagmanager|dataLayer|analytics-loader|analyticsConsent|consent-banner|data-consent/u;

/**
 * Bốn trang danh sách đội dựng sẵn đội mặc định lúc build: mỗi mục phải mang dấu hiệu nội dung của nó
 * (danh sách có dấu `data-ssr-signature` + link chi tiết; Cùng Tồn có nhóm + thẻ đội; Khai hoang có lưới thẻ + link).
 * Đội chuẩn / Đội khác còn phải mang khung lọc dựng sẵn quanh danh sách (thanh công cụ và sidebar lọc): thiếu khung là bố cục nhảy
 * khi js/app.js boot.
 */
const SECTION_MARKERS = Object.freeze({
  "team-chuan": ['class="reference-toolbar"', 'class="reference-filters', 'class="reference-view" data-ssr-signature=', "reference-team-card", "data-team-detail-link"],
  "team-khac": ['class="reference-toolbar"', 'class="reference-filters', 'class="reference-view" data-ssr-signature=', "reference-team-card", "data-team-detail-link"],
  coexist: ['class="coexist-group-view" data-ssr-signature=', "coexist-team-card"],
  khaihoang: ['class="khaihoang"', "kh-card", "kh-title-link"],
});
// Danh sách mục dựng sẵn chỉ định nghĩa ở `team-ssr.ts` (layout dùng cùng mảng); verifier chỉ giữ dấu hiệu nội dung của từng mục.
const PRERENDERED_TEAM_MARKERS = Object.freeze(Object.fromEntries(TEAM_SSR_SECTIONS.map((key) => {
  if (!SECTION_MARKERS[key]) throw new Error(`Verifier has no prerendered content markers for team section: ${key}`);
  return [key, SECTION_MARKERS[key]];
})));
for (const key of Object.keys(SECTION_MARKERS)) {
  if (!TEAM_SSR_SECTIONS.includes(key)) throw new Error(`Verifier carries markers for a section team-ssr does not prerender: ${key}`);
}

/**
 * Trang cộng đồng tĩnh ở mọi ngôn ngữ: mount và entry JS riêng, nội dung dựng lúc chạy. Mặc định noindex, ngoài sitemap;
 * riêng danh sách đội (`listing`) noindex hay index tuỳ số đội trong dist nên do `verifyCommunityTeamOutputs` kiểm.
 */
export const COMMUNITY_PAGES = Object.freeze(SITE_LOCALES.flatMap((locale) => [
  Object.freeze({ htmlPath: localizedHtmlPath("chien-bao/index.html", locale), mount: 'id="community-hub"', entry: "/js/community-hub.js" }),
  Object.freeze({ htmlPath: localizedHtmlPath("doi-cong-dong/index.html", locale), mount: 'id="community-teams"', entry: "/js/community-teams.js", listing: true }),
  Object.freeze({ htmlPath: localizedHtmlPath("doi-cua-toi/index.html", locale), mount: 'id="my-teams"', entry: "/js/my-teams.js" }),
  Object.freeze({ htmlPath: localizedHtmlPath("quan-tri/index.html", locale), mount: 'id="community-admin"', entry: "/js/community-admin.js", admin: true }),
]));

const LANG_SWITCHER = /<nav\b[^>]*\bdata-lang-switcher\b[^>]*>([\s\S]*?)<\/nav>/gu;
// `<a …>`: dấu `>` trong giá trị có nháy không đóng thẻ sớm; group 1 là chuỗi thuộc tính.
const ANCHOR = /<a(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>/giu;

/**
 * Nhóm chuyển ngôn ngữ (header + chân menu mobile): mỗi nhóm có đúng một link cho mỗi locale theo thứ tự `SITE_LOCALES`;
 * link bản đang xem mang `aria-current="page"` (không có `data-lang-switch`), link sang bản khác mang `data-lang-switch`.
 */
export function verifyLanguageSwitcher(html, htmlPath, locale) {
  const groups = [...html.matchAll(LANG_SWITCHER)];
  if (groups.length < 2) throw new Error(`Page lacks its language switcher groups (header + mobile menu): ${htmlPath}`);
  for (const [, inner] of groups) {
    const links = [...inner.matchAll(ANCHOR)].map(([, attributes]) => ({
      hreflang: attributes.match(/\bhreflang="([^"]+)"/u)?.[1],
      current: /\baria-current="page"/u.test(attributes),
      switches: /\bdata-lang-switch\b/u.test(attributes),
    }));
    const expected = SITE_LOCALES.map((code) => HREFLANG[code]);
    if (JSON.stringify(links.map((link) => link.hreflang)) !== JSON.stringify(expected)) {
      throw new Error(`Language switcher must list ${expected.join(", ")} in order: ${htmlPath}`);
    }
    for (const link of links) {
      const own = link.hreflang === HREFLANG[locale];
      if (link.current !== own || link.switches === own) {
        throw new Error(`Language switcher marks the wrong current language (${link.hreflang}): ${htmlPath}`);
      }
    }
  }
}

/**
 * Tên thẻ HTML thành lớp `[sS]…`. Trình duyệt không phân biệt hoa thường tên thẻ: `<SCRIPT>` là cùng phần tử `<script>`.
 * Chỉ tên thẻ đổi; giá trị thuộc tính (id, href, type) giữ nguyên độ phân biệt hoa thường.
 */
export const htmlTag = (name) => name.replace(/[A-Za-z]/gu, (letter) => `[${letter.toLowerCase()}${letter.toUpperCase()}]`);
const SCRIPT_TAG = htmlTag("script");

/**
 * Mọi phần tử có thẻ đóng. Nhóm 1 là chuỗi thuộc tính, nhóm 2 là thân. Tên thẻ không phân biệt hoa thường,
 * kể cả thẻ đóng khác hoa thường với thẻ mở (`<script>…</SCRIPT>`).
 */
export function htmlElements(html, tagName) {
  const tag = htmlTag(tagName);
  return [...html.matchAll(new RegExp(`<${tag}\\b((?:"[^"]*"|'[^']*'|[^'">])*)>([^]*?)<\\/${tag}>`, "gu"))];
}

/** Bỏ thân `<script>` (mọi kiểu viết hoa) trước khi xét chữ người đọc thấy. */
const stripScripts = (html) => html.replace(new RegExp(`<${SCRIPT_TAG}\\b[^]*?<\\/${SCRIPT_TAG}>`, "gu"), "");

// Phần HTML không có link người đọc bấm được: chú thích, thân `<script>` (gồm JSON-LD), `<style>` và chữ thuần của
// `<textarea>`/`<title>` (RCDATA: chữ `<a …>` trong đó không phải thẻ). Cờ `i` vì tên thẻ không phân biệt hoa thường.
const NON_LINK_CONTENT = /<!--[^]*?-->|<(script|style|textarea|title)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*>[^]*?<\/\1\s*>/giu;
// Một thuộc tính `tên[=giá trị]` của thẻ; giá trị có nháy kép, nháy đơn hoặc không nháy (giá trị không nháy được chứa `=`,
// như `href=/x/?v=1&from=x`: trình duyệt chỉ cắt ở khoảng trắng hoặc `>`).
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/gu;
// Tham chiếu ký tự trong giá trị thuộc tính: thập phân, thập lục phân (dấu `;` cuối có thể vắng như trình duyệt chấp nhận)
// và tên có `;`. Giải mã một lượt: `&amp;#102;` là chữ `&#102;`, không phải `f`.
const CHARACTER_REFERENCE = /&(?:#[xX]([0-9a-fA-F]+);?|#([0-9]+);?|([a-zA-Z][a-zA-Z0-9]*);)/gu;
// Tên phân biệt hoa thường như HTML; bản viết hoa `AMP`/`LT`/`GT`/`QUOT` là tên hợp lệ có sẵn từ HTML cũ.
const NAMED_REFERENCES = Object.freeze({
  amp: "&", AMP: "&", lt: "<", LT: "<", gt: ">", GT: ">", quot: '"', QUOT: '"', apos: "'", nbsp: "\u00a0", num: "#", quest: "?",
  equals: "=", sol: "/", colon: ":", period: ".",
});

function decodeCharacterReferences(value) {
  return value.replace(CHARACTER_REFERENCE, (match, hex, decimal, name) => {
    if (name !== undefined) return Object.hasOwn(NAMED_REFERENCES, name) ? NAMED_REFERENCES[name] : match;
    const code = Number.parseInt(hex ?? decimal, hex === undefined ? 10 : 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\ufffd";
  });
}

/** Chú thích HTML (trình duyệt không dựng gì bên trong). */
const HTML_COMMENT = /<!--[^]*?-->/gu;

/** Thuộc tính của một thẻ mở (`<tên …>`), tên viết thường, giá trị đã giải mã entity; thuộc tính lặp lại thì cái đầu thắng như trình duyệt. */
function tagAttributes(tag) {
  const values = new Map();
  for (const [, name, quoted, single, bare] of tag.replace(/^<[^\s/>]+/u, "").replace(/\/?>$/u, "").matchAll(ATTRIBUTE)) {
    if (!values.has(name.toLowerCase())) values.set(name.toLowerCase(), decodeCharacterReferences(quoted ?? single ?? bare ?? ""));
  }
  return values;
}

/** Origin của link nội bộ: host của `site` và các host cũ chuyển hẳn về nó (cùng bản build), http hoặc https, cổng mặc định. */
const INTERNAL_ORIGINS = new Set([new URL(astroConfig.site).hostname, ...LEGACY_HOSTS].flatMap((host) => [`https://${host}`, `http://${host}`]));
const REL_NOREFERRER = /(?:^|\s)noreferrer(?:\s|$)/iu;
/** Trang chi tiết đội (cùng hình dạng với trang mùa Đội chuẩn): `/<họ>/<segment>/` sau khi bỏ tiền tố locale. */
const TEAM_DETAIL_PATH = /^\/(?:doi-chuan|doi-khac|khai-hoang)\/[^/]+\/$/u;
/** Trang chi tiết không có biến thể theo URL: Đội chuẩn (một cấu hình một trang) và Đội khác (một đội gốc một phương án). */
const SINGLE_VARIANT_DETAIL_PATH = /^\/(?:doi-chuan|doi-khac)\/[^/]+\/$/u;

/**
 * Link nội bộ vi phạm hợp đồng URL sạch của trang HTML ở `pageUrl`, mỗi vi phạm một mục `{href, reason}` (`href` đã giải mã
 * entity, đúng thứ trình duyệt mở): `from` — query `from` (trạng thái điều hướng không được nằm trong link nội bộ: mỗi giá trị
 * là một URL không canonical); `variant` — query `variant` trên link tới trang chi tiết Đội chuẩn/Đội khác (trang đó chỉ có
 * một nội dung, nên `variant` chỉ tạo URL trùng; Khai hoang vẫn được mang `variant` của cấu hình không mặc định);
 * `noreferrer` — link tới trang chi tiết có `rel` chứa `noreferrer` (trang chi tiết đọc referrer
 * để dựng nút Quay lại). Phân tích bằng URL thay vì regex trên cả HTML: bỏ chú thích, thân `<script>`/`<style>`, lấy `href`
 * của từng `<a>`, giải mã entity (tên, thập phân, thập lục phân), `new URL(href, pageUrl)`. Nội bộ là origin của `site` và các
 * host cũ của cầu chuyển domain; link ngoài, hash, `from=` nằm trong giá trị khác, JSON-LD hay `data-href` không bị tính.
 * @param {string} html
 * @param {string | URL} pageUrl URL tuyệt đối của trang chứa HTML (để ghép link tương đối)
 * @returns {{href: string, reason: "from" | "variant" | "noreferrer"}[]}
 */
export function internalLinksWithReturnQuery(html, pageUrl) {
  const violations = [];
  for (const [, attributes] of html.replace(NON_LINK_CONTENT, "").matchAll(ANCHOR)) {
    // Trình duyệt dùng thuộc tính đầu tiên khi một thuộc tính lặp lại.
    const values = new Map();
    for (const [, name, quoted, single, bare] of attributes.matchAll(ATTRIBUTE)) {
      if (!values.has(name.toLowerCase())) values.set(name.toLowerCase(), decodeCharacterReferences(quoted ?? single ?? bare ?? ""));
    }
    const href = values.get("href");
    if (href === undefined) continue;
    let url;
    try {
      url = new URL(href, pageUrl);
    } catch {
      continue;
    }
    if (!INTERNAL_ORIGINS.has(url.origin)) continue;
    if (url.searchParams.has("from")) violations.push({ href, reason: "from" });
    // `/doi-khac/<handle>` thiếu `/` cuối vẫn tới cùng trang (máy chủ chuyển hướng), nên xét như có `/`.
    const detailPath = stripLocale(url.pathname).replace(/([^/])$/u, "$1/");
    if (SINGLE_VARIANT_DETAIL_PATH.test(detailPath) && url.searchParams.has("variant")) violations.push({ href, reason: "variant" });
    if (TEAM_DETAIL_PATH.test(detailPath) && REL_NOREFERRER.test(values.get("rel") ?? "")) violations.push({ href, reason: "noreferrer" });
  }
  return violations;
}

/** URL của một file HTML trong dist (`a/index.html` → `/a/`) để ghép link tương đối của nó. */
const htmlPageUrl = (file, site) => new URL(`/${file.replace(/(^|\/)index\.html$/u, "$1")}`, site);

/**
 * Mọi trang HTML đã build (kể cả bài blog và bản `/zh/`, `/ja/`) không có link nội bộ vi phạm `internalLinksWithReturnQuery`.
 * HTML tĩnh chỉ là một nửa: link dựng sau hydrate được khóa bằng test của builder và E2E.
 */
async function verifyCleanInternalLinks(distPath, htmlFiles, site) {
  const problems = [];
  for (let start = 0; start < htmlFiles.length; start += 64) {
    await Promise.all(htmlFiles.slice(start, start + 64).map(async (file) => {
      const html = await readFile(resolve(distPath, file), "utf8");
      for (const { href, reason } of internalLinksWithReturnQuery(html, htmlPageUrl(file, site))) problems.push(`${file}: ${reason} ${href}`);
    }));
  }
  if (problems.length) {
    throw new Error(
      `dist carries ${problems.length} internal link(s) that break the clean-URL contract (no \`from\` query, no \`variant\` toward a Đội chuẩn/Đội khác detail page, no rel=noreferrer toward a detail page); first: ${problems.sort().slice(0, 5).join("; ")}`,
    );
  }
}

/**
 * Chỗ trong HTML mà Cloudflare Email Address Obfuscation sẽ viết lại thành `/cdn-cgi/l/email-protection#…`
 * (link 404, #192): mọi `mailto:`, mọi địa chỉ email, và link `/cdn-cgi/l/email-protection` đã lỡ nằm sẵn trong nguồn.
 */
export function cloudflareEmailObfuscationTargets(html) {
  return [
    ...[...html.matchAll(/mailto:[^"'<>\s]*/giu)].map(([match]) => match),
    ...[...html.matchAll(EMAIL_ADDRESS_PATTERN)].map(([match]) => match),
    ...[...html.matchAll(/\/cdn-cgi\/l\/email-protection[^"'<>\s]*/giu)].map(([match]) => match),
  ];
}

/** Mọi trang HTML đã build không được để Cloudflare có gì để che email (src/lib/cloudflare-safe-email.ts). */
async function verifyNoCloudflareEmailObfuscation(distPath, htmlFiles) {
  const problems = [];
  for (let start = 0; start < htmlFiles.length; start += 64) {
    await Promise.all(htmlFiles.slice(start, start + 64).map(async (file) => {
      const html = await readFile(resolve(distPath, file), "utf8");
      for (const target of cloudflareEmailObfuscationTargets(html)) problems.push(`${file}: ${target}`);
    }));
  }
  if (problems.length) {
    throw new Error(
      `dist carries ${problems.length} email/mailto value(s) that Cloudflare rewrites to /cdn-cgi/l/email-protection (404); link to /lien-he/ or mask with maskEmailAddresses instead; first: ${problems.sort().slice(0, 5).join("; ")}`,
    );
  }
}

/**
 * Trang có bản gương ở mọi locale phải khai đúng `<html lang>` của ngôn ngữ mình, đủ bộ hreflang
 * (mọi locale + x-default = bản Việt) trỏ URL tuyệt đối của nhóm trang và nhóm chuyển ngôn ngữ đủ mọi bản.
 */
function verifyLocalePair(html, htmlPath, locale, routePath, site) {
  if (!html.includes(`<html lang="${HREFLANG[locale]}"`)) {
    throw new Error(`Page does not declare its language (${HREFLANG[locale]}): ${htmlPath}`);
  }
  for (const alternate of mirroredAlternates(routePath)) {
    const link = `<link rel="alternate" hreflang="${alternate.hreflang}" href="${new URL(alternate.path, site).href}">`;
    if (!html.includes(link)) throw new Error(`Page lacks its hreflang alternate ${alternate.hreflang}: ${htmlPath}`);
  }
  verifyLanguageSwitcher(html, htmlPath, locale);
}

/** Output cố định của blog: có kể cả khi API chưa có bài (trang danh sách rỗng, feed rỗng). */
export const BLOG_FIXED_OUTPUTS = Object.freeze([
  ...SITE_LOCALES.map((locale) => localizedHtmlPath("bai-viet/index.html", locale)),
  ...SITE_LOCALES.map((locale) => localizedHtmlPath("rss.xml", locale)),
  "llms.txt",
]);

/** Đoạn regex khớp thư mục tiền tố locale (`zh|…`, không gồm bản mặc định không có tiền tố). */
const LOCALE_DIR_PATTERN = SITE_LOCALES.filter((locale) => LOCALE_PREFIX[locale]).map((locale) => LOCALE_PREFIX[locale].slice(1)).join("|");
/** Locale của thư mục tiền tố bắt được (`zh` → `zh`); vắng tiền tố → bản mặc định. */
const localeOfDir = (dir) => (dir ? SITE_LOCALES.find((locale) => LOCALE_PREFIX[locale] === `/${dir}`) : DEFAULT_LOCALE);
/** Trang bài viết: tập bài do community API quyết định lúc build nên verifier đọc lại từ chính dist. */
const BLOG_POST_FILE = new RegExp(`^(?:(${LOCALE_DIR_PATTERN})\\/)?bai-viet\\/([a-z0-9][a-z0-9-]{0,100})\\/index\\.html$`, "u");

/** Mọi khối JSON-LD của trang; khối không parse được là lỗi build. */
function jsonLdBlocks(html, path) {
  return [...html.matchAll(new RegExp(`<${SCRIPT_TAG} type="application\\/ld\\+json">([^<]*)<\\/${SCRIPT_TAG}>`, "gu"))].map(([, body]) => {
    try {
      return JSON.parse(body);
    } catch {
      throw new Error(`Page carries invalid JSON-LD: ${path}`);
    }
  });
}

/**
 * Blog tự nhất quán: mỗi bài có BlogPosting đúng URL/ngôn ngữ/ngày, trang danh sách liệt kê đúng tập bài
 * cùng ngôn ngữ, RSS và llms.txt nhắc đủ URL. Trả về danh sách bài cho sitemap.
 */
async function verifyBlogOutputs(distPath, postFiles, site) {
  const origin = new URL(site).origin;
  const posts = [];
  for (const file of postFiles) {
    const [, localeDir, slug] = file.match(BLOG_POST_FILE);
    const lang = localeOfDir(localeDir);
    const path = localePath(`/bai-viet/${slug}/`, lang);
    const url = new URL(path, origin).href;
    const html = await readFile(resolve(distPath, file), "utf8");
    const article = jsonLdBlocks(html, file).find((block) => block?.["@type"] === "BlogPosting");
    if (
      !article
      || article.url !== url
      || article.mainEntityOfPage?.["@id"] !== url
      || article.inLanguage !== HREFLANG[lang]
      || !article.headline
      || !article.author?.name
      || !Number.isFinite(Date.parse(article.datePublished))
      || !Number.isFinite(Date.parse(article.dateModified))
    ) throw new Error(`Blog post lacks valid BlogPosting JSON-LD: ${file}`);
    if (!html.includes(`<link rel="canonical" href="${url}">`)) throw new Error(`Blog post canonical differs from its URL: ${file}`);
    // Bản dịch (nếu có) đọc từ hreflang của chính trang để sitemap tái tạo đúng bộ `xhtml:link`.
    const translationPaths = { [lang]: path };
    for (const other of switchTargets(lang)) {
      const translationHref = html.match(new RegExp(`<link rel="alternate" hreflang="${HREFLANG[other]}" href="([^"]+)">`, "u"))?.[1];
      if (!translationHref) continue;
      const translationPath = new URL(translationHref).pathname;
      const match = `${translationPath.slice(1)}index.html`.match(BLOG_POST_FILE);
      if (!match || localeOfDir(match[1]) !== other) throw new Error(`Blog post hreflang points outside the blog: ${file}`);
      translationPaths[other] = translationPath;
    }
    posts.push({ path, lang, updatedAt: article.dateModified, url, translationPaths });
  }
  for (const lang of SITE_LOCALES) {
    const indexFile = localizedHtmlPath("bai-viet/index.html", lang);
    const html = await readFile(resolve(distPath, indexFile), "utf8");
    const collection = jsonLdBlocks(html, indexFile).find((block) => block?.["@type"] === "CollectionPage");
    const listed = (collection?.mainEntity?.blogPost ?? []).map((entry) => entry.url).sort();
    const expected = posts.filter((post) => post.lang === lang).map((post) => post.url).sort();
    if (!collection || JSON.stringify(listed) !== JSON.stringify(expected)) {
      throw new Error(`Blog index does not list exactly the emitted ${lang} posts: ${indexFile}`);
    }
    const feed = await readFile(resolve(distPath, localizedHtmlPath("rss.xml", lang)), "utf8");
    if (!feed.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"')) throw new Error(`Blog RSS is not an RSS 2.0 document (${lang})`);
    const feedLinks = [...feed.matchAll(/<link>([^<]*)<\/link>/gu)].map(([, link]) => link).slice(1).sort();
    if (JSON.stringify(feedLinks) !== JSON.stringify(expected)) throw new Error(`Blog RSS does not list exactly the emitted ${lang} posts`);
  }
  const llms = await readFile(resolve(distPath, "llms.txt"), "utf8");
  for (const post of posts) {
    if (!llms.includes(`](${post.url})`)) throw new Error(`llms.txt does not list blog post: ${post.url}`);
  }
  return posts;
}

/** Trang đội cộng đồng: tập đội do community API quyết định lúc build nên verifier đọc lại từ chính dist. */
const COMMUNITY_TEAM_FILE = new RegExp(`^(?:(${LOCALE_DIR_PATTERN})\\/)?doi-cong-dong\\/([a-z0-9][a-z0-9-]{0,63})\\/index\\.html$`, "u");
const COMMUNITY_LISTING_PATH = "/doi-cong-dong/";
const NOINDEX_META = /<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["']noindex["'])[^>]*>/iu;
const CANONICAL_LINK = /<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/iu;
const HREFLANG_LINK = /<link\b(?=[^>]*\brel=["']alternate["'])(?=[^>]*\bhreflang=)[^>]*>/iu;

const hasKey = (value, key) => Array.isArray(value)
  ? value.some((item) => hasKey(item, key))
  : value !== null && typeof value === "object" && (key in value || Object.values(value).some((item) => hasKey(item, key)));

const canonicalHref = (html) => CANONICAL_LINK.exec(html)?.[0].match(/\bhref=["']([^"']*)["']/u)?.[1] ?? null;

/**
 * Trang đội tự nhất quán: mỗi id đủ bản ở mọi locale, đúng MỘT bản self-canonical (bản `text_lang`, mang JSON-LD) và các bản kia
 * canonical về nó, không hreflang, không noindex, không aggregateRating; danh sách index/noindex theo số id duy nhất và link tới mọi đội.
 * Trả về `{path, lastmod}` của bản gốc từng đội cho sitemap.
 */
async function verifyCommunityTeamOutputs(distPath, teamFiles, site) {
  const origin = new URL(site).origin;
  const byId = new Map();
  for (const file of teamFiles) {
    const [, localeDir, id] = file.match(COMMUNITY_TEAM_FILE);
    byId.set(id, { ...byId.get(id), [localeOfDir(localeDir)]: file });
  }
  const routes = [];
  for (const [id, pair] of byId) {
    if (SITE_LOCALES.some((locale) => !pair[locale])) throw new Error(`Community team page lacks its locale pair: ${id}`);
    const pages = [];
    for (const locale of SITE_LOCALES) {
      const file = pair[locale];
      const html = await readFile(resolve(distPath, file), "utf8");
      const url = new URL(communityTeamPath(id, locale), origin).href;
      if (!html.includes(`<html lang="${HREFLANG[locale]}"`)) throw new Error(`Page does not declare its language (${HREFLANG[locale]}): ${file}`);
      if (HREFLANG_LINK.test(html)) throw new Error(`Community team page must not declare hreflang alternates: ${file}`);
      if (NOINDEX_META.test(html)) throw new Error(`Community team page must not declare robots=noindex: ${file}`);
      if (!html.includes('id="community-teams"') || !html.includes(`data-team-id="${id}"`) || !html.includes('src="/js/community-teams.js"')) {
        throw new Error(`Community team page lacks its mount or entry: ${file}`);
      }
      if (html.includes('src="/js/app.js"')) throw new Error(`Community team page must not boot app.js: ${file}`);
      const blocks = jsonLdBlocks(html, file);
      if (hasKey(blocks, "aggregateRating")) throw new Error(`Community team page must not carry aggregateRating: ${file}`);
      pages.push({ locale, file, html, url, canonical: canonicalHref(html), blocks });
    }
    const selfCanonical = pages.filter((page) => page.canonical === page.url);
    const original = selfCanonical[0];
    if (selfCanonical.length !== 1 || pages.some((page) => page !== original && page.canonical !== original.url)) {
      throw new Error(`Community team canonical pair is inconsistent (exactly one self-canonical page, the other pointing at it): ${id}`);
    }
    for (const page of pages) {
      if (page === original) continue;
      if (page.blocks.length) throw new Error(`Community team mirror page must not carry JSON-LD: ${page.file}`);
    }
    const webPage = original.blocks.find((block) => block?.["@type"] === "WebPage");
    if (
      !webPage
      || webPage.url !== original.url
      || webPage.inLanguage !== HREFLANG[original.locale]
      || !webPage.name
      || !webPage.author?.name
      || !Number.isFinite(Date.parse(webPage.datePublished))
      || !original.blocks.some((block) => block?.["@type"] === "FAQPage")
    ) throw new Error(`Community team page lacks valid WebPage and FAQPage JSON-LD: ${original.file}`);
    routes.push({ path: new URL(original.url).pathname, lastmod: webPage.datePublished });
  }
  const indexable = communityTeamsIndexable(byId.size);
  for (const locale of SITE_LOCALES) {
    const file = localizedHtmlPath("doi-cong-dong/index.html", locale);
    const html = await readFile(resolve(distPath, file), "utf8");
    if (indexable) {
      if (NOINDEX_META.test(html)) throw new Error(`Community teams listing must be indexable with ${byId.size} teams (found robots=noindex): ${file}`);
      const expected = new URL(localePath(COMMUNITY_LISTING_PATH, locale), origin).href;
      if (canonicalHref(html) !== expected) throw new Error(`Community teams listing canonical must be ${expected}: ${file}`);
      verifyLocalePair(html, file, locale, COMMUNITY_LISTING_PATH, site);
    } else {
      if (!NOINDEX_META.test(html)) throw new Error(`Community teams listing must declare robots=noindex below the index threshold: ${file}`);
      if (CANONICAL_LINK.test(html)) throw new Error(`Community teams listing must not declare a canonical URL below the index threshold: ${file}`);
    }
    for (const id of byId.keys()) {
      if (!html.includes(`href="${communityTeamPath(id, locale)}"`)) throw new Error(`Community teams listing does not link team ${id}: ${file}`);
    }
  }
  return routes;
}

/**
 * llms: mỗi file con đúng byte của hàm sinh, `/llms-full.txt` đúng bằng các file con nối theo thứ tự, `llms.txt` link tới mọi
 * file con và `llms-full.txt`, và mọi link của `llms.txt` về chính site trỏ tới file có thật trong dist.
 */
async function verifyLlmsOutputs(distPath, llms) {
  const parts = [];
  for (const file of llms.files) {
    const emitted = await readFile(resolve(distPath, file.path.slice(1)), "utf8");
    if (emitted !== file.text) throw new Error(`llms file differs from the generator: ${file.path}`);
    parts.push(emitted);
  }
  if (await readFile(resolve(distPath, llms.fullPath.slice(1)), "utf8") !== parts.join("")) {
    throw new Error("llms-full.txt is not the concatenation of the llms files in order");
  }
  const index = await readFile(resolve(distPath, "llms.txt"), "utf8");
  const origin = new URL(astroConfig.site).origin;
  for (const path of [...llms.files.map((file) => file.path), llms.fullPath]) {
    if (!index.includes(`](${origin}${path})`)) throw new Error(`llms.txt does not link ${path}`);
  }
  for (const [, href] of index.matchAll(/\]\((https?:[^)\s]+)\)/gu)) {
    const url = new URL(href);
    if (url.origin !== origin) continue;
    const file = url.pathname.endsWith("/") ? `${url.pathname.slice(1)}index.html` : url.pathname.slice(1);
    if (!(await readFile(resolve(distPath, decodeURIComponent(file))).then(() => true, () => false))) {
      throw new Error(`llms.txt links to a file that is not in dist: ${href}`);
    }
  }
}

/** Chỉ mục hash nguồn của "Đội của tôi" (`kind:key` → 16 hex): đúng bộ khóa của catalog, khóa đã sắp, và (dist thật) đúng từng byte so với bộ sinh. */
const MY_TEAMS_INDEX_KEY = /^(?:recommended|legacy|khaihoang):[A-Za-z0-9][A-Za-z0-9._~-]*$/u;
const MY_TEAMS_CONTENT_HASH = /^[0-9a-f]{16}$/u;
const MY_TEAMS_PAYLOAD = new RegExp(`<${SCRIPT_TAG} type="application\\/json" id="team-save-payload">([^<]*)<\\/${SCRIPT_TAG}>`, "u");

/** Khóa chỉ mục của mọi đội lưu được theo catalog đã ghim và Khai hoang nguồn: nguồn sự thật cho cả chỉ mục lẫn payload trang. */
function myTeamsExpectedKeys(catalog, khaiHoangSource) {
  const recommended = new Map(catalog.recommended.map((entry) => [entry.sourceConfigId, [["", `recommended:${sourceKeyPart(entry.sourceConfigId)}`]]]));
  const variantsOf = new Map();
  for (const variant of catalog.variants ?? []) {
    variantsOf.set(variant.legacyTeamId, [...(variantsOf.get(variant.legacyTeamId) ?? []), variant.legacyVariantId]);
  }
  const legacy = new Map(catalog.legacy.map((entry) => [entry.legacyTeamId, [["", `legacy:${variantKey(entry.legacyTeamId, null)}`]]]));
  // Chỉ mục giữ mọi đội gốc, kể cả handle tạm ẩn (không có trang): đội đã lưu từ trang nay bị ẩn vẫn đối chiếu được hash nguồn.
  const hiddenLegacyKeys = (catalog.hiddenLegacy ?? []).map((entry) => `legacy:${variantKey(entry.legacyTeamId, null)}`);
  const khaiHoang = new Map((khaiHoangSource?.teams ?? []).map((team) => [team.id, [
    ["", `khaihoang:${variantKey(team.id, null)}`],
    ...(team.variants ?? []).map((variant) => [variant.id, `khaihoang:${variantKey(team.id, variant.id)}`]),
  ]]));
  const variantKeys = [...variantsOf].flatMap(([teamId, variantIds]) => variantIds.map((variantId) => `legacy:${variantKey(teamId, variantId)}`));
  const all = new Set([
    ...[...recommended.values(), ...legacy.values(), ...khaiHoang.values()].flatMap((items) => items.map(([, key]) => key)),
    ...hiddenLegacyKeys,
    ...variantKeys,
  ]);
  return { recommended, legacy, khaiHoang, all };
}

async function verifyMyTeamsSourceIndex(distPath, expectedKeys, website) {
  const raw = await readFile(resolve(distPath, "my-teams-source-index.json"), "utf8");
  let index;
  try {
    index = JSON.parse(raw);
  } catch {
    throw new Error("my-teams-source-index.json is not valid JSON");
  }
  if (!index || typeof index !== "object" || Array.isArray(index)) throw new Error("my-teams-source-index.json must be an object");
  const keys = Object.keys(index);
  for (const key of keys) {
    if (!MY_TEAMS_INDEX_KEY.test(key)) throw new Error(`my-teams-source-index.json has an invalid key: ${key}`);
    if (typeof index[key] !== "string" || !MY_TEAMS_CONTENT_HASH.test(index[key])) throw new Error(`my-teams-source-index.json has an invalid hash for ${key}`);
  }
  if (keys.join("\n") !== [...keys].sort().join("\n")) throw new Error("my-teams-source-index.json keys are not sorted");
  const missing = [...expectedKeys.all].filter((key) => !Object.hasOwn(index, key));
  const unexpected = keys.filter((key) => !expectedKeys.all.has(key));
  if (missing.length || unexpected.length) {
    throw new Error(`my-teams-source-index.json key set differs from the catalog; unexpected: ${unexpected.slice(0, 5).join(", ") || "none"}; missing: ${missing.slice(0, 5).join(", ") || "none"}`);
  }
  // Dist thật: từng byte phải đúng bằng bộ sinh trên dữ liệu đã ghim (hash tính lại từ nguồn, không tin file).
  if (website && raw !== mySourceIndexJson(mySourceIndex(website))) {
    throw new Error("my-teams-source-index.json differs from the index generated from the pinned sources");
  }
  return index;
}

/** Payload lưu đội của một trang chi tiết: JSON hợp lệ, đúng họ, đúng bộ biến thể, `contentHash` khớp chỉ mục, không mang id, có `unresolved`. */
function verifyTeamSavePayload(page, path, { kind, items }, index) {
  const raw = page.match(MY_TEAMS_PAYLOAD)?.[1];
  if (raw === undefined) return false;
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error(`Team detail page carries an invalid save payload: ${path}`);
  }
  if (payload?.schema !== 1 || payload.kind !== kind || !payload.items || typeof payload.items !== "object") {
    throw new Error(`Team detail page save payload has the wrong shape: ${path}`);
  }
  const expected = new Map(items);
  if (JSON.stringify(Object.keys(payload.items).sort()) !== JSON.stringify([...expected.keys()].sort())) {
    throw new Error(`Team detail page save payload does not carry exactly its variants: ${path}`);
  }
  for (const [variantId, item] of Object.entries(payload.items)) {
    const source = item?.draft?.source;
    const key = expected.get(variantId);
    if (source?.kind !== kind || `${kind}:${source.key}` !== key || source.contentHash !== index[key]) {
      throw new Error(`Team detail page save payload differs from the source index: ${path} (${key})`);
    }
    if (Object.hasOwn(item.draft, "id")) throw new Error(`Team detail page save payload must not carry a team id: ${path}`);
    if (!Array.isArray(item.unresolved)) throw new Error(`Team detail page save payload must list its unresolved items: ${path} (${key})`);
  }
  return true;
}

async function listFiles(directory, base = directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`dist must not contain symlinks: ${path}`);
    if (entry.isDirectory()) files.push(...await listFiles(path, base));
    else if (entry.isFile()) files.push(relative(base, path).split(sep).join("/"));
    else throw new Error(`dist contains unsupported filesystem entry: ${path}`);
  }
  return files.sort();
}

export async function verifyAstroDist({
  projectRoot = new URL("../", import.meta.url),
  distDir = new URL("../dist/", import.meta.url),
  manifest = PUBLIC_ARTIFACTS,
  controlArtifacts = DEPLOYMENT_CONTROL_ARTIFACTS,
  staticArtifacts = STATIC_PUBLIC_ARTIFACTS,
  staticDirectories = STATIC_PUBLIC_DIRECTORIES,
} = {}) {
  validatePublicArtifactManifest(manifest);
  const rootPath = fileURLToPath(projectRoot);
  const distPath = fileURLToPath(distDir);
  const hasWebsiteDisplay = manifest.some((entry) => entry.kind === "data" && entry.routeParam === "website-display");
  const website = hasWebsiteDisplay ? await websiteDisplayPublicationSnapshot({rootDir: rootPath, manifest}) : null;
  const recommended = website?.recommended ?? await recommendedPublicationSnapshot(resolve(rootPath, "src/data/recommended-reference"));
  const catalog = await teamDetailCatalog({
    recommendedRoot: resolve(rootPath, "src/data/recommended-reference"),
    teamsPath: resolve(rootPath, "data/teams.json"),
    handlesPath: resolve(rootPath, "pipeline/team-route-handles.json"),
    // A verifier root is always explicit: the pinned Khai hoang source comes from the same root.
    khaiHoangPath: resolve(rootPath, "data/khaihoang.json"),
  });
  if (catalog.generationId !== recommended.pin.generationId) {
    throw new Error("Team detail catalog and emitted Recommended generation differ");
  }
  // Trang mùa Đội chuẩn (mọi mùa có đội, kể cả mùa hiện tại) từ cùng registry đã pin; registry rỗng thì không có trang nào.
  const seasons = seasonPageCatalog(JSON.parse(Buffer.from(recommended.files["seasons.json"]).toString("utf8")), catalog);
  // Trang riêng từng mục Tra cứu: ledger đóng băng + corpus của chính gốc dự án này. Chỉ khi manifest phát cả bundle Tra cứu
  // lẫn books-dict (dist thật); fixture rút gọn không có kho Tra cứu đầy đủ nên không có trang mục.
  const hasLookupItems = ["lookup-manifest", "books-dict"].every((routeParam) =>
    manifest.some((artifact) => artifact.kind === "data" && artifact.routeParam === routeParam));
  const lookupItems = hasLookupItems ? await lookupDetailRoutes({ rootDir: rootPath, manifest }) : null;
  const lookupCorpus = hasLookupItems ? await lookupBuildCorpus({ rootDir: rootPath, manifest }) : null;
  // Bộ file llms (con + gộp) từ cùng hàm sinh với route; chỉ khi dist đầy đủ dữ liệu đội và Tra cứu (fixture rút gọn không có).
  const llms = hasWebsiteDisplay && hasLookupItems ? await llmsDocuments(astroConfig.site) : null;
  const recommendedFiles = [
    "data/recommended/current.json",
    ...Object.keys(recommended.files).map((name) => `data/recommended/${recommended.pin.generationId}/${name}`),
  ];
  const expectedAssets = manifest.map((artifact) =>
    `${artifact.kind}/${artifact.sourceBasename}`);
  // Font self-host là thư mục public tĩnh: dist phải có đúng danh sách file và đúng từng byte.
  const staticDirectoryFiles = [];
  for (const directory of staticDirectories) {
    const files = await listFiles(resolve(rootPath, directory.sourcePath));
    if (!files.length) throw new Error(`static public directory is empty: ${directory.sourcePath}`);
    for (const file of files) staticDirectoryFiles.push([`${directory.sourcePath}/${file}`, `${directory.outputPath}/${file}`]);
  }
  const sectionHtmlPaths = [...SECTION_PATHS, ...LOOKUP_GROUP_PATHS].map((path) => `${path.slice(1)}index.html`);
  // Mọi route bản Việt có bản gương cùng đường dẫn dưới thư mục mỗi locale: Landing, 8 trang mục và 3 họ trang chi tiết.
  const localizedHtml = (paths) => SITE_LOCALES.flatMap((locale) => paths.map((path) => localizedHtmlPath(path, locale)));
  const files = await listFiles(distPath);
  const blogPostFiles = files.filter((file) => BLOG_POST_FILE.test(file));
  const communityTeamFiles = files.filter((file) => COMMUNITY_TEAM_FILE.test(file));
  const expectedFiles = [
    ...localizedHtml(["index.html"]),
    "404.html",
    "sitemap.xml",
    ...localizedHtml(sectionHtmlPaths),
    ...localizedHtml(STATIC_PAGE_PATHS.map((path) => `${path.slice(1)}index.html`)),
    ...localizedHtml(catalog.htmlPaths),
    ...localizedHtml(seasons.pages.map((season) => season.htmlPath)),
    ...localizedHtml((lookupItems?.entries ?? []).map((entry) => `${entry.path.slice(1)}index.html`)),
    ...COMMUNITY_PAGES.map((page) => page.htmlPath),
    ...BLOG_FIXED_OUTPUTS,
    "my-teams-source-index.json",
    ...(llms ? [...llms.files.map((file) => file.path.slice(1)), llms.fullPath.slice(1)] : []),
    ...blogPostFiles,
    ...communityTeamFiles,
    ...expectedAssets,
    ...recommendedFiles,
    ...controlArtifacts.map((artifact) => artifact.outputPath),
    ...staticArtifacts.map((artifact) => artifact.outputPath),
    ...staticDirectoryFiles.map(([, outputPath]) => outputPath),
  ].sort();
  // Route segments may be emitted percent-encoded; identity is the decoded path.
  const decodePath = (file) => {
    try {
      return decodeURIComponent(file);
    } catch {
      return file;
    }
  };
  const emittedByDecodedPath = new Map(files.map((file) => [decodePath(file), file]));
  const unexpectedFiles = files.filter((file) => !expectedFiles.includes(decodePath(file)));
  const missingFiles = expectedFiles.filter((file) => !emittedByDecodedPath.has(file));
  if (unexpectedFiles.length || missingFiles.length) {
    throw new Error(
      `dist allowlist mismatch; unexpected: ${unexpectedFiles.join(", ") || "none"}; missing: ${missingFiles.join(", ") || "none"}`,
    );
  }
  if (emittedByDecodedPath.size !== files.length) throw new Error("dist contains colliding team detail paths");

  const blogPosts = await verifyBlogOutputs(distPath, blogPostFiles, astroConfig.site);
  const communityTeamRoutes = await verifyCommunityTeamOutputs(distPath, communityTeamFiles, astroConfig.site);
  if (llms) await verifyLlmsOutputs(distPath, llms);

  // Byte equality with the build-owned generator enforces valid structure, exact absolute
  // origins, and the absence of query/hash drift without maintaining a second XML parser.
  const sitemapXml = await readFile(resolve(distPath, "sitemap.xml"), "utf8");
  const detailRoutePaths = [
    ...[...catalog.recommended, ...catalog.legacy, ...catalog.khaiHoang].map((entry) => entry.routePath),
    ...(lookupItems?.entries ?? []).map((entry) => entry.path),
    ...seasons.pages.map((season) => season.routePath),
  ];
  const sitemapRoutePaths = [
    ...mirroredSitemapRoutes(mirroredSitemapPaths(detailRoutePaths)),
    ...blogSitemapRoutes(blogPosts),
    ...communityTeamSitemapRoutes(communityTeamRoutes),
  ];
  const expectedSitemapXml = sitemapDocument(astroConfig.site, sitemapRoutePaths);
  if (sitemapXml !== expectedSitemapXml) {
    throw new Error("dist sitemap.xml does not match the generated document");
  }

  const khaiHoangSource = JSON.parse(await readFile(resolve(rootPath, "data/khaihoang.json"), "utf8"));
  const myTeamsKeys = myTeamsExpectedKeys(catalog, khaiHoangSource);
  const myTeamsIndex = await verifyMyTeamsSourceIndex(distPath, myTeamsKeys, website);

  for (const artifact of manifest) {
    const relativePath = `${artifact.kind}/${artifact.sourceBasename}`;
    const [sourceBytes, emittedBytes] = await Promise.all([
      readFile(resolve(rootPath, relativePath)),
      readFile(resolve(distPath, relativePath)),
    ]);
    if (!sourceBytes.equals(emittedBytes)) {
      throw new Error(`Emitted artifact bytes differ from source: ${relativePath}`);
    }
  }

  const currentOutput = await readFile(resolve(distPath, "data/recommended/current.json"));
  if (!currentOutput.equals(recommended.currentBytes)) {
    throw new Error("Emitted Recommended current selector differs from source");
  }
  for (const [name, bytes] of Object.entries(recommended.files)) {
    const emitted = await readFile(resolve(distPath, `data/recommended/${recommended.pin.generationId}/${name}`));
    if (!emitted.equals(bytes)) throw new Error(`Emitted Recommended artifact differs from source: ${name}`);
  }
  // Landing chỉ có script chuyển tiếp hash cũ; mọi payload của app.js thuộc về 8 trang mục.
  const readPage = async (decodedPath) => readFile(resolve(distPath, emittedByDecodedPath.get(decodedPath)), "utf8");
  const site = astroConfig.site;
  for (const locale of SITE_LOCALES) {
    const landingPath = localizedHtmlPath("index.html", locale);
    const landing = await readPage(landingPath);
    for (const forbidden of ['id="team-route-handles"', 'id="season-artifact-hashes"', 'id="season-controls"', 'src="/js/app.js"']) {
      if (landing.includes(forbidden)) throw new Error(`Landing must not carry the section payload: ${forbidden} (${landingPath})`);
    }
    verifyLocalePair(landing, landingPath, locale, "/", site);
  }
  // Hash cũ chỉ tồn tại ở URL bản Việt (trước khi có bản Trung).
  if (!(await readPage("index.html")).includes('id="legacy-route-redirect"')) throw new Error("Landing lacks the inline legacy route redirect");
  const expectedRegistry = {
    r: Object.fromEntries(catalog.recommended.map((entry) => [entry.sourceConfigId, entry.routeSegment])),
    l: Object.fromEntries(catalog.legacy.map((entry) => [entry.legacyTeamId, entry.routeSegment])),
    k: Object.fromEntries(catalog.khaiHoang.map((entry) => [entry.khaiHoangTeamId, entry.handle])),
  };
  // Bảng payload của phase: mọi trang có app nhận `{r,l,k}`; chỉ 3 trang có phạm vi mùa.
  const SEASON_SECTION_PATHS = new Set(["/doi-chuan/", "/doi-khac/", "/cung-ton/"]);
  const seasonHashesMarkers = [];
  for (const [locale, sectionPath] of SITE_LOCALES.flatMap((locale) => APP_PAGE_PATHS.map((path) => [locale, path]))) {
    const htmlPath = localizedHtmlPath(`${sectionPath.slice(1)}index.html`, locale);
    const season = SEASON_SECTION_PATHS.has(sectionPath);
    const page = await readPage(htmlPath);
    verifyLocalePair(page, htmlPath, locale, sectionPath, site);
    if (!page.includes('src="/js/app.js"')) throw new Error(`Section page does not load the section application: ${htmlPath}`);
    const pageSection = page.match(/<body[^>]*\bdata-page-section="([a-z-]+)"/);
    if (!pageSection) throw new Error(`Section page does not declare its page section: ${htmlPath}`);
    if (!page.includes(`id="section-${pageSection[1]}"`)) throw new Error(`Section page lacks its own mount: ${htmlPath}`);
    const prerenderedMarkers = PRERENDERED_TEAM_MARKERS[pageSection[1]];
    if (prerenderedMarkers) {
      for (const marker of prerenderedMarkers) {
        if (!page.includes(marker)) throw new Error(`Team section page lacks its prerendered default content (${marker}): ${htmlPath}`);
      }
      if ((page.match(new RegExp(`<${htmlTag("h1")}\\b`, "gu")) ?? []).length !== 1) throw new Error(`Team section page must carry exactly one h1: ${htmlPath}`);
      // Script bảo vệ chống nháy (`ssrStaleGuardScript`) phải là con ĐẦU của mount: nằm sau mount thì phần HTML đã stream về hiện ở trạng
      // thái mặc định (sai mùa/bộ lọc) cho tới khi cả danh sách về và script chạy. Tên thẻ không phân biệt hoa thường.
      const guard = new RegExp(`<section\\b[^>]*\\bid="section-${pageSection[1]}"[^>]*><${SCRIPT_TAG}>([^]*?)<\\/${SCRIPT_TAG}>`, "u").exec(page);
      if (!guard?.[1].includes("dataset.ssrStale")) {
        throw new Error(`Team section page stale guard must be the first child of its mount: ${htmlPath}`);
      }
      // Chữ người đọc thấy: bỏ chú thích HTML và script (chú thích của footer nhắc JavaScript cho nút hộp thoại).
      if (WAITING_OR_JS_REQUIRED.test(stripScripts(page.replace(/<!--[^]*?-->/gu, "")))) {
        throw new Error(`Team section page must not carry waiting or JavaScript-required text: ${htmlPath}`);
      }
      // Trình duyệt chỉ nhận lại DOM dựng sẵn khi nó dựng từ đúng publication đã pin trên trang.
      if (website && !page.includes(`data-ssr-source="${website.pin.sha256}"`)) {
        throw new Error(`Team section page prerendered content is not tied to the website display publication: ${htmlPath}`);
      }
    }
    const registryMatch = page.match(new RegExp(`id="team-route-handles"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`));
    if (!registryMatch) throw new Error(`Section page lacks the team route handle registry: ${htmlPath}`);
    if (JSON.stringify(JSON.parse(registryMatch[1])) !== JSON.stringify(expectedRegistry)) {
      throw new Error(`Section page team route handle registry differs from the catalog: ${htmlPath}`);
    }
    // Ngoại lệ slug Tra cứu (quy tắc: slug = hậu tố mã) mà trình duyệt dùng dựng link trùng với HTML dựng sẵn.
    if (lookupItems) {
      const exceptions = page.match(new RegExp(`id="lookup-route-handles"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`))?.[1];
      if (!exceptions || JSON.stringify(JSON.parse(exceptions)) !== JSON.stringify(lookupItems.exceptions)) {
        throw new Error(`Section page lookup route exceptions differ from the ledger: ${htmlPath}`);
      }
    }
    const embedded = page.match(new RegExp(`id="recommended-publication"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`));
    if (!embedded) throw new Error(`Section page lacks the Recommended publication pin: ${htmlPath}`);
    const embeddedPin = JSON.parse(embedded[1]);
    if (
      embeddedPin.schemaVersion !== recommended.pin.schemaVersion
      || embeddedPin.generationId !== recommended.pin.generationId
      || embeddedPin.manifestSha256 !== recommended.pin.manifestSha256
    ) throw new Error(`Section page Recommended pin differs from emitted generation: ${htmlPath}`);
    if (website) {
      const embeddedWebsite = page.match(new RegExp(`id="website-display-publication"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`));
      if (!embeddedWebsite || JSON.stringify(JSON.parse(embeddedWebsite[1])) !== JSON.stringify(website.pin)) {
        throw new Error(`Section page lacks the website display publication pin: ${htmlPath}`);
      }
    }
    const seasonMarker = page.match(new RegExp(`id="season-artifact-hashes"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`));
    if (season && !seasonMarker) throw new Error(`Season section page lacks its season artifact hashes: ${htmlPath}`);
    if (season && !page.includes('id="season-controls"')) throw new Error(`Season section page lacks its season controls mount: ${htmlPath}`);
    if (!season && seasonMarker) throw new Error(`Section page must not carry season artifact hashes: ${htmlPath}`);
    if (!season && page.includes('id="season-controls"')) throw new Error(`Section page must not carry a season controls mount: ${htmlPath}`);
    if (seasonMarker) seasonHashesMarkers.push(JSON.parse(seasonMarker[1]));
    // Trang nhóm Tra cứu: khai nhóm cho app.js, lưới trang đầu dựng sẵn, pin binh thư chỉ ở trang Binh thư.
    if (LOOKUP_GROUP_PATHS.includes(sectionPath)) {
      const group = Object.keys(LOOKUP_GROUP_SLUGS).find((key) => `/tra-cuu/${LOOKUP_GROUP_SLUGS[key]}/` === sectionPath);
      if (!page.includes(`data-lookup-group="${group}"`)) throw new Error(`Lookup group page does not declare its group: ${htmlPath}`);
      if (!page.includes("data-lookup-id=")) throw new Error(`Lookup group page lacks its prerendered first page: ${htmlPath}`);
      if (lookupCorpus) {
        // Trang nhóm dựng sẵn ĐÚNG tập mục của nhóm (client chỉ ẩn/hiện), không thiếu cũng không lặp.
        const rendered = [...page.matchAll(/data-lookup-id="([^"]+)"/gu)].map((match) => match[1]).sort();
        const expected = lookupCorpus.groups[group].map((row) => row.id).sort();
        if (rendered.length !== expected.length || rendered.some((id, index) => id !== expected[index])) {
          const have = new Set(rendered);
          const want = new Set(expected);
          const missing = expected.filter((id) => !have.has(id));
          const extra = rendered.filter((id, index) => !want.has(id) || rendered[index - 1] === id);
          throw new Error(`Lookup group page must prerender every item exactly once (${rendered.length}/${expected.length}; missing ${JSON.stringify(missing.slice(0, 3))}, extra ${JSON.stringify(extra.slice(0, 3))}): ${htmlPath}`);
        }
      }
      if ((group === "books") !== page.includes('id="lookup-books-hash"')) {
        throw new Error(`Only the Binh thư page carries the books-dict pin: ${htmlPath}`);
      }
    }
  }

  // Mục lục Tra cứu: canonical chính nó, chuyển tiếp link cũ bằng script inline, link tới đủ 7 trang nhóm, không nạp app.
  for (const locale of SITE_LOCALES) {
    const htmlPath = localizedHtmlPath(`${LOOKUP_HUB_PATH.slice(1)}index.html`, locale);
    const page = await readPage(htmlPath);
    verifyLocalePair(page, htmlPath, locale, LOOKUP_HUB_PATH, site);
    if (page.includes('src="/js/app.js"')) throw new Error(`Lookup hub must not boot the root application: ${htmlPath}`);
    if (!page.includes('id="lookup-hub-redirect"')) throw new Error(`Lookup hub lacks its legacy query redirect: ${htmlPath}`);
    for (const groupPath of LOOKUP_GROUP_PATHS) {
      const href = localePath(groupPath, locale);
      if (!page.includes(`class="lookup-hub-card" href="${href}"`)) throw new Error(`Lookup hub lacks its card for ${href}: ${htmlPath}`);
    }
  }

  // Trang riêng từng mục Tra cứu: hồ sơ dựng sẵn, canonical + hreflang của chính nó, title/description duy nhất, một h1.
  if (lookupItems) {
    const seen = { title: new Map(), description: new Map() };
    for (const entry of lookupItems.entries) {
      for (const locale of SITE_LOCALES) {
        const htmlPath = localizedHtmlPath(`${entry.path.slice(1)}index.html`, locale);
        const page = await readPage(htmlPath);
        verifyLocalePair(page, htmlPath, locale, entry.path, site);
        const canonical = new URL(localePath(entry.path, locale), site).href;
        if (!page.includes(`<link rel="canonical" href="${canonical}">`)) throw new Error(`Lookup item page lacks its own canonical URL: ${htmlPath}`);
        for (const [kind, pattern] of [["title", /<title>([^<]*)<\/title>/u], ["description", /<meta name="description" content="([^"]*)"/u]]) {
          const value = page.match(pattern)?.[1];
          if (!value) throw new Error(`Lookup item page lacks its ${kind}: ${htmlPath}`);
          if (kind === "description" && /[:：]$/u.test(value.trim())) throw new Error(`Lookup item page description ends with a dangling colon: ${htmlPath}`);
          const key = `${locale}\u0000${value}`;
          if (seen[kind].has(key)) throw new Error(`Lookup item pages share a ${kind}: ${htmlPath} and ${seen[kind].get(key)}`);
          seen[kind].set(key, htmlPath);
        }
        if ((page.match(new RegExp(`<${htmlTag("h1")}\\b`, "gu")) ?? []).length !== 1) throw new Error(`Lookup item page must carry exactly one h1: ${htmlPath}`);
        // Link dựng sẵn lúc build, script riêng không đọc bảng route nào: bảng ≈4.9 KB × 1772 trang không được nhúng.
        for (const table of ['id="team-route-handles"', 'id="lookup-route-handles"']) {
          if (page.includes(table)) throw new Error(`Lookup item page must not embed the route table (${table}): ${htmlPath}`);
        }
        if (page.includes('src="/js/app.js"') || !page.includes('src="/js/lookup-item-page.js"')) {
          throw new Error(`Lookup item page must load only its own script: ${htmlPath}`);
        }
        if (!page.includes(`data-lookup-item="${entry.id}"`) && !page.includes(`data-lookup-detail="${entry.id}"`)) {
          throw new Error(`Lookup item page lacks its prerendered profile (${entry.id}): ${htmlPath}`);
        }
        const groupHref = localePath(lookupGroupPath(entry.group), locale);
        if (!page.includes(`class="detail-link detail-back-link" href="${groupHref}"`)) {
          throw new Error(`Lookup item page lacks its link back to the group page: ${htmlPath}`);
        }
        if (WAITING_OR_JS_REQUIRED.test(stripScripts(page.replace(/<!--[^]*?-->/gu, "")))) {
          throw new Error(`Lookup item page must not carry waiting or JavaScript-required text: ${htmlPath}`);
        }
      }
    }
  }

  // Trang nội dung tĩnh (chính sách bảo mật): được index, canonical chính URL của mình, không nạp app gốc.
  for (const [locale, staticPath] of SITE_LOCALES.flatMap((locale) => STATIC_PAGE_PATHS.map((path) => [locale, path]))) {
    const htmlPath = localizedHtmlPath(`${staticPath.slice(1)}index.html`, locale);
    const page = await readPage(htmlPath);
    verifyLocalePair(page, htmlPath, locale, staticPath, site);
    const canonical = new URL(localePath(staticPath, locale), site).href;
    if (!page.includes(`<link rel="canonical" href="${canonical}">`)) {
      throw new Error(`Static page lacks its own canonical URL: ${htmlPath}`);
    }
    if (/<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bnoindex)[^>]*>/iu.test(page)) {
      throw new Error(`Static page must stay indexable: ${htmlPath}`);
    }
    if (page.includes('src="/js/app.js"')) throw new Error(`Static page must not boot the root application: ${htmlPath}`);
  }

  // Mỗi trang chi tiết phải pin đúng identity đã validate, và không nạp app gốc.
  const familyPages = [
    ...catalog.recommended.map((entry) => ({
      path: entry.htmlPath,
      routePath: entry.routePath,
      entry: "/js/team-detail.js",
      pins: [
        `data-source-config-id="${entry.sourceConfigId}"`,
        `data-scope-key="${entry.safeScopeKey}"`,
        `data-generation-id="${catalog.generationId}"`,
        `data-manifest-sha256="${catalog.manifestSha256}"`,
      ],
      save: { kind: "recommended", items: myTeamsKeys.recommended.get(entry.sourceConfigId) },
    })),
    ...catalog.legacy.map((entry) => ({
      path: entry.htmlPath,
      routePath: entry.routePath,
      entry: "/js/team-detail.js",
      pins: [
        `data-legacy-team-id="${entry.legacyTeamId}"`,
        // Phương án duy nhất của trang: script inline chỉ ẩn thân dựng sẵn khi URL cũ xin `variant` khác mã này.
        `data-legacy-variant-id="${entry.variantIds[0]}"`,
        `data-legacy-teams-sha256="${catalog.legacyTeamsSha256}"`,
        `data-generation-id="${catalog.generationId}"`,
        `data-manifest-sha256="${catalog.manifestSha256}"`,
      ],
      save: { kind: "legacy", items: myTeamsKeys.legacy.get(entry.legacyTeamId) },
      // Script inline duy nhất của thân trang: chỉ ẩn thân dựng sẵn khi `variant` khác phương án của trang.
      inlineScripts: [LEGACY_VARIANT_GUARD_SCRIPT],
    })),
    ...catalog.khaiHoang.map((entry) => ({
      path: entry.htmlPath,
      routePath: entry.routePath,
      entry: "/js/khaihoang-detail.js",
      pins: [
        `data-family="khaihoang"`,
        `data-khaihoang-team-id="${entry.khaiHoangTeamId}"`,
        `data-khaihoang-sha256="${catalog.khaiHoangSha256}"`,
      ],
      save: { kind: "khaihoang", items: myTeamsKeys.khaiHoang.get(entry.khaiHoangTeamId) ?? [["", `khaihoang:${variantKey(entry.khaiHoangTeamId, null)}`]] },
    })),
  ];
  // Bản Trung của mỗi trang chi tiết pin đúng cùng identity; tiêu đề/meta khác ngôn ngữ nên cũng không được trùng.
  const pages = SITE_LOCALES.flatMap((locale) => familyPages.map((page) => ({ ...page, locale, path: localizedHtmlPath(page.path, locale) })));
  // Tab và kết quả tìm kiếm chỉ phân biệt được trang chi tiết qua <title>/meta description: không trùng nhau.
  const detailHeads = { "<title>": new Map(), "meta description": new Map() };
  const claimHead = (kind, value, path) => {
    if (value === null) return;
    const owner = detailHeads[kind].get(value);
    if (owner) throw new Error(`Team detail pages share a duplicate ${kind}: ${value} (${owner}, ${path})`);
    detailHeads[kind].set(value, path);
  };
  for (let start = 0; start < pages.length; start += 64) {
    const loaded = await Promise.all(pages.slice(start, start + 64).map(async ({ path, routePath, locale, entry, pins, save, inlineScripts }) => {
      const page = await readPage(path);
      claimHead("<title>", page.match(/<title>([^<]*)<\/title>/u)?.[1] ?? null, path);
      claimHead("meta description", page.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*\bcontent="([^"]*)"/u)?.[1] ?? null, path);
      return { path, routePath, locale, entry, pins, save, inlineScripts, page };
    }));
    for (const { path, routePath, locale, entry, pins, save, inlineScripts, page } of loaded) {
      verifyLocalePair(page, path, locale, routePath, site);
      // Pin là đúng thuộc tính (tên + giá trị) của thẻ mở `#team-detail-root` mà script và JS của trang đọc (`dataset`), không phải
      // chuỗi con: tên khác (`data-backup-data-legacy-variant-id`) hay pin trong chú thích đều không tính.
      const visible = page.replace(HTML_COMMENT, "");
      const articleTag = htmlTag("article");
      const rootTag = visible.match(new RegExp(`<${articleTag}\\b((?:"[^"]*"|'[^']*'|[^'">])*)>`, "gu"))?.find((tag) => tagAttributes(tag).get("id") === "team-detail-root") ?? "";
      const rootAttributes = tagAttributes(rootTag);
      for (const pin of pins) {
        const [, name, value] = pin.match(/^([^=]+)="(.*)"$/u);
        if (rootAttributes.get(name) !== value) throw new Error(`Team detail page lacks its validated pin: ${path} (${pin})`);
      }
      // Thân trang Đội khác có hợp đồng tĩnh: MỌI phần tử `<script>` trong article (sau khi bỏ chú thích, bất kể `type`/thuộc tính
      // và hoa thường của tên thẻ — trình duyệt chạy cả `<SCRIPT>`) đúng bằng danh sách nguồn, mỗi cái không thuộc tính.
      // Không lọc theo `type`: trình duyệt chạy cả type lạ như `text/ecmascript`, còn `nomodule`/`type` khác làm guard đúng không chạy.
      if (inlineScripts) {
        const visibleArticle = visible.slice(visible.indexOf(rootTag)).match(new RegExp(`^[^]*?<\\/${articleTag}>`, "u"))?.[0] ?? "";
        const articleScripts = htmlElements(visibleArticle, "script").map((match) => match[0]);
        if (JSON.stringify(articleScripts) !== JSON.stringify(inlineScripts.map((script) => `<script>${script}</script>`))) {
          throw new Error(`Team detail page carries unexpected inline scripts in its body: ${path}`);
        }
      }
      if (!page.includes(`src="${entry}"`)) {
        throw new Error(`Team detail page does not load its own entry: ${path} (${entry})`);
      }
      if (website) {
        const pageWebsite = page.match(new RegExp(`id="website-display-publication"[^>]*>([^<]+)<\\/${SCRIPT_TAG}>`));
        if (!pageWebsite || JSON.stringify(JSON.parse(pageWebsite[1])) !== JSON.stringify(website.pin)) {
          throw new Error(`Team detail page lacks the website display publication pin: ${path}`);
        }
      }
      if (page.includes('src="/js/app.js"')) throw new Error(`Team detail page boots the root application: ${path}`);
      // Nháp đội lưu được: dist thật (có dữ liệu hiển thị đã ghim) bắt buộc có; mọi trang có thì phải khớp chỉ mục nguồn.
      const hasPayload = verifyTeamSavePayload(page, path, save, myTeamsIndex);
      if (website && !hasPayload) throw new Error(`Team detail page lacks its save payload: ${path}`);
      // Thân dựng sẵn lúc build: có nội dung ngay trong HTML, không trạng thái chờ và không đòi JavaScript.
      const article = page.match(new RegExp(`<${articleTag}\\b[^>]*\\bid="team-detail-root"[^]*?<\\/${articleTag}>`, "u"))?.[0] ?? "";
      const body = article.match(new RegExp(`<${htmlTag("div")}\\b[^>]*\\bid="team-detail-body"[^>]*>`, "u"))?.[0] ?? "";
      if (!body.includes("data-prerendered") || /\bhidden\b/u.test(body) || !new RegExp(`<${htmlTag("h2")}\\b`, "u").test(article)) {
        throw new Error(`Team detail page lacks its prerendered body: ${path}`);
      }
      if (article.includes('id="team-detail-status"') || WAITING_OR_JS_REQUIRED.test(article)) {
        throw new Error(`Team detail page carries a waiting or JavaScript-required state: ${path}`);
      }
      if (!page.includes('id="community-root"') || !page.includes('src="/js/community-page.js"')) {
        throw new Error(`Team detail page lacks its community section: ${path}`);
      }
    }
  }
  // Trang mùa Đội chuẩn: tĩnh, đủ N đội, canonical + hreflang của chính nó, title/description không trùng (S3 và PK-S7 cùng tên Việt),
  // không khung comment và không nạp app (trang mùa không thuộc `PAGE_KEY_PATTERN` của khung comment).
  for (const season of seasons.pages) {
    for (const locale of SITE_LOCALES) {
      const htmlPath = localizedHtmlPath(season.htmlPath, locale);
      const page = await readPage(htmlPath);
      verifyLocalePair(page, htmlPath, locale, season.routePath, site);
      const canonical = new URL(localePath(season.routePath, locale), site).href;
      if (!page.includes(`<link rel="canonical" href="${canonical}">`)) throw new Error(`Season page lacks its own canonical URL: ${htmlPath}`);
      claimHead("<title>", page.match(/<title>([^<]*)<\/title>/u)?.[1] ?? null, htmlPath);
      claimHead("meta description", page.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*\bcontent="([^"]*)"/u)?.[1] ?? null, htmlPath);
      if ((page.match(new RegExp(`<${htmlTag("h1")}\\b`, "gu")) ?? []).length !== 1) throw new Error(`Season page must carry exactly one h1: ${htmlPath}`);
      if (!page.includes(season.displayCode)) throw new Error(`Season page lacks its season code (${season.displayCode}): ${htmlPath}`);
      const cards = (page.match(/data-reference-key="/gu) ?? []).length;
      if (cards !== season.count) throw new Error(`Season page must prerender every team (${cards}/${season.count}): ${htmlPath}`);
      if ((page.match(/\bdata-team-detail-link\b/gu) ?? []).length < season.count) throw new Error(`Season page lacks a detail link for every team: ${htmlPath}`);
      if (page.includes('id="community-root"') || page.includes("community-page.js") || page.includes('src="/js/app.js"')) {
        throw new Error(`Season page must not carry the community section or boot an application: ${htmlPath}`);
      }
      if (WAITING_OR_JS_REQUIRED.test(stripScripts(page.replace(/<!--[^]*?-->/gu, "")))) {
        throw new Error(`Season page must not carry waiting or JavaScript-required text: ${htmlPath}`);
      }
      if (website && !page.includes(`data-ssr-source="${website.pin.sha256}"`)) {
        throw new Error(`Season page prerendered content is not tied to the website display publication: ${htmlPath}`);
      }
    }
  }
  // `/doi-chuan/` liệt kê mọi trang mùa bằng <a href> thật, ngoài vùng client thay thế (`#section-team-chuan`).
  for (const locale of SITE_LOCALES) {
    const htmlPath = localizedHtmlPath("doi-chuan/index.html", locale);
    const page = await readPage(htmlPath);
    const block = page.match(/<nav\b[^>]*\bdata-other-seasons\b[^]*?<\/nav>/u)?.[0] ?? null;
    if (!seasons.pages.length) {
      if (block) throw new Error(`Section page lists other seasons but no season page exists: ${htmlPath}`);
      continue;
    }
    if (!block) throw new Error(`Section page lacks its other-seasons block: ${htmlPath}`);
    for (const season of seasons.pages) {
      const href = localePath(season.routePath, locale);
      if (!block.includes(`<a href="${href}"`)) throw new Error(`Other-seasons block lacks its link ${href}: ${htmlPath}`);
    }
    const mount = page.match(/<section\b[^>]*\bid="section-team-chuan"[^]*?<\/section>/u)?.[0] ?? "";
    if (!mount || mount.includes("data-other-seasons")) throw new Error(`Other-seasons block must sit outside the client-replaced mount: ${htmlPath}`);
  }
  const notFound = await readPage("404.html");
  if (!notFound.includes('id="not-found-title"')) throw new Error("Static 404 page lacks its not-found heading");
  // Pages chỉ phục vụ một 404.html: mỗi locale có tiền tố có một khối dựng sẵn (ẩn, đúng `lang`), script chọn khối
  // theo tiền tố đường dẫn (`/zh/`, `/ja/`…).
  if (!notFound.includes('id="not-found-locale"')) throw new Error("Static 404 page lacks its locale picker script");
  for (const locale of SITE_LOCALES.filter((code) => LOCALE_PREFIX[code])) {
    const block = new RegExp(`<section\\b(?=[^>]*\\bdata-not-found="${locale}")(?=[^>]*\\blang="${HREFLANG[locale]}")(?=[^>]*\\bhidden\\b)[^>]*>`, "u");
    if (!block.test(notFound) || !notFound.includes(`id="not-found-title-${locale}"`)) {
      throw new Error(`Static 404 page lacks its hidden ${locale} block for ${LOCALE_PREFIX[locale]}/ paths`);
    }
    if (!notFound.includes(JSON.stringify(LOCALE_PREFIX[locale]))) throw new Error(`Static 404 picker lacks the ${locale} prefix`);
  }
  if (notFound.includes('src="/js/app.js"') || notFound.includes('src="/js/team-detail.js"') || notFound.includes('src="/js/khaihoang-detail.js"')) {
    throw new Error("Static 404 page must not boot application entries");
  }
  if (!/<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["']noindex["'])[^>]*>/iu.test(notFound)) {
    throw new Error("Static 404 page must declare robots=noindex");
  }
  if (/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/iu.test(notFound)) {
    throw new Error("Static 404 page must not declare a canonical URL");
  }
  if (/<meta\b(?=[^>]*\bproperty=["']og:url["'])[^>]*>/iu.test(notFound)) {
    throw new Error("Static 404 page must not declare og:url");
  }
  for (const { htmlPath, mount, entry, listing, admin } of COMMUNITY_PAGES) {
    const page = await readPage(htmlPath);
    if (!page.includes(mount) || !page.includes(`src="${entry}"`)) {
      throw new Error(`Community page lacks its mount or entry: ${htmlPath}`);
    }
    if (page.includes('src="/js/app.js"')) throw new Error(`Community page must not boot the root application: ${htmlPath}`);
    if (admin && (ADMIN_ANALYTICS_MARKER.test(page) || page.includes(ANALYTICS_CONFIG.measurementId))) {
      throw new Error(`Admin console must carry no analytics: ${htmlPath}`);
    }
    // Danh sách đội: noindex/canonical theo ngưỡng đã kiểm ở verifyCommunityTeamOutputs.
    if (listing) continue;
    if (!NOINDEX_META.test(page)) throw new Error(`Community page must declare robots=noindex: ${htmlPath}`);
    if (CANONICAL_LINK.test(page)) throw new Error(`Community page must not declare a canonical URL: ${htmlPath}`);
  }
  let lookupGenerationId = null;
  const lookupRoutes = new Set(manifest.filter((artifact) => artifact.kind === "data").map((artifact) => artifact.routeParam));
  if (lookupRoutes.has("lookup-manifest")) {
    let lookupManifest;
    try {
      lookupManifest = JSON.parse(await readFile(resolve(distPath, "data/lookup-manifest.json"), "utf8"));
    } catch {
      throw new Error("Emitted lookup manifest is invalid");
    }
    const payloadNames = ["heroes-dict.json", "tactics.json", "lookup-catalog.json"];
    if (
      lookupManifest?.schemaVersion !== 1
      || Object.keys(lookupManifest.files ?? {}).sort().join(",") !== [...payloadNames].sort().join(",")
    ) throw new Error("Emitted lookup manifest shape is invalid");
    for (const name of payloadNames) {
      const bytes = await readFile(resolve(distPath, `data/${name}`));
      const actual = createHash("sha256").update(bytes).digest("hex");
      if (lookupManifest.files[name] !== actual) throw new Error(`Emitted ${name} leaves lookup manifest generation`);
    }
    const ordered = Object.fromEntries(Object.keys(lookupManifest.files).sort().map((name) => [name, lookupManifest.files[name]]));
    const derived = "lookup:" + createHash("sha256").update(`${JSON.stringify(ordered)}\n`).digest("hex");
    if (lookupManifest.generationId !== derived) throw new Error("Emitted lookup generation is invalid");
    if (!seasonHashesMarkers.length) throw new Error("No section page carries the season-artifact-hashes generation pin");
    for (const seasonHashes of seasonHashesMarkers) {
      for (const name of ["heroes-dict", "tactics"]) {
        if (seasonHashes[name] !== `sha256:${lookupManifest.files[`${name}.json`]}`) {
          throw new Error("Built HTML season-artifact-hashes differs from lookup generation");
        }
      }
    }
    // Tham chiếu chéo giữa ba payload chỉ kiểm được trên trọn bộ: trình duyệt chỉ kiểm từng payload của trang.
    const rawFiles = Object.fromEntries(await Promise.all(payloadNames.map(async (name) => [name, new Uint8Array(await readFile(resolve(distPath, `data/${name}`)))])));
    try {
      await validateLookupBundle(lookupManifest, rawFiles);
    } catch (error) {
      throw new Error(`Emitted lookup bundle is invalid: ${error.message}`);
    }
    lookupGenerationId = lookupManifest.generationId;
  }

  for (const artifact of [...controlArtifacts, ...staticArtifacts]) {
    const [sourceBytes, emittedBytes] = await Promise.all([
      readFile(resolve(rootPath, artifact.sourcePath)),
      readFile(resolve(distPath, artifact.outputPath)),
    ]);
    if (!sourceBytes.equals(emittedBytes)) {
      throw new Error(`Deployment control artifact bytes differ from source: ${artifact.outputPath}`);
    }
  }

  // Mùa hiện tại có trang riêng: không 301 slug của nó về danh sách (luật sinh bởi pipeline/lookup_route_handles.py).
  if (seasonRedirectRules(seasons).length) throw new Error("current season must not emit a redirect; it has its own page");
  const redirects = (await readFile(resolve(distPath, "_redirects"), "utf8")).split("\n");
  if (seasons.current) {
    for (const locale of SITE_LOCALES) {
      const from = `${LOCALE_PREFIX[locale]}/doi-chuan/${seasons.current.slug}/`;
      if (redirects.some((line) => line.startsWith(`${from} `))) throw new Error(`dist _redirects still redirects the current season page: ${from}`);
    }
  }

  for (const [sourcePath, outputPath] of staticDirectoryFiles) {
    const [sourceBytes, emittedBytes] = await Promise.all([
      readFile(resolve(rootPath, sourcePath)),
      readFile(resolve(distPath, outputPath)),
    ]);
    if (!sourceBytes.equals(emittedBytes)) {
      throw new Error(`Static public file bytes differ from source: ${outputPath}`);
    }
  }

  const forbiddenSegments = new Set([
    "pipeline",
    "worker",
    "tests",
    "tests-js",
    "tests-e2e",
    "plans",
    ".git",
  ]);
  for (const file of files) {
    if (file.split("/").some((segment) => forbiddenSegments.has(segment))) {
      throw new Error(`Private source path entered dist: ${file}`);
    }
    if (/(^|\/)(\.env|.*\.(pem|key|p12))$/i.test(file)) {
      throw new Error(`Secret-like file entered dist: ${file}`);
    }
  }

  // Link nội bộ của mọi trang HTML đã build: không `from`, không rel=noreferrer tới trang chi tiết (quét cuối để lỗi rẻ hơn lộ trước).
  await verifyCleanInternalLinks(distPath, files.filter((file) => file.endsWith(".html")), astroConfig.site);
  await verifyNoCloudflareEmailObfuscation(distPath, files.filter((file) => file.endsWith(".html")));

  return {
    assetCount: manifest.length,
    staticFileCount: staticDirectoryFiles.length,
    files,
    unexpectedFiles,
    missingFiles,
    lookupGenerationId,
  };
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  const result = await verifyAstroDist();
  console.log(`Verified ${result.files.length} dist files (${result.assetCount} raw assets, ${result.staticFileCount} static public files).`);
}
