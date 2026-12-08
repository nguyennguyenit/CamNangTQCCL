// Cầu nối sự kiện GA4 cho module lõi (#159). Module tính năng (Tra cứu, Đội chuẩn, quét kho, gợi ý đội, góp ý, ủng hộ,
// cộng đồng) gọi `track` ở đây thay vì import thẳng js/analytics.js: file đó được nạp bằng import động, nên nếu trình chặn
// quảng cáo/theo dõi chặn nó (tên "analytics.js" dễ dính luật lọc) thì chỉ đo lường mất, module lõi vẫn nạp và chạy.
//
// Trước khi import xong, sự kiện được xếp hàng (tối đa QUEUE_MAX, đúng thứ tự) rồi gửi một lượt; import lỗi thì bỏ hàng đợi
// và từ đó `track` không làm gì. Kiểm đồng ý, lọc tham số, host cho phép: vẫn ở js/analytics.js `track`. Riêng sự kiện
// chỉ-gửi-khi-đồng-ý (`search`, chữ tự do) được kiểm thêm ngay lúc ghi nhận: tab chưa cấp quyền thì bỏ luôn, không xếp
// hàng, để lựa chọn "granted" tới sau (trước khi import xong) không làm hàng đợi phát lại chữ gõ lúc chưa đồng ý.
// Thanh đồng ý (js/consent-banner.js) và script <head> vẫn import tĩnh js/analytics.js: chúng chỉ phục vụ đo lường.

const QUEUE_MAX = 20;
/** Như `CONSENT_ONLY_EVENTS` của js/analytics.js (không export): sự kiện mang chữ tự do. */
const CONSENT_ONLY_EVENTS = Object.freeze(['search']);
/**
 * `CONSENT_STATE_PROPERTY` của js/analytics.js: `analytics_storage` mà gtag của tab đang giữ, do script <head> và
 * `applyConsent` ghi. Không đọc qua import vì relay không được import tĩnh analytics.js.
 */
const CONSENT_STATE_PROPERTY = 'analyticsConsentState';

/** Tab này đang cấp quyền đo lường (đọc lúc ghi nhận sự kiện, trước khi analytics.js nạp xong). */
const consentGranted = () => (typeof window === 'undefined' ? false : window[CONSENT_STATE_PROPERTY] === 'granted');

/** @type {((name: string, params?: Record<string, string | number | boolean>) => void) | null} */
let send = null;
/** @type {Array<[string, Record<string, string | number | boolean>]>} */
let queue = [];

/** Lần nạp js/analytics.js (đã xong khi promise này resolve, kể cả khi bị chặn). Export cho test. */
export const analyticsReady = import('./analytics.js').then(
  (mod) => {
    send = mod.track;
    const pending = queue;
    queue = [];
    for (const [name, params] of pending) send(name, params);
  },
  () => {
    queue = [];
    send = () => {};
  },
);

/**
 * Gửi sự kiện qua js/analytics.js `track`; không bao giờ ném lỗi, không chặn luồng gọi.
 * @param {string} name
 * @param {Record<string, string | number | boolean>} [params]
 */
export function track(name, params = {}) {
  if (send) {
    send(name, params);
    return;
  }
  if (CONSENT_ONLY_EVENTS.includes(name) && !consentGranted()) return;
  if (queue.length < QUEUE_MAX) queue.push([name, { ...params }]);
}
