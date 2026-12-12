# Research: kênh ủng hộ từ nước ngoài cho Cẩm Nang TQCCL

Ngày: 2026-12-03. Phạm vi: chọn kênh để người chơi ngoài Việt Nam (đặc biệt người đọc bản `/zh/`, `/ja/`) ủng hộ tác giả, bổ sung cho mã VietQR hiện có.

## Kết luận

Nên dùng **Ko-fi nối với tài khoản PayPal Việt Nam**. Người ủng hộ trả bằng thẻ hoặc PayPal trên trang Ko-fi (không cần tạo tài khoản Ko-fi), tiền vào thẳng PayPal của tác giả, Ko-fi không giữ tiền và không lấy phí trên khoản ủng hộ. Trên site chỉ cần thêm một nút link sang trang Ko-fi trong hộp thoại "Ủng hộ tác giả" có sẵn, không nhúng script bên thứ ba.

## Hiện trạng trong repo

- Hộp thoại `#donate-dialog` ở footer của [`src/layouts/SiteLayout.astro`](../../src/layouts/SiteLayout.astro) (khoảng dòng 209–219 và 752–770): chỉ có ảnh `/donate-qr.png` (VietQR), tên người nhận và số tài khoản che.
- Mở/đóng qua [`js/donate.js`](../../js/donate.js), sự kiện GA `feedback.donate_open`; e2e ở `tests-e2e/landing.spec.mjs` và `tests-e2e/analytics-events.spec.mjs`.
- Câu dẫn bản zh/ja hiện bảo người đọc "quét QR bằng ứng dụng thanh toán", nhưng VietQR gần như không dùng được với người ở Trung Quốc hay Nhật. Người đọc nước ngoài hiện không có cách ủng hộ.

## So sánh các kênh

| Kênh | Nhận được ở VN? | Người ủng hộ cần gì | Phí (ước tính) | Đánh giá |
|---|---|---|---|---|
| **Ko-fi + PayPal** | Có, qua PayPal (PayPal VN cho phép nhận và rút) | Thẻ hoặc PayPal, không cần tài khoản Ko-fi | Ko-fi 0% trên donation; PayPal ~4,4% + phí cố định cho khoản từ nước ngoài; rút về ngân hàng VN 60.000 ₫/lần; quy đổi USD→VND chênh ~3% | **Chọn**. Trang đẹp, có lời nhắn, quen với cộng đồng game |
| PayPal.me trực tiếp | Không rõ PayPal.me có mở cho tài khoản VN | PayPal hoặc thẻ | Như PayPal | Dự phòng nếu không muốn dùng Ko-fi; chưa xác minh được |
| GitHub Sponsors | Có (VN có trong danh sách từ 10/2023) | Tài khoản GitHub | 0% với tài khoản cá nhân | Không hợp: người chơi game hầu như không có GitHub |
| Buy Me a Coffee | Không chắc; chỉ trả qua Stripe, có báo cáo 10/2026 là không rút được về VN | Thẻ | 5% + phí Stripe | Loại |
| Patreon | Rút qua PayPal/Payoneer | Tài khoản Patreon | 8–12% | Nặng, thiên về membership; không cần |
| Wise | Wise ghi rõ Việt Nam chưa có tài khoản Wise | — | — | Loại |

Phí PayPal lấy từ trang phí PayPal VN; trang phí cá nhân ghi cập nhật lần cuối 31/5/2021 nên con số có thể đã đổi. Phí Ko-fi 0% trên donation theo nhiều nguồn thứ ba (trang pricing của Ko-fi chặn truy cập tự động); có nguồn nói tài khoản mới có thể bị thu 5% trên tip cho tới khi tắt trong cài đặt, cần kiểm tra khi lập tài khoản.

## Đề xuất triển khai (chưa làm)

1. Anh tạo tài khoản Ko-fi, nối PayPal VN (tài khoản PayPal đã xác minh, liên kết ngân hàng VN). Việc tạo tài khoản và nhập thông tin thanh toán anh tự làm.
2. Trong `#donate-dialog`, thêm khối "Ủng hộ từ nước ngoài" với nút link `https://ko-fi.com/<handle>` (`target="_blank" rel="noopener"`), không nhúng widget/script Ko-fi (tránh thêm bên thứ ba, cookie và ảnh hưởng consent GA).
3. Thứ tự theo locale: bản vi để VietQR trước, Ko-fi sau; bản zh/ja để Ko-fi trước, VietQR sau kèm ghi chú "dành cho ngân hàng Việt Nam". Sửa câu `DONATE_NOTE` bản zh/ja cho đúng.
4. Ghi sự kiện GA `feedback.donate_link` khi bấm nút Ko-fi, thêm assertion vào hai spec e2e hiện có.
5. Thay đổi chỉ chạm layout, `js/donate.js`, CSS và test; không đụng worker, schema hay pipeline, nên không thuộc nhóm rủi ro cao theo AGENTS.md.

## Nguồn

- [PayPal VN: phí người dùng cá nhân](https://www.paypal.com/vn/webapps/mpp/paypal-fees)
- [PayPal VN: phí người bán (4,40% + phí cố định cho giao dịch thương mại từ ngoài VN)](https://paypal.com/vn/webapps/mpp/merchant-fees?locale.x=en_VN)
- [PayPal: quốc gia và tính năng (VN: gửi, nhận, rút)](https://developer.paypal.com/docs/payouts/standard/reference/country-feature/)
- [Ko-fi help: dùng Stripe ở nước nào, ngoài danh sách thì dùng PayPal](https://help.ko-fi.com/hc/en-us/articles/360009265834-Can-I-use-Stripe-in-my-country)
- [Ko-fi: phí và payout (nguồn thứ ba)](https://www.gemlist.io/blog/how-much-does-kofi-take)
- [GitHub Sponsors: vùng được hỗ trợ](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors)
- [GitHub: Sponsors mở thêm 35 vùng (10/2023)](https://github.blog/changelog/2023-10-03-github-sponsors-is-now-available-in-35-new-regions)
- [Báo cáo Buy Me a Coffee không trả về VN](https://github.com/Eliitme/Cluvia/pull/5)
- [Wise: Việt Nam chưa có tài khoản Wise](https://wise.com/vn/account/)

## Traffic theo quốc gia (anh cung cấp, 2026-12-03)

Bảng "Quốc gia hàng đầu" theo lượt nhấp: Việt Nam 49%, Nhật Bản 28%, Đài Loan 10%, Hong Kong 10%. Trung Quốc đại lục không nằm trong top.

- Khoảng một nửa lượt nhấp đến từ ngoài Việt Nam, nên nút ủng hộ quốc tế đáng làm.
- Cả Nhật, Đài Loan và Hong Kong đều dùng PayPal và thẻ Visa/Master/JCB phổ biến, nên Ko-fi + PayPal phủ được cả ba. Không cần kênh riêng cho Trung Quốc đại lục (Alipay/WeChat Pay).
- Nhật là nhóm nước ngoài lớn nhất, nên bản `/ja/` đặt Ko-fi lên trước VietQR là đúng ưu tiên.
- Ghi nhận ngoài phạm vi: bản `/zh/` dùng chữ giản thể, trong khi người đọc tiếng Trung đang đến từ Đài Loan và Hong Kong (dùng chữ phồn thể). Việc này không thuộc tính năng ủng hộ.

## Zypage và Streamlabs (bổ sung theo yêu cầu)

Cả hai đều làm cho **người livestream** (thông báo donate hiện lên màn hình OBS), không phải cho website. Không cái nào hơn Ko-fi cho mục đích của Cẩm Nang; vẫn giữ đề xuất Ko-fi + PayPal.

**Zypage** ([zypage.com](https://zypage.com/)), nền tảng Việt Nam:
- Một trang donate gắn được nhiều cổng của chính mình: VietQR (qua SePay, PayOS, Pay2S), MoMo, PayPal, Stripe, Binance và một số ví Philippines, Thái. Tiền vào thẳng tài khoản của mình, Zypage không giữ tiền, không phí rút.
- Điểm cộng: gom VietQR và PayPal vào một link, có thông báo tự động khi có tiền.
- Điểm trừ:
  - Giao diện chỉ có tiếng Việt (không thấy bản Anh/Nhật/Trung), trong khi khoảng một nửa lượt nhấp đến từ Nhật, Đài Loan, Hong Kong.
  - Phần quốc tế vẫn đi qua PayPal, nên phí giống hệt Ko-fi. Stripe thì không mở cho tài khoản Việt Nam.
  - Bảng giá và hạn mức giao dịch theo tháng không công bố rõ. Trang tài liệu `doc.zypage.com` không truy cập được, và có nguồn nói gói miễn phí giới hạn theo hạn mức.
  - Nền tảng mới và nhỏ, rủi ro đóng cửa hay đổi điều khoản cao hơn Ko-fi.
  - Site đã có VietQR riêng, nên phần mạnh nhất của Zypage là thừa.

**Streamlabs** ([streamlabs.com](https://streamlabs.com/)):
- Trang tip cho streamer Twitch/YouTube, phải đăng nhập bằng tài khoản stream. Streamlabs không lấy phí trên tip.
- Ở Việt Nam chỉ dùng được PayPal. Tip bằng thẻ đi qua Stripe, mà danh sách nước hỗ trợ không có Việt Nam.
- Kết quả: cùng phí PayPal như Ko-fi nhưng thêm ràng buộc tài khoản stream và giao diện thiết kế cho livestream. Loại.

Nguồn: [Zypage trang chủ](https://zypage.com/), [review Zypage (Phạm Huy blog)](https://www.phamhuyblog.com/2026/11/huong-dan-tham-gia-su-dung-zypage-pham-huy-blog.html), [Streamlabs: thiết lập tipping](https://support.streamlabs.com/hc/en-us/articles/50635504413467-Quick-Guide-Setting-Up-Tipping-on-Streamlabs), [Streamlabs: Stripe tipping FAQ](https://streamlabs.com/content-hub/post/stripe-tipping-faqs).

## Câu hỏi chưa giải quyết

- Anh đã có tài khoản PayPal VN xác minh chưa, và muốn dùng handle Ko-fi nào?
