/**
 * Cloudflare Email Address Obfuscation (bật ở zone tqccl.com) viết lại mọi địa chỉ email và mọi href `mailto:`
 * trong HTML trả về thành `/cdn-cgi/l/email-protection#…`; URL đó trả 404 khi script giải mã không chạy (#192).
 * Site không đổi cấu hình Cloudflare, nên HTML dựng sẵn không được chứa email hay `mailto:`:
 * - link liên hệ trỏ tới trang `/lien-he/` (form góp ý của site, email CSKH game ghép lại phía trình duyệt);
 * - chữ do người dùng hoặc quản trị viên viết (blog, đội cộng đồng) đi qua `maskEmailAddresses` trước khi render;
 * - scripts/verify-astro-dist.mjs và tests-js/astro-dist-contract.test.mjs chặn bản dựng còn sót.
 */

/** Địa chỉ email kiểu Cloudflare nhận ra: phần tên, `@`, tên miền có ít nhất một dấu chấm và đuôi chữ. */
export const EMAIL_ADDRESS_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}/gu;

export function containsEmailAddress(text: string): boolean {
  return new RegExp(EMAIL_ADDRESS_PATTERN.source, 'u').test(text);
}

/** `ten@mien.vn` → `ten [at] mien.vn`: người đọc vẫn chép được, Cloudflare không còn nhận là email. */
export function maskEmailAddresses(text: string): string {
  return text.replace(EMAIL_ADDRESS_PATTERN, (address) => address.replace('@', ' [at] '));
}

export function maskOptionalEmailAddresses(text: string | null): string | null {
  return text === null ? null : maskEmailAddresses(text);
}
