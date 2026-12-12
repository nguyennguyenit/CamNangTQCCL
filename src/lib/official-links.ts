/**
 * Liên kết game chính thức, cộng đồng và tải game — nguồn duy nhất cho header, menu mobile,
 * footer và Landing. Mọi mục giữ sẵn `rel` nên chỗ render không tự đặt lại quy ước link ngoài.
 * Nguồn URL: plans/reports/brainstorm-260923-2033-official-game-links-menu.md §1 (quét 2026-09-23).
 */
import { pick } from '../../js/i18n.js';
import type { SiteLocale } from './locale-routes';
import { containsEmailAddress } from './cloudflare-safe-email.ts';

export interface SiteLink {
  label: string;
  href: string;
  /** Link http(s) mở tab mới kèm `rel`; đường dẫn trong site (`/…`) thì không, và nơi render tự thêm tiền tố ngôn ngữ. */
  external: boolean;
  /** Chỉ mục có mô tả một dòng mới khai (artboard LandingMenu · LandingMenuMobile). */
  description?: string;
  /** Nhãn bản Trung (`/zh/`); vắng thì nhãn là tên riêng dùng chung (YouTube, App Store…). */
  labelZh?: string;
  descriptionZh?: string;
  /** Nhãn bản Nhật (`/ja/`), cùng quy ước với `labelZh`. */
  labelJa?: string;
  descriptionJa?: string;
}

/** Nhãn theo ngôn ngữ trang: bản zh/ja dùng `labelZh`/`labelJa` khi có, không bao giờ hiện nhãn tiếng Việt cạnh chữ Trung hay chữ Nhật. */
export function localizedLinkLabel(link: SiteLink, locale: SiteLocale): string {
  return pick(locale, link.label, link.labelZh || link.label, link.labelJa || link.label);
}

export function localizedLinkDescription(link: SiteLink, locale: SiteLocale): string | undefined {
  return pick(locale, link.description, link.descriptionZh || link.description, link.descriptionJa || link.description);
}

export const EXTERNAL_REL = 'noopener noreferrer';

/** Link tới khu vực trong Landing (Phase 4 dựng hai anchor này). */
export const STATS_HREF = '/#so-lieu';
export const DOWNLOAD_HREF = '/#tai-game';
/** Trang Liên hệ: form góp ý của site và cách liên hệ CSKH nhà phát hành (src/components/pages/ContactPage.astro). */
export const CONTACT_HREF = '/lien-he/';
/** Hộp thư CSKH nhà phát hành, tách đôi để HTML dựng sẵn không có email; js/contact-email.js ghép lại ở trình duyệt. */
export const PUBLISHER_SUPPORT_EMAIL = {user: 's3g.service', domain: 'thienthuonghoa.com'} as const;

/**
 * Đích hợp lệ của SiteLink: URL http(s) tuyệt đối hoặc đường dẫn trong site bắt đầu bằng một `/`, không chứa email.
 * `//host` và `/\host` (trình duyệt đọc `\` như `/`, thành `//host`) là URL protocol-relative ra ngoài site nên bị loại.
 */
export function isSiteLinkHref(href: string): boolean {
  return /^(https?:\/\/|\/(?![\/\\]))/u.test(href) && !containsEmailAddress(href);
}

function link(label: string, href: string, description?: string, zh?: {label: string; description?: string}, ja?: {label: string; description?: string}): SiteLink {
  // Cloudflare Email Address Obfuscation đổi mọi `mailto:`/email trong HTML thành /cdn-cgi/l/email-protection (404, #192):
  // liên hệ qua email phải đi qua trang CONTACT_HREF (src/lib/cloudflare-safe-email.ts).
  if (!isSiteLinkHref(href)) throw new Error(`SiteLink chỉ nhận http(s) hoặc đường dẫn trong site, không nhận email: ${href}`);
  return {
    label,
    href,
    external: href.startsWith('http'),
    ...(description ? {description} : {}),
    ...(zh ? {labelZh: zh.label, ...(zh.description ? {descriptionZh: zh.description} : {})} : {}),
    ...(ja ? {labelJa: ja.label, ...(ja.description ? {descriptionJa: ja.description} : {})} : {}),
  };
}

export const OFFICIAL_LINKS: SiteLink[] = [
  link('Trang chủ game', 'https://tqccl.vntth.com/', 'Website chính thức của nhà phát hành', {label: '游戏官网', description: '发行商官方网站'}, {label: 'ゲーム公式サイト', description: '運営会社の公式サイト'}),
  link('Đổi quà', 'https://game-notice.vntth.com/64102ce206c21e0ac034b0b9/index', 'Trang đổi thưởng', {label: '兑换礼包', description: '兑奖页面'}, {label: 'ギフトコード交換', description: '報酬交換ページ'}),
  link('Web nạp', 'https://shop.vntth.com/s3g/vn', 'Cửa hàng nạp trên web', {label: '网页充值', description: '网页版充值商城'}, {label: 'Web課金', description: 'Web版のチャージストア'}),
  link('Tra xem tư cách trở về', 'https://tqccl.vntth.com/prism-m0gbm2e5/index?access=s3gvn_website', 'Dành cho người chơi quay lại', {label: '回归资格查询', description: '面向回归玩家'}, {label: '復帰資格の確認', description: '復帰プレイヤー向け'}),
  link('Chăm sóc khách hàng', CONTACT_HREF, 'Cách liên hệ CSKH nhà phát hành', {label: '客服', description: '联系发行商客服的方式'}, {label: 'カスタマーサポート', description: '運営会社サポートへの問い合わせ方法'}),
];

export const COMMUNITY_LINKS: SiteLink[] = [
  link('Fanpage Facebook', 'https://www.facebook.com/tamquocchi.chienluoc', undefined, {label: 'Facebook 主页'}, {label: 'Facebookページ'}),
  link('Nhóm Facebook', 'https://www.facebook.com/groups/707102010925675', undefined, {label: 'Facebook 群组'}, {label: 'Facebookグループ'}),
  link('YouTube', 'https://www.youtube.com/@tamquocchi-chienluoc'),
];

/** Trang chủ game — nguồn của câu "Liên kết lấy từ website chính thức" ở mục Tải game (Landing). */
export const OFFICIAL_GAME_SITE_HREF = OFFICIAL_LINKS[0].href;

export const APP_STORE_LINK: SiteLink = link('App Store', 'https://apps.apple.com/vn/app/id1616630100');
export const GOOGLE_PLAY_LINK: SiteLink = link('Google Play', 'https://play.google.com/store/apps/details?id=com.vntth.sgzzlb.gp.vn&gl=vn');
export const DESKTOP_DOWNLOAD_LINK: SiteLink = link('Máy tính (Windows)', 'https://global-package-publish.qookkagames.com/s3gsource/13/s3g_vn_0610.pc.exe', undefined, {label: '电脑版（Windows）'}, {label: 'PC版（Windows）'});

export const DOWNLOAD_LINKS: SiteLink[] = [APP_STORE_LINK, GOOGLE_PLAY_LINK, DESKTOP_DOWNLOAD_LINK];
