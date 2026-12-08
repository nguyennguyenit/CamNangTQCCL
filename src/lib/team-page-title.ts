/**
 * Hậu tố `<title>` của trang đội (Đội chuẩn, Đội khác) và trang mùa. Một nguồn, không cắt chuỗi ở template.
 * Bản vi rút thương hiệu còn 8 ký tự để phần lớn title ≤ 60; zh/ja giữ nguyên hậu tố đang phát hành vì đã dưới 60.
 * File này nằm trong `sourceFiles` của policy: sửa chữ ở đây làm hash nguồn lệch và buộc publish lại.
 */
import type { SiteLocale } from './locale-routes.ts';

const VI_BRAND_TITLE_SUFFIX = ' | TQCCL';

const TEAM_PAGE_TITLE_SUFFIX = {
  recommended: {
    vi: VI_BRAND_TITLE_SUFFIX,
    zh: ' — 推荐阵容 — 三国志战略版攻略手册',
    ja: ' — おすすめ編成 — 三國志 真戦 攻略手帳',
  },
  legacy: {
    vi: VI_BRAND_TITLE_SUFFIX,
    zh: ' — 其他阵容 — 三国志战略版攻略手册',
    ja: ' — その他の編成 — 三國志 真戦 攻略手帳',
  },
  season: {
    vi: VI_BRAND_TITLE_SUFFIX,
    zh: ' — 三国志战略版攻略手册',
    ja: ' — 三國志 真戦 攻略手帳',
  },
} as const;

export function teamPageTitle(label: string, family: keyof typeof TEAM_PAGE_TITLE_SUFFIX, locale: SiteLocale): string {
  return `${label}${TEAM_PAGE_TITLE_SUFFIX[family][locale]}`;
}
