// Thanh đồng ý phân tích (GA4 + Consent Mode v2) và nút "Cài đặt cookie" ở footer. Markup do src/layouts/SiteLayout.astro
// dựng sẵn (`#consent-banner` mang `hidden`, nút footer `[data-consent-open]` mang `hidden`); ở đây chỉ gắn hành vi và quyết
// định khi nào hiện. Chỉ chạy khi trang bật GA (js/analytics.js `isAnalyticsEnabled`: đúng host, không phải trang quản trị,
// script <head> đã dựng gtag): trang khác giữ nguyên `hidden` nên không có thanh và không có nút.
//   - Hiện thanh khi chưa có lựa chọn còn hiệu lực (chưa chọn, quá 12 tháng, hoặc `at` ở tương lai); không cướp focus.
//   - Từ chối / Đồng ý: `setConsent` ghi lựa chọn, báo Consent Mode (Từ chối còn xoá cookie `_ga*`) rồi ẩn thanh.
//   - "Cài đặt cookie" mở lại thanh và đưa focus vào đó; chọn xong focus về lại nút đã mở. Thanh không giam focus.
//     Nút mang `aria-expanded` theo đúng trạng thái hiện/ẩn của thanh.
//   - Escape đóng thanh đang mở mà không ghi lựa chọn. Lắng nghe ở pha capture và chặn lan truyền: menu điều hướng cũng
//     nghe Escape nhưng không nuốt sự kiện, nên nếu không chặn thì cả hai cùng đóng. Mở từ nút footer thì trả focus về
//     nút; lần hỏi đầu, nếu focus đang nằm trong thanh, chuyển tới vùng nội dung chính. Hộp thoại `<dialog>` đang mở thì
//     để hộp thoại nhận Escape.
//   - Lần hỏi đầu không có nút để trả focus: nếu focus đang nằm trong thanh (nút vừa bấm sắp biến mất) thì chuyển tới vùng
//     nội dung chính `#main-content` (đích của link bỏ qua điều hướng) thay vì để rơi về <body>.
//   - Thanh phủ lên đáy trang; chiều cao thật ghi vào `--consent-banner-height` trên <html> để CSS chừa chỗ (đệm cuối trang,
//     `scroll-padding`) và nâng các thanh/nút/thông báo dính đáy lên trên thanh.
//   - Trạng thái gtag đang giữ chỉ có một nguồn: `appliedConsent` (js/analytics.js), do script <head> ghi khi cấp quyền từ
//     lựa chọn đã lưu và `applyConsent` ghi mỗi lần báo Consent Mode. `getConsent` đối chiếu storage với nguồn đó và tự thu
//     hồi (hạ Consent Mode, xoá cookie, hiện lại thanh) khi storage không còn lựa chọn "granted" hợp lệ, dù khóa hết hạn
//     hay đã bị tab khác xoá. Thanh gọi `getConsent` lúc khởi tạo (sau khi đăng ký listener, để bắt cả khóa bị xoá trước
//     khi module chạy), khi nhận `storage` và khi dựng lại từ bfcache (`pageshow`); `track` cũng gọi nó trước mỗi sự kiện.

import { CONSENT_STORAGE_KEY, applyConsent, appliedConsent, getConsent, isAnalyticsEnabled, onConsentRevoked, setConsent } from './analytics.js';

const OPEN_ATTRIBUTE = 'data-consent-banner';
const HEIGHT_PROPERTY = '--consent-banner-height';

/**
 * @param {{doc?: Document, win?: any}} [options]
 * @returns {{show(options?: {focus?: boolean}): void, hide(): void} | null} `null` khi trang không bật GA
 */
export function initConsentBanner({ doc = document, win = doc.defaultView } = {}) {
  const banner = doc.getElementById('consent-banner');
  if (!banner || !isAnalyticsEnabled(win)) return null;
  const root = doc.documentElement;
  const openers = [...doc.querySelectorAll('[data-consent-open]')];
  let opener = null;
  let observer = null;

  const syncHeight = () => root.style.setProperty(HEIGHT_PROPERTY, `${banner.offsetHeight}px`);
  const setExpanded = (expanded) => {
    for (const button of openers) button.setAttribute('aria-expanded', String(expanded));
  };

  const show = ({ focus = false } = {}) => {
    banner.hidden = false;
    root.setAttribute(OPEN_ATTRIBUTE, 'open');
    setExpanded(true);
    syncHeight();
    // Chiều cao đổi khi xoay màn hình, đổi cỡ chữ hoặc chữ gãy dòng khác đi: theo dõi để phần chừa chỗ luôn đúng.
    if (!observer && typeof win.ResizeObserver === 'function') {
      observer = new win.ResizeObserver(syncHeight);
      observer.observe(banner);
    }
    if (focus) banner.focus();
  };

  const hide = () => {
    banner.hidden = true;
    root.removeAttribute(OPEN_ATTRIBUTE);
    root.style.removeProperty(HEIGHT_PROPERTY);
    setExpanded(false);
    observer?.disconnect();
    observer = null;
  };

  /** Ẩn thanh mà không để focus rơi về <body>: về nút đã mở thanh, hoặc (lần hỏi đầu) tới vùng nội dung chính. */
  const close = () => {
    const hadFocus = banner.contains(doc.activeElement);
    hide();
    if (opener) {
      opener.focus();
      opener = null;
      return;
    }
    const main = hadFocus ? doc.getElementById('main-content') : null;
    if (!main) return;
    // Vùng chứa không thao tác được nên chỉ cần tabindex tạm để nhận focus, gỡ ngay khi focus đi chỗ khác.
    main.setAttribute('tabindex', '-1');
    main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
    main.focus({ preventScroll: true });
  };

  for (const button of openers) {
    button.hidden = false;
    button.addEventListener('click', () => {
      opener = button;
      // Nút báo aria-expanded nên bấm lần nữa khi thanh đang mở thì đóng lại (focus về nút), không ép chọn.
      if (!banner.hidden) close();
      else show({ focus: true });
    });
  }

  banner.addEventListener('click', (event) => {
    const choice = event.target.closest?.('[data-consent-choice]')?.dataset.consentChoice;
    if (!choice || !setConsent(choice, win)) return;
    close();
  });

  onConsentRevoked(win, () => {
    if (banner.hidden) show();
  });

  const syncFromStorage = () => {
    // `getConsent` đã thu hồi nếu storage không còn lựa chọn hợp lệ mà gtag còn `granted`; ở đây chỉ còn việc giao diện.
    const choice = getConsent(win);
    if (!choice) {
      if (banner.hidden) show();
      return;
    }
    if (choice !== appliedConsent(win)) applyConsent(choice, win);
    close();
  };
  win.addEventListener('storage', (event) => {
    if (event.key === CONSENT_STORAGE_KEY || event.key === null) syncFromStorage();
  });
  win.addEventListener('pageshow', (event) => {
    if (event.persisted) syncFromStorage();
  });
  win.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || banner.hidden || event.defaultPrevented) return;
    if (doc.querySelector?.('dialog[open]')) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }, true);

  // Đối chiếu sau khi mọi listener đã đăng ký: khóa có thể đã bị tab khác xoá giữa script <head> (đã cấp quyền) và lúc
  // module này chạy, khi đó không còn sự kiện `storage` nào tới nữa.
  if (!getConsent(win) && banner.hidden) show();
  return { show, hide };
}

if (typeof document !== 'undefined') initConsentBanner();
