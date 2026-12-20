import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PUBLIC_ARTIFACTS } from "../src/lib/public-artifact-manifest.mjs";

/** Số mục của nhóm Tướng theo ledger slug đóng băng: trang nhóm dựng sẵn đủ từng ấy mục (không cần JavaScript). */
const HEROES_TOTAL = Object.keys(JSON.parse(await readFile(new URL("../pipeline/lookup-route-handles.json", import.meta.url), "utf8")).handles.heroes).length;

const storageFixture = JSON.parse(
  await readFile(new URL("./fixtures/legacy-storage.json", import.meta.url), "utf8"),
);
const teamsFixture = JSON.parse(
  await readFile(new URL("../data/teams.json", import.meta.url), "utf8"),
);
/** Frozen legacy route segment for a raw original; read from the same ledger the build consumes. */
const routeHandles = JSON.parse(
  await readFile(new URL("../pipeline/team-route-handles.json", import.meta.url), "utf8"),
).handles;
const legacyRoute = (legacyTeamId) => `/doi-khac/${encodeURIComponent(routeHandles.legacy[legacyTeamId])}/`;
const khaiHoangFixture = JSON.parse(
  await readFile(new URL("../data/khaihoang.json", import.meta.url), "utf8"),
);
const khaiHoangTeams = khaiHoangFixture.teams;
/** Hai đội có selector cấu hình: đủ cho journey nhiều card cùng lúc. */
const [khaiHoangTeamA, khaiHoangTeamB] = khaiHoangTeams.filter((team) => (team.variants || []).length);
const khaiHoangRoute = (teamId) => `/khai-hoang/${encodeURIComponent(routeHandles.khaihoang[teamId])}/`;
const khaiHoangCard = (page, team) => page.locator(".kh-card").filter({
  has: page.locator(`.kh-config-row[aria-label="Chọn cấu hình ${team.title}"]`),
});
async function seedKhaiHoangReturnSources(page, historyMap, sessionMap, snapshotUrl = "/#khaihoang") {
  await page.addInitScript(({historyMap, sessionMap, snapshotUrl}) => {
    const snapshot = (map) => ({
      version: 1, url: snapshotUrl, scrollY: 0, tab: "khaihoang", disclosures: {},
      ...(map === null ? {} : {khaihoangVariants: map}),
    });
    sessionStorage.setItem("tqccl:team-return:v1", JSON.stringify(snapshot(sessionMap)));
    history.replaceState({teamReturn: snapshot(historyMap)}, "", location.href);
  }, {historyMap, sessionMap, snapshotUrl});
}
const distRoot = new URL("../dist/", import.meta.url);
const publicArtifactPaths = PUBLIC_ARTIFACTS.map(
  (artifact) => `/${artifact.kind}/${artifact.sourceBasename}`,
);
const privateProbePaths = [
  "/pipeline/build_json.py",
  "/worker/src/index.ts",
  "/tests/test_build.py",
  "/plans/260723-2127-migrate-static-spa-to-astro/plan.md",
];
/** Nguồn `/data/*.json` mỗi trang mục thật sự đọc (ngoài generation `/data/recommended/`). */
const SEASON_BUNDLE = [
  "season-registry.json", "season-evidence.json", "season-team-configs.json", "season-team-evaluations.json",
  "season-content-links.json", "teams.json", "coexist.json", "heroes-dict.json", "tactics.json", "books-dict.json",
];
const LOOKUP_BUNDLE = ["lookup-manifest.json", "heroes-dict.json", "tactics.json", "lookup-catalog.json"];
const sectionData = {
  "team-chuan": ["website-display.json", ...SEASON_BUNDLE],
  "team-khac": ["website-display.json", ...SEASON_BUNDLE],
  coexist: ["website-display.json", ...SEASON_BUNDLE],
  khaihoang: ["website-display.json", "khaihoang.json"],
  // Mục Tra cứu đo trên trang nhóm Tướng (mục lục /tra-cuu/ là trang tĩnh, không tải dữ liệu).
  lookup: ["website-display.json", "lookup-manifest.json", "heroes-dict.json"],
  "recruit-tracker": ["website-display.json", ...LOOKUP_BUNDLE],
  // Soi đội đối chiếu với generation Đội chuẩn/Đội khác (tải lười, `/data/recommended/`), không còn kho đội gốc.
  analyze: ["website-display.json", ...LOOKUP_BUNDLE, "books-dict.json"],
  "roster-recommend": ["website-display.json", ...LOOKUP_BUNDLE, "teams.json", "team-tier.json"],
};
const sections = [
  "team-chuan",
  "team-khac",
  "coexist",
  "khaihoang",
  "lookup",
  "recruit-tracker",
  "analyze",
  "roster-recommend",
];
const sectionPaths = {
  "team-chuan": "/doi-chuan/",
  "team-khac": "/doi-khac/",
  coexist: "/cung-ton/",
  khaihoang: "/khai-hoang/",
  lookup: "/tra-cuu/",
  "recruit-tracker": "/theo-doi-chieu-mo/",
  analyze: "/soi-doi-tu-anh/",
  "roster-recommend": "/goi-y-doi-tu-kho/",
};
/** Mục lục /tra-cuu/ không nạp app.js; trang nhóm Tướng là trang Tra cứu có boot và dữ liệu. */
const LOOKUP_HUB = sectionPaths.lookup;
const LOOKUP_GROUP_PAGE = "/tra-cuu/tuong/";
const bootPath = (section) => (section === "lookup" ? LOOKUP_GROUP_PAGE : sectionPaths[section]);
const transparentPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEAQH/XP8W3QAAAABJRU5ErkJggg==",
  "base64",
);
const distContentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

async function fulfillFromDist(route) {
  const url = new URL(route.request().url());
  const relativePath = decodeURIComponent(
    url.pathname === "/"
      ? "index.html"
      : `${url.pathname.slice(1)}${url.pathname.endsWith("/") ? "index.html" : ""}`,
  );
  if (
    !relativePath
    || relativePath.split("/").some((segment) => segment === ".." || segment.includes("\\"))
  ) {
    await route.fulfill({ status: 404, body: "Not found" });
    return;
  }
  const assetUrl = new URL(relativePath, distRoot);
  if (!assetUrl.href.startsWith(distRoot.href)) {
    await route.fulfill({ status: 404, body: "Not found" });
    return;
  }
  try {
    const body = await readFile(assetUrl);
    const extension = relativePath.slice(relativePath.lastIndexOf("."));
    await route.fulfill({
      status: 200,
      contentType: distContentTypes[extension] || "application/octet-stream",
      body,
    });
  } catch {
    await route.fulfill({ status: 404, body: "Not found" });
  }
}

test.beforeEach(async ({ context }) => {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "127.0.0.1") {
      await route.continue();
      return;
    }
    if (url.hostname === "challenges.cloudflare.com") {
      await route.fulfill({
        contentType: "application/javascript",
        body: "window.turnstile={render(){return 'fixture-widget'},reset(){}};",
      });
      return;
    }
    if (request.resourceType() === "image") {
      await route.fulfill({ contentType: "image/png", body: transparentPng });
      return;
    }
    await route.abort("blockedbyclient");
  });
});

async function waitForBoot(page) {
  // Mục lục Tra cứu là trang tĩnh (không app.js): không có tín hiệu boot để chờ.
  if (new URL(page.url()).pathname.replace(/^\/zh\//, "/") === LOOKUP_HUB) return;
  await expect(page.locator('body[data-boot="ready"]')).toBeAttached();
  const section = await page.locator("body").getAttribute("data-page-section");
  if (section === "analyze" || section === "roster-recommend") {
    await expect(page.locator("script[src*='turnstile']")).toHaveCount(1);
  }
}

/** Thanh chuyển nhanh luôn hiện ở mọi bề rộng: bấm thẳng link thật của mục. */
async function clickSectionLink(page, name) {
  await page.locator(`a[data-section="${name}"]`).click();
}

async function expectActiveSection(page, name) {
  await expect(page.locator(`a[data-section="${name}"]`)).toHaveAttribute("aria-current", "page");
  await expect(page.locator("body")).toHaveAttribute("data-page-section", name);
  await expect(page.locator(".section")).toHaveCount(1);
  await expect(page.locator(".section")).toHaveAttribute("id", `section-${name}`);
}

test("boots once with clean first-party requests and stable metadata", async ({ page }) => {
  const firstPartyFailures = [];
  const consoleErrors = [];
  const unexpectedExternalRequests = [];
  const runtimeRequests = new Map();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.hostname !== "127.0.0.1"
      && url.hostname !== "challenges.cloudflare.com"
      && request.resourceType() !== "image"
    ) {
      unexpectedExternalRequests.push(`${request.method()} ${url.origin}${url.pathname}`);
    }
  });
  page.on("requestfailed", (request) => {
    const url = new URL(request.url());
    if (url.hostname === "127.0.0.1") {
      firstPartyFailures.push(`FAILED ${url.pathname}: ${request.failure()?.errorText || "unknown"}`);
    }
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.hostname !== "127.0.0.1") return;
    if (response.status() >= 400) firstPartyFailures.push(`${response.status()} ${url.pathname}`);
    if (url.pathname.startsWith("/data/")) {
      runtimeRequests.set(url.pathname, (runtimeRequests.get(url.pathname) || 0) + 1);
    }
  });

  await page.goto("/doi-chuan/");
  await waitForBoot(page);

  await expect(page).toHaveTitle("Đội chuẩn — Cẩm Nang Game Tam Quốc Chí - Chiến Lược");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /đội hình/i);
  const appModule = page.locator('script[type="module"][src="/js/app.js"]');
  await expect(appModule).toHaveCount(1);
  await expect(page.locator("a[data-section]")).toHaveCount(sections.length);
  await expect(page.locator(".section")).toHaveCount(1);
  await expectActiveSection(page, "team-chuan");
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(firstPartyFailures).toEqual([]);
  expect(unexpectedExternalRequests).toEqual([]);
  for (const name of sectionData["team-chuan"]) {
    expect(runtimeRequests.get(`/data/${name}`)).toBe(1);
  }

  const childCounts = await page.locator(".section").evaluateAll((mounts) =>
    mounts.map((mount) => mount.childElementCount));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator("#theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

  await page.reload();
  await waitForBoot(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.locator(".section").evaluateAll((mounts) =>
    mounts.map((mount) => mount.childElementCount))).toEqual(childCounts);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(firstPartyFailures).toEqual([]);
  expect(unexpectedExternalRequests).toEqual([]);
});

test("each section page requests only the data sources it uses, each once", async ({ page }) => {
  for (const section of sections) {
    const requests = [];
    const record = (request) => {
      const { hostname, pathname } = new URL(request.url());
      if (hostname === "127.0.0.1" && pathname.startsWith("/data/")) requests.push(pathname);
    };
    page.on("request", record);
    await page.goto(bootPath(section));
    await waitForBoot(page);
    page.off("request", record);
    const flat = requests.filter((path) => !path.startsWith("/data/recommended/")).map((path) => path.slice("/data/".length));
    expect.soft([...flat].sort(), section).toEqual([...sectionData[section]].sort());
    expect.soft(requests.length - new Set(requests).size, `${section} duplicate requests`).toBe(0);
  }
});

test("section links navigate across pages and browser history", async ({ page }) => {
  await page.goto("/khai-hoang/");
  await waitForBoot(page);
  await expectActiveSection(page, "khaihoang");

  for (const name of sections) {
    if (name === "khaihoang") continue;
    await clickSectionLink(page, name);
    // Bấm link là điều hướng tài liệu mới; `toHaveURL` qua ngay lúc commit, khi module script và font còn đang về (mỗi
    // request đi vòng qua `context.route` ở beforeEach). Chờ `load` theo hạn điều hướng như `page.goto` của `gotoBooted`, để
    // hạn 5 s của `waitForBoot` chỉ tính phần boot của app.js chứ không gánh cả lần tải trang khi máy bận.
    await page.waitForURL(sectionPaths[name]);
    await expect(page).toHaveURL(sectionPaths[name]);
    await waitForBoot(page);
    await expectActiveSection(page, name);
  }

  await page.goBack();
  await expect(page).toHaveURL(sectionPaths.analyze);
  await expectActiveSection(page, "analyze");
  await page.goForward();
  await expect(page).toHaveURL(sectionPaths["roster-recommend"]);
  await expectActiveSection(page, "roster-recommend");

  await page.goto("/#not-a-section");
  await expect(page).toHaveURL("/#not-a-section");
  expect(await page.locator("body").getAttribute("data-page-section")).toBeNull();
  await expect(page.locator('script[type="module"][src="/js/app.js"]')).toHaveCount(0);
});
for (const [hash, destination] of [
  ["#team-chuan", "/doi-chuan/"],
  ["#team-khac", "/doi-khac/"],
  ["#team-pk", "/doi-khac/?source=team-intro"],
  ["#meta-cu", "/doi-khac/?source=moi-phe"],
  ["#coexist", "/cung-ton/"],
  ["#khaihoang", "/khai-hoang/"],
  // Hash Tra cứu cũ vẫn trỏ /tra-cuu/?group=…; mục lục chuyển tiếp tiếp sang trang nhóm (hai bước).
  ["#lookup", "/tra-cuu/"],
  ["#tactics", "/tra-cuu/chien-phap/"],
  ["#lookup?group=tactics", "/tra-cuu/chien-phap/"],
  ["#heroes", "/tra-cuu/tuong/"],
  ["#recruit-tracker", "/theo-doi-chieu-mo/"],
  ["#analyze", "/soi-doi-tu-anh/"],
  ["#roster-recommend", "/goi-y-doi-tu-kho/"],
]) {
  test(`legacy hash ${hash} redirects to ${destination}`, async ({ page }) => {
    await page.goto(`/${hash}`);
    await expect(page).toHaveURL(destination);
    const [name] = Object.entries(sectionPaths).find(([, path]) => destination.startsWith(path));
    await waitForBoot(page);
    await expectActiveSection(page, name);
  });
}

test("legacy query before a hash survives the Team chuẩn redirect", async ({ page }) => {
  await page.goto("/?season=s26#team-chuan");
  await expect(page).toHaveURL("/doi-chuan/?season=s26");
  await waitForBoot(page);
  await expectActiveSection(page, "team-chuan");
});

test("a legacy score query still redirects to Team chuẩn and is then retired", async ({ page }) => {
  // `score` còn trong bảng khóa root đóng băng (nhận diện URL gốc cũ) nhưng bộ lọc điểm đã bỏ,
  // nên đích chuyển tiếp là /doi-chuan/ và tham số bị xóa ngay lần replaceState đầu.
  await page.goto("/?score=113");
  await expect(page).toHaveURL("/doi-chuan/");
  await waitForBoot(page);
  await expect(page.locator("#section-team-chuan .reference-team-card").first()).toBeVisible();
  await expect(page.locator("#section-team-chuan .fgroup .flabel")).not.toContainText(["Điểm"]);
});

test("legacy lookup hash merges only supported hash keys over the outer query", async ({ page }) => {
  await page.goto("/?group=heroes&source=campaign#lookup?group=tactics&unsupported=ignored");
  await expect(page).toHaveURL("/tra-cuu/chien-phap/?source=campaign");
  await waitForBoot(page);
  await expect(page.locator('#section-lookup .lookup-chip[data-group="tactics"]')).toHaveAttribute("aria-current", "page");
});

test("a real legacy detail query reaches its dedicated source detail", async ({ page, request }) => {
  const pin = await (await request.get("/data/recommended/current.json")).json();
  const index = await (await request.get(`/data/recommended/${pin.generationId}/index.json`)).json();
  const row = index.records.find((item) => item.sourceConfigId);
  expect(row).toBeTruthy();

  await page.goto(`/?detail=${encodeURIComponent(row.sourceConfigId)}`);
  // Link chi tiết sạch (không còn `?from=`); đích Quay lại là trang mục đã chuyển tiếp, đọc từ referrer của `location.replace`.
  await expect(page).toHaveURL(/\/doi-chuan\/[^/?]+\/$/);
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", "/doi-chuan/");
  await expect(page.locator("#team-detail-body")).toBeVisible();
  await expect(page.locator("#team-detail-root")).toHaveAttribute("data-source-config-id", row.sourceConfigId);
});

test("legacy analyze hash lands on Soi đội and drops retired season keys", async ({ page }) => {
  await page.goto("/?config=x&legacyTeam=y#analyze");
  await waitForBoot(page);
  await expect(page).toHaveURL("/soi-doi-tu-anh/?legacyTeam=y");
  await expectActiveSection(page, "analyze");
});

test("unknown and retired hashes stay on the Landing page", async ({ page }) => {
  for (const hash of ["#xyz", "#so-lieu", "#tai-game", "#dau-trang"]) {
    await page.goto(`/${hash}`);
    await expect(page).toHaveURL(`/${hash}`);
    expect(await page.locator("body").getAttribute("data-page-section")).toBeNull();
    await expect(page.locator('script[type="module"][src="/js/app.js"]')).toHaveCount(0);
  }
});

test("empty and unknown-only Landing queries do not enter a section", async ({ page }) => {
  for (const url of ["/", "/?utm_source=campaign&fbclid=click-id"]) {
    await page.goto(url);
    await expect(page).toHaveURL(url);
    expect(await page.locator("body").getAttribute("data-page-section")).toBeNull();
    await expect(page.locator('script[type="module"][src="/js/app.js"]')).toHaveCount(0);
  }
});

test("pasting a legacy hash on Landing redirects through hashchange", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { location.hash = "#analyze"; });
  await expect(page).toHaveURL("/soi-doi-tu-anh/");
  await waitForBoot(page);
  await expectActiveSection(page, "analyze");
});


test("Khai hoang selection uses its own query URL and survives detail round trips", async ({ page }) => {
  const teamA = khaiHoangTeamA;
  const teamB = khaiHoangTeamB;
  const variantA = teamA.variants[0].id;
  const variantB = teamB.variants[0].id;
  const pairFrom = (teamId, variantId) => `/khai-hoang/?khTeam=${teamId}${variantId ? `&khVariant=${variantId}` : ""}`;
  const cardA = khaiHoangCard(page, teamA);
  const cardB = khaiHoangCard(page, teamB);

  await page.goto("/khai-hoang/");
  await waitForBoot(page);
  await expect(page.locator(".kh-card")).toHaveCount(khaiHoangTeams.length);
  expect(new URL(page.url()).search).toBe("");
  // Link card là URL chi tiết sạch (không `from`, không query lạ): đích Quay lại do trang chi tiết tự dựng từ referrer.
  await expect(cardA.locator(".kh-detail-link")).toHaveAttribute("href", khaiHoangRoute(teamA.id));

  // Đổi selector ghi cặp vào URL root và dựng lại href của đúng card đó.
  await cardA.locator(`.kh-config-chip[data-variant="${variantA}"]`).click();
  expect(new URL(page.url()).searchParams.get("khTeam")).toBe(teamA.id);
  expect(new URL(page.url()).searchParams.get("khVariant")).toBe(variantA);
  const hrefA = `${khaiHoangRoute(teamA.id)}?variant=${variantA}`;
  await expect(cardA.locator(".kh-detail-link")).toHaveAttribute("href", hrefA);
  await expect(cardB.locator(".kh-detail-link")).toHaveAttribute("href", khaiHoangRoute(teamB.id));

  // Primary click: URL detail chỉ mang `variant`; nút quay lại mang đúng cặp của card (referrer là URL danh sách đã đồng bộ cặp).
  await cardA.locator(".kh-detail-link").click();
  await expect(page.locator("#team-detail-body")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(khaiHoangRoute(teamA.id));
  expect(new URL(page.url()).searchParams.get("variant")).toBe(variantA);
  expect([...new URL(page.url()).searchParams.keys()]).toEqual(["variant"]);
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", pairFrom(teamA.id, variantA));

  // A4: chọn B rồi A, mở A bằng primary click, Back: cả hai lấy từ map của snapshot.
  await page.goBack();
  // Thẻ dựng sẵn hiện trước khi app.js khôi phục lựa chọn từ snapshot: chờ khởi động xong mới đọc.
  await waitForBoot(page);
  expect(await cardA.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantA);
  await cardB.locator(`.kh-config-chip[data-variant="${variantB}"]`).click();
  await cardA.locator(`.kh-config-chip[data-variant="${variantA}"]`).click();
  await cardA.locator(".kh-detail-link").click();
  await expect(page.locator("#team-detail-body")).toBeVisible();
  await page.goBack();
  // Thẻ dựng sẵn hiện trước khi app.js khôi phục lựa chọn từ snapshot: chờ khởi động xong mới đọc.
  await waitForBoot(page);
  expect(await cardA.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantA);
  expect(await cardB.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantB);

  // Copy link của B rồi mở trong cùng tab: không referrer và chưa có đích ghim cho đội B, nên Quay lại về `/khai-hoang/` mặc định
  // (hợp đồng chấp nhận: không còn `khTeam` trong URL danh sách); chip của B và A vẫn khôi phục từ snapshot phiên.
  const hrefB = await cardB.locator(".kh-detail-link").getAttribute("href");
  expect(hrefB).toBe(`${khaiHoangRoute(teamB.id)}?variant=${variantB}`);
  await page.goto(new URL(hrefB, page.url()).href);
  await expect(page.locator("#team-detail-body")).toBeVisible();
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", "/khai-hoang/");
  await page.locator("#team-return-link").click();
  await expect(page).toHaveURL("/khai-hoang/");
  await waitForBoot(page);
  expect(await cardB.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantB);
  expect(await cardA.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantA);
  expect(new URL(page.url()).searchParams.has("khTeam")).toBe(false);
  // Chọn lại cấu hình của B ghi cặp B vào URL danh sách: vòng đi-về qua mục khác bên dưới phục hồi đúng cặp đó.
  await cardB.locator(`.kh-config-chip[data-variant="${variantB}"]`).click();
  expect(new URL(page.url()).searchParams.get("khTeam")).toBe(teamB.id);

  // Surface khác không mang cặp Khai hoang sang query của nó, và quay lại thì cặp được phục hồi.
  await page.locator('a[data-section="coexist"]').click();
  await expect(page).toHaveURL(sectionPaths.coexist);
  await waitForBoot(page);
  await expectActiveSection(page, "coexist");
  expect(new URL(page.url()).searchParams.has("khTeam")).toBe(false);
  expect(new URL(page.url()).searchParams.has("khVariant")).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/\/khai-hoang\/\?khTeam=/);
  await waitForBoot(page);
  await expectActiveSection(page, "khaihoang");
  await expect.poll(() => new URL(page.url()).searchParams.get("khTeam")).toBe(teamB.id);
  expect(await cardA.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variantA);
});

test("Khai hoang restore falls back to the URL pair when session storage is denied", async ({ page }) => {
  const team = khaiHoangTeamA;
  const variant = team.variants[0].id;
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", { get() { throw new Error("denied"); } });
  });

  await page.goto(`/khai-hoang/?khTeam=${team.id}&khVariant=${variant}`);
  await waitForBoot(page);
  const card = khaiHoangCard(page, team);
  expect(await card.locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(variant);
  // Không có snapshot thì chỉ active team trên URL sống sót; card khác về mặc định.
  expect(await khaiHoangCard(page, khaiHoangTeamB).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
  // Điều hướng vẫn hoạt động dù storage bị chặn.
  await card.locator(".kh-detail-link").click();
  await expect(page.locator("#team-detail-body")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("variant")).toBe(variant);
});

for (const snapshotUrl of ["/#khaihoang", "/khai-hoang/"]) {
  test(`Khai hoang ignores malformed or stale snapshot maps from ${snapshotUrl}`, async ({ page }) => {
    const team = khaiHoangTeamA;
    await page.addInitScript(({teamId, snapshotUrl}) => {
      sessionStorage.setItem("tqccl:team-return:v1", JSON.stringify({
        version: 1, url: snapshotUrl, scrollY: 0, tab: "khaihoang", disclosures: {},
        khaihoangVariants: { [teamId]: "variant-da-bo", "team-khong-ton-tai": "variant-la" },
      }));
    }, {teamId: team.id, snapshotUrl});

    await page.goto("/khai-hoang/");
    await waitForBoot(page);
    expect(await khaiHoangCard(page, team).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
  });
}

for (const snapshotUrl of ["/#khaihoang", "/khai-hoang/"]) {
  test(`an invalid URL variant cannot erase a valid snapshot from ${snapshotUrl}`, async ({ page }) => {
    const team = khaiHoangTeamA;
    const saved = team.variants[0].id;
    const other = khaiHoangTeamB;
    const otherSaved = other.variants[0].id;
    await page.addInitScript(({teamId, variantId, otherId, otherVariantId, snapshotUrl}) => {
      sessionStorage.setItem("tqccl:team-return:v1", JSON.stringify({
        version: 1, url: snapshotUrl, scrollY: 0, tab: "khaihoang", disclosures: {},
        khaihoangVariants: {[teamId]: variantId, [otherId]: otherVariantId},
      }));
    }, {teamId: team.id, variantId: saved, otherId: other.id, otherVariantId: otherSaved, snapshotUrl});
    await page.goto(`/khai-hoang/?khTeam=${team.id}&khVariant=${khaiHoangTeamB.variants[0].id}`);
    await waitForBoot(page);
    expect(await khaiHoangCard(page, team).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(saved);
    expect(await khaiHoangCard(page, other).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(otherSaved);
    await page.goto(`/khai-hoang/?khTeam=${team.id}&khVariant=not%20routable`);
    await waitForBoot(page);
    expect(await khaiHoangCard(page, team).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(saved);
    expect(await khaiHoangCard(page, other).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(otherSaved);
    const validOverride = team.variants[1].id;
    await page.goto(`/khai-hoang/?khTeam=${team.id}&khVariant=${validOverride}`);
    await waitForBoot(page);
    expect(await khaiHoangCard(page, team).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(validOverride);
    expect(await khaiHoangCard(page, other).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(otherSaved);
    // Variant bị thiếu mới có quyền ghi đè snapshot thành build mặc định.
    await page.goto(`/khai-hoang/?khTeam=${team.id}`);
    await waitForBoot(page);
    expect(await khaiHoangCard(page, team).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
    expect(await khaiHoangCard(page, other).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(otherSaved);
  });
}

for (const snapshotUrl of ["/#khaihoang", "/khai-hoang/"]) {
  test(`a valid history map wins over a conflicting session map from ${snapshotUrl}`, async ({page}) => {
    const a = khaiHoangTeamA;
    const b = khaiHoangTeamB;
    await seedKhaiHoangReturnSources(page, {[a.id]: a.variants[0].id}, {[b.id]: b.variants[0].id}, snapshotUrl);
    await page.goto("/khai-hoang/");
    await waitForBoot(page);
    expect(await khaiHoangCard(page, a).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(a.variants[0].id);
    expect(await khaiHoangCard(page, b).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
  });
}

for (const snapshotUrl of ["/#khaihoang", "/khai-hoang/"]) {
  test(`an empty history map cannot resurrect older session selections from ${snapshotUrl}`, async ({page}) => {
    const a = khaiHoangTeamA;
    const b = khaiHoangTeamB;
    await seedKhaiHoangReturnSources(page, {}, {[a.id]: a.variants[0].id, [b.id]: b.variants[0].id}, snapshotUrl);
    await page.goto("/khai-hoang/");
    await waitForBoot(page);
    expect(await khaiHoangCard(page, a).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
    expect(await khaiHoangCard(page, b).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe("");
  });
}

for (const snapshotUrl of ["/#khaihoang", "/khai-hoang/"]) {
  test(`a history snapshot without a map falls back to session state from ${snapshotUrl}`, async ({page}) => {
    const a = khaiHoangTeamA;
    const b = khaiHoangTeamB;
    await seedKhaiHoangReturnSources(page, null, {[a.id]: a.variants[0].id, [b.id]: b.variants[0].id}, snapshotUrl);
    await page.goto("/khai-hoang/");
    await waitForBoot(page);
    expect(await khaiHoangCard(page, a).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(a.variants[0].id);
    expect(await khaiHoangCard(page, b).locator('.kh-config-chip[aria-pressed="true"]').getAttribute("data-variant")).toBe(b.variants[0].id);
  });
}

test("switching into Khai hoang keeps each native detail link clean while the return link carries the clicked card's pair", async ({ page }) => {
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  await page.locator('a[data-section="khaihoang"]').click();
  await expect(page).toHaveURL("/khai-hoang/");
  await waitForBoot(page);
  const team = khaiHoangTeamA;
  const link = khaiHoangCard(page, team).locator(".kh-detail-link");
  const returnUrl = `/khai-hoang/?khTeam=${team.id}`;
  await expect(link).toHaveAttribute("href", khaiHoangRoute(team.id));
  await link.click();
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", returnUrl);
});

test("legacy storage payloads survive load and sanitize forbidden roster fields on save", async ({ page }) => {
  const serialized = Object.fromEntries(
    Object.entries(storageFixture).map(([key, value]) => [
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    ]),
  );
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    }
  }, serialized);

  await page.goto("/theo-doi-chieu-mo/");
  await waitForBoot(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#section-recruit-tracker")).toContainText("Sentinel Account");

  const before = await page.evaluate((keys) => Object.fromEntries(
    keys.map((key) => [key, localStorage.getItem(key)]),
  ), Object.keys(serialized));
  expect(before).toEqual(serialized);

  // Tài khoản chưa có lượt nào: màn bắt đầu, rồi một chạm "2 miễn phí" ghi 2 lượt không ra.
  await page.locator("#section-recruit-tracker").getByRole("button", { name: "Bắt đầu từ 0", exact: true }).click();
  await page.locator("#section-recruit-tracker").getByRole("button", { name: /^2 miễn phí/ }).click();
  const savedTracker = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("tqcclRecruitTracker")));
  // Lần ghi đầu chuyển dữ liệu v1 sang v2; tài khoản đang chọn giữ nguyên.
  expect(savedTracker.schemaVersion).toBe(2);
  expect(savedTracker.activeAccountId).toBe("acc_sentinel");
  expect(savedTracker.pullEvents.map((event) => event.result)).toEqual(["set", "miss"]);

  await clickSectionLink(page, "roster-recommend");
  await expect(page).toHaveURL("/goi-y-doi-tu-kho/");
  await waitForBoot(page);
  await expectActiveSection(page, "roster-recommend");
  await expect(page.locator("#section-roster-recommend")).toContainText("Sentinel Hero");
  const heroPanel = page.locator("#section-roster-recommend .roster-review-panel").filter({
    has: page.locator("h3", { hasText: "Tướng đã đọc" }),
  });
  await heroPanel.getByPlaceholder("Thêm tướng ảnh chưa đọc ra…").fill("Sentinel Hero Two");
  await heroPanel.getByRole("button", { name: "Thêm", exact: true }).click();

  const savedRoster = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("tqccl.rosterRecommend.scanState.v1")));
  expect(savedRoster.ownedHeroes.map((hero) => hero.name)).toContain("Sentinel Hero Two");
  expect(JSON.stringify(savedRoster)).not.toContain("imageDataUrl");
  expect(JSON.stringify(savedRoster)).not.toContain("turnstileToken");

  await page.reload();
  await waitForBoot(page);
  await expect(page.locator("#section-roster-recommend")).toContainText("Sentinel Hero Two");
  const reloadedStorage = await page.evaluate(() => ({
    tracker: JSON.parse(localStorage.getItem("tqcclRecruitTracker")),
    roster: JSON.parse(localStorage.getItem("tqccl.rosterRecommend.scanState.v1")),
  }));
  expect(reloadedStorage.tracker.pullEvents).toHaveLength(2);
  expect(reloadedStorage.roster.ownedHeroes.map((hero) => hero.name)).toContain("Sentinel Hero Two");

  await page.goto("/theo-doi-chieu-mo/");
  await waitForBoot(page);
  await expect(page.locator("#section-recruit-tracker")).toContainText("Sentinel Account");
  await expect(page.locator("#section-recruit-tracker .rt-log-item")).toHaveCount(2);
  await expect(page.locator("#section-recruit-tracker .rt-pity-meta")).toContainText("Hôm nay 2/4");
});

test("required JSON failure is shown on its own section page", async ({ page }) => {
  await page.route("**/data/heroes-dict.json", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));

  await page.goto(LOOKUP_GROUP_PAGE);
  await waitForBoot(page);
  const error = page.locator("#section-lookup .error");
  await expect(error).toHaveText("Không thể tải dữ liệu. Hãy tải lại trang hoặc liên hệ quản trị viên nếu lỗi tiếp diễn.");
  await expect(error).not.toContainText(/python3|http server|index\.html/i);
  await expectActiveSection(page, "lookup");
});

test("optional tier failure is non-fatal", async ({ page }) => {
  await page.route("**/data/team-tier.json", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));

  await page.goto("/goi-y-doi-tu-kho/");
  await waitForBoot(page);
  await expect(page.locator("#section-roster-recommend .roster-scan-card").first()).toBeVisible();
  await expect(page.locator("#section-roster-recommend .error")).toHaveCount(0);
});

test("Turnstile failure is surfaced only on its protected section pages", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort("blockedbyclient"));

  await page.goto("/soi-doi-tu-anh/");
  await waitForBoot(page);
  await expect(page.locator("#section-analyze .ana-status")).toContainText("Không tải được Turnstile");
  await expect(page.locator("script[src*='turnstile']")).toHaveCount(1);

  await page.goto("/goi-y-doi-tu-kho/");
  await waitForBoot(page);
  await expect(page.locator("#section-roster-recommend .ana-turnstile")).toContainText("Không tải được Turnstile");
  await expect(page.locator("script[src*='turnstile']")).toHaveCount(1);

  await page.goto(LOOKUP_GROUP_PAGE);
  await waitForBoot(page);
  await expect(page.locator("#section-lookup")).not.toBeEmpty();
  await expect(page.locator("script[src*='turnstile']")).toHaveCount(0);
});

test("mobile menu closes after selection and Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  const toggle = page.locator("#section-menu-toggle");
  const overlay = page.locator("#section-menu-items");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(overlay).toBeVisible();
  await overlay.getByRole("link", { name: "Cùng Tồn", exact: true }).click();
  await expect(page).toHaveURL("/cung-ton/");
  await waitForBoot(page);
  await expect(overlay).toBeHidden();
  await expectActiveSection(page, "coexist");

  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(overlay).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("Team chuẩn search remains URL-backed and filterable", async ({ page }) => {
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  const section = page.locator("#section-team-chuan");
  const search = section.locator('input[type="search"]').first();
  await search.fill("sentinel-no-match");
  await expect(page).toHaveURL(/\/doi-chuan\/\?q=sentinel-no-match/);
  await expect(section.locator(".empty")).toContainText("Không có");
  await search.fill("");
  await expect(section.locator(".team-card").first()).toBeVisible();
});

test("opening a roster recommendation preserves its section and opens the exact original", async ({ page }) => {
  const seedTeams = teamsFixture.slice(0, 20);
  const rosterState = {
    ownedHeroes: [...new Set(seedTeams.flatMap((team) =>
      team.heroes.map((hero) => hero.name || hero.baseName)))].map((name) => ({ name })),
    ownedTactics: [...new Set(seedTeams.flatMap((team) =>
      team.heroes.flatMap((hero) => hero.tactics.map((tactic) => tactic.name))))].map((name) => ({ name })),
    lockedTeams: [],
    confirmed: true,
    updatedAt: "2026-07-25T00:00:00.000Z",
  };
  await page.addInitScript((state) => {
    localStorage.setItem("tqccl.rosterRecommend.scanState.v1", JSON.stringify(state));
  }, rosterState);
  // Mùa ít đội (OG, 25 đội) để kho dựng từ đội cũ chắc chắn còn chỗ trống cho đội cũ.
  await page.goto(`/goi-y-doi-tu-kho/?season=${encodeURIComponent("og-兵演春秋")}`);
  await waitForBoot(page);
  await page.getByRole("button", { name: "Gợi ý 5 đội", exact: true }).click();
  // Kho dựng từ đội cũ: đội cũ lấp chỗ trống sau đội của mùa và mang nhãn "Tham khảo – đội cũ".
  const legacyCards = page.locator(".roster-team-list .roster-result-team").filter({
    has: page.locator('.roster-status[data-status="legacy"]'),
  });
  await expect(legacyCards.first()).toBeVisible();
  // Đội cũ chỉ có trang Đội khác khi có phương án đủ dữ liệu: thẻ không có nút "Mở đội" là đội mà trang trả 404.
  for (const card of await legacyCards.filter({ hasNot: page.locator(".roster-open") }).all()) {
    const name = await card.locator(".roster-result-name").textContent();
    const team = teamsFixture.find((entry) => entry.name === name);
    expect(team, name).toBeTruthy();
    expect((await page.request.get(legacyRoute(team.id))).status(), name).toBe(404);
  }
  const recommendation = legacyCards.filter({ has: page.locator(".roster-open") }).first();
  const selectedName = await recommendation.locator(".roster-result-name").textContent();
  const selectedTeam = teamsFixture.find((team) => team.name === selectedName);
  expect(selectedTeam).toBeTruthy();

  await recommendation.getByRole("button", { name: "Mở đội", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(legacyRoute(selectedTeam.id)));
  await expect(page.locator("#team-detail-body")).toBeVisible();
  await expect(page.locator("h1#team-detail-title")).toHaveText(selectedTeam.nickname || selectedTeam.name);
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", `/goi-y-doi-tu-kho/?season=${encodeURIComponent("og-兵演春秋")}`);
});

test("opening a season recommendation from the roster tool lands on its Đội chuẩn detail page", async ({ page }) => {
  await page.addInitScript((state) => {
    localStorage.setItem("tqccl.rosterRecommend.scanState.v1", JSON.stringify(state));
  }, {
    ownedHeroes: [{ name: "Tào Tháo" }], ownedTactics: [], lockedTeams: [], confirmed: true, updatedAt: "2026-09-29T00:00:00.000Z",
  });
  // Kho gần trống: đội của mùa nằm ở Thiếu món; "Mở đội" mở trang chi tiết Đội chuẩn và quay lại đúng mùa.
  await page.goto("/goi-y-doi-tu-kho/?season=pk-s28");
  await waitForBoot(page);
  await expect(page.getByLabel("Mùa bạn đang chơi")).toHaveValue("pk-s28");
  await page.getByRole("button", { name: "Gợi ý 5 đội", exact: true }).click();
  const card = page.locator(".roster-missing").first();
  await card.getByRole("button", { name: "Mở đội", exact: true }).click();
  await expect(page).toHaveURL(/\/doi-chuan\/pk-s28-[^/?]+\/(\?|$)/);
  await expect(page.locator("#team-detail-body")).toBeVisible();
  await expect(page.locator("#team-return-link")).toHaveAttribute("href", "/goi-y-doi-tu-kho/?season=pk-s28");
});


test("local preview serves approved artifacts and excludes private source paths", async ({ request }) => {
  for (const path of ["/", ...publicArtifactPaths]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }
  for (const path of privateProbePaths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }
});

test("synthetic HTTPS serves dist locally and characterizes legacy HTTP icons", async ({ page }) => {
  const externalImageRequests = [];
  await page.route("https://astro.local/**", fulfillFromDist);
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname !== "astro.local" && request.resourceType() === "image") {
      externalImageRequests.push(url);
    }
  });

  await page.goto("https://astro.local/tra-cuu/?group=heroes");
  await waitForBoot(page);
  await expectActiveSection(page, "lookup");
  // Phase 7: dữ liệu vẫn có URL `http://` (di sản), nhưng render nâng lên `https://` nên không còn mixed content.
  const legacyHttp = await page.evaluate(async () => {
    const heroes = await (await fetch('/data/heroes-dict.json')).json();
    return heroes.filter((hero) => (hero.iconUrl ?? '').startsWith('http://')).length;
  });
  expect(legacyHttp).toBeGreaterThan(0);
  await expect(page.locator("#section-lookup img[src^='http://']")).toHaveCount(0);
  await expect(page.locator("#section-lookup img[src^='https://']").first()).toBeAttached();
  await expect.poll(() => externalImageRequests.length).toBeGreaterThan(0);
  expect(externalImageRequests.every((url) => url.protocol === "https:")).toBe(true);

  const exposure = await page.evaluate(async ({ publicPaths, privatePaths }) => {
    const probe = async (path) => {
      const response = await fetch(path);
      return [path, response.status, await response.text()];
    };
    return {
      publicResults: await Promise.all(publicPaths.map(probe)),
      privateResults: await Promise.all(privatePaths.map(probe)),
    };
  }, { publicPaths: publicArtifactPaths, privatePaths: privateProbePaths });
  expect(exposure.publicResults.every(([, status]) => status === 200)).toBe(true);
  expect(exposure.privateResults.every(([, status, body]) =>
    status === 404 && body === "Not found")).toBe(true);

  for (const escapedPath of ["//etc/hosts", "/%252e%252e/package.json"]) {
    const response = await page.goto(`https://astro.local${escapedPath}`);
    expect(response.status()).toBe(404);
    await expect(page.locator("body")).toHaveText("Not found");
  }
});

/* ===== Phase 3: header, menu thả, menu mobile, footer ===== */

const dropdownMenu = (page, key) => page.locator(`#nav-menu-${key}`);
const dropdownToggle = (page, key) => page.locator(`#nav-toggle-${key}`);

test("menu thả mở độc quyền, Escape trả focus, bấm ra ngoài và Tab ra khỏi menu đều đóng", async ({ page }) => {
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  const tools = dropdownToggle(page, "cong-cu");
  const game = dropdownToggle(page, "game");

  await tools.click();
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  await expect(dropdownMenu(page, "cong-cu")).toBeVisible();
  await expect(tools).toBeFocused();

  await game.click();
  await expect(game).toHaveAttribute("aria-expanded", "true");
  await expect(dropdownMenu(page, "game")).toBeVisible();
  await expect(dropdownMenu(page, "cong-cu")).toBeHidden();
  await expect(tools).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("aria-expanded", "false");
  await expect(dropdownMenu(page, "game")).toBeHidden();
  await expect(game).toBeFocused();

  await tools.click();
  await expect(dropdownMenu(page, "cong-cu")).toBeVisible();
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await expect(dropdownMenu(page, "cong-cu")).toBeHidden();

  // Bàn phím: mở bằng Enter, đi hết các mục rồi Tab ra ngoài thì menu đóng.
  await tools.focus();
  await page.keyboard.press("Enter");
  await expect(dropdownMenu(page, "cong-cu")).toBeVisible();
  for (let index = 0; index < 3; index += 1) await page.keyboard.press("Tab");
  await expect(page.locator("#nav-menu-cong-cu .nav-menu-item").last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dropdownMenu(page, "cong-cu")).toBeHidden();

  // Menu thả không nuốt link: mở Game rồi bấm link nội bộ ở cột khác vẫn điều hướng bình thường.
  await game.click();
  await page.locator('a[data-section="coexist"]').click();
  await expect(page).toHaveURL("/cung-ton/");
  await waitForBoot(page);
  await expect(dropdownMenu(page, "game")).toBeHidden();
});

test("menu mobile toàn màn hình khóa cuộn nền và trả focus về ☰", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  const toggle = page.locator("#section-menu-toggle");
  const overlay = page.locator("#section-menu-items");

  await page.evaluate(() => window.scrollTo(0, 250));
  await toggle.click();
  await expect(overlay).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/site-menu-open/);
  await expect(page.locator(".site-menu-close")).toBeFocused();
  expect(await page.evaluate(() => {
    const before = window.scrollY;
    window.scrollBy(0, 200);
    return before === window.scrollY;
  })).toBe(true);

  // Nút sáng/tối trong đầu menu cùng một bộ điều khiển với nút ở header: đổi theme và tên hành động của cả hai.
  const themeBefore = await page.locator("html").getAttribute("data-theme");
  await page.locator("#theme-toggle-menu").click();
  const themeAfter = themeBefore === "dark" ? "light" : "dark";
  await expect(page.locator("html")).toHaveAttribute("data-theme", themeAfter);
  await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-label", THEME_ACTION.vi[themeAfter]);

  await page.keyboard.press("Escape");
  await expect(overlay).toBeHidden();
  await expect(page.locator("html")).not.toHaveClass(/site-menu-open/);
  await expect(toggle).toBeFocused();

  await toggle.click();
  await page.locator(".site-menu-close").click();
  await expect(overlay).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("visible");
});

/** Mọi bề mặt shell: menu thả desktop, lớp phủ mobile, footer. */
const OUTBOUND_SURFACES = {desktop: ".site-nav", mobile: "#section-menu-items", footer: ".site-footer"};

test("link HTTP(S) ở cả ba bề mặt shell mở tab mới an toàn; link nội bộ (kể cả CSKH) thì không", async ({ page, context }) => {
  for (const path of ["/", "/doi-chuan/", "/tra-cuu/"]) {
    await page.goto(path);
    await waitForBoot(page).catch(() => {});
    const audit = await page.evaluate((surfaces) => {
      const http = (href) => /^https?:/i.test(href ?? "");
      const rows = [];
      for (const [surface, selector] of Object.entries(surfaces)) {
        for (const anchor of document.querySelectorAll(`${selector} a[href]`)) {
          rows.push({
            surface,
            href: anchor.getAttribute("href"),
            external: http(anchor.getAttribute("href")),
            target: anchor.getAttribute("target"),
            rel: anchor.getAttribute("rel") ?? "",
            indicator: Boolean(anchor.querySelector("svg[aria-hidden='true']")),
            notice: anchor.textContent.includes("(mở tab mới)"),
            cskh: anchor.textContent.includes("Chăm sóc khách hàng"),
          });
        }
      }
      return rows;
    }, OUTBOUND_SURFACES);

    // Đúng số link HTTP(S) của từng bề mặt: 4 link chính thức + 3 cộng đồng + 3 tải game (menu),
    // và 4 + 3 ở dải footer (link CSKH là trang Liên hệ trong site nên không tính).
    expect(audit.filter((row) => row.surface === "desktop" && row.external).length).toBe(10);
    expect(audit.filter((row) => row.surface === "mobile" && row.external).length).toBe(10);
    expect(audit.filter((row) => row.surface === "footer" && row.external).length).toBe(7);

    for (const row of audit) {
      const where = `${path} ${row.surface} ${row.href}`;
      if (row.external) {
        expect(row.target, where).toBe("_blank");
        expect(row.rel, where).toContain("noopener");
        expect(row.rel, where).toContain("noreferrer");
        expect(row.notice, `${where} thiếu chữ ẩn "(mở tab mới)"`).toBe(true);
        expect(row.indicator, `${where} thiếu chỉ báo ↗`).toBe(true);
      } else {
        expect(row.target, `${where} không được mở tab mới`).toBeNull();
        expect(row.notice, `${where} không được gắn chữ ẩn mở tab mới`).toBe(false);
      }
    }

    // CSKH (#192): Cloudflare viết lại mọi mailto thành /cdn-cgi/l/email-protection (404), nên cả ba bề mặt trỏ
    // trang Liên hệ trong site, không target, không chữ ẩn; không còn link mailto nào.
    expect(audit.filter((row) => row.href.startsWith("mailto:")).length).toBe(0);
    const cskh = audit.filter((row) => row.cskh);
    expect(cskh.map((row) => row.surface).sort()).toEqual(["desktop", "footer", "mobile"]);
    for (const row of cskh) {
      expect(row.href).toBe("/lien-he/");
      expect(row.target, row.href).toBeNull();
      expect(row.notice, row.href).toBe(false);
    }
  }

  // Một link menu tiêu biểu: mở tab mới thật, đích do test kiểm soát (không phụ thuộc dịch vụ ngoài).
  await context.route("https://tqccl.vntth.com/**", (route) => route.fulfill({
    contentType: "text/html",
    body: "<!doctype html><title>popup-kiem-soat</title>ok",
  }));
  await page.goto("/");
  await page.click("#nav-toggle-game");
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    page.locator('#nav-menu-game a[href="https://tqccl.vntth.com/"]').click(),
  ]);
  await popup.waitForLoadState("domcontentloaded");
  expect(new URL(popup.url()).hostname).toBe("tqccl.vntth.com");
  expect(await popup.title()).toBe("popup-kiem-soat");
  expect(new URL(page.url()).hostname).toBe("127.0.0.1");
  // Link trong menu vẫn để trình duyệt điều hướng và đóng menu thay đổi (disclosure).
  await expect(page.locator("#nav-menu-game")).toBeHidden();
  await expect(page.locator("#nav-toggle-game")).toHaveAttribute("aria-expanded", "false");
  await popup.close();
});

test("aria-current đúng trên cả 8 trang mục", async ({ page }) => {
  for (const name of sections) {
    await page.goto(sectionPaths[name]);
    await waitForBoot(page);
    await expectActiveSection(page, name);
    const active = page.locator(`a[data-section="${name}"]`);
    await expect(active).toHaveAttribute("aria-current", "page");
    for (const toggle of await page.locator(".nav-tab-toggle").all()) {
      if (await active.isVisible()) break;
      await toggle.click();
    }
    // Đúng một dấu "trang hiện tại" nhìn thấy được (footer và menu mobile không lặp). Link bản đang xem của nhóm chuyển
    // ngôn ngữ (`data-lang-current`) đánh dấu ngôn ngữ, không phải mục, nên không tính.
    await expect(active).toBeVisible();
    await expect(page.locator('a[aria-current="page"]:visible:not([data-lang-current])')).toHaveCount(1);
  }
});

test("footer dùng chung có trên Landing, trang mục, trang chi tiết và 404 với cùng ngày dữ liệu", async ({ page }) => {
  const footer = page.locator(".site-footer");
  const detailPath = legacyRoute(teamsFixture[0].id);
  const dates = new Set();
  for (const path of ["/", "/doi-chuan/", detailPath, "/doi-chuan/khong-ton-tai/"]) {
    await page.goto(path);
    await waitForBoot(page).catch(() => {});
    await expect(footer).toBeVisible();
    const chip = (await footer.locator(".footer-chip").textContent()).trim();
    expect(chip).toMatch(/^Dữ liệu cập nhật \d{2}\/\d{2}\/\d{4}$/);
    dates.add(chip);
    await expect(footer).toContainText("Được xây dựng bởi");
    await expect(footer.locator('a[href="/#so-lieu"]')).toHaveCount(1);
    // Nút sáng/tối chỉ ở header; footer không còn hàng ghi chú "Nguồn dữ liệu". Góp ý là nút mở hộp thoại thật.
    await expect(footer.locator('[data-theme-toggle]')).toHaveCount(0);
    await expect(footer.locator("[data-feedback-open]")).toHaveText("Góp ý, sửa lỗi");
  }
  expect(dates.size).toBe(1);
});

test("menu mobile giữ đủ 8 dòng Tra cứu tới trang nhóm và tiêu đề nhóm là link tới /tra-cuu/", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tra-cuu/");
  await waitForBoot(page);
  await page.locator("#section-menu-toggle").click();
  const overlay = page.locator("#section-menu-items");
  await expect(overlay).toBeVisible();
  const heading = overlay.locator(".site-menu-group-link", { hasText: "Tra cứu" });
  await expect(heading).toHaveAttribute("aria-current", "page");
  await expect(heading).toHaveAttribute("href", "/tra-cuu/");
  const box = await heading.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  const groupLinks = overlay.locator('a[href^="/tra-cuu/"]:not([href="/tra-cuu/"])');
  expect(await groupLinks.evaluateAll((links) => links.map((link) => link.getAttribute("href")))).toEqual([
    "/tra-cuu/tuong/", "/tra-cuu/chien-phap/", "/tra-cuu/trang-bi/", "/tra-cuu/quan-su/",
    "/tra-cuu/cai-tao-binh-chung/", "/tra-cuu/cong-trinh/", "/tra-cuu/binh-thu/", "/tra-cuu/ky-luoc/",
  ]);
  // Bấm dòng con vào đúng trang nhóm, menu đóng lại; trên trang nhóm dòng đó là trang hiện tại.
  await overlay.locator('a[href="/tra-cuu/chien-phap/"]').click();
  await expect(page).toHaveURL("/tra-cuu/chien-phap/");
  await expect(page.locator("#section-menu-items")).toBeHidden();
  await page.locator("#section-menu-toggle").click();
  // Chân menu có link bản đang xem của nhóm chuyển ngôn ngữ trỏ cùng trang: chỉ xét link mục.
  await expect(overlay.locator('a[href="/tra-cuu/chien-phap/"]:not([data-lang-current])')).toHaveAttribute("aria-current", "page");
  await expect(overlay.locator('a[href="/tra-cuu/tuong/"]:not([data-lang-current])')).not.toHaveAttribute("aria-current", /.+/);
});

test("Back/Forward cùng tài liệu đóng menu mobile và mở khóa cuộn", async ({ page }) => {
  // Cùng Tồn chọn mùa bằng ô chọn mùa ở đầu mục; chọn mùa thứ hai rồi mới sang mobile mở lớp phủ.
  await page.goto("/cung-ton/");
  await waitForBoot(page);
  const season = page.locator("#section-coexist .reference-season-field select");
  const ids = await season.locator("option").evaluateAll((nodes) => nodes.map((node) => node.value));
  const [first, second] = ids;
  const seasonQuery = (value) => new RegExp(`scenario=${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  await expect(page).toHaveURL(seasonQuery(first));

  await season.selectOption(second);
  await expect(page).toHaveURL(seasonQuery(second));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#section-menu-toggle").click();
  await expect(page.locator("#section-menu-items")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/site-menu-open/);

  await page.goBack();
  await expect(page).not.toHaveURL(seasonQuery(second));
  await expect(page.locator("#section-menu-items")).toBeHidden();
  await expect(page.locator("#section-menu-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("html")).not.toHaveClass(/site-menu-open/);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe("hidden");
  // Cuộn nền phải dùng được lại (`scroll-behavior: smooth` nên ép `instant` để đo tức thì).
  const scrolling = await page.evaluate(() => {
    window.scrollTo({top: 0, behavior: "instant"});
    const before = window.scrollY;
    window.scrollTo({top: 240, behavior: "instant"});
    return {before, after: window.scrollY, room: document.scrollingElement.scrollHeight - window.innerHeight};
  });
  expect(scrolling.room).toBeGreaterThan(0);
  expect(scrolling.after).toBeGreaterThan(scrolling.before);

  await page.goForward();
  await expect(page).toHaveURL(seasonQuery(second));
  await expect(page.locator("#section-menu-items")).toBeHidden();
  await expect(page.locator("html")).not.toHaveClass(/site-menu-open/);

  // Đối chiếu lại kịch bản do URL sở hữu ở bề rộng desktop.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(season).toHaveValue(second);
  await page.goBack();
  await expect(season).toHaveValue(first);
});

test("rời trang bằng điều hướng khác tài liệu rồi quay lại không giữ lớp phủ hay khóa cuộn", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/doi-chuan/");
  await waitForBoot(page);
  await page.locator("#section-menu-toggle").click();
  await expect(page.locator("html")).toHaveClass(/site-menu-open/);

  await page.goto(LOOKUP_GROUP_PAGE);
  await waitForBoot(page);
  await page.goBack();
  await waitForBoot(page);

  await expect(page.locator("#section-menu-items")).toBeHidden();
  await expect(page.locator("#section-menu-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("html")).not.toHaveClass(/site-menu-open/);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe("hidden");
  // Cuộn nền phải dùng được lại (`scroll-behavior: smooth` nên ép `instant` để đo tức thì).
  const scrolling = await page.evaluate(() => {
    window.scrollTo({top: 0, behavior: "instant"});
    const before = window.scrollY;
    window.scrollTo({top: 240, behavior: "instant"});
    return {before, after: window.scrollY, room: document.scrollingElement.scrollHeight - window.innerHeight};
  });
  expect(scrolling.room).toBeGreaterThan(0);
  expect(scrolling.after).toBeGreaterThan(scrolling.before);
});

/* ---------- Vòng sửa Opus (P3-B1…B3, N1…N5) ---------- */

// Một test cho mỗi trang (kể cả bản zh/ja: nhãn nav và nhóm chuyển ngôn ngữ mỗi bản một độ rộng khác nhau);
// gộp chung một test thì trên runner CI vượt giới hạn 30 s.
for (const path of ["/", "/doi-chuan/", legacyRoute(teamsFixture[0].id), "/zh/", "/ja/", "/ja/doi-chuan/"]) {
  test(`menu thả Game neo phải và mọi panel nằm trong khung nhìn, không cuộn ngang: ${path}`, async ({ page }) => {
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.locator("#nav-toggle-game")).toBeVisible();
      const buttons = await page.locator(".site-nav [data-dropdown-button]").all();
      for (const button of buttons) {
        await button.click();
        const panel = page.locator(`#${await button.getAttribute("aria-controls")}`);
        await expect(panel).toBeVisible();
        const box = await panel.boundingBox();
        const viewport = await page.evaluate(() => document.documentElement.clientWidth);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport);
        expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
        await button.click();
      }
      // Nhóm Game neo theo mép phải nút (artboard LandingMenu: right 0, width 500).
      expect(await page.locator("#nav-toggle-game").evaluate((node) => node.closest("[data-dropdown]").classList.contains("nav-dropdown-game"))).toBe(true);
    }
  });
}

test("header 821–1279px dùng ☰ thay nav ngang; 1280px mọi nhãn nav một dòng", async ({ page }) => {
  for (const width of [821, 1024, 1180, 1279]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/doi-chuan/");
    await expect(page.locator(".site-nav")).toBeHidden();
    const toggle = page.locator("#section-menu-toggle");
    await expect(toggle).toBeVisible();
    const box = await toggle.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
    // Lớp phủ mở được, Escape đóng và trả focus về ☰.
    await toggle.click();
    await expect(page.locator("#section-menu-items")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#section-menu-items")).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("section-menu-toggle");
  }
  // 1280: nav ngang quay lại và mọi nhãn chỉ một hộp dòng.
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const path of ["/doi-chuan/", "/"]) {
    await page.goto(path);
    await expect(page.locator(".site-nav")).toBeVisible();
    const labels = page.locator(".site-nav .nav-tab");
    const count = await labels.count();
    expect(count).toBeGreaterThan(4);
    for (let index = 0; index < count; index += 1) {
      const lines = await labels.nth(index).evaluate((node) => {
        const textNode = [...node.childNodes].find((child) => child.nodeType === 3 && child.textContent.trim());
        const range = document.createRange();
        range.selectNodeContents(textNode ?? node);
        return range.getClientRects().length;
      });
      expect(lines).toBe(1);
    }
  }
});

test("resize 1024 → 1280 đóng lớp phủ mobile và mở khóa cuộn", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/doi-chuan/");
  await page.locator("#section-menu-toggle").click();
  await expect(page.locator("#section-menu-items")).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator("#section-menu-items")).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("visible");
  await expect(page.locator("#section-menu-toggle")).toBeHidden();
});

/** Tên mục và mô tả một dòng của mục (tagline trang mục bản zh). */
const SECTION_SHELL = [
  ["/doi-chuan/", "Đội chuẩn", "Cấu hình đội theo từng mùa", "按赛季整理的阵容配置"],
  ["/doi-khac/", "Đội khác", "Đội người chơi tổng hợp và đối chiếu", "玩家阵容汇总与对照"],
  ["/cung-ton/", "Cùng Tồn", "Các nhóm đội dùng cùng lúc", "可同时使用的阵容组合"],
  ["/khai-hoang/", "Khai hoang", "Hướng dẫn đánh đất theo từng đội", "按队伍整理的打地攻略"],
  ["/tra-cuu/", "Tra cứu", "Xem tướng, chiến pháp, trang bị, quân sư", "查看武将、战法、装备、军师"],
  ["/theo-doi-chieu-mo/", "Theo dõi chiêu mộ", "Mốc bảo hiểm 5★, nhiều tài khoản", "5★ 保底进度，支持多账号"],
  ["/soi-doi-tu-anh/", "Soi đội từ ảnh", "Đọc đội từ ảnh chụp màn hình", "从截图识别阵容"],
  ["/goi-y-doi-tu-kho/", "Gợi ý đội từ kho", "Tối đa 5 đội không trùng tài nguyên", "最多 5 队，武将战法不冲突"],
];

test("bản vi: logo chữ mang dòng phụ, không vẽ tagline; bản zh: tagline trang mục là mô tả của mục", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const recommendedDetail = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)]
    .map(([, location]) => new URL(location).pathname)
    .find((pathname) => /^\/doi-chuan\/[^/]+\/$/.test(pathname));
  for (const path of ["/", ...SECTION_SHELL.map(([path]) => path), recommendedDetail, "/khong-co-trang/"]) {
    await page.goto(path);
    await expect(page.locator(".site-header .brand-lockup-sub"), path).toHaveText("Game Tam Quốc Chí – Chiến Lược");
    await expect(page.locator(".tagline"), path).toHaveCount(0);
  }
  for (const [path, , , descriptionZh] of SECTION_SHELL) {
    await page.goto(`/zh${path}`);
    await expect(page.locator(".site-header .tagline"), path).toHaveText(descriptionZh);
  }
  await page.goto("/zh/");
  await expect(page.locator(".tagline")).toHaveCount(0);
});

test("320px bản zh: tagline một dòng, nằm gọn trong dải header và cắt bằng ellipsis", async ({ page }) => {
  const measure = (page) => page.evaluate(() => {
    const node = document.querySelector(".tagline");
    const tagline = node.getBoundingClientRect();
    const header = document.querySelector(".site-header").getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      taglineHeight: Math.round(tagline.height),
      taglineBottom: Math.round(tagline.bottom),
      headerBottom: Math.round(header.bottom),
      lineHeight: Number.parseFloat(style.lineHeight),
      overflow: style.overflow,
      textOverflow: style.textOverflow,
      whiteSpace: style.whiteSpace,
    };
  });
  await page.setViewportSize({ width: 320, height: 800 });
  for (const [path] of SECTION_SHELL) {
    await page.goto(`/zh${path}`);
    const measured = await measure(page);
    // Một hộp dòng duy nhất (chiều cao đúng một dòng) và không tràn khỏi dải header.
    expect(measured.taglineHeight, path).toBeLessThanOrEqual(measured.lineHeight + 1);
    expect(measured.taglineBottom, path).toBeLessThanOrEqual(measured.headerBottom);
    expect(measured.overflow, path).toBe("hidden");
    expect(measured.textOverflow, path).toBe("ellipsis");
    expect(measured.whiteSpace, path).toBe("nowrap");
    expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth), path).toBe(true);
  }
});

test("mục đang xem nổi bật: dòng menu mobile có aria-current và nút Công cụ trên trang công cụ", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/doi-khac/");
  await page.locator("#section-menu-toggle").click();
  const rowLook = (locator) => locator.evaluate((node) => {
    const row = getComputedStyle(node);
    const label = getComputedStyle(node.querySelector(".site-menu-label"));
    return [row.borderLeftWidth, row.borderLeftColor, row.backgroundColor, label.color, label.fontWeight].join("|");
  });
  const current = page.locator('#section-menu-items .site-menu-link[aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute("href", "/doi-khac/");
  expect(await rowLook(current)).not.toBe(await rowLook(page.locator('#section-menu-items .site-menu-link[href="/doi-chuan/"]')));

  await page.setViewportSize({ width: 1280, height: 800 });
  const toggleLook = (key) => page.locator(`#nav-toggle-${key}`).evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.borderBottomColor, style.color, style.fontWeight].join("|");
  });
  for (const path of ["/theo-doi-chieu-mo/", "/soi-doi-tu-anh/", "/goi-y-doi-tu-kho/"]) {
    await page.goto(path);
    expect(await toggleLook("cong-cu"), path).not.toBe(await toggleLook("game"));
  }
  await page.goto("/doi-chuan/");
  expect(await toggleLook("cong-cu")).toBe(await toggleLook("game"));
});

/** Tên nút đổi giao diện nói hành động sẽ xảy ra, theo theme đang bật (không dùng aria-pressed). */
const THEME_ACTION = {
  vi: { light: "Chuyển sang giao diện tối", dark: "Chuyển sang giao diện sáng" },
  zh: { light: "切换到深色模式", dark: "切换到浅色模式" },
};

/** Icon đang hiện của một nút đổi giao diện: "moon" hoặc "sun" (icon kia bị ẩn bằng CSS theo `html[data-theme]`). */
const visibleThemeIcons = (page, id) => page.locator(`${id} svg`).evaluateAll((icons) =>
  icons.filter((icon) => getComputedStyle(icon).display !== "none").map((icon) => icon.dataset.themeIcon));

for (const [locale, path] of [["vi", "/doi-chuan/"], ["zh", "/zh/doi-chuan/"]]) {
  test(`nút giao diện (${locale}): theme sáng hiện mặt trăng, tối hiện mặt trời, tên nói hành động sẽ làm`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(path);
    const expectToggles = async (theme) => {
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      // Nút trong menu mobile nằm trong hộp thoại đang ẩn nên đọc nhãn thay cho tên truy cập.
      await expect(page.locator("#theme-toggle")).toHaveAccessibleName(THEME_ACTION[locale][theme]);
      for (const id of ["#theme-toggle", "#theme-toggle-menu"]) {
        const toggle = page.locator(id);
        await expect(toggle).toHaveAttribute("aria-label", THEME_ACTION[locale][theme]);
        await expect(toggle).toHaveAttribute("title", THEME_ACTION[locale][theme]);
        await expect(toggle).not.toHaveAttribute("aria-pressed", /.*/);
        expect(await visibleThemeIcons(page, id), `${id} (${theme})`).toEqual([theme === "dark" ? "sun" : "moon"]);
      }
    };
    await expectToggles("light");
    await page.locator("#theme-toggle").click();
    await expectToggles("dark");
    await page.reload();
    await expectToggles("dark");
  });
}

test("icon nút giao diện theo theme mà không cần JS của trang (không nháy icon khi tải)", async ({ browser }) => {
  // Chỉ script chặn nháy inline trong <head> chạy; mọi module JS bị chặn nên icon phải do CSS quyết định.
  const context = await browser.newContext({ colorScheme: "dark" });
  await context.route("**/js/**", (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/doi-chuan/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await visibleThemeIcons(page, "#theme-toggle")).toEqual(["sun"]);
  await context.close();
});

test("không có JavaScript: trang mục có h1 tên mục; trang đội dựng sẵn không đòi JavaScript, ba mục công cụ vẫn nói cần JavaScript; có JavaScript chỉ một h1", async ({ browser, baseURL, page }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  // Trang dựng sẵn chỉ cần HTML: chờ DOMContentLoaded, không chờ 60 ảnh chân dung ở host ngoài.
  const nojs = await context.newPage();
  const cases = [...SECTION_SHELL.map(([path, label]) => [path, label]), [LOOKUP_GROUP_PAGE, "Tướng"]];
  // Bốn mục đội và Tra cứu dựng nội dung lúc build; chỉ ba công cụ còn cần JavaScript.
  const prerenderedPaths = ["/doi-chuan/", "/doi-khac/", "/cung-ton/", "/khai-hoang/"];
  for (const [path, label] of cases) {
    const prerendered = path.startsWith(LOOKUP_HUB) || prerenderedPaths.includes(path);
    await nojs.goto(new URL(path, baseURL).href, { waitUntil: "domcontentloaded" });
    await expect(nojs.locator("h1"), path).toHaveCount(1);
    await expect(nojs.locator("h1"), path).toHaveText(label);
    await expect(nojs.locator("main p").filter({ hasText: "JavaScript" }), path).toHaveCount(prerendered ? 0 : 1);

    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1").first(), path).toBeVisible();
    await expect(page.locator("h1"), path).toHaveCount(1);
  }
  await nojs.goto(new URL(LOOKUP_GROUP_PAGE, baseURL).href, { waitUntil: "domcontentloaded" });
  await expect(nojs.locator("#section-lookup [data-lookup-id]")).toHaveCount(HEROES_TOTAL);
  await expect(nojs.locator("#section-lookup .lookup-card").first()).toBeVisible();
  await nojs.goto(new URL(LOOKUP_HUB, baseURL).href, { waitUntil: "domcontentloaded" });
  await expect(nojs.locator("#section-lookup a.lookup-hub-card")).toHaveCount(8);
  await context.close();
});

test("khối phạm vi mùa là nhóm có tên 'Phạm vi đội hình'", async ({ page }) => {
  for (const path of ["/doi-chuan/", "/cung-ton/"]) {
    await page.goto(path);
    await expect(page.getByRole("group", { name: "Phạm vi đội hình", includeHidden: true }), path).toHaveCount(1);
  }
});

test("trang 404 có lề trang như header và footer chạm đáy khung nhìn", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/khong-co-trang/");
  const desktop = await page.evaluate(() => {
    const card = document.querySelector(".detail-state").getBoundingClientRect();
    const brand = document.querySelector(".brand").getBoundingClientRect();
    const footer = document.querySelector(".site-footer").getBoundingClientRect();
    return { cardLeft: Math.round(card.left), brandLeft: Math.round(brand.left), footerBottom: Math.round(footer.bottom), viewport: window.innerHeight };
  });
  expect(desktop.cardLeft).toBe(desktop.brandLeft);
  expect(desktop.footerBottom).toBeGreaterThanOrEqual(desktop.viewport - 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/khong-co-trang/");
  const mobile = await page.evaluate(() => document.querySelector(".detail-state").getBoundingClientRect().left);
  expect(mobile).toBeGreaterThanOrEqual(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
});

test("shell: Landing một h1, trang chi tiết đánh dấu mục cha là aria-current=true, không còn aria-haspopup", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".brand .site-title")).toHaveJSProperty("tagName", "SPAN");
  await expect(page.locator("[aria-haspopup]")).toHaveCount(0);
  const detail = `/doi-khac/${encodeURIComponent(routeHandles.legacy[teamsFixture[0].id])}/`;
  await page.goto(detail);
  const parent = page.locator('.quick-nav a[data-section="team-khac"]');
  await expect(parent).toHaveAttribute("aria-current", "true");
  await expect(page.locator('.quick-nav a[aria-current="page"], .site-nav a[aria-current="page"]')).toHaveCount(0);
  await expect(page.locator("[aria-haspopup]")).toHaveCount(0);
  // Trang mục vẫn là "page" — không đổi hành vi cũ.
  await page.goto("/doi-khac/");
  await expect(page.locator('.quick-nav a[data-section="team-khac"]')).toHaveAttribute("aria-current", "page");
});
