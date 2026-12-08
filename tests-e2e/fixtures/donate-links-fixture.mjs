/**
 * Link giả cho e2e: không điền Ko-fi/Zypage thật trong `src/lib/donate-links.ts`.
 * Hai chuỗi đầu là lỗi gõ thiếu `/` — `new URL` không base vẫn ra host đúng, nhưng trình duyệt
 * trên trang site mở về `tqccl.com`. Fixture này phải đỏ trên head `221aefaf` (validator nhận, browser không).
 */
export const DONATE_LINK_FIXTURE = Object.freeze([
  { id: 'kofi', name: 'Ko-fi', href: 'https:/ko-fi.com/abc', methods: ['PayPal, thẻ quốc tế', 'PayPal、国际信用卡', 'PayPal・クレジットカード'] },
  { id: 'kofi', name: 'Ko-fi', href: 'https:ko-fi.com/abc', methods: ['PayPal, thẻ quốc tế', 'PayPal、国际信用卡', 'PayPal・クレジットカード'] },
  { id: 'kofi', name: 'Ko-fi', href: 'https://ko-fi.com/camnang', methods: ['PayPal, thẻ quốc tế', 'PayPal、国际信用卡', 'PayPal・クレジットカード'] },
  { id: 'zypage', name: 'Zypage', href: 'https://zypage.com/camnang', methods: ['VietQR, MoMo, PayPal', 'VietQR、MoMo、PayPal', 'VietQR・MoMo・PayPal'] },
]);

/** Các gốc tài liệu mà `<a href>` trong hộp thoại được phân giải (cùng các trang e2e mở). */
export const DONATE_PAGE_BASES = Object.freeze([
  'https://tqccl.com/',
  'https://tqccl.com/zh/',
  'https://tqccl.com/ja/',
  'https://tqccl.com/tra-cuu/tuong/',
]);
