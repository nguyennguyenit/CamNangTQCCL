/**
 * Trang ủng hộ ngoài site, hiện trong hộp thoại "Ủng hộ tác giả" ở footer (src/layouts/SiteLayout.astro) cạnh mã VietQR.
 * Mã VietQR chỉ dùng được với ngân hàng/ví Việt Nam; các trang này cho người đọc ở nước ngoài (Nhật, Đài Loan, Hong Kong)
 * trả bằng PayPal hoặc thẻ. Lý do chọn hai nền tảng: plans/reports/261203-2120-research-ung-ho-tu-nuoc-ngoai.md.
 *
 * `href` để trống thì mục đó không hiện; không mục nào có link thì hộp thoại giữ nguyên chỉ có QR.
 */
import { pick } from '../../js/i18n.js';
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

/** Giữ các mục có link https đúng host của nền tảng, theo thứ tự khai báo (thứ tự hiện trong hộp thoại). */
export function activeDonateLinks(links: readonly DonateLink[]): DonateLink[] {
  return links.filter((link) => {
    try {
      const url = new URL(link.href);
      return url.protocol === 'https:' && url.hostname === PROVIDER_HOSTS[link.id] && url.pathname.length > 1;
    } catch {
      return false;
    }
  });
}

export const DONATE_LINKS: readonly DonateLink[] = Object.freeze(activeDonateLinks(ALL_DONATE_LINKS));

export function donateLinkMethods(link: DonateLink, locale: SiteLocale): string {
  const [vi, zh, ja] = link.methods;
  return pick(locale, vi, zh, ja);
}
