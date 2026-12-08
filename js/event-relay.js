// Cầu nối sự kiện GA4 cho module lõi (#159). Module tính năng (Tra cứu, Đội chuẩn, quét kho, gợi ý đội, góp ý, ủng hộ,
// cộng đồng) gọi `track` ở đây thay vì import thẳng js/analytics.js: file đó được nạp bằng import động, nên nếu trình chặn
// quảng cáo/theo dõi chặn nó (tên "analytics.js" dễ dính luật lọc) thì chỉ đo lường mất, module lõi vẫn nạp và chạy.
//
// Trước khi import xong, sự kiện được xếp hàng (tối đa QUEUE_MAX, đúng thứ tự) rồi gửi một lượt; import lỗi thì bỏ hàng đợi
// và từ đó `track` không làm gì. Kiểm đồng ý, lọc tham số, host cho phép: chỉ ở js/analytics.js `track`. Riêng sự kiện mang
// chữ người dùng gõ (`search`) thì fail-closed: chưa nạp xong là bỏ luôn, không xếp hàng, không phát lại về sau. Relay
// không tự đánh giá đồng ý, nên lựa chọn đổi giữa lúc ghi nhận và lúc flush (kể cả từ tab khác) không thể làm lộ chữ gõ.
// Thanh đồng ý (js/consent-banner.js) và script <head> vẫn import tĩnh js/analytics.js: chúng chỉ phục vụ đo lường.

const QUEUE_MAX = 20;
/** Sự kiện mang chữ tự do: chỉ gửi khi analytics.js đã sẵn sàng (lúc đó analytics.js `track` kiểm đồng ý), không xếp hàng. */
const NEVER_QUEUED_EVENTS = Object.freeze(['search']);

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
  if (NEVER_QUEUED_EVENTS.includes(name)) return;
  if (queue.length < QUEUE_MAX) queue.push([name, { ...params }]);
}
