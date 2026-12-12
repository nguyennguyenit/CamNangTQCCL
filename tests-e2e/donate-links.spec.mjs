import { expect, test } from '@playwright/test';
import { activeDonateLinks } from '../src/lib/donate-links.ts';
import { DONATE_LINK_FIXTURE, DONATE_PAGE_BASES } from './fixtures/donate-links-fixture.mjs';

/**
 * `DonateLinks.astro` ghi `href={link.href}` với `link` lấy từ `activeDonateLinks`.
 * Fixture không đụng hai hằng link thật (đang để trống). Trình duyệt phân giải thuộc tính `href`
 * theo `<base>` — cùng cách `<a href>` trên `/`, `/zh/`, `/ja/` và trang con phân giải.
 * Trên `221aefaf`, `https:/ko-fi.com/abc` lọt guard nhưng `.href` của thẻ ra `https://tqccl.com/ko-fi.com/abc`.
 */
const PROVIDER_HOST = { kofi: 'ko-fi.com', zypage: 'zypage.com' };

function escapeAttr(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

test('fixture: href đã kiểm tra là đúng URL trình duyệt sẽ mở', async ({ page }) => {
  const active = activeDonateLinks(DONATE_LINK_FIXTURE);
  const markup = active.map((link) => `<a data-donate-link="${link.id}" href="${escapeAttr(link.href)}">${link.name}</a>`).join('');

  for (const base of DONATE_PAGE_BASES) {
    await page.setContent(`<!doctype html><html><head><base href="${base}"></head><body>${markup}</body></html>`);
    const anchors = page.locator('a[data-donate-link]');
    await expect(anchors, base).toHaveCount(active.length);
    for (const [index, link] of active.entries()) {
      const resolved = await anchors.nth(index).evaluate((node) => node.href);
      expect(resolved, `${base} href="${link.href}"`).toBe(new URL(link.href).href);
      expect(new URL(resolved).hostname, base).toBe(PROVIDER_HOST[link.id]);
      expect(new URL(resolved).protocol, base).toBe('https:');
    }
  }

  expect(active.map((link) => link.href)).not.toContain('https:/ko-fi.com/abc');
  expect(active.map((link) => link.href)).not.toContain('https:ko-fi.com/abc');
  expect(active.map((link) => link.href)).toEqual(['https://ko-fi.com/camnang', 'https://zypage.com/camnang']);
});
