// Cầu nối sự kiện GA4 cho module lõi (#159). Module tính năng (Tra cứu, Đội chuẩn, quét kho, gợi ý đội, góp ý, ủng hộ,
// cộng đồng) gọi `track` ở đây thay vì import thẳng js/analytics.js: file đó được nạp bằng import động, nên nếu trình chặn
// quảng cáo/theo dõi chặn nó (tên "analytics.js" dễ dính luật lọc) thì chỉ đo lường mất, module lõi vẫn nạp và chạy.
//
// Trước khi import xong, sự kiện được xếp hàng (tối đa QUEUE_MAX, đúng thứ tự) rồi gửi một lượt; import lỗi thì bỏ hàng đợi
// và từ đó `track` không làm gì. Kiểm đồng ý, lọc tham số, host cho phép: vẫn chỉ ở js/analytics.js `track`.
// Thanh đồng ý (js/consent-banner.js) và script <head> vẫn import tĩnh js/analytics.js: chúng chỉ phục vụ đo lường.

const QUEUE_MAX = 20;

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
  if (queue.length < QUEUE_MAX) queue.push([name, { ...params }]);
}
