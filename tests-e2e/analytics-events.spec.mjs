import { expect, test } from '@playwright/test';
import { dataLayerEntries, PRODUCTION_ORIGIN, routeProductionHost, seedConsent } from './helpers/production-host.mjs';
import { gotoBooted } from './helpers/boot.mjs';
import { TURNSTILE_STUB, WORKER_ROUTE, analyzeFixture, editorCell, transparentPng } from './helpers/analyze-fixture.mjs';
import { readFileSync } from 'node:fs';
import { buildSeasonCandidates } from '../js/roster-season-candidates.js';
import { DONATE_LINKS, activeDonateLinks, donateLinkAttributes } from '../src/lib/donate-links.ts';
import { DONATE_LINK_FIXTURE } from './fixtures/donate-links-fixture.mjs';
import { renderDonateLinksAstro } from './helpers/render-donate-links.mjs';

/**
 * Sự kiện GA4 tùy chỉnh (js/analytics.js `track`): feedback/donate mở hộp thoại, Tra cứu (search có debounce, chọn hồ sơ),
 * lọc ở /doi-chuan/ (mùa, kiểu hiển thị, chip). `track` chỉ gửi trên host sản xuất nên trang chạy dưới `https://tqccl.com`
 * (helper route về server preview, chặn mạng GA). Ta chỉ đọc `window.dataLayer`, nơi `gtag('event', tên, tham số)` để lại
 * một Arguments `['event', tên, tham số]`. Lựa chọn đồng ý ghi sẵn là `denied` để thanh đồng ý không che nút ở footer.
 */
const ALLOWED_PARAM_KEYS = new Set([
  'step', 'season', 'team_count', 'search_term', 'lookup_group', 'content_type', 'content_id', 'source', 'method',
  'action', 'kind', 'filter', 'filter_value',
]);

async function openProductionHost(page, context, baseURL, path, consent = 'denied') {
  await routeProductionHost(context, baseURL);
  await seedConsent(context, consent);
  await gotoBooted(page, `${PRODUCTION_ORIGIN}${path}`);
}

/** Mọi `gtag('event', …)` tuỳ chỉnh đã vào dataLayer, theo thứ tự (bỏ `page_view` do loader gửi kèm URL đầy đủ). */
const events = async (page) =>
  (await dataLayerEntries(page)).filter((entry) => entry[0] === 'event' && entry[1] !== 'page_view').map(([, name, params]) => ({ name, params: params ?? {} }));

const eventsNamed = async (page, name) => (await events(page)).filter((event) => event.name === name);

/** Tham số chỉ có enum/id công khai: đúng khóa của hợp đồng, giá trị chuỗi/số/boolean, không có dấu hiệu email. */
async function expectNoPii(page) {
  for (const { name, params } of await events(page)) {
    for (const [key, value] of Object.entries(params)) {
      expect(ALLOWED_PARAM_KEYS.has(key), `${name}.${key} không thuộc hợp đồng`).toBe(true);
      expect(['string', 'number', 'boolean']).toContain(typeof value);
      expect(String(value)).not.toMatch(/@|https?:\/\//u);
    }
  }
}

test('hộp thoại Góp ý và Ủng hộ mở thì báo feedback.open / feedback.donate_open', async ({ page, context, baseURL }) => {
  await openProductionHost(page, context, baseURL, '/tra-cuu/tuong/');
  expect(await eventsNamed(page, 'feedback')).toEqual([]);

  const feedbackButton = page.locator('[data-feedback-open]');
  await expect(feedbackButton).toBeVisible();
  await feedbackButton.click();
  await expect(page.locator('#feedback-dialog')).toBeVisible();
  expect(await eventsNamed(page, 'feedback')).toEqual([{ name: 'feedback', params: { action: 'open', kind: 'feature' } }]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#feedback-dialog')).toBeHidden();

  const donateButton = page.locator('[data-donate-open]');
  await expect(donateButton).toBeVisible();
  await donateButton.click();
  await expect(page.locator('#donate-dialog')).toBeVisible();
  const feedbackEvents = await eventsNamed(page, 'feedback');
  expect(feedbackEvents.at(-1)).toEqual({ name: 'feedback', params: { action: 'donate_open' } });
  expect(feedbackEvents).toHaveLength(2);
  await expectNoPii(page);
});

test('Soi đội: scan_team báo submit khi Worker trả kết quả hợp lệ và confirm kèm mùa khi đối chiếu (#159)', async ({ page, context, baseURL }) => {
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({ contentType: 'application/javascript', body: TURNSTILE_STUB }));
  await page.route('**/api/scan-stats', (route) => route.fulfill({ status: 201, json: { ok: true } }));
  await openProductionHost(page, context, baseURL, '/soi-doi-tu-anh/');
  const fixture = await analyzeFixture(page);
  await page.route(WORKER_ROUTE, (route) => route.fulfill({ json: { screen: 'teamDetail', sides: [{ side: 'left', heroes: fixture.reads }] } }));
  expect(await eventsNamed(page, 'scan_team')).toEqual([]);

  const section = page.locator('#section-analyze');
  await section.locator('input[type=file]').setInputFiles({ name: 'doi-hinh.png', mimeType: 'image/png', buffer: transparentPng });
  await section.getByRole('button', { name: 'Soi đội', exact: true }).click();
  await expect(section.locator('.ana-editor')).toBeVisible();
  expect(await eventsNamed(page, 'scan_team')).toEqual([{ name: 'scan_team', params: { step: 'submit' } }]);

  // Hai ô cần xác nhận (một tướng không chắc, một chiến pháp không rõ) rồi mới đối chiếu được.
  const unsureCell = editorCell(section, fixture.unsureIndex, 0);
  await unsureCell.getByRole('button', { name: fixture.labels[fixture.unsureIndex][0], exact: true }).click();
  const unknownCell = editorCell(section, 0, 2);
  await unknownCell.locator('input').fill(fixture.labels[0][2]);
  await unknownCell.locator('input').press('Tab');
  const compare = section.getByRole('button', { name: 'Đối chiếu', exact: true });
  await expect(compare).toBeEnabled();
  await compare.click();
  await expect(section.locator('.ana-group-standard .ana-team-row').first()).toBeVisible();
  expect(await eventsNamed(page, 'scan_team')).toEqual([
    { name: 'scan_team', params: { step: 'submit' } },
    { name: 'scan_team', params: { step: 'confirm', season: fixture.season } },
  ]);
  await expectNoPii(page);
});

test('Gợi ý đội: suggest_teams chỉ báo khi người dùng bấm Gợi ý, kèm mùa và số đội gợi ý (#159)', async ({ page, context, baseURL }) => {
  // Kho đã xác nhận: đủ tướng và chiến pháp của một Đội chuẩn mùa mặc định, nên có ít nhất một đội gợi ý.
  const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
  const { generationId } = read('src/data/recommended-reference/current.json');
  const { records } = read(`src/data/recommended-reference/${generationId}/index.json`);
  const { defaultSourceSeasonId } = read(`src/data/recommended-reference/${generationId}/seasons.json`);
  const season = buildSeasonCandidates(records, defaultSourceSeasonId, { heroesDict: read('data/heroes-dict.json'), tacticsDict: read('data/tactics.json') });
  const team = season.teams.find((item) => item.heroes.length === 3 && item.heroes.every((hero) => !hero.name.includes('/')));
  expect(team, 'cần một Đội chuẩn 3 tướng của mùa mặc định').toBeTruthy();
  const heroes = team.heroes.map((hero) => hero.name);
  const tactics = team.heroes.flatMap((hero) => hero.tactics.filter((tactic) => !tactic.unresolved).map((tactic) => tactic.name));
  await context.addInitScript((state) => {
    if (localStorage.getItem('tqccl.rosterRecommend.scanState.v1') === null) localStorage.setItem('tqccl.rosterRecommend.scanState.v1', JSON.stringify(state));
  }, { ownedHeroes: heroes.map((name) => ({ name })), ownedTactics: tactics.map((name) => ({ name })), lockedTeams: [], confirmed: true, updatedAt: '2026-11-18T00:00:00.000Z' });
  await openProductionHost(page, context, baseURL, '/goi-y-doi-tu-kho/');
  const section = page.locator('#section-roster-recommend');
  await expect(section.getByLabel('Mùa bạn đang chơi')).toBeEnabled();
  expect(await eventsNamed(page, 'suggest_teams')).toEqual([]);

  await section.getByRole('button', { name: 'Gợi ý 5 đội', exact: true }).click();
  await expect(section.locator('#roster-list-title')).toBeVisible();
  const events = await eventsNamed(page, 'suggest_teams');
  expect(events).toHaveLength(1);
  expect(events[0].params.season).toBe(await section.getByLabel('Mùa bạn đang chơi').inputValue());
  expect(Number.isInteger(events[0].params.team_count)).toBe(true);
  expect(events[0].params.team_count).toBeGreaterThanOrEqual(0);
  expect(Object.keys(events[0].params).sort()).toEqual(['season', 'team_count']);
  await expectNoPii(page);
});

test('bấm link trang ủng hộ ngoài site báo feedback.donate_link kèm nền tảng', async ({ page, context, baseURL }) => {
  test.skip(DONATE_LINKS.length === 0, 'Chưa khai báo link Ko-fi/Zypage trong src/lib/donate-links.ts');
  await openProductionHost(page, context, baseURL, '/tra-cuu/tuong/');
  await page.locator('[data-donate-open]').click();
  // Chặn điều hướng (tab mới) nhưng vẫn để sự kiện click tới listener của hộp thoại.
  await page.evaluate(() => document.addEventListener('click', (event) => event.preventDefault(), true));
  for (const link of DONATE_LINKS) {
    await page.locator(`#donate-dialog [data-donate-link="${link.id}"]`).click();
    expect((await eventsNamed(page, 'feedback')).at(-1)).toEqual({ name: 'feedback', params: { action: 'donate_link', method: link.id } });
  }
  await expectNoPii(page);
});

test('link ủng hộ giả trong hộp thoại thật: rel, tab mới, thứ tự và feedback.donate_link qua js/donate.js (#201)', async ({ page, context, baseURL }) => {
  // Chạy cả khi KOFI_URL/ZYPAGE_URL production còn trống: thẻ dựng từ `donateLinkAttributes` (cùng nguồn với
  // src/components/DonateLinks.astro) bằng link giả, gắn vào hộp thoại thật để listener click của js/donate.js xử lý.
  const links = activeDonateLinks(DONATE_LINK_FIXTURE);
  expect(links.map((link) => link.id)).toEqual(['kofi', 'zypage']);
  await openProductionHost(page, context, baseURL, '/tra-cuu/tuong/');
  await page.locator('[data-donate-open]').click();
  await expect(page.locator('#donate-dialog')).toBeVisible();
  await page.evaluate((anchors) => {
    const list = document.createElement('ul');
    list.dataset.testDonateFixture = '';
    for (const attributes of anchors) {
      const anchor = document.createElement('a');
      for (const [name, value] of Object.entries(attributes)) anchor.setAttribute(name, value);
      anchor.textContent = attributes['data-donate-link'];
      const item = document.createElement('li');
      item.append(anchor);
      list.append(item);
    }
    document.querySelector('#donate-dialog .donate-dialog-body').prepend(list);
    // Chặn điều hướng (tab mới) nhưng vẫn để sự kiện click tới listener của hộp thoại.
    document.addEventListener('click', (event) => event.preventDefault(), true);
  }, links.map((link) => donateLinkAttributes(link)));
  const anchors = page.locator('#donate-dialog [data-test-donate-fixture] a[data-donate-link]');
  await expect(anchors).toHaveCount(links.length);
  for (const [index, link] of links.entries()) {
    const anchor = anchors.nth(index);
    await expect(anchor).toHaveAttribute('data-donate-link', link.id);
    await expect(anchor).toHaveAttribute('target', '_blank');
    await expect(anchor).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await anchor.evaluate((node) => node.href)).toBe(link.href);
    await anchor.click();
    expect((await eventsNamed(page, 'feedback')).at(-1)).toEqual({ name: 'feedback', params: { action: 'donate_link', method: link.id } });
  }
  await expectNoPii(page);
});

test('DonateLinks.astro render fixture: spread thuộc tính và thứ tự Ko-fi rồi Zypage (#214)', async ({ page }) => {
  // Giữ nhánh fixture DOM ở test trên. Test này render component Astro thật với cùng fixture, để bắt regression
  // nếu DonateLinks ngừng spread donateLinkAttributes hoặc đảo thứ tự map.
  const links = activeDonateLinks(DONATE_LINK_FIXTURE);
  expect(links.map((link) => link.id)).toEqual(['kofi', 'zypage']);
  const html = await renderDonateLinksAstro({
    locale: 'vi',
    newTabLabel: '(mở tab mới)',
    links: DONATE_LINK_FIXTURE,
  });
  await page.setContent(`<!doctype html><html><body>${html}</body></html>`);
  const anchors = page.locator('.donate-dialog-links a[data-donate-link]');
  await expect(anchors).toHaveCount(links.length);
  for (const [index, link] of links.entries()) {
    const anchor = anchors.nth(index);
    await expect(anchor).toHaveAttribute('data-donate-link', link.id);
    await expect(anchor).toHaveAttribute('target', '_blank');
    await expect(anchor).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await anchor.evaluate((node) => node.href)).toBe(link.href);
    await expect(anchor.locator('.donate-dialog-link-name')).toHaveText(link.name);
  }
});

test('Tra cứu: search chỉ báo một lần sau khi ngừng gõ, select_content khi mở hồ sơ', async ({ page, context, baseURL }) => {
  // `search` mang chữ gõ nên chỉ gửi khi đã đồng ý.
  await openProductionHost(page, context, baseURL, '/tra-cuu/tuong/', 'granted');
  const input = page.locator('.lookup-search-input');
  expect(await eventsNamed(page, 'search')).toEqual([]);

  await input.click();
  await input.pressSequentially('  lưu bị ', { delay: 60 });
  // Vừa gõ xong: chưa tới 1 s yên lặng nên chưa có sự kiện nào (không báo theo từng phím).
  expect(await eventsNamed(page, 'search')).toEqual([]);
  await expect.poll(async () => (await eventsNamed(page, 'search')).length, { timeout: 5000 }).toBe(1);
  await page.waitForTimeout(1500);
  expect(await eventsNamed(page, 'search')).toEqual([
    { name: 'search', params: { search_term: 'lưu bị', lookup_group: 'heroes' } },
  ]);

  const first = page.locator('#section-lookup [data-lookup-id]').first();
  const id = await first.getAttribute('data-lookup-id');
  expect(id).toBeTruthy();
  expect(await eventsNamed(page, 'select_content')).toEqual([]);
  await first.click();
  await expect(page.locator('.lookup-dialog')).toBeVisible();
  expect(await eventsNamed(page, 'select_content')).toEqual([
    { name: 'select_content', params: { content_type: 'heroes', content_id: id } },
  ]);
  await expectNoPii(page);
});

test('js/analytics.js bị trình chặn chặn: module lõi vẫn nạp, trang vẫn dùng được, không lỗi trang (#159)', async ({ page, context, baseURL }) => {
  await routeProductionHost(context, baseURL);
  await seedConsent(context, 'denied');
  // Route khai sau thắng route của host sản xuất: giả trình chặn chặn đúng file đo lường.
  await context.route('**/js/analytics.js', (route) => route.abort('blockedbyclient'));
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await gotoBooted(page, `${PRODUCTION_ORIGIN}/doi-chuan/`);
  const section = page.locator('#section-team-chuan');
  await expect(section.locator('.reference-team-card').first()).toBeVisible();
  await section.locator('.view-btn-luoi').click();
  await expect(page).toHaveURL(/[?&]view=luoi/u);
  expect(await eventsNamed(page, 'filter_change')).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('/doi-chuan/: filter_change chỉ báo khi người dùng đổi mùa, kiểu hiển thị, chip; không báo lúc tải trang', async ({ page, context, baseURL }) => {
  await openProductionHost(page, context, baseURL, '/doi-chuan/');
  const section = page.locator('#section-team-chuan');
  await expect(section.locator('.reference-team-card').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await eventsNamed(page, 'filter_change')).toEqual([]);

  // Kiểu hiển thị: bấm nút đang bật (Thẻ) không phải thay đổi; chuyển sang Thẻ gọn mới báo.
  await section.locator('.view-btn-the').click();
  expect(await eventsNamed(page, 'filter_change')).toEqual([]);
  await section.locator('.view-btn-luoi').click();
  await expect(page).toHaveURL(/[?&]view=luoi/u);
  expect(await eventsNamed(page, 'filter_change')).toEqual([{ name: 'filter_change', params: { filter: 'view', filter_value: 'luoi' } }]);

  // Mùa nguồn: chọn một mùa khác mùa đang chọn.
  const seasonSelect = section.getByLabel('Mùa', { exact: true });
  const current = await seasonSelect.inputValue();
  const other = await seasonSelect.locator('option').evaluateAll((options, now) => options.map((option) => option.value).find((value) => value && value !== now), current);
  expect(other).toBeTruthy();
  await seasonSelect.selectOption(other);
  await expect(page).toHaveURL(new RegExp(`[?&]season=${other}`, 'u'));
  expect((await eventsNamed(page, 'filter_change')).at(-1)).toEqual({ name: 'filter_change', params: { filter: 'season', filter_value: other } });

  // Chip facet (không tính chip lọc theo kho): bật rồi tắt cùng chip báo `action` add rồi remove (#159).
  const chip = section.locator('.fchip:not(.roster-chip)').first();
  const focusKey = await chip.getAttribute('data-focus-key');
  await chip.click();
  const facet = (await eventsNamed(page, 'filter_change')).at(-1);
  expect(facet.params.filter).toBe('facet');
  expect(facet.params.filter_value).toMatch(/^(faction|unit|tier|subcategory|source):.+/u);
  expect(facet.params.action).toBe('add');
  expect(await eventsNamed(page, 'filter_change')).toHaveLength(3);
  await section.locator(`.fchip[data-focus-key="${focusKey}"]`).click();
  const off = (await eventsNamed(page, 'filter_change')).at(-1);
  expect(off.params).toEqual({ ...facet.params, action: 'remove' });
  expect(await eventsNamed(page, 'filter_change')).toHaveLength(4);
  await expectNoPii(page);
});
