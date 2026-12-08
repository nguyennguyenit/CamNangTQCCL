// Hợp đồng dist của Phase 4: link Tra cứu của trang đội, JSON-LD của trang đội / trang nhóm / trang riêng từng mục, bộ file llms.
// Mọi kỳ vọng lấy từ dữ liệu thật (catalog đội, ledger + corpus Tra cứu), không phải số viết tay; chạy trên `dist/` đã build.
import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import astroConfig from "../astro.config.mjs";
import { teamDetailCatalog } from "../src/lib/team-detail-routes.ts";
import { lookupDetailRoutes } from "../src/lib/lookup-detail-routes.ts";
import { lookupBuildCorpus } from "../src/lib/lookup-pages.ts";
import { LOOKUP_GROUP_SLUGS } from "../js/lookup-ids.js";
import { zhGaps } from "../scripts/report-zh-gaps.mjs";
import { effectVersions, isVersionHeading } from "../js/lookup-detail.js";
const ORIGIN = new URL(astroConfig.site).origin;
const dist = (path) => new URL(`../dist/${path}`, import.meta.url);
const read = (path) => readFile(dist(path), "utf8");
const exists = (path) => access(dist(path)).then(() => true, () => false);
const LOCALES = [["vi", ""], ["zh", "/zh"]];
/** Trang chi tiết đội có cả bản ja: JSON-LD của ba bản cùng hợp đồng. */
const TEAM_LOCALES = [...LOCALES, ["ja", "/ja"]];
const GAME_NAME = "三国志·战略版";
const LANG = { vi: "vi", zh: "zh-Hans", ja: "ja" };
const homeUrl = (prefix) => `${ORIGIN}${prefix}/`;

/** Đường dẫn trang → file trong dist. */
const pageFile = (path) => `${path.replace(/^\//u, "")}index.html`;
const unescapeHtml = (value) => value.replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&amp;/gu, "&");
const compact = (value) => value.replace(/\s+/gu, "");
const visibleText = (html) => unescapeHtml(html
  .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gu, " ")
  .replace(/<[^>]+>/gu, " ")).replace(/\s+/gu, " ");

/** Mọi khối JSON-LD của trang; khối không parse được làm hỏng test. */
function jsonLdBlocks(html, where) {
  return [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/gu)].map(([, body]) => {
    try {
      return JSON.parse(body);
    } catch (error) {
      throw new Error(`${where}: JSON-LD không parse được (${error.message})`);
    }
  });
}
const blockOf = (blocks, type, where) => {
  const found = blocks.filter((block) => block["@type"] === type);
  assert.equal(found.length, 1, `${where}: cần đúng một khối ${type}, có ${found.length}`);
  return found[0];
};
const metaDescription = (html) => unescapeHtml(html.match(/<meta name="description" content="([^"]*)"/u)?.[1] ?? "");
const canonicalOf = (html) => html.match(/<link rel="canonical" href="([^"]+)"/u)?.[1];
const titleOf = (html) => unescapeHtml(html.match(/<title>([^<]*)<\/title>/u)?.[1] ?? "");

/** Quy ước chung: schema.org context, isPartOf VideoGame, inLanguage đúng ngôn ngữ trang. */
function assertGameAndLanguage(block, locale, where) {
  assert.equal(block["@context"], "https://schema.org", where);
  assert.equal(block.inLanguage, LANG[locale], `${where}: inLanguage`);
  assert.equal(block.isPartOf?.["@type"], "VideoGame", `${where}: isPartOf`);
  assert.equal(block.isPartOf?.name, GAME_NAME, `${where}: tên trò chơi`);
}

function assertBreadcrumb(block, expected, where) {
  assert.equal(block["@context"], "https://schema.org", where);
  const items = block.itemListElement;
  assert.deepEqual(items.map((item) => item.position), items.map((_, index) => index + 1), `${where}: position`);
  assert.deepEqual(items.map((item) => item.item), expected, `${where}: BreadcrumbList item`);
  for (const item of items) assert.ok(item.name, `${where}: breadcrumb thiếu name`);
}

async function teamPages() {
  const catalog = await teamDetailCatalog();
  const family = (entries, name) => entries.map((entry) => ({ family: name, path: entry.routePath }));
  return [...family(catalog.recommended, "doi-chuan"), ...family(catalog.legacy, "doi-khac"), ...family(catalog.khaiHoang, "khai-hoang")];
}

async function* htmlFilesUnder(directory) {
  for (const entry of await readdir(dist(directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) yield* htmlFilesUnder(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

test("trang đội: link Tra cứu là đường dẫn trang riêng của ledger, không còn `?id=` (vi + zh)", async () => {
  const routes = await lookupDetailRoutes();
  const itemPaths = new Set(routes.entries.map((entry) => entry.path));
  let pages = 0;
  let links = 0;
  for (const prefix of ["", "zh/"]) {
    for (const family of ["doi-chuan", "doi-khac", "khai-hoang", "cung-ton"]) {
      for await (const file of htmlFilesUnder(`${prefix}${family}`)) {
        const html = await read(file);
        pages += 1;
        assert.doesNotMatch(html, /\/tra-cuu\/[^"'\s]*\?[^"'\s]*\bid=/u, `${file}: còn link Tra cứu dạng ?id=`);
        for (const [, href] of html.matchAll(/href="((?:\/zh)?\/tra-cuu\/[^"?#]*)"/gu)) {
          const viPath = href.replace(/^\/zh/u, "");
          if (viPath.split("/").filter(Boolean).length < 3) continue; // trang nhóm / mục lục
          links += 1;
          assert.ok(itemPaths.has(viPath), `${file}: link ${href} không phải route của ledger`);
          assert.ok(await exists(pageFile(href)), `${file}: link ${href} không có file dist`);
        }
      }
    }
  }
  assert.ok(pages > 3000, `phải quét mọi trang đội (${pages})`);
  assert.ok(links > 1000, `trang đội phải có link tới trang mục (${links})`);
});

test("JSON-LD trang chi tiết đội (vi + zh + ja): WebPage + BreadcrumbList, about chỉ gồm tướng có trang riêng và tên đúng như HTML hiện", async () => {
  const routes = await lookupDetailRoutes();
  const heroUrls = new Set(routes.entries.filter((entry) => entry.group === "heroes").map((entry) => `${ORIGIN}${entry.path}`));
  const familyPath = { "doi-chuan": "/doi-chuan/", "doi-khac": "/doi-khac/", "khai-hoang": "/khai-hoang/" };
  let withAbout = 0;
  let total = 0;
  for (const page of await teamPages()) {
    for (const [locale, prefix] of TEAM_LOCALES) {
      const path = `${prefix}${page.path}`;
      const where = `${locale} ${page.path}`;
      const html = await read(pageFile(path));
      const blocks = jsonLdBlocks(html, where);
      assert.equal(blocks.length, 2, where);
      const webPage = blockOf(blocks, "WebPage", where);
      assertGameAndLanguage(webPage, locale, where);
      const url = `${ORIGIN}${path}`;
      assert.equal(webPage.url, url, where);
      assert.equal(canonicalOf(html), url, where);
      assert.equal(webPage.description, metaDescription(html), `${where}: description phải là meta description`);
      assert.ok(webPage.name && titleOf(html).startsWith(webPage.name), `${where}: name phải là tên trong <title>`);
      assertBreadcrumb(blockOf(blocks, "BreadcrumbList", where), [homeUrl(prefix), `${ORIGIN}${prefix}${familyPath[page.family]}`, url], where);
      const text = visibleText(html.match(/<article\b[^>]*id="team-detail-root"[\s\S]*?<\/article>/u)?.[0] ?? "");
      const seen = new Set();
      for (const hero of webPage.about ?? []) {
        assert.equal(hero["@type"], "Thing", where);
        assert.ok(heroUrls.has(hero.url.replace(`${ORIGIN}${prefix}`, ORIGIN)), `${where}: about ${hero.url} không phải trang tướng của ledger`);
        assert.ok(await exists(pageFile(hero.url.slice(ORIGIN.length))), `${where}: about ${hero.url} không có file dist`);
        // Trang tách tiền tố biến thể khỏi tên ("SP 荀彧" cho "SP荀彧"): so tên không tính khoảng trắng.
        assert.ok(compact(text).includes(compact(hero.name)), `${where}: tướng ${hero.name} không có trong HTML của trang`);
        assert.ok(!seen.has(hero.url), `${where}: tướng lặp ${hero.url}`);
        seen.add(hero.url);
      }
      total += 1;
      if (webPage.about?.length) withAbout += 1;
    }
  }
  assert.ok(total > 4500, String(total));
  assert.ok(withAbout > total * 0.8, `phần lớn trang đội phải có tướng có trang riêng (${withAbout}/${total})`);
});

test("JSON-LD trang đội ja ghi tên tướng tiếng Nhật như thân trang, không phải chữ Hán nguồn", async () => {
  const where = "/ja/doi-chuan/pk-s27-truong-nhuong-han-nhuc-cung/";
  const webPage = blockOf(jsonLdBlocks(await read(pageFile(where)), where), "WebPage", where);
  const names = (webPage.about ?? []).map((hero) => compact(hero.name));
  assert.ok(names.includes("張譲") && names.includes("SP貂蝉"), `${where}: about ${names.join(", ")}`);
  assert.ok(!names.includes("張讓") && !names.includes("SP貂蟬"), `${where}: about còn tự dạng nguồn ${names.join(", ")}`);
});

const TERM_GROUPS = new Set(["tactics", "books", "advisors", "qilue"]);

test("JSON-LD trang riêng từng mục (886 × 2): ItemPage (url, inLanguage, isPartOf) + mainEntity Thing/DefinedTerm + BreadcrumbList, chỉ phản ánh nội dung có trong HTML", async () => {
  const [routes, corpus] = await Promise.all([lookupDetailRoutes(), lookupBuildCorpus()]);
  let images = 0;
  let alternates = 0;
  for (const entry of routes.entries) {
    const item = corpus.byId.get(entry.id);
    const groupPath = `/tra-cuu/${LOOKUP_GROUP_SLUGS[entry.group]}/`;
    for (const [locale, prefix] of LOCALES) {
      const path = `${prefix}${entry.path}`;
      const where = `${locale} ${entry.path}`;
      const html = await read(pageFile(path));
      const blocks = jsonLdBlocks(html, where);
      assert.equal(blocks.length, 2, where);
      const page = blocks.find((block) => block["@type"] !== "BreadcrumbList");
      assert.equal(page["@type"], "ItemPage", where);
      assertGameAndLanguage(page, locale, where);
      const url = `${ORIGIN}${path}`;
      assert.equal(page.url, url, where);
      const thing = page.mainEntity;
      assert.equal(thing["@type"], TERM_GROUPS.has(entry.group) ? "DefinedTerm" : "Thing", where);
      // inLanguage/isPartOf chỉ hợp lệ trên CreativeWork: nút Thing/DefinedTerm không mang chúng.
      for (const key of ["@context", "url", "inLanguage", "isPartOf"]) assert.equal(thing[key], undefined, `${where}: mainEntity không có ${key}`);
      assert.equal(canonicalOf(html), url, where);
      assert.equal(thing.description, metaDescription(html), `${where}: description phải là meta description`);
      assert.ok(thing.name && titleOf(html).startsWith(`${thing.name} — `), `${where}: name phải đứng đầu <title>`);
      const text = visibleText(html.match(/<main\b[\s\S]*<\/main>/u)?.[0] ?? html);
      assert.ok(text.includes(thing.name), `${where}: name phải có trong HTML`);
      if (thing.alternateName !== undefined) {
        assert.notEqual(thing.alternateName, thing.name, where);
        assert.ok(compact(text).includes(compact(thing.alternateName)), `${where}: alternateName "${thing.alternateName}" phải có trong HTML`);
      }
      if (thing.alternateName !== undefined) alternates += 1;
      if (locale === "zh") assert.equal(thing.alternateName, undefined, `${where}: bản Trung không hiện tên Việt`);
      if (TERM_GROUPS.has(entry.group)) {
        assert.equal(thing.inDefinedTermSet?.["@type"], "DefinedTermSet", where);
        assert.equal(thing.inDefinedTermSet.url, `${ORIGIN}${prefix}${groupPath}`, where);
        assert.ok(thing.inDefinedTermSet.name, where);
      } else {
        assert.equal(thing.inDefinedTermSet, undefined, where);
      }
      // Ảnh: chỉ tướng có iconUrl, `https`, và chính ảnh đó có trong HTML; mục khác không khai ảnh.
      const icon = entry.group === "heroes" ? item.record.iconUrl : null;
      if (icon) {
        assert.equal(thing.image, icon.replace(/^http:/u, "https:"), where);
        assert.ok(html.includes(`src="${thing.image}"`), `${where}: ảnh ${thing.image} phải có trong HTML`);
        images += 1;
      } else {
        assert.equal(thing.image, undefined, where);
      }
      assertBreadcrumb(blockOf(blocks, "BreadcrumbList", where), [homeUrl(prefix), `${ORIGIN}${prefix}/tra-cuu/`, `${ORIGIN}${prefix}${groupPath}`, url], where);
    }
  }
  assert.ok(images > 100, `tướng có ảnh phải khai image (${images})`);
  assert.ok(alternates > 300, `bản Việt phải khai tên chữ Hán có trong trang (${alternates})`);
});

test("mô tả meta bản zh (JSON-LD dùng cùng mô tả) của chiến pháp chữ Hán dịch (`translation`) bỏ đoạn hiệu ứng; mục khác và bản Việt giữ", async () => {
  const [routes, corpus] = await Promise.all([lookupDetailRoutes(), lookupBuildCorpus()]);
  // Đoạn đầu của bản hiệu ứng hiện hành, như `describe` của src/lib/lookup-item-pages.ts.
  const head = (text) => (effectVersions(text)[0]?.paragraphs.find((paragraph) => !isVersionHeading(paragraph)) ?? "").replace(/\s+/gu, " ").trim().slice(0, 12);
  let translated = 0;
  let kept = 0;
  for (const entry of routes.entries.filter((row) => row.group === "tactics")) {
    const record = corpus.byId.get(entry.id).record;
    if (!record.effect) continue;
    const zh = metaDescription(await read(pageFile(`/zh${entry.path}`)));
    if (record.lookup.effectZhSource?.kind === "translation") {
      assert.ok(!zh.includes(head(record.effect)), `zh ${entry.path}: meta không được chứa chữ Hán dịch`);
      assert.ok(metaDescription(await read(pageFile(entry.path))).includes(head(record.effectViet)), `vi ${entry.path}: bản Việt giữ hiệu ứng`);
      translated += 1;
    } else if (zh.includes(head(record.effect))) {
      kept += 1;
    }
  }
  assert.ok(translated > 0, "dữ liệu phải có chiến pháp chữ Hán dịch");
  assert.ok(kept > 300, `mục chữ Hán nguồn giữ hiệu ứng trong meta zh (${kept})`);
});

test("Kỳ lược: 45 trang riêng × 2 ngôn ngữ; meta/JSON-LD của thẻ và phương lược đúng nhóm, bản zh không mang chữ Hán dịch", async () => {
  const [routes, corpus] = await Promise.all([lookupDetailRoutes(), lookupBuildCorpus()]);
  const entries = routes.entries.filter((entry) => entry.group === "qilue");
  assert.equal(entries.filter((entry) => entry.id.startsWith("qilue-strategy:")).length, 5);
  assert.equal(entries.filter((entry) => entry.id.startsWith("qilue-card:")).length, 40);
  for (const entry of entries) {
    for (const [, prefix] of LOCALES) assert.ok(await exists(pageFile(`${prefix}${entry.path}`)), `${prefix}${entry.path}`);
  }
  for (const id of ["qilue-card:bo-tri-thap-dien", "qilue-strategy:cuong-cong"]) {
    const entry = routes.byId.get(id);
    const record = corpus.byId.get(id).record;
    for (const [locale, prefix] of LOCALES) {
      const where = `${locale} ${entry.path}`;
      const html = await read(pageFile(`${prefix}${entry.path}`));
      const description = metaDescription(html);
      const thing = jsonLdBlocks(html, where).find((block) => block["@type"] === "ItemPage").mainEntity;
      assert.equal(thing["@type"], "DefinedTerm", where);
      for (const text of [description, JSON.stringify(thing)]) assert.doesNotMatch(text, /công trình|建筑/u, where);
      if (locale === "zh") {
        assert.equal(thing.name, record.nameZh, where);
        for (const field of ["effectZh", "descriptionZh", "buffZh"]) {
          if (record[field]) assert.ok(!description.includes(record[field]) && !JSON.stringify(thing).includes(record[field]), `${where}: meta chứa ${field}`);
        }
        assert.match(html, /data-zh-source="translation"/u, `${where}: trang mang cờ dịch`);
      }
    }
  }
});

test("JSON-LD trang nhóm Tra cứu (8 × 2): CollectionPage + ItemList đủ mọi mục, mọi url có file dist", async () => {
  const [routes, corpus] = await Promise.all([lookupDetailRoutes(), lookupBuildCorpus()]);
  for (const [group, slug] of Object.entries(LOOKUP_GROUP_SLUGS)) {
    for (const [locale, prefix] of LOCALES) {
      const path = `${prefix}/tra-cuu/${slug}/`;
      const where = `${locale} ${path}`;
      const html = await read(pageFile(path));
      const blocks = jsonLdBlocks(html, where);
      assert.equal(blocks.length, 2, where);
      const page = blockOf(blocks, "CollectionPage", where);
      assertGameAndLanguage(page, locale, where);
      assert.equal(page.url, `${ORIGIN}${path}`, where);
      assert.equal(page.description, metaDescription(html), where);
      assert.equal(page.mainEntity["@type"], "ItemList", where);
      const list = page.mainEntity.itemListElement;
      assert.equal(page.mainEntity.numberOfItems, corpus.groups[group].length, where);
      assert.equal(list.length, corpus.groups[group].length, where);
      assert.deepEqual(list.map((entry) => entry.position), list.map((_, index) => index + 1), where);
      const expected = routes.entries.filter((entry) => entry.group === group).map((entry) => `${ORIGIN}${prefix}${entry.path}`);
      assert.deepEqual(list.map((entry) => entry.url).sort(), expected.sort(), `${where}: ItemList phải liệt kê đúng mọi mục của nhóm`);
      for (const entry of list) {
        assert.ok(entry.name, where);
        assert.ok(await exists(pageFile(entry.url.slice(ORIGIN.length))), `${where}: ${entry.url} không có file dist`);
      }
      assertBreadcrumb(blockOf(blocks, "BreadcrumbList", where), [homeUrl(prefix), `${ORIGIN}${prefix}/tra-cuu/`, `${ORIGIN}${path}`], where);
    }
  }
});

/* ---------- llms ---------- */

/** URL của mọi link Markdown `](url)` trong một văn bản. */
const markdownLinks = (text) => [...text.matchAll(/\]\((https?:[^)\s]+)\)/gu)].map(([, url]) => url);

async function llmsChildren() {
  const index = await read("llms.txt");
  const start = index.indexOf("## Toàn văn chữ thuần theo mục");
  assert.ok(start >= 0, "llms.txt phải có mục toàn văn chữ thuần theo mục");
  const urls = markdownLinks(index.slice(start)).filter((url) => url.startsWith(`${ORIGIN}/llms`));
  assert.equal(urls.filter((url) => url === `${ORIGIN}/llms-full.txt`).length, 1, "llms.txt phải link tới /llms-full.txt đúng một lần");
  return { index, children: urls.filter((url) => url !== `${ORIGIN}/llms-full.txt`).map((url) => url.slice(ORIGIN.length)) };
}

test("llms: /llms-full.txt đúng bằng các file con nối theo thứ tự cố định; llms.txt link tới mọi file và mọi link về site có file dist", async () => {
  const { index, children } = await llmsChildren();
  const SECTION_ORDER = ["/llms/doi-chuan", "/llms/doi-khac.txt", "/llms/cung-ton.txt", "/llms/khai-hoang.txt", ...Object.values(LOOKUP_GROUP_SLUGS).map((slug) => `/llms/tra-cuu/${slug}.txt`)];
  const sectionOf = (child) => SECTION_ORDER.findIndex((prefix) => child.startsWith(prefix));
  assert.ok(children.every((child) => sectionOf(child) >= 0), `file con lạ: ${children.filter((child) => sectionOf(child) < 0)}`);
  assert.deepEqual(children.map(sectionOf), [...children.map(sectionOf)].sort((a, b) => a - b), "thứ tự mục cố định: đội chuẩn, đội khác, cùng tồn, khai hoang, 8 nhóm tra cứu");
  for (const required of SECTION_ORDER.slice(1)) assert.ok(children.includes(required), `thiếu ${required}`);
  assert.ok(children.some((child) => child.startsWith("/llms/doi-chuan")), "thiếu file đội chuẩn");
  assert.equal(new Set(children).size, children.length);
  // Nối đúng bằng /llms-full.txt, đúng từng byte.
  const parts = await Promise.all(children.map((child) => read(child.slice(1))));
  assert.equal(parts.join(""), await read("llms-full.txt"));
  // Mọi link của llms.txt về chính site có file thật trong dist.
  for (const url of markdownLinks(index)) {
    if (new URL(url).origin !== ORIGIN) continue;
    const path = new URL(url).pathname;
    assert.ok(await exists(path.endsWith("/") ? pageFile(path) : path.slice(1)), `llms.txt link ${url} không có file dist`);
  }
});

test("llms: tách đội chuẩn theo mùa chỉ khi vượt ~300 KB; mỗi mục của file con mở bằng link trang riêng có file dist", async () => {
  const { children } = await llmsChildren();
  const doiChuan = children.filter((child) => child.startsWith("/llms/doi-chuan"));
  const sizes = await Promise.all(doiChuan.map(async (child) => Buffer.byteLength(await read(child.slice(1)), "utf8")));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total > 300 * 1024) {
    assert.ok(doiChuan.length > 1 && doiChuan.every((child) => /^\/llms\/doi-chuan\/[a-z0-9-]+\.txt$/u.test(child)), "vượt 300 KB thì tách theo mùa");
  } else {
    assert.deepEqual(doiChuan, ["/llms/doi-chuan.txt"]);
  }
  for (const child of children) {
    const text = await read(child.slice(1));
    const entries = [...text.matchAll(/^## \[(?:\\.|[^\]\\])+\]\((https?:[^)\s]+)\)$/gmu)].map(([, url]) => url);
    assert.ok(entries.length > 0, `${child}: không có mục nào`);
    assert.equal(entries.length, [...text.matchAll(/^## /gmu)].length, `${child}: mọi mục phải mở bằng dòng link`);
    for (const url of entries) {
      const { origin, pathname } = new URL(url);
      assert.equal(origin, ORIGIN, `${child}: ${url}`);
      assert.ok(await exists(pageFile(pathname)), `${child}: ${url} không có file dist`);
    }
  }
});

test("llms: có đủ URL trang chi tiết của mọi đội và URL trang riêng của mọi mục Tra cứu", async () => {
  const [catalog, routes] = await Promise.all([teamDetailCatalog(), lookupDetailRoutes()]);
  const full = await read("llms-full.txt");
  const urls = new Set(markdownLinks(full));
  assert.ok(catalog.recommended.length > 0 && routes.entries.length > 0);
  for (const [name, entries] of [["doi-chuan", catalog.recommended], ["doi-khac", catalog.legacy], ["khai-hoang", catalog.khaiHoang]]) {
    const missing = entries.filter((entry) => !urls.has(`${ORIGIN}${entry.routePath}`)).map((entry) => entry.routePath);
    assert.deepEqual(missing, [], `llms-full.txt thiếu URL ${name}`);
  }
  assert.deepEqual(routes.entries.filter((entry) => !urls.has(`${ORIGIN}${entry.path}`)).map((entry) => entry.path), [], "llms-full.txt thiếu URL trang mục");
  // File Tra cứu của nhóm nào chỉ có trang riêng của đúng nhóm đó.
  for (const [group, slug] of Object.entries(LOOKUP_GROUP_SLUGS)) {
    const text = await read(`llms/tra-cuu/${slug}.txt`);
    const inFile = [...new Set(markdownLinks(text))].filter((url) => url.includes("/tra-cuu/"));
    const expected = routes.entries.filter((entry) => entry.group === group).map((entry) => `${ORIGIN}${entry.path}`);
    assert.deepEqual(inFile.sort(), expected.sort(), `llms/tra-cuu/${slug}.txt`);
  }
});

test("llms.txt giữ nội dung blog hiện có và thêm 8 nhóm Tra cứu", async () => {
  const index = await read("llms.txt");
  for (const keep of ["## Mục chính", "## Bản tiếng Trung giản thể", "## Bài viết tiếng Việt", "## Khác", `${ORIGIN}/sitemap.xml`, `${ORIGIN}/rss.xml`]) {
    assert.ok(index.includes(keep), `llms.txt mất: ${keep}`);
  }
  for (const slug of Object.values(LOOKUP_GROUP_SLUGS)) {
    assert.ok(index.includes(`](${ORIGIN}/tra-cuu/${slug}/)`), `llms.txt thiếu nhóm ${slug}`);
    assert.ok(index.includes(`](${ORIGIN}/llms/tra-cuu/${slug}.txt)`), `llms.txt thiếu file llms của nhóm ${slug}`);
  }
});

/* ---------- Đội cộng đồng (build không có COMMUNITY_API_ORIGIN → 0 đội) ---------- */

test("D1: dist 0 đội — danh sách đội noindex ở cả hai ngôn ngữ và sitemap không chứa /doi-cong-dong/", async () => {
  for (const [, prefix] of LOCALES) {
    const html = await read(`${prefix ? `${prefix.slice(1)}/` : ""}doi-cong-dong/index.html`);
    assert.match(html, /<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="noindex")[^>]*>/u, `${prefix}/doi-cong-dong/ phải noindex`);
    assert.ok(!/<link\b[^>]*\brel="canonical"/u.test(html), `${prefix}/doi-cong-dong/ không có canonical khi dưới ngưỡng`);
  }
  assert.ok(!(await read("sitemap.xml")).includes("/doi-cong-dong/"), "sitemap không có URL đội cộng đồng khi dưới ngưỡng");
});

/* ---------- Báo cáo zh ---------- */

test("báo cáo zh-gaps: mỗi mục viOnly của bản zh nêu được phần thiếu", async () => {
  const gaps = zhGaps(await lookupBuildCorpus());
  assert.ok(gaps.length > 0 && gaps.every((gap) => gap.missing.length > 0), "mỗi mục thiếu phải nêu được phần thiếu");
});

// ---- Trang mùa Đội chuẩn (#6) ----
const SEASON_LABEL = { vi: "mùa cũ", zh: "旧赛季" };
const OTHER_SEASONS_HEADING = { vi: "Các mùa khác", zh: "其他赛季" };

async function seasonFixtures() {
  const { seasonPages } = await import("../src/lib/season-pages.ts");
  const catalog = await teamDetailCatalog();
  const result = await seasonPages();
  return { catalog, ...result };
}

test("trang mùa (vi + zh): một H1 có tên và mã mùa, đủ N đội có link tới trang đội tồn tại, canonical + hreflang, không đòi JavaScript", async () => {
  const { catalog, pages } = await seasonFixtures();
  assert.ok(pages.length > 10, `cần trang cho các mùa cũ (${pages.length})`);
  for (const page of pages) {
    const teams = catalog.recommended.filter((entry) => entry.sourceSeasonId === page.sourceSeasonId);
    assert.equal(teams.length, page.count);
    for (const [locale, prefix] of LOCALES) {
      const path = `${prefix}${page.routePath}`;
      const where = `${locale} ${page.routePath}`;
      const html = await read(pageFile(path));
      const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gu)].map((match) => visibleText(match[1]).trim());
      assert.equal(h1.length, 1, `${where}: cần đúng một H1`);
      assert.ok(h1[0].includes(page.displayCode), `${where}: H1 thiếu mã mùa (${h1[0]})`);
      assert.ok(h1[0].includes(locale === "zh" ? page.nameRaw : page.nameVi), `${where}: H1 thiếu tên mùa (${h1[0]})`);
      assert.equal([...html.matchAll(/data-reference-key="/gu)].length, teams.length, `${where}: số đội dựng sẵn`);
      for (const entry of teams) {
        const href = `${prefix}${entry.routePath}`;
        assert.ok(html.includes(`href="${href}"`), `${where}: thiếu link ${href}`);
      }
      assert.ok(await exists(pageFile(`${prefix}${teams[0].routePath}`)), `${where}: trang đội không tồn tại`);
      assert.doesNotMatch(visibleText(html.replace(/<!--[\s\S]*?-->/gu, "")), /cần JavaScript|需要 JavaScript|Đang tải chi tiết|正在加载详情/u, where);
      assert.equal(canonicalOf(html), `${ORIGIN}${path}`, `${where}: canonical`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="vi" href="${ORIGIN}${page.routePath}">`), `${where}: hreflang vi`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="zh-Hans" href="${ORIGIN}/zh${page.routePath}">`), `${where}: hreflang zh-Hans`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${ORIGIN}${page.routePath}">`), `${where}: hreflang x-default`);
      // Nhãn chỉ ở mùa cũ hơn mùa hiện tại; mùa mới hơn (PK-S28 khi mặc định PK-S27) không có nhãn (#89).
      assert.equal(visibleText(html).includes(SEASON_LABEL[locale]), page.older, `${where}: nhãn mùa cũ phải ${page.older ? "có" : "không có"}`);
      // Trang mùa không có khung comment; trang tĩnh không cần các script nạp dữ liệu đội của trang mục.
      assert.ok(!html.includes('id="community-root"'), `${where}: không được có khung comment`);
    }
  }
});

test("trang mùa: JSON-LD CollectionPage + ItemList mọi item có URL trang đội tồn tại, breadcrumb Trang chủ › Đội chuẩn › mùa", async () => {
  const { catalog, pages } = await seasonFixtures();
  for (const page of pages) {
    const teams = catalog.recommended.filter((entry) => entry.sourceSeasonId === page.sourceSeasonId);
    for (const [locale, prefix] of LOCALES) {
      const path = `${prefix}${page.routePath}`;
      const where = `${locale} ${page.routePath}`;
      const html = await read(pageFile(path));
      const blocks = jsonLdBlocks(html, where);
      assert.equal(blocks.length, 2, where);
      const collection = blockOf(blocks, "CollectionPage", where);
      assertGameAndLanguage(collection, locale, where);
      assert.equal(collection.url, `${ORIGIN}${path}`, where);
      assert.equal(collection.description, metaDescription(html), `${where}: description phải là meta description`);
      assert.ok(titleOf(html).startsWith(collection.name), `${where}: name phải là tiền tố của <title>`);
      const list = collection.mainEntity;
      assert.equal(list["@type"], "ItemList", where);
      assert.equal(list.numberOfItems, teams.length, where);
      assert.equal(list.itemListElement.length, teams.length, where);
      const expected = new Set(teams.map((entry) => `${ORIGIN}${prefix}${entry.routePath}`));
      for (const item of list.itemListElement) {
        assert.ok(expected.has(item.url), `${where}: item ${item.url} không phải đội của mùa`);
        assert.ok(item.name, where);
        assert.ok(await exists(pageFile(item.url.slice(ORIGIN.length))), `${where}: ${item.url} không có file dist`);
      }
      const breadcrumb = blockOf(blocks, "BreadcrumbList", where);
      assert.equal(breadcrumb.itemListElement.length, 3, where);
      assertBreadcrumb(breadcrumb, [homeUrl(prefix), `${ORIGIN}${prefix}/doi-chuan/`, `${ORIGIN}${path}`], where);
    }
  }
});

test("trang mùa: title và description không trùng nhau (S3 và PK-S7 cùng tên Việt)", async () => {
  const { pages } = await seasonFixtures();
  for (const [locale, prefix] of LOCALES) {
    const titles = new Map();
    const descriptions = new Map();
    for (const page of pages) {
      const html = await read(pageFile(`${prefix}${page.routePath}`));
      for (const [map, value, label] of [[titles, titleOf(html), "title"], [descriptions, metaDescription(html), "description"]]) {
        assert.ok(value, `${locale} ${page.slug}: thiếu ${label}`);
        assert.ok(!map.has(value), `${locale}: ${label} của ${page.slug} trùng ${map.get(value)}: ${value}`);
        map.set(value, page.slug);
      }
    }
  }
  const vi = new Set(pages.map((page) => page.nameVi));
  assert.ok(vi.size < pages.length, "dữ liệu thật phải có hai mùa trùng tên Việt để ca này có nghĩa");
});

test("sitemap.xml có mọi trang mùa × (vi, zh) với cặp hreflang", async () => {
  const { pages } = await seasonFixtures();
  const sitemap = await read("sitemap.xml");
  for (const page of pages) {
    for (const prefix of ["", "/zh"]) {
      const loc = `${ORIGIN}${prefix}${page.routePath}`;
      const entry = sitemap.match(new RegExp(`<url>\\s*<loc>${loc.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}</loc>[\\s\\S]*?</url>`, "u"))?.[0];
      assert.ok(entry, `sitemap thiếu ${loc}`);
      assert.ok(entry.includes(`hreflang="vi" href="${ORIGIN}${page.routePath}"`) && entry.includes(`hreflang="zh-Hans" href="${ORIGIN}/zh${page.routePath}"`), `${loc}: thiếu hreflang`);
    }
  }
});

test("mùa mặc định có trang riêng: canonical và hreflang tự trỏ, khác hub, có trong sitemap, không 301", async () => {
  const { pages, defaultSourceSeasonId } = await seasonFixtures();
  const page = pages.find((item) => item.sourceSeasonId === defaultSourceSeasonId);
  assert.ok(page, "mùa mặc định phải có trang");
  assert.equal(page.older, false);
  const sitemap = await read("sitemap.xml");
  const redirects = await read("_redirects");
  for (const [locale, prefix] of [["vi", ""], ["zh", "/zh"], ["ja", "/ja"]]) {
    const path = `${prefix}${page.routePath}`;
    const where = `${locale} ${path}`;
    const html = await read(pageFile(path));
    const listPath = `${prefix}/doi-chuan/`;
    const list = await read(pageFile(listPath));
    assert.equal(canonicalOf(html), `${ORIGIN}${path}`, `${where}: canonical`);
    assert.equal(canonicalOf(list), `${ORIGIN}${listPath}`, `${where}: canonical hub`);
    assert.notEqual(canonicalOf(html), canonicalOf(list), `${where}: hai trang không được trùng canonical`);
    assert.notEqual(titleOf(html), titleOf(list), `${where}: hai trang không được trùng title`);
    assert.ok(titleOf(html).includes(page.displayCode), `${where}: title trang mùa thiếu mã`);
    assert.notEqual(html, list, `${where}: hai trang không được trùng nội dung`);
    assert.ok(html.includes('id="section-season-page"') && html.includes(`data-season="${page.slug}"`), where);
    assert.ok(!html.includes('src="/js/app.js"'), `${where}: trang mùa không phải bản sao hub`);
    assert.ok(list.includes('id="section-team-chuan"'), where);
    for (const [hreflang, href] of [
      ["vi", `${ORIGIN}${page.routePath}`],
      ["zh-Hans", `${ORIGIN}/zh${page.routePath}`],
      ["ja", `${ORIGIN}/ja${page.routePath}`],
      ["x-default", `${ORIGIN}${page.routePath}`],
    ]) {
      assert.ok(html.includes(`<link rel="alternate" hreflang="${hreflang}" href="${href}">`), `${where}: thiếu hreflang ${hreflang}`);
    }
    assert.ok(sitemap.includes(`<loc>${ORIGIN}${path}</loc>`), `sitemap thiếu ${path}`);
    assert.ok(!redirects.split("\n").some((line) => line.startsWith(`${prefix}/doi-chuan/${page.slug}/ `)), `${where}: _redirects còn 301`);
  }
});

test("/doi-chuan/ không JS: khối \"Các mùa khác\" có <a href> thật tới mọi trang mùa, nằm ngoài vùng client thay thế", async () => {
  const { pages } = await seasonFixtures();
  for (const [locale, prefix] of LOCALES) {
    const html = await read(pageFile(`${prefix}/doi-chuan/`));
    const block = html.match(/<nav\b[^>]*data-other-seasons[\s\S]*?<\/nav>/u)?.[0];
    assert.ok(block, `${locale}: thiếu khối các mùa khác`);
    assert.ok(visibleText(block).includes(OTHER_SEASONS_HEADING[locale]), locale);
    for (const page of pages) assert.ok(block.includes(`<a href="${prefix}${page.routePath}"`), `${locale}: thiếu link ${page.slug}`);
    assert.equal([...block.matchAll(/<a\b/gu)].length, pages.length, `${locale}: số link`);
    // Vùng client thay thế là <section id="section-team-chuan">: khối phải nằm sau thẻ đóng của nó.
    const mount = html.match(/<section id="section-team-chuan"[\s\S]*?<\/section>/u)?.[0];
    assert.ok(mount && !mount.includes("data-other-seasons"), `${locale}: khối nằm trong vùng bị client thay`);
    assert.ok(html.indexOf("data-other-seasons") > html.indexOf(mount) + mount.length - 1, locale);
  }
});

test("trang đội mùa cũ hơn mùa hiện tại có nhãn \"mùa cũ\" (zh: 旧赛季); đội mùa hiện tại và mùa mới hơn không có; JSON-LD name vẫn là tiền tố <title>, H1 là tên đội", async () => {
  const { catalog, defaultSourceSeasonId } = await seasonFixtures();
  const { isOldSeason } = await import("../src/lib/season-pages.ts");
  let old = 0;
  let current = 0;
  let newer = 0;
  for (const entry of catalog.recommended) {
    for (const [locale, prefix] of LOCALES) {
      const html = await read(pageFile(`${prefix}${entry.routePath}`));
      const kicker = visibleText(html.match(/<p class="scope-note detail-kicker">[\s\S]*?<\/p>/u)?.[0] ?? "");
      const where = `${locale} ${entry.routePath}`;
      if (entry.sourceSeasonId === defaultSourceSeasonId) {
        current += 1;
        assert.ok(!kicker.includes(SEASON_LABEL[locale]), `${where}: đội mùa hiện tại không được có nhãn`);
      } else if (!isOldSeason(entry.sourceSeasonId, defaultSourceSeasonId)) {
        newer += 1;
        assert.ok(!kicker.includes(SEASON_LABEL[locale]), `${where}: mùa mới hơn / không so được với mùa hiện tại không được có nhãn (${kicker})`);
      } else {
        old += 1;
        assert.ok(kicker.includes(SEASON_LABEL[locale]), `${where}: thiếu nhãn mùa cũ (${kicker})`);
      }
      const webPage = blockOf(jsonLdBlocks(html, where), "WebPage", where);
      assert.ok(titleOf(html).startsWith(webPage.name), where);
      assert.equal(webPage.description, metaDescription(html), where);
      assert.doesNotMatch(webPage.description, new RegExp(SEASON_LABEL[locale], "u"), `${where}: nhãn chỉ ở dòng phụ`);
    }
  }
  assert.ok(old > 0 && current > 0 && newer > 0);
});

test("Đội khác chỉ dựng trang cho phương án admitted + đủ dữ liệu: handle tạm ẩn không có file dist, không vào sitemap và llms", async () => {
  const catalog = await teamDetailCatalog();
  assert.ok(catalog.legacy.length > 0 && catalog.hiddenLegacy.length > 0, "dữ liệu thật có cả trang và handle tạm ẩn");
  const [sitemap, full] = await Promise.all([read("sitemap.xml"), read("llms-full.txt")]);
  const llmsUrls = new Set(markdownLinks(full));
  for (const [locale, prefix] of TEAM_LOCALES) {
    // Thư mục trang Đội khác của dist đúng bằng các trang trong catalog, không thừa trang của handle tạm ẩn.
    const dirs = (await readdir(dist(`${prefix.slice(1)}${prefix ? "/" : ""}doi-khac`), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    assert.deepEqual(dirs, catalog.legacy.map((entry) => entry.routeSegment).sort(), `${locale}: thư mục doi-khac/ của dist`);
    for (const entry of catalog.hiddenLegacy) {
      const url = `${ORIGIN}${prefix}${entry.routePath}`;
      assert.equal(await exists(pageFile(`${prefix}${entry.routePath}`)), false, `${locale}: ${entry.legacyTeamId} bị ẩn mà vẫn có trang`);
      assert.ok(!sitemap.includes(`"${url}"`) && !sitemap.includes(`>${url}<`), `${locale}: sitemap còn ${url}`);
      assert.ok(!llmsUrls.has(url), `${locale}: llms-full.txt còn ${url}`);
    }
  }
});

const TITLE_LIMIT = 60;
const LONG_BRAND = "Cẩm Nang Game Tam Quốc Chí - Chiến Lược";
const OLD_FAMILY_MARK = ["— Đội chuẩn —", "— Đội khác —"];
/**
 * Hậu tố kỳ vọng viết thẳng ở đây, không import từ module production.
 * Đổi chữ trong `src/lib/team-page-title.ts` mà quên build lại thì dist lệch literal này và test fail.
 */
const VI_TITLE_SUFFIX = " | TQCCL";
const EXPECTED_TITLE_SUFFIX = {
  recommended: {
    vi: VI_TITLE_SUFFIX,
    zh: " — 推荐阵容 — 三国志战略版攻略手册",
    ja: " — おすすめ編成 — 三國志 真戦 攻略手帳",
  },
  legacy: {
    vi: VI_TITLE_SUFFIX,
    zh: " — 其他阵容 — 三国志战略版攻略手册",
    ja: " — その他の編成 — 三國志 真戦 攻略手帳",
  },
  season: {
    vi: VI_TITLE_SUFFIX,
    zh: " — 三国志战略版攻略手册",
    ja: " — 三國志 真戦 攻略手帳",
  },
};
/** Trần đo được trên catalog hiện tại: 36/1936. Ngưỡng này fail nếu hậu tố dài kéo thêm trang vượt 60. */
const VI_TEAM_TITLE_OVER_LIMIT = 36;

/** Đo `<title>` trên dist: hậu tố vi rút về một nguồn, zh/ja giữ hậu tố đang có. */
test("title trang đội và trang mùa: hậu tố tiếng Việt là | TQCCL, phần lớn ≤ 60; zh/ja giữ hậu tố cũ", async () => {
  assert.equal(VI_TITLE_SUFFIX.length, 8, "hậu tố vi ghim trong test phải đúng 8 ký tự");
  for (const family of ["recommended", "legacy", "season"]) {
    assert.equal(EXPECTED_TITLE_SUFFIX[family].vi, VI_TITLE_SUFFIX, family);
  }
  const catalog = await teamDetailCatalog();
  const { pages } = await seasonFixtures();
  const families = [
    ["recommended", catalog.recommended],
    ["legacy", catalog.legacy],
  ];
  const over = [];
  let viTeams = 0;
  for (const [family, entries] of families) {
    for (const entry of entries) {
      for (const [locale, prefix] of TEAM_LOCALES) {
        const where = `${locale} ${entry.routePath}`;
        const html = await read(pageFile(`${prefix}${entry.routePath}`));
        const title = titleOf(html);
        const suffix = EXPECTED_TITLE_SUFFIX[family][locale];
        assert.ok(title.endsWith(suffix), `${where}: <title> phải kết thúc bằng ${JSON.stringify(suffix)}, thực tế ${title.length} ký tự: ${title}`);
        if (locale !== "vi") continue;
        viTeams += 1;
        assert.ok(!title.includes(LONG_BRAND), `${where}: còn hậu tố thương hiệu dài`);
        assert.ok(OLD_FAMILY_MARK.every((mark) => !title.includes(mark)), `${where}: còn cụm gia đình trong title`);
        const h1 = visibleText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/u)?.[1] ?? "").trim();
        assert.ok(h1 && !h1.includes("TQCCL") && !h1.includes(LONG_BRAND), `${where}: H1 phải là tên đội, không mang hậu tố (${h1})`);
        if (title.length > TITLE_LIMIT) {
          over.push({ path: entry.routePath, length: title.length, label: title.slice(0, -suffix.length), title });
        }
      }
    }
  }
  assert.ok(viTeams > 1000, `cần đo toàn bộ trang đội tiếng Việt, có ${viTeams}`);
  assert.ok(
    over.length <= VI_TEAM_TITLE_OVER_LIMIT,
    `title đội tiếng Việt > ${TITLE_LIMIT} chỉ được là tên dài, tối đa ${VI_TEAM_TITLE_OVER_LIMIT}/${viTeams}, thực tế ${over.length}`,
  );
  for (const item of over) {
    assert.equal(item.title.slice(-VI_TITLE_SUFFIX.length), VI_TITLE_SUFFIX, item.path);
    assert.ok(
      item.label.length > TITLE_LIMIT - VI_TITLE_SUFFIX.length
        && !item.label.includes("|")
        && !item.label.includes("TQCCL")
        && !item.label.includes(LONG_BRAND),
      `${item.path}: dài ${item.length} vì hậu tố còn dính vào tên (${item.label.length} ký tự: ${item.label})`,
    );
  }
  console.log(`vi team titles > ${TITLE_LIMIT}: ${over.length}/${viTeams}`);

  let viSeasons = 0;
  for (const page of pages) {
    for (const [locale, prefix] of TEAM_LOCALES) {
      const where = `${locale} ${page.routePath}`;
      const html = await read(pageFile(`${prefix}${page.routePath}`));
      const title = titleOf(html);
      const suffix = EXPECTED_TITLE_SUFFIX.season[locale];
      assert.ok(title.endsWith(suffix), `${where}: <title> phải kết thúc bằng ${JSON.stringify(suffix)}, thực tế ${title.length} ký tự: ${title}`);
      if (locale !== "vi") continue;
      viSeasons += 1;
      assert.ok(!title.includes(LONG_BRAND), `${where}: còn hậu tố thương hiệu dài`);
      const h1 = visibleText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/u)?.[1] ?? "").trim();
      assert.ok(h1 && !h1.includes("TQCCL") && !h1.includes(LONG_BRAND), `${where}: H1 không mang hậu tố (${h1})`);
      assert.ok(title.length <= TITLE_LIMIT, `${where}: title mùa dài ${title.length}: ${title}`);
    }
  }
  assert.ok(viSeasons > 5, `cần đo trang mùa tiếng Việt, có ${viSeasons}`);
});
