/**
 * Trang ủng hộ ngoài site, hiện trong hộp thoại "Ủng hộ tác giả" ở footer (src/layouts/SiteLayout.astro) cạnh mã VietQR.
 * Mã VietQR chỉ dùng được với ngân hàng/ví Việt Nam; các trang này cho người đọc ở nước ngoài (Nhật, Đài Loan, Hong Kong)
 * trả bằng PayPal hoặc thẻ. Lý do chọn hai nền tảng: plans/reports/261203-2120-research-ung-ho-tu-nuoc-ngoai.md.
 *
 * `href` để trống thì mục đó không hiện; không mục nào có link thì hộp thoại giữ nguyên chỉ có QR.
 */
import { pick } from '../../js/i18n.js';
import type { SiteLocale } from './locale-routes';
import { EXTERNAL_REL } from './official-links.ts';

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

/**
 * URL dùng chung cho bước kiểm và cho `href` render, hoặc `null`. Chuỗi phải mở đầu bằng `https://`: `new URL` không base
 * nhận cả `https:/ko-fi.com/abc` hay `https:ko-fi.com/abc` (host `ko-fi.com`), nhưng `<a href>` phân giải theo URL trang
 * nên trên `https://tqccl.com/ja/` chúng thành link về chính tqccl.com. Có `//` thì href tuyệt đối, trang nào cũng mở
 * đúng URL đã parse; trả `url.href` (dạng chuẩn hoá) chứ không trả chuỗi gốc.
 */
function agreedDonateHref(href: string, host: string): string | null {
  if (!/^https:\/\//i.test(href)) return null;
  let parsed: URL;
  try {
    parsed = new URL(href);
  } catch {
    return null;
  }
  if (parsed.hostname !== host || parsed.pathname.length <= 1) return null;
  // Userinfo (`https://x@ko-fi.com/…`) và cổng khác mặc định (`https://ko-fi.com:8443/…`) không phải trang ủng hộ thật của
  // nền tảng; cổng 443 viết tường minh được `URL` chuẩn hoá về rỗng nên vẫn nhận (#201).
  if (parsed.username || parsed.password || parsed.port) return null;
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

/**
 * Thuộc tính của thẻ `<a>` cho một link ủng hộ: nguồn duy nhất cho src/components/DonateLinks.astro và cho e2e dựng thẻ
 * bằng link giả khi hai hằng link thật còn trống (`href` đã chốt, mở tab mới, `rel` link ngoài, `data-donate-link` cho GA).
 */
export function donateLinkAttributes(link: DonateLink) {
  return { href: link.href, target: '_blank', rel: EXTERNAL_REL, 'data-donate-link': link.id } as const;
}

export const DONATE_LINKS: readonly DonateLink[] = Object.freeze(activeDonateLinks(ALL_DONATE_LINKS));

export function donateLinkMethods(link: DonateLink, locale: SiteLocale): string {
  const [vi, zh, ja] = link.methods;
  return pick(locale, vi, zh, ja);
}
