/**
 * Chữ của thanh đồng ý phân tích (js/consent-banner.js) và nút "Cài đặt cookie" ở footer, theo locale. Nguồn duy nhất cho
 * SiteLayout (dựng thanh theo locale của trang) và cho 404.html (#159): Cloudflare Pages phục vụ một 404.html cho mọi đường
 * dẫn, trang dựng bằng tiếng Việt, nên script chọn locale của 404 thay chữ thanh đồng ý sang bản của tiền tố đường dẫn.
 * Thanh nói rõ GA đếm gì, không quảng cáo, đồng ý và từ chối khác nhau ở đâu (cookie, từ khoá tìm); chi tiết ở trang Chính
 * sách bảo mật (nhãn và đường dẫn lấy từ POLICY_PAGES).
 */
import { localePath, pick } from '../../js/i18n.js';
import type { SiteLocale } from './locale-routes';
import { POLICY_PAGES } from './policy-pages';

export interface ConsentCopy {
  /** Tên truy cập của vùng thanh đồng ý. */
  label: string;
  text: string;
  deny: string;
  allow: string;
  /** Nút footer mở lại thanh. */
  settings: string;
  privacyLabel: string;
  privacyHref: string;
}

const PRIVACY_PAGE = POLICY_PAGES.find((page) => page.path === '/chinh-sach-bao-mat/');
if (!PRIVACY_PAGE) throw new Error('consent-copy: POLICY_PAGES thiếu trang Chính sách bảo mật');

export function consentCopy(locale: SiteLocale): ConsentCopy {
  const t = (...variants: string[]): string => pick(locale, ...variants);
  const privacyLabel = PRIVACY_PAGE!.label[locale];
  if (typeof privacyLabel !== 'string') throw new Error(`consent-copy: nhãn Chính sách bảo mật thiếu locale "${locale}"`);
  return {
    label: t('Đồng ý cookie và phân tích', 'Cookie 与统计设置', 'Cookie と分析の設定'),
    text: t(
      'Cẩm Nang TQCCL dùng Google Analytics để đếm lượt xem trang và biết tính năng nào được dùng; không có quảng cáo. Nếu bạn đồng ý, Google lưu cookie đo lường và nhận cả từ khoá bạn tìm. Nếu từ chối hoặc chưa chọn, không có cookie hay mã nhận dạng lâu dài, nhưng lượt xem trang và tính năng bạn dùng (không kèm từ khoá tìm) vẫn được gửi dưới dạng tín hiệu không cookie.',
      '本站使用 Google Analytics 统计页面浏览量和功能使用情况，不投放任何广告。选择同意后，Google 会保存统计用 Cookie，并接收你的搜索关键词。拒绝或尚未选择时，不使用 Cookie，也没有长期标识符，但页面浏览量和你使用的功能（不含搜索关键词）仍会以无 Cookie 信号的形式发送。',
      '本サイトは、ページの閲覧数やどの機能が使われているかを把握するために Google アナリティクスを利用しており、広告は掲載しません。同意すると計測用の Cookie が保存され、検索キーワードも送信されます。拒否した場合や未選択の場合は、Cookie も長期的な識別子も使いませんが、ページの閲覧数と利用した機能（検索キーワードは含みません）は Cookie なしのシグナルとして引き続き送信されます。',
    ),
    deny: t('Từ chối', '拒绝', '拒否する'),
    allow: t('Đồng ý', '同意', '同意する'),
    settings: t('Cài đặt cookie', 'Cookie 设置', 'Cookie 設定'),
    privacyLabel,
    privacyHref: localePath(PRIVACY_PAGE!.path, locale),
  };
}
