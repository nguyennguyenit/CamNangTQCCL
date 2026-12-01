import { expect, test } from "@playwright/test";
import { holdBoot } from "./helpers/boot.mjs";
import { CLOUD_STORAGE_KEY, ROSTER_SCAN_KEY, cloudCacheOf, rosterOfFirstTeam } from "./helpers/roster-fixture.mjs";

// Khung bộ lọc của /doi-chuan/ và /doi-khac/ do build phát sẵn (ô chọn mùa, thanh công cụ, sidebar lọc có chip đã đếm). Spec này khóa
// hai điều bằng cách giữ `js/app.js` lại (bản dựng sẵn thuần), đo, thả app.js, chờ boot rồi đo lại:
//   1. Bố cục không nhảy: thẻ đội đầu tiên (và sidebar ở desktop) giữ nguyên x, y, width; thanh công cụ giữ nguyên chiều cao (≤1px).
//   2. Khung dựng sẵn là đúng khung client dựng: `.reference-head` và `.reference-results` trước và sau boot bằng nhau ở trạng thái mặc định.
//
// Thanh kho (`.reference-roster-bar`, #181) của Đội chuẩn có sẵn chỗ trong bản dựng sẵn (`data-state="prepaint"`) ở CẢ HAI trường hợp:
//   - khách (kho trống): khối dẫn nhập kho hiện ngay trong bản dựng sẵn; boot thay nó bằng thanh thật cùng dạng;
//   - máy có kho: script bảo vệ đoán có kho, bản dựng sẵn giữ khung của thanh có kho; kho và từ điển tải xong thì thanh thật thay vào,
//     kể cả khi URL có `?kho=`/`?xep=` (danh sách lọc/sắp lại, huy hiệu số lọc của nút "Bộ lọc" hiện trên mobile).
// Thanh kho hiện ra không được làm thẻ đầu lệch ở trục nào quá 1px, và chỗ bản dựng sẵn giữ phải bằng chiều cao tự nhiên của thanh thật
// (không phình rồi được `min-height` giữ lại). Đội khác không có thanh kho.

const TOLERANCE = 1;
const PAGES = [["/doi-chuan/", "Đội chuẩn"], ["/doi-khac/", "Đội khác"]];
const LOCALES = [["vi", ""], ["zh", "/zh"], ["ja", "/ja"]];
const VIEWPORTS = [["desktop 1440", { width: 1440, height: 900 }], ["mobile 390", { width: 390, height: 844 }]];

/**
 * Chuẩn bị đo, chạy giống hệt trước MỖI lần đo (font và CSS chưa xong làm lệch vài px, không phải lỗi bố cục):
 *   1. stylesheet đã áp (`link.sheet` khác null);
 *   2. ép layout, rồi nạp đúng font đã tính (computed) của chữ trong thẻ, sidebar và thanh công cụ;
 *   3. `document.fonts.ready`, rồi đọc trong `requestAnimationFrame`.
 * Trả toạ độ theo hệ của tài liệu (không phụ thuộc vị trí cuộn).
 */
async function measure(page, { sidebar }) {
  await page.waitForFunction(() => document.querySelector('link[href="/css/styles.css"]')?.sheet != null);
  expect(await page.evaluate(() => document.querySelector('link[href="/css/styles.css"]')?.sheet != null), "styles.css phải áp xong trước khi đo").toBe(true);
  return page.evaluate(async (withSidebar) => {
    void document.documentElement.offsetHeight;
    const wanted = new Map();
    const want = (node, text) => {
      const trimmed = text.replace(/\s+/g, " ").trim();
      if (!trimmed) return;
      const style = getComputedStyle(node);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      wanted.set(font, `${wanted.get(font) ?? ""} ${trimmed}`);
    };
    for (const selector of [".reference-team-card", ".reference-filters", ".reference-toolbar"]) {
      const root = document.querySelector(selector);
      if (!root) continue;
      for (const node of [root, ...root.querySelectorAll("*")]) {
        want(node, [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE).map((child) => child.textContent).join(""));
        if (node.placeholder) want(node, node.placeholder);
      }
    }
    await Promise.all([...wanted].map(([font, text]) => document.fonts.load(font, text)));
    await document.fonts.ready;
    return new Promise((resolve) => requestAnimationFrame(() => {
      const rect = (node) => {
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return { x: box.left + window.scrollX, y: box.top + window.scrollY, width: box.width, height: box.height };
      };
      const bar = document.querySelector(".reference-roster-bar");
      const barShown = bar && !bar.hidden && getComputedStyle(bar).display !== "none";
      // Phần đang hiện của thanh (khung giữ chỗ có cả hai dạng; nhóm bị CSS ẩn thì không có hộp).
      const shown = (selector) => [...bar.querySelectorAll(selector)].find((node) => node.getClientRects().length > 0) ?? null;
      const height = (selector) => shown(selector)?.getBoundingClientRect().height ?? 0;
      // Chiều cao tự nhiên: bỏ tạm `min-height` giữ chỗ (nếu có) rồi đo thanh và các phần của nó, trả lại ngay trong cùng frame.
      const natural = () => {
        const saved = bar.style.minHeight;
        bar.style.minHeight = "";
        const box = {
          height: bar.getBoundingClientRect().height,
          // Dòng mang số kho (câu ráp được, chú giải, nguồn kho): số giữ chỗ ba chữ số có thể làm chúng xuống dòng nhiều hơn số thật.
          countLines: height(".reference-roster-summary") + height(".roster-legend") + height(".roster-source"),
          // Phần không phụ thuộc số: cột tóm tắt (bề rộng) và cụm nút lọc/sắp (chiều cao).
          summaryWidth: shown(".roster-summary-block")?.getBoundingClientRect().width ?? null,
          controls: height(".reference-roster-controls"),
        };
        bar.style.minHeight = saved;
        return box;
      };
      resolve({
        card: rect(document.querySelector("[data-reference-key]")),
        sidebar: withSidebar ? rect(document.querySelector(".reference-filters")) : null,
        toolbar: rect(document.querySelector(".reference-toolbar")),
        bar: barShown ? { height: bar.getBoundingClientRect().height, natural: natural(), state: bar.dataset.state ?? null } : null,
        scrollY: window.scrollY,
      });
    }));
  }, sidebar);
}

/**
 * `outerHTML` của `.reference-head` và `.reference-results` sau khi bỏ những khác biệt có chủ đích giữa bản dựng sẵn và bản sau boot:
 * con của danh sách và của thanh kho (client vẽ lại), dấu chữ ký `data-ssr-signature` của danh sách (client gỡ khi nhận lại),
 * `hidden`/`data-state` của thanh kho, và `disabled`/`aria-disabled` của điều khiển (khung dựng sẵn bị khoá tới khi gắn sự kiện).
 */
const shellHtml = (page) => page.evaluate(() => {
  const strip = (root) => {
    for (const view of root.querySelectorAll(".reference-view")) {
      view.replaceChildren();
      view.removeAttribute("data-ssr-signature");
    }
    for (const bar of root.querySelectorAll(".reference-roster-bar")) {
      bar.replaceChildren();
      bar.removeAttribute("hidden");
      bar.removeAttribute("data-state");
    }
    for (const control of root.querySelectorAll("[disabled], [aria-disabled]")) {
      control.removeAttribute("disabled");
      control.removeAttribute("aria-disabled");
    }
    return root.outerHTML;
  };
  const take = (selector) => {
    const node = document.querySelector(selector);
    return node ? strip(node.cloneNode(true)) : null;
  };
  return { head: take(".reference-head"), results: take(".reference-results") };
});

/** Dấu trạng thái do script bảo vệ / app.js gắn lên mount (`data-ssr-source` là pin, không phải dấu trạng thái). */
const mountMarks = (page) => page.evaluate(() => {
  const mount = document.querySelector("#section-team-chuan, #section-team-khac");
  return mount.getAttributeNames().filter((name) => name.startsWith("data-ssr-") && name !== "data-ssr-source");
});

/** Chỗ khác nhau đầu tiên của hai chuỗi, đủ ngữ cảnh để đọc lỗi; null khi bằng nhau. */
function firstDifference(before, after) {
  if (before === after) return null;
  let at = 0;
  while (before[at] === after[at]) at += 1;
  return { at, before: before.slice(Math.max(0, at - 100), at + 160), after: after.slice(Math.max(0, at - 100), at + 160) };
}

/**
 * Các khẳng định chung cho hai lần đo; `rosterBar`: trang có thanh kho (Đội chuẩn: có sẵn chỗ trong bản dựng sẵn và hiện sau boot) hay
 * không (Đội khác). Thẻ đầu không được lệch ở trục nào quá `TOLERANCE`, kể cả khi thanh kho hiện ra (#181); thanh công cụ (số đội đổi
 * khi kho tới và lọc `kho`) không được đổi cao. Chỗ bản dựng sẵn giữ cho thanh kho so với chiều cao TỰ NHIÊN của thanh thật (bỏ
 * `min-height`): không được thấp hơn (thanh thật sẽ đẩy danh sách), và chỉ được cao hơn đúng phần các dòng mang số kho xuống dòng thêm vì
 * số giữ chỗ ba chữ số; cột tóm tắt và cụm nút lọc/sắp phải y hệt (bố cục của thanh không được theo số giữ chỗ hay ghi chú sắp).
 * Thanh dẫn (chưa có kho) không mang số nên phải bằng đúng.
 * Dùng `expect.soft` để một lần chạy báo đủ mọi chỗ lệch (x, y, width, sidebar, DOM) thay vì dừng ở chỗ đầu tiên.
 */
function expectStableLayout(label, before, after, { rosterBar, sidebar }) {
  const dx = after.card.x - before.card.x;
  const dy = after.card.y - before.card.y;
  const dWidth = after.card.width - before.card.width;
  expect.soft(Math.abs(dx), `${label}: thẻ đầu lệch ngang ${dx}px`).toBeLessThanOrEqual(TOLERANCE);
  expect.soft(Math.abs(dy), `${label}: thẻ đầu lệch dọc ${dy}px`).toBeLessThanOrEqual(TOLERANCE);
  expect.soft(Math.abs(dWidth), `${label}: thẻ đầu đổi rộng ${dWidth}px`).toBeLessThanOrEqual(TOLERANCE);
  const dToolbar = after.toolbar.height - before.toolbar.height;
  expect.soft(Math.abs(dToolbar), `${label}: thanh công cụ đổi cao ${dToolbar}px`).toBeLessThanOrEqual(TOLERANCE);
  if (rosterBar) {
    expect.soft(after.bar, `${label}: thanh kho phải hiện sau boot`).not.toBeNull();
    if (before.bar && after.bar) {
      const prepaint = before.bar.natural;
      const real = after.bar.natural;
      const overshoot = prepaint.height - real.height;
      const fromCounts = prepaint.countLines - real.countLines;
      const facts = `chỗ giữ sẵn ${prepaint.height}px, thanh thật cao tự nhiên ${real.height}px, dòng mang số kho cao hơn ${fromCounts}px`;
      expect.soft(overshoot, `${label}: chỗ giữ sẵn thấp hơn thanh thật (${facts})`).toBeGreaterThanOrEqual(-TOLERANCE);
      expect.soft(overshoot, `${label}: chỗ giữ sẵn phình ngoài các dòng mang số kho (${facts})`).toBeLessThanOrEqual(Math.max(0, fromCounts) + TOLERANCE);
      if (after.bar.state === "ready") {
        expect.soft(Math.abs(prepaint.summaryWidth - real.summaryWidth), `${label}: cột tóm tắt rộng ${prepaint.summaryWidth}px ở chỗ giữ sẵn, ${real.summaryWidth}px ở thanh thật`).toBeLessThanOrEqual(TOLERANCE);
        expect.soft(Math.abs(prepaint.controls - real.controls), `${label}: cụm nút lọc/sắp cao ${prepaint.controls}px ở chỗ giữ sẵn, ${real.controls}px ở thanh thật`).toBeLessThanOrEqual(TOLERANCE);
      }
    }
  } else {
    expect.soft(after.bar, `${label}: Đội khác không có thanh kho`).toBeNull();
  }
  if (sidebar) {
    for (const key of ["x", "y", "width", "height"]) {
      const delta = after.sidebar[key] - before.sidebar[key];
      expect.soft(Math.abs(delta), `${label}: sidebar lọc lệch ${key} ${delta}px`).toBeLessThanOrEqual(TOLERANCE);
    }
  }
}

for (const [locale, prefix] of LOCALES) {
  for (const [path, name] of PAGES) {
    for (const [viewport, size] of VIEWPORTS) {
      test(`${name} ${locale} ${viewport}px${path === "/doi-chuan/" ? ", khách (thanh kho #181)" : ""}: khung dựng sẵn không làm bố cục nhảy khi boot và khớp DOM bản client`, async ({ page }) => {
        const label = `${prefix}${path} @${size.width}`;
        await page.setViewportSize(size);
        const release = await holdBoot(page, `${prefix}${path}`);
        expect(await page.locator(".reference-results").count(), `${label}: bản dựng sẵn phải mang khung lọc (.reference-results)`).toBe(1);
        const beforeHtml = await shellHtml(page);
        expect(await mountMarks(page), `${label}: trạng thái mặc định không có dấu trạng thái trước boot`).toEqual([]);
        const sidebar = size.width >= 1024;
        const before = await measure(page, { sidebar });
        if (sidebar) expect(before.sidebar?.width ?? 0, `${label}: sidebar dựng sẵn phải có chỗ ở desktop`).toBeGreaterThan(0);

        release();
        await expect(page.locator("body")).toHaveAttribute("data-boot", "ready");
        // Khách: thanh kho thật (kho trống) hiện ngay sau boot (phiên giả trả null); chờ nó thay bản dựng sẵn rồi mới đo lại.
        if (path === "/doi-chuan/") await expect(page.locator(".reference-roster-bar")).toHaveAttribute("data-state", "empty");
        const after = await measure(page, { sidebar });
        const afterHtml = await shellHtml(page);
        expect.soft(await mountMarks(page), `${label}: boot xong không còn dấu trạng thái`).toEqual([]);

        expectStableLayout(label, before, after, { rosterBar: path === "/doi-chuan/", sidebar });
        expect.soft(firstDifference(beforeHtml.head, afterHtml.head), `${label}: .reference-head sau boot khác bản dựng sẵn`).toBeNull();
        expect.soft(firstDifference(beforeHtml.results, afterHtml.results), `${label}: .reference-results sau boot khác bản dựng sẵn`).toBeNull();
      });
    }
  }
}

// Máy có kho hoặc đã đăng nhập (cũng thuộc #181, như khách): thanh kho thật hiện khi kho (và từ điển) tải xong, vào chỗ bản dựng sẵn đã
// giữ; URL có `?kho=`/`?xep=` thì danh sách còn lọc/sắp lại, số đội và huy hiệu số lọc đổi lúc đó. Ma trận ngôn ngữ × viewport × nguồn
// kho (kho trên máy của khách, kho tài khoản, đã đăng nhập nhưng chưa có kho) × `kho`/`xep` (cả hai cùng lúc).

const USER = { id: "u-alice", name: "Alice", role: "user" };
const SOURCES = ["local", "cloud", "signed"];
const QUERIES = ["", "?kho=rap-duoc", "?xep=de-rap", "?kho=rap-duoc&xep=de-rap"];

/** Ghi kho / phiên của nguồn `source` trước khi trang chạy; trả trạng thái thanh kho thật khi kho tới. */
async function seedSource(page, source) {
  const roster = rosterOfFirstTeam();
  expect(roster.ownedHeroes.length, "kho giả phải có tướng").toBeGreaterThan(0);
  if (source === "local") {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [ROSTER_SCAN_KEY, JSON.stringify(roster)]);
    return "ready";
  }
  await page.route("**/api/me", (route) => route.fulfill({ json: { user: USER } }));
  const cloud = source === "cloud" ? JSON.stringify(cloudCacheOf(roster, USER.id)) : null;
  await page.addInitScript(([key, value]) => {
    localStorage.setItem("tqccl:community-session", "1");
    if (value) localStorage.setItem(key, value);
  }, [CLOUD_STORAGE_KEY, cloud]);
  return cloud ? "ready" : "empty";
}

for (const [locale, prefix] of LOCALES) {
  for (const [viewport, size] of VIEWPORTS) {
    for (const source of SOURCES) {
      for (const query of QUERIES) {
        test(`Đội chuẩn ${locale} ${viewport}px, ${source}${query ? ` ${query}` : ""} (thanh kho #181): thanh kho thật vào đúng chỗ giữ sẵn`, async ({ page }) => {
          const label = `${prefix}/doi-chuan/${query} ${source} @${size.width}`;
          const ready = await seedSource(page, source);
          await page.setViewportSize(size);
          const release = await holdBoot(page, `${prefix}/doi-chuan/${query}`);
          expect(await page.locator(".reference-results").count(), `${label}: bản dựng sẵn phải mang khung lọc (.reference-results)`).toBe(1);
          const sidebar = size.width >= 1024;
          const before = await measure(page, { sidebar });
          expect(before.bar?.state, `${label}: bản dựng sẵn có thanh kho giữ chỗ`).toBe("prepaint");
          release();
          await expect(page.locator("body")).toHaveAttribute("data-boot", "ready");
          await expect(page.locator(".reference-roster-bar")).toHaveAttribute("data-state", ready);
          const after = await measure(page, { sidebar });
          expectStableLayout(label, before, after, { rosterBar: true, sidebar });
        });
      }
    }
  }
}

// Chỗ giữ (`min-height` bằng chiều cao bản dựng sẵn) chỉ che lần thanh thật thay bản dựng sẵn đầu tiên. Kho được trao lại (trang trả về
// từ bfcache) hay viewport đổi rộng thì thanh về chiều cao tự nhiên. Bản dựng sẵn bị ép cao hơn thanh thật để chắc chắn có chỗ giữ.

const RESERVED = 480;

/** `min-height` inline và chiều cao hiện tại / tự nhiên của thanh kho. */
const barBox = (page) => page.evaluate(() => {
  const bar = document.querySelector(".reference-roster-bar");
  const height = bar.getBoundingClientRect().height;
  const saved = bar.style.minHeight;
  bar.style.minHeight = "";
  const natural = bar.getBoundingClientRect().height;
  bar.style.minHeight = saved;
  return { minHeight: saved, height, natural };
});

/** Máy có kho local ở viewport `size`, bản dựng sẵn của thanh kho cao `RESERVED`px: boot xong thì thanh thật đang giữ đúng chỗ đó. */
async function bootWithReservation(page, size) {
  await seedSource(page, "local");
  await page.setViewportSize(size);
  const release = await holdBoot(page, "/doi-chuan/");
  await page.addStyleTag({ content: `.reference-roster-bar[data-state="prepaint"] { min-height: ${RESERVED}px; }` });
  const before = await measure(page, { sidebar: false });
  release();
  await expect(page.locator("body")).toHaveAttribute("data-boot", "ready");
  await expect(page.locator(".reference-roster-bar")).toHaveAttribute("data-state", "ready");
  const after = await measure(page, { sidebar: false });
  expect(Math.abs(after.card.y - before.card.y), "lần thay bản dựng sẵn đầu tiên: thẻ đầu không lệch").toBeLessThanOrEqual(TOLERANCE);
  const box = await barBox(page);
  expect(box.natural, "thanh thật phải thấp hơn chỗ giữ ép cao để test có nghĩa").toBeLessThan(RESERVED - TOLERANCE);
  expect(Math.abs(box.height - RESERVED), "thanh thật giữ chỗ của bản dựng sẵn").toBeLessThanOrEqual(TOLERANCE);
}

const firePersistedPageshow = (page) => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));

test("Đội chuẩn 390px: trả về từ bfcache, kho đã xoá ở tab khác: thanh dẫn nhập kho có chiều cao tự nhiên, không giữ chỗ cũ", async ({ page }) => {
  await bootWithReservation(page, { width: 390, height: 844 });
  await page.evaluate((key) => localStorage.removeItem(key), ROSTER_SCAN_KEY);
  await firePersistedPageshow(page);
  await expect(page.locator(".reference-roster-bar")).toHaveAttribute("data-state", "empty");
  const box = await barBox(page);
  expect(box.minHeight, "thanh dẫn không mang chỗ giữ của thanh có kho").toBe("");
  expect(Math.abs(box.height - box.natural)).toBeLessThanOrEqual(TOLERANCE);
});

test("Đội chuẩn 390px: trả về từ bfcache, kho vẫn còn: thanh có kho vẽ lại với chiều cao tự nhiên", async ({ page }) => {
  await bootWithReservation(page, { width: 390, height: 844 });
  await firePersistedPageshow(page);
  // Kho được hỏi lại: thanh ẩn (`undefined`) rồi vẽ lại khi kho tới.
  await expect(page.locator(".reference-roster-bar")).toHaveAttribute("data-state", "ready");
  await expect.poll(async () => (await barBox(page)).minHeight, "thanh vẽ lại không mang chỗ giữ cũ").toBe("");
});

test("Đội chuẩn: đổi viewport 390px → 1440px sau boot: thanh kho về chiều cao tự nhiên của bố cục mới", async ({ page }) => {
  await bootWithReservation(page, { width: 390, height: 844 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => (await barBox(page)).minHeight, "đổi viewport gỡ chỗ giữ").toBe("");
  const box = await barBox(page);
  expect(Math.abs(box.height - box.natural)).toBeLessThanOrEqual(TOLERANCE);
});
