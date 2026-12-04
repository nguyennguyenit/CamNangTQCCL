/**
 * Trang ủng hộ ngoài site, hiện trong hộp thoại "Ủng hộ tác giả" ở footer (src/layouts/SiteLayout.astro) cạnh mã VietQR.
 * Mã VietQR chỉ dùng được với ngân hàng/ví Việt Nam; các trang này cho người đọc ở nước ngoài (Nhật, Đài Loan, Hong Kong)
 * trả bằng PayPal hoặc thẻ. Lý do chọn hai nền tảng: plans/reports/261203-2120-research-ung-ho-tu-nuoc-ngoai.md.
 *
 * `href` để trống thì mục đó không hiện; không mục nào có link thì hộp thoại giữ nguyên chỉ có QR.
 */
import { SITE_LOCALES, localePath, pick } from '../../js/i18n.js';
import type { SiteLocale } from './locale-routes';

export type DonateProvider = 'kofi' | 'zypage';

export interface DonateLink {
  /** Giá trị `data-donate-link` và tham số `method` của sự kiện GA `feedback.donate_link`. */
  id: DonateProvider;
  /** Tên riêng của nền tảng, giữ nguyên ở mọi ngôn ngữ. */
  name: string;
  /** Trang ủng hộ của tác giả (https). */
  href: string;
  /** Cách trả tiền người ủng hộ dùng được trên trang đó, theo thứ tự vi, zh, ja. */
  methods: [vi: string, zh: string, ja: string];
}

/** Link trang ủng hộ của tác giả; điền sau khi tạo tài khoản, ví dụ `https://ko-fi.com/<tên>`. */
const KOFI_URL = '';
/** Ví dụ `https://zypage.com/<tên>`. Cột `methods` phải khớp các cổng đã gắn trên trang Zypage. */
const ZYPAGE_URL = '';

const ALL_DONATE_LINKS: DonateLink[] = [
  { id: 'kofi', name: 'Ko-fi', href: KOFI_URL, methods: ['PayPal, thẻ quốc tế', 'PayPal、国际信用卡', 'PayPal・クレジットカード'] },
  { id: 'zypage', name: 'Zypage', href: ZYPAGE_URL, methods: ['VietQR, MoMo, PayPal', 'VietQR、MoMo、PayPal', 'VietQR・MoMo・PayPal'] },
];

/** Host hợp lệ của từng nền tảng: link gõ nhầm sang host khác thì bị bỏ thay vì dẫn người ủng hộ tới trang lạ. */
const PROVIDER_HOSTS: Record<DonateProvider, string> = { kofi: 'ko-fi.com', zypage: 'zypage.com' };

/** Origin site (`astro.config.mjs` `site`). `<a href>` phân giải theo URL trang, không theo `new URL(href)` không base. */
const SITE_ORIGIN = 'https://tqccl.com';

/**
 * Các URL tài liệu của hộp thoại (bản vi/zh/ja và một trang con).
 * `new URL("https:/ko-fi.com/abc")` không base ra `https://ko-fi.com/abc`, nhưng cùng chuỗi trên các trang này
 * ra `https://tqccl.com/ko-fi.com/abc`. Link chỉ được giữ khi mọi trang mở đúng URL đã parse.
 */
const DONATE_PAGE_BASES: readonly string[] = Object.freeze([
  ...SITE_LOCALES.map((locale) => new URL(localePath('/', locale), SITE_ORIGIN).href),
  new URL(localePath('/tra-cuu/tuong/', 'vi'), SITE_ORIGIN).href,
]);

/**
 * Một URL dùng chung cho bước kiểm và cho `href` render: parse tuyệt đối phải trùng parse theo từng trang,
 * https, đúng host, có tên trang. Trả `url.href` (chuỗi đã parse), không trả chuỗi gốc.
 */
function agreedDonateHref(href: string, host: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(href);
  } catch {
    return null;
  }
  for (const base of DONATE_PAGE_BASES) {
    let navigated: URL;
    try {
      navigated = new URL(href, base);
    } catch {
      return null;
    }
    if (navigated.href !== parsed.href) return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== host || parsed.pathname.length <= 1) return null;
  return parsed.href;
}

/** Giữ các mục có link https đúng host của nền tảng, theo thứ tự khai báo (thứ tự hiện trong hộp thoại). */
export function activeDonateLinks(links: readonly DonateLink[]): DonateLink[] {
  const active: DonateLink[] = [];
  for (const link of links) {
    const href = agreedDonateHref(link.href, PROVIDER_HOSTS[link.id]);
    if (href) active.push({ ...link, href });
  }
  return active;
}

export const DONATE_LINKS: readonly DonateLink[] = Object.freeze(activeDonateLinks(ALL_DONATE_LINKS));

export function donateLinkMethods(link: DonateLink, locale: SiteLocale): string {
  const [vi, zh, ja] = link.methods;
  return pick(locale, vi, zh, ja);
}
