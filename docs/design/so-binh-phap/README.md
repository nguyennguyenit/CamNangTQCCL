# Design "Sổ binh pháp" — bản chụp canvas

Bản chụp mã nguồn canvas Design dùng làm chuẩn thị giác cho đợt redesign. Contract và quyết định: [brainstorm-260923-2001-so-binh-phap-redesign.md](../../../plans/reports/brainstorm-260923-2001-so-binh-phap-redesign.md).

| | |
|---|---|
| Canvas | <https://claude.ai/artifact/3DCaKGmErusaPbwg7B9SQu> (riêng tư — cần quyền của chủ canvas). Dựng lại 2026-11-11 ở tổ chức claude.ai hiện tại từ chính bản chụp này, vì canvas cũ <https://claude.ai/artifact/JshDEV8qspJo6VJ6rgiB71> nằm ở tổ chức khác — xem mục "Canvas mới và 28 artboard thiết kế mới" |
| Phiên bản chụp | `1794421053-4100` (canvas mới: 111 artboard của bản cũ `1792668192-0861` + 28 artboard thiết kế mới; lịch sử bản cũ: Soi đội chụp lại từ site, thiết kế lại 3 công cụ, khu Quản trị, 47 artboard dựng từ site thật, Tra cứu, Logo — xem các mục dưới) |
| Ngày chụp | 2026-11-11 |
| Nội dung | `project/canvas.json` (vị trí, kích thước, tiêu đề artboard) + 139 artboard `project/*.dc.html` + `project/support.js` (shim tự viết, xem dưới) + `project/_blob/` (62 asset: stylesheet, font, logo, ảnh chiến báo mẫu, chân dung tướng — tên file là id asset của canvas mới) + 136 ảnh chuẩn `screens/*.png` (3 artboard `Dir*` không chụp) |
| Ảnh chuẩn | Chụp lại 2026-11-11 bằng `scripts/design-capture.mjs` (136 artboard, đủ cả 18 artboard Đội cộng đồng/quản trị trước đây chưa có ảnh và 28 artboard mới) · đối chiếu gần nhất 2026-09-24 với canvas bản `1790202333-0a0d`; **các artboard thêm sau ngày đó chưa đối chiếu shim với runtime canvas** |

## Quy ước

- Canvas là chuẩn thị giác: lấy đúng màu, cỡ chữ, spacing, radius từ mã nguồn artboard; **không** copy inline style vào site — chuyển thành class/token CSS.
- Chiều cao artboard đã đo theo nội dung; canvas không phải chuẩn pixel tuyệt đối theo chiều dọc.
- Chữ mẫu, số liệu, dữ liệu đội trong artboard là mockup (mùa OG · Binh Diễn Xuân Thu); dữ liệu thật lấy từ `data/`.
- `[KÊNH LIÊN HỆ]`, `[NGÀY CẬP NHẬT]` là chỗ giữ, chưa có giá trị thật.
- 3 artboard hướng A/B/C (`DirA-ChienBao`, `DirB-BangTra`, `DirC-ThuyMac`) chỉ để so sánh — không implement.

## Xem artboard và ảnh chuẩn

- **Ảnh chuẩn** `screens/<Artboard>.png`: trạng thái mặc định của từng artboard, rộng đúng `w` trong `canvas.json`, DPR 1, chụp cả trang (nội dung dài hơn `h` vẫn giữ). Đây là ảnh đặt cạnh ảnh localhost khi soát mỗi bước.
- **Xem trên trình duyệt:** `node scripts/design-capture.mjs --serve` rồi mở URL được in ra. Bấm được menu thả/nút có `onClick` như trên canvas. Mở trực tiếp `file://` không chạy (shim phải đọc lại mã nguồn trang qua HTTP).
- **`project/support.js` là shim tự viết, không phải runtime gốc của canvas.** Nó chỉ hiểu `<x-dc>`, `<helmet>`, `<sc-if value>`, `<sc-for list as>`, `{{ đường.dẫn }}`, `onClick="{{ hàm }}"`, `baseVals()`/`renderVals()`, `this.props` (lấy `default` trong `data-props`), `this.state`/`this.setState`. Gặp thẻ `sc-*` lạ, biểu thức ngoài dạng đường dẫn, biến không có hoặc còn sót `{{` → hiện dải báo lỗi đỏ, script chụp dừng với mã lỗi 1.
- **Ảnh chân dung tướng** trong `Lookup`/`LookupProfile`/`LookupMobile`/`LookupProfileMobile`/`LookupAdvisorsDetailMobile` là asset tải lên canvas (`/_blob/…`, lấy từ `iconUrl` của `data/heroes-dict.json`), từ 2026-11-11 có bản sao trong `project/_blob/` (canvas mới tải lên lại) nên ảnh chuẩn đã có chân dung. Site thật vẫn dùng `iconUrl` + fallback ô màu phe chữ Hán. **Ngoại lệ (2026-10-15):** quyết định "không self-host chân dung" (C3/brainstorm §3) bị thay cho riêng tướng chụp từ client Global (Minh Giám 24.526), vì không có URL từ xa — ảnh nằm ở `public/heroes/<slug>.webp` và `iconUrl` là `/heroes/<slug>.webp` (xem `docs/unified-lookup.md`). Ảnh của tướng baseline vẫn không lưu trong repo.
- Artboard tải font từ Google Fonts như canvas → chụp cần mạng (~35 giây cho 25 artboard). Script tải **mọi** lát unicode-range của các font trước khi chụp (lát nào lỗi mạng thì chụp lại artboard đó, tối đa 3 lần); dừng nếu Be Vietnam Pro hoặc Noto Serif Display chưa tải. Chụp lại nhiều lần vẫn có thể lệch dưới 1 px ở vị trí nét chữ serif/chữ Hán (Chrome), không đổi bố cục — đừng commit ảnh chỉ vì lệch kiểu này.

### Đối chiếu shim với canvas (2026-09-24)

Canvas chỉ mở được trong Chrome profile của chủ canvas (tài khoản đã đăng nhập claude.ai). Hai cách đã kiểm:

- **Runtime gốc:** menu xuất của một artboard (Play full screen → Export → HTML .zip) kèm `support.js` + `vendor/react*.js` của canvas. Dựng cả 25 artboard của bản chụp này bằng runtime gốc trong thư mục tạm (không commit runtime) rồi so với ảnh do shim dựng: **24/25 trùng từng pixel**; `StyleGuide` lệch 143 px ở dòng mã màu phe (khử răng cưa chữ, nhìn không khác).
- **Canvas đang chạy:** Export PDF toàn bộ 28 artboard từ canvas bản `1790202333-0a0d`, raster 96 dpi, so với ảnh shim cắt đúng `h`: kích thước 28/28 khớp `canvas.json`; sau khi thu nhỏ 25% để bỏ nhiễu khử răng cưa, lệch ≤ 0,3% ở mọi artboard (chỉ viền chữ Hán) → nội dung canvas hiện tại trùng bản chụp `1790191281-3a81`.

Lần sau canvas đổi: chụp lại theo mục dưới và lặp lại một trong hai cách trên. Lệch → sửa `support.js` rồi chụp lại; không sửa `.dc.html`.

## Artboard dựng từ site thật (2026-09-29)

Theo yêu cầu "đồng bộ mockup với repo, trừ Tra cứu": các artboard trang là **DOM của site thật** (build cây làm việc `main` lúc 02:44 ngày 2026-09-29, sau commit `a1d60c4` + phần Khai hoang Chạm Sứ/quân thủ mỏ) chụp ở 1440/390, giữ nguyên class và dùng stylesheet của site. `StyleGuide`, `Logo`, `DirA/B/C` giữ bản vẽ tay.

- **47 artboard trang:** `Landing`, `LandingMenu`, `LandingZh`, `Main`, `MainTable`, `TeamDetail`, `DoiKhac`, `DoiKhacDetail`, `Coexist`, `Khaihoang`, `KhaihoangDetail`, `Recruit`, `Analyze`, `Roster`, `ChienBao`, `BaiViet`, `Terms`, `Privacy`, `CommunityRules`, `Disclaimer`, `NotFound`, `LookupHub` (mục lục `/tra-cuu/`), `LookupBooks` (`/tra-cuu/binh-thu/`, 20 thẻ desktop / 12 mobile) (mỗi trang có bản `…Mobile` 390; Đội chuẩn mobile là `MobileList`, `MobileTable`, `MobileFilters`).
- **19 artboard Tra cứu** (desktop + mobile): phần `<main>` vẫn là bản vẽ tay đang thiết kế; chỉ header + footer (và menu mobile, rail nhảy nhanh) thay bằng DOM site của `/tra-cuu/tuong/`. `LookupProfile`, `LookupTacticProfile` là hộp thoại phủ lưới nên không gắn footer.
- Stylesheet là `css/styles.css` tải lên canvas làm asset (`/_blob/9eebe14a…`): font trỏ về asset canvas, `body[data-page-section]` đổi thành `.dc-body[data-page-section]` (gốc artboard mang class `dc-body` + thuộc tính của `<body>`). Bản sao trong `project/_blob/`; `scripts/design-artboards.mjs` đoán kiểu nội dung cho `/_blob/…` để shim áp được stylesheet/font.
- Danh sách dài đã cắt: Đội chuẩn và Đội khác 6 thẻ (desktop) / 3 (mobile) / 2 (bộ lọc mở); Khai hoang 6 / 3. `LandingMenu` 1440×900 và `LandingMenuMobile` 390×844 chỉ minh họa menu mở.
- Nút mở/đóng có `aria-controls` (menu thả, menu mobile, bộ lọc, quick-nav, footer "Game chính thức") chạy được trong Play qua state của `DCLogic`; link nội bộ trỏ sang artboard tương ứng, link không có artboard (các trang `/zh/…` khác Landing) thành `#`.
- Mẫu: chi tiết Đội chuẩn `/doi-chuan/pk-s24-tiem-long-dieu-thuyen/`, chi tiết Đội khác `/doi-khac/tan-ngo-thuong/`, chi tiết Khai hoang `/khai-hoang/gia-cat-khac-sp-ma-sieu-phap-chinh/` (cặp mà `scripts/design-compare.mjs` dùng). Bản build tĩnh không có Worker nên khối cộng đồng ở trang chi tiết đội hiện "tạm thời không khả dụng"; `BaiViet` là trạng thái chưa có bài viết.
- Site đổi sau này: chụp lại DOM rồi thay các artboard này; không sửa tay class/markup trong artboard (sửa ở repo).

## Khu Quản trị (thiết kế mới, 2026-09-29)

12 artboard `AdminReports`, `AdminPosts`, `AdminPostEditor`, `AdminComments`, `AdminFeedback`, `AdminAI` (+ bản `…Mobile`) là **thiết kế đề xuất** cho `/quan-tri/`; site hiện dựng trang này bằng `js/community-admin.js` với tab và class `cm-*`, gần như chưa có CSS riêng. Header/footer là DOM site của `/quan-tri/` (nút đăng nhập thay bằng ảnh đại diện quản trị); phần thân vẽ tay theo token Sổ binh pháp.

- Nội dung bám đúng chức năng hiện có của `community-admin.js`: duyệt/từ chối chiến báo kèm lý do; danh sách + soạn bài (ngôn ngữ, slug, khoá bản dịch, tiêu đề, mô tả SEO, thẻ, ảnh bìa, Markdown + xem trước, FAQ, lưu nháp/xuất bản/xoá); xoá bình luận; lọc góp ý theo trạng thái/loại, đánh dấu đã xử lý; nhà cung cấp AI theo thứ tự failover (lên/xuống, bật/tắt, sửa, xoá, key chỉ hiện 4 số cuối).
- Đã dựng vào site 2026-10-15 (`js/community-admin.js`, class `adm-*`, component `khung-quan-tri` · `the-quan-tri` · `trinh-soan-bai` trong `tokens.json`): cột điều hướng trái (≤960px hàng chip cuộn ngang), mỗi khu mở bằng hash (`#chien-bao`, `#bai-viet`, `#binh-luan`, `#gop-y`, `#soi-doi`, `#ai`); trình soạn bài mobile có công tắc Soạn / Xem trước; số đếm trên điều hướng và dòng "x chưa xử lý · y đã xử lý" của Góp ý lấy từ `GET /api/admin/counts` (Bài viết đếm bản nháp; Soi đội đếm ảnh chờ duyệt; Bình luận, AI không có số). Site khác artboard ở: phần **Tính năng** của khu AI (chuỗi failover riêng từng tính năng, có sau ngày vẽ artboard), dựng theo cùng thẻ/ô nhập; không có nhãn "Đang dùng" (mỗi tính năng có chuỗi riêng nên không còn một nhà cung cấp "đang dùng" chung); khu AI tên "AI" vì gồm cả nhà cung cấp lẫn tính năng. Đã đối chiếu 2026-10-15 với canvas đang chạy (`1792062130-1fa1`): 12 artboard `Admin*` và `canvas.json` trùng từng byte với bản chụp này.
- Dữ liệu trong artboard là mẫu (tên người chơi, email `@example.com`, bài viết, endpoint dự phòng `api.example-ai.com`).

## Công cụ Beta — thiết kế lại (2026-09-29)

14 artboard vẽ tay (thân trang) trong khung header/footer thật của site, bám đúng tính năng hiện có trong repo cùng ngày: `Recruit`, `RecruitFiveStar` (`js/recruit-tracker.js`, store v2: tài khoản + đồng bộ ☁, "2 miễn phí" / "Đủ 4" / "Có 5★", tiến độ bảo hiểm 30, Chỉnh số, Hoàn tác, gói hạn giờ, thống kê, nhật ký sửa/xoá, Xuất/Nhập JSON); `Analyze`, `AnalyzeReview`, `AnalyzeResult` (`js/analyze.js`: chọn ảnh/Nhập tay, lịch sử trên máy, kiểm tra 3 tướng × chiến pháp A/B + binh thư với Khớp/Không chắc/Không rõ, đối chiếu Đội chuẩn theo mùa + Đội khác, chép link, tải PNG); `Roster`, `RosterResult` (`js/roster-recommend-ui.js`: mùa + ưu tiên, 3 bước đọc ảnh, kiểm tra kho và đội khóa, 5 đội với nhãn trạng thái và "Đã thay", mục Thiếu món với món bù, "Vì sao?", "Dùng món này"). Mỗi artboard có bản `…Mobile`.

- Thay các artboard chụp từ site trước đó cho ba trang này. `Recruit`/`RecruitFiveStar` (+ Mobile) đã dựng vào site 2026-10-05 (`js/recruit-tracker.js`); site khác artboard ở: toast Hoàn tác nổi giữa đáy màn hình (artboard vẽ trong dòng chảy), nút Hoàn tác 44px, thông báo lưu dữ liệu giữ câu "có thể mất khi xóa dữ liệu trang" theo `docs/design-guidelines.md`.
- Stylesheet asset mới `/_blob/a3951dbf…` (css/styles.css cùng ngày); các artboard khác vẫn dùng `/_blob/9eebe14a…`.
- `AnalyzeReview` (2026-10-03) sửa tay ngoài canvas: khối tình trạng đọc (đếm Khớp/Để trống/Không chắc/Không rõ + link tới ô cần xác nhận), ô khớp chỉ còn dấu ✓ trong ô nhập, ô lỗi tô nền và gợi ý gần nhất kèm nút Để trống, thanh Đối chiếu dính đáy có tiến độ x/12 ô; cao 2049. Chưa đưa lên canvas, `AnalyzeReviewMobile` chưa đổi theo.
- `Analyze` (2026-10-04) sửa tay ngoài canvas cùng hướng với `AnalyzeReview`: tiêu đề + dải bước gọn một hàng, khung thả ảnh ngang kèm phím dán, mục "Ảnh đọc được" (màn đội hình 1 đội / màn chiến báo 2 phe), disclaimer theo `docs/design-guidelines.md` (đếm ẩn danh, chỉ lưu ảnh khi tự bấm Gửi ảnh này), "Cách hoạt động" dời vào khung chính, lịch sử dạng danh sách có số đội 4/10; cao 1638. Chưa đưa lên canvas, `AnalyzeMobile` chưa đổi theo.
- `AnalyzeResult` (2026-10-04) sửa tay ngoài canvas cùng hướng: dải bước 1–2 xong, cột trái dính đầu trang (đội đã xác nhận + Sửa đội, Chép link/Tải ảnh PNG, khối "Giúp AI đọc đúng hơn" có checkbox đồng ý + Gửi ảnh này), mỗi đội là bảng Tướng × Chiến pháp A/B × Binh thư (đúng xanh, khác đội viền đứt đỏ, "Đội dùng: …", tướng thừa, Thiếu tướng), số khớp x/3 tướng · x/6 chiến pháp thay cho con số không nhãn (113/98, không có trong dữ liệu); cao 2158. Chưa đưa lên canvas, `AnalyzeResultMobile` chưa đổi theo.
- Dữ liệu trong artboard là mẫu (tên tài khoản, lượt, gói, kho, lời giải thích AI).

## Soi đội từ ảnh — chụp theo code (2026-10-05)

Code đã làm theo thiết kế công cụ ngày 29/09 rồi đi xa hơn (commit `e346ac4`, `2bdee17`), nên 8 artboard `Analyze`, `AnalyzeSides` (mới: ảnh có hai phe → "2 · Chọn phe"), `AnalyzeReview`, `AnalyzeResult` (+ `…Mobile`) được **chụp lại từ trang thật** bằng `scripts/design-canvas/capture-analyze.mjs`: Turnstile và Worker được giả lập, lượt đọc mẫu khớp **ảnh chiến báo thật** do người dùng cung cấp (bản client Trung: Gia Cát Khác · Thái Sử Từ · Tả Từ thắng Đinh Phụng · Trần Võ · Đổng Tập; asset canvas `bb96d6d2…`), cố ý chép sai một dòng (速乘其力) để có ô Không chắc; đối chiếu ở mùa PK-S26 (đội "Chư Thái Tả" khớp trọn). Stylesheet `27571042…`.

Công cụ dựng artboard từ site nằm ở `scripts/design-canvas/` (chụp DOM, đổi link sang artboard, asset `/_blob`, kiểm tra qua shim); thư mục làm việc `.cache/design-canvas/` (gitignore).

## Đội cộng đồng · quản trị Người dùng/Nhật ký — chụp theo code (2026-10-22)

18 artboard (9 màn × desktop/mobile, canvas bản `1792668192-0861`) **chụp từ trang thật** của các tính năng có sau ngày vẽ canvas, xếp thành hai dải ở cuối canvas:

- **Đội cộng đồng** (`/doi-cong-dong/`, commit `1a239fc`): `DoiCongDong` (danh sách, mùa/sắp xếp/lọc 3 tướng), `DoiCongDongDetail` (`?id=`: bảng tướng × chiến pháp, phân tích, bình chọn, chiến báo, bình luận), `DoiCongDongNew` (`?new=1`: AI đã điền nháp, một ô chưa tra được, cảnh báo đội cùng 3 tướng), `DoiCongDongMine` (`?mine=1`: chờ duyệt / bị từ chối kèm lý do / đã duyệt), `BanNotice` (thông báo tài khoản bị khoá ở header, `?error=ACCOUNT_BANNED`, commit `23e0b17`).
- **Quản trị**: `AdminTeams` (`#doi-cong-dong`, root: khối Mùa đang mở, 3 đội chờ duyệt, đội đầu mở "Xem phân tích"), `AdminUsers` (`#nguoi-dung`), `AdminUserBan` (chi tiết người dùng + hộp thoại Khoá tài khoản), `AdminAudit` (`#nhat-ky`).

Cách dựng: `node scripts/design-canvas/capture-community.mjs` (mock `/api/**` bằng `tests-e2e/helpers/community-mock.mjs`; đội mẫu lấy tướng + chiến pháp thật của Đội khác) rồi `build-community-boards.mjs <stylesheet> <ảnh mẫu> <bảng ảnh>`. Canvas không tải ảnh ngoài nên chân dung tướng (`iconUrl` từ xa và `/heroes/*.webp`) được tải lên canvas, bảng đổi nằm ở `.cache/design-canvas/boards/image-map-community.json`; ảnh đội và ảnh tải lên dùng ảnh chiến báo mẫu `bb96d6d2…`. Hộp thoại mở bằng `showModal()` không có top layer trong artboard nên được vẽ lại thành nền mờ + hộp đặt cố định. Chiều cao lấy số lớn hơn giữa lúc chụp (ảnh mock 1×1) và lúc dựng qua shim (ảnh mẫu thật). Stylesheet `84802a07…`. Chưa có bản zh; ảnh chuẩn `screens/*.png` của 18 artboard này có từ lần chụp 2026-11-11.

Điều thấy khi chụp (của site, chưa sửa): trang `/doi-cong-dong/` có hai tiêu đề "Đội cộng đồng" liền nhau (h1 tĩnh + h2 do JS thêm); thẻ đội không có ảnh hiện chữ "null" (`js/community-teams.js` truyền `null` vào `card.append`; server bắt buộc 1–3 ảnh nên hiếm gặp); nút đóng "×" của thông báo bị khoá rơi xuống dòng riêng ở desktop.

## Canvas mới và 28 artboard thiết kế mới (2026-11-11)

Canvas cũ nằm ở tổ chức claude.ai khác, phiên làm việc không đọc được, nên canvas được dựng lại ở tổ chức hiện tại từ bản chụp này: 62 asset tải lên lại (id mới; 20 chân dung tướng thiếu trong `_blob/` cũ lấy lại từ `iconUrl` của `data/heroes-dict.json`), mọi `/_blob/<id>` trong artboard và stylesheet đổi sang id mới, `canvas.json` giữ nguyên vị trí/ghi chú (tiêu đề canvas đổi thành "Sổ binh pháp"). Bảng đổi id cũ → mới nằm ở `.cache/design-canvas/new-canvas/idmap.txt` (gitignore).

28 artboard **vẽ tay, thiết kế đề xuất** (desktop 1440 + mobile 390, header/footer là DOM site của artboard cùng khu), xếp thành 3 dải "Thiết kế mới" ở cuối canvas, link chéo giữa các màn mới. Artboard chụp từ site của cùng màn vẫn giữ để so.

- **Đội cộng đồng:** `DoiCongDongMoi`, `DoiCongDongDetailMoi`, `DoiCongDongNewMoi`, `DoiCongDongMineMoi`, `BanNoticeMoi` (+ `…Mobile`). Sửa trong thiết kế: một h1 duy nhất, trạng thái thẻ không ảnh, nút đóng thông báo bị khoá cùng hàng. Form đăng đội theo khối tình trạng đọc AI của Soi đội.
- **Quản trị:** `AdminTeamsMoi`, `AdminAnalyze` (khu Soi đội, trước đây chưa có artboard), `AdminAIFeatures` (khu AI có phần Tính năng), `AdminUsersMoi`, `AdminUserBanMoi`, `AdminAuditMoi` (+ `…Mobile`).
- **Trang chưa có artboard:** `DoiCuaToi` (`/doi-cua-toi/`), `BaiVietDetail` (`/bai-viet/<slug>/`), `MainKho` (Đội chuẩn có badge kho, plan `plans/261111-1131-doi-chuan-badge-kho`) (+ `…Mobile`). `DoiCuaToi` và `MainKho` có dải nét đứt phía trên header để chuyển trạng thái (đăng nhập/khách, có/chưa có kho) — chỉ để xem trên canvas, không thuộc site. `MainKho` chỉ vẽ badge ở chế độ Thẻ.
- Đề xuất khác code hiện tại (cần sửa code nếu theo): chip binh chủng thay select và hộp xác nhận xoá trong trang (đăng đội / đội của tôi); dòng ngày hết khoá và nhãn nút theo thời hạn (khoá tài khoản); nhật ký nhóm theo ngày; Soi đội hiện tên tiếng Việt thay id thô; danh sách món thiếu hiện ra trên thẻ Đội chuẩn (code chỉ để trong `title`).
- Chiều cao là ước lượng lúc vẽ (chưa đo theo nội dung như các artboard cũ). Dữ liệu là mẫu.

### Nền dùng chung khi dựng vào site (2026-11-13)

Dựng theo 4 nhóm, mỗi nhóm một nhánh/PR cắt từ cùng một commit nền (issue #74). Khảo sát 28 artboard tìm mẫu dùng ở ≥ 2 nhóm; mẫu chỉ một nhóm dùng để nhóm đó tự làm.

- **Chip chọn một** — component `chip-chon-mot` (`.chip-chon`, nhóm radio). Artboard vẽ ở `DoiCongDongNewMoi` (`.ccd-troop`, ô Binh chủng). Không dùng lại `chip-loc`: chip lọc là nút bật/tắt nhiều lựa chọn (`aria-pressed`, viên 999, nền panel-3), còn chip này chọn đúng một giá trị (góc 10, nền panel, chấm binh chủng có vòng `shadow.ring-select-ink` khi chọn). `DoiCuaToi` vẽ binh chủng là ô chữ tự do "Binh chủng / ghi chú", chưa vẽ chip.
- **Hộp xác nhận trong trang** — component `hop-xac-nhan` + helper `js/inline-confirm.js` (`confirmInPage({ title, message, confirmLabel, danger, onConfirm })` → `Promise<boolean>`), thay `window.confirm`. Artboard vẽ ở `DoiCongDongMineMoi` (`.ccd-dialog`); `DoiCuaToi` ghi "Xóa hộp, nhóm hoặc đội luôn hỏi lại trước khi xóa". `<dialog>` + `showModal()`, `role="alertdialog"` có tiêu đề/mô tả, focus vào Huỷ, Tab vòng trong hộp, Escape/Huỷ/bấm nền trả focus về nút đã mở, thao tác lỗi hiện `role="alert"` và giữ hộp mở. Kiểm ở `tests-e2e/inline-confirm.spec.mjs`.
- **Đầu nhóm theo ngày** ("Hôm nay · 11 thg 11, 2026") chỉ có ở `AdminAuditMoi` → nhóm Quản trị tự làm.
- Token mới: `size.dialog-confirm`, `shadow.ring-select-ink`. Bổ sung `color.faction.han` / `han-select` (đã có trong CSS từ commit `20e2cbc` nhưng thiếu trong `tokens.json`, làm `--check` đỏ).
- **So ảnh có mock:** `node scripts/design-canvas/compare-moi.mjs [--base <url>] [--only <nhóm>] [--pair '<json>'] [--theme dark]` (mặc định `--base http://127.0.0.1:4321` của `pnpm run preview`, ra `.cache/design-compare/moi/`). Chặn `/api/**` bằng `tests-e2e/helpers/community-mock.mjs` với trạng thái `khach` / `dang-nhap` / `quan-tri` (root) / `bi-khoa` (khoá có hạn) — `scripts/design-canvas/moi-mock-states.mjs`, dữ liệu mẫu ở `community-samples.mjs`; chụp fullPage đúng bề rộng artboard, DPR 1, ghép cạnh `screens/<Artboard>.png`; **exit 1 khi trang ở bề rộng ≤ 390 tràn ngang** (`scrollWidth > clientWidth`, in phần tử thò ra xa nhất). Hình dạng cặp ghi ở đầu file script.

Quy tắc chống xung đột (để 4 PR gộp theo thứ tự bất kỳ): mỗi nhóm chỉ viết CSS giữa hai mốc `/* moi:<nhóm>:start */` … `/* moi:<nhóm>:end */` của mình trong `css/styles.css`; component riêng của nhóm chèn vào `tokens.json` `components` **ngay sau** mục neo của nhóm (nhiều component thì nối tiếp nhau sau neo); cặp so ảnh ở `scripts/design-canvas/moi-pairs/<nhóm>.mjs`; trong README chỉ sửa dòng tình trạng của nhóm mình bên dưới; trong `docs/project-changelog.md` chỉ sửa mục của nhóm mình ở bản ghi 2026-11-13 "Thiết kế mới". Token dùng chung mới (màu, thang) mà nhiều nhóm cần thì báo lại để thêm vào nền, không tự thêm ở hai nhánh.

### Tình trạng dựng vào site

- **Đội cộng đồng** (`DoiCongDongMoi`, `DoiCongDongDetailMoi`, `DoiCongDongNewMoi`, `DoiCongDongMineMoi`, `BanNoticeMoi` + Mobile): **đã dựng** (2026-11-13) · 10 cặp so ảnh, 390px không tràn ngang, ảnh ghép ở `plans/261113-0116-thiet-ke-moi/reports/visual/doi-cong-dong/` · component `dau-trang-doi-cong-dong`, `the-doi-cong-dong`, `chi-tiet-doi-cong-dong`, `form-dang-doi`, `the-doi-cua-toi-cong-dong`, `thong-bao-khoa` (sau neo `components.chip-chon-mot`) · khối CSS `/* moi:doi-cong-dong:start */` · cặp `moi-pairs/doi-cong-dong.mjs` · lệch có chủ ý: bỏ dòng "Binh thư" (đội cộng đồng không lưu binh thư); chiến báo + bình luận là component dùng chung (`js/community-reports.js`, `js/community-comments.js`): trang đội truyền thêm bộ tra tên tướng (tên Việt / chữ Hán theo trang, phía đội ta ưu tiên bản SP của đội, tên không tra được giữ chữ gốc; danh sách vẽ ngay bằng tên gốc rồi thay tên) và số bình luận do worker đếm cho tiêu đề "Bình luận 12" (có thể gồm bình luận đã ẩn); thẻ chiến báo xếp ảnh trái, nhãn Thắng/Thua cùng hàng người gửi như artboard; các trang khác dùng hai component này không đổi. Lệch còn giữ: nút "Gửi chiến báo" nằm dưới đoạn mô tả (không cùng hàng), chiến báo/bình luận kèm nhãn ngôn ngữ "[VI]" vì kho chung vi/zh

- **Quản trị** (`AdminTeamsMoi`, `AdminAnalyze`, `AdminAIFeatures`, `AdminUsersMoi`, `AdminUserBanMoi`, `AdminAuditMoi` + Mobile): đã dựng 2026-11-13 (nhánh `feat/thiet-ke-moi-quan-tri`) — Nhật ký nhóm theo ngày theo múi giờ người xem, Người dùng dạng bảng + chip trạng thái, hộp thoại Khoá có dòng ngày hết khoá và nhãn nút theo thời hạn, Soi đội hiện tên tiếng Việt (id không tra được hiện id + "chưa tra được"), AI có thẻ tóm tắt Tính năng, Đội cộng đồng có bộ lọc nút và phân tích gập mở; JS tách `js/community-admin-{audit,dialogs,scan,ai}.js` · neo `components.trinh-soan-bai` (sau neo: `nhat-ky-theo-ngay`, `bang-nguoi-dung`, `ho-so-nguoi-dung`, `hop-thoai-khoa`, `doi-cho-duyet`, `doi-chieu-soi-doi`, `ty-le-soi-doi`, `nut-chon-trang-thai`, `chuoi-failover-ai`) · khối CSS `/* moi:quan-tri:start */` (ba mốc con theo khu) · cặp `moi-pairs/quan-tri.mjs` (gộp `moi-pairs/quan-tri/*.mjs`, 12 cặp)

- **Đội của tôi** (`DoiCuaToi` + Mobile): đã dựng 2026-11-13 (nhánh `feat/thiet-ke-moi-doi-cua-toi`) — đầu trang có khối 5 trang nguồn, thanh hộp kèm tình trạng kho (có / chưa có kho), cảnh báo trùng có link tới thẻ, thẻ đội có viên Thiếu món / Ráp được / Thay thế / Trùng, trình soạn mở tại chỗ thay thẻ với bảng chọn món ngay dưới ô (mobile: mỗi tướng một khung thu gọn), thẻ mời đăng nhập cho khách; xóa hộp / nhóm / đội qua `confirmInPage`; ô "Binh chủng / ghi chú" giữ chữ tự do; ô Mùa chọn từ `seasons.json` đã pin; lệch artboard có chủ ý: bảng chọn có thêm nút "Bộ lọc" mở hàng chip `chip-loc` (thế lực / sao / cost, loại / nguồn / phẩm — giữ bộ lọc của bảng chọn cũ, artboard chỉ vẽ ô tìm); đang sửa mà đổi hộp, tạo / xóa hộp hay mở đội khác thì hỏi "Bỏ thay đổi chưa lưu?" khi bản soạn có thay đổi, rời trang (link, đóng tab) khi còn thay đổi chưa lưu thì `beforeunload` hỏi lại, và đội đang sửa bị xóa / chuyển hộp ở máy khác thì trình soạn giữ nguyên kèm thông báo (Lưu = thành đội mới trong hộp đang xem, Hủy = bỏ) — artboard không vẽ hai ca này; JS tách `js/my-teams-{cards,sections,icons,inline-picker}.js` · neo `components.hop-xac-nhan` (sau neo: `trang-doi-cua-toi`, `the-doi-cua-toi`, `trinh-soan-doi-cua-toi`) · khối CSS `/* moi:doi-cua-toi:start */` · cặp `moi-pairs/doi-cua-toi.mjs` (2 cặp; khách và hộp chưa có kho chụp riêng trong `plans/261113-0116-thiet-ke-moi/reports/visual/doi-cua-toi/`)

- **Bài viết + Đội chuẩn có kho** (`BaiVietDetail`, `MainKho` + Mobile): **đã dựng** (2026-11-13) · 4 cặp so ảnh, 390px không tràn ngang, ảnh ghép ở `plans/261113-0116-thiet-ke-moi/reports/visual/bai-viet-kho/` (gồm trạng thái "Chưa có kho") · component `the-doi-kho`, `bai-viet-chi-tiet` (sau neo `components.the-doi`) · token `type.bai-viet-*`/`type.kho-summary` chèn sau `type.book-line`, `size.bai-viet-*`/`size.kho-meter` sau `size.col-80` · khối CSS `/* moi:bai-viet-kho:start */` · cặp `moi-pairs/bai-viet-kho.mjs` (`--base` là dev server có bài mẫu: `node scripts/design-canvas/bai-viet-fixture.mjs --port 4371`) · lệch có chủ ý: khối hai cột "Mỏ 4 / Mỏ 5" của artboard là HTML riêng, thân bài Markdown nên hiện bằng bảng; kicker lấy chủ đề đầu của bài (bài không có trường thể loại); nhãn "Tóm tắt" cỡ nhãn caps 11px như các nhãn khác (artboard bị quy tắc `.bvd-summary p` đè thành 16px); badge + dòng thiếu có cả ở Thẻ gọn / Bảng (artboard chỉ vẽ Thẻ; ở Bảng danh sách nằm ở hàng phụ dưới hàng đội); số đội trên nút lọc kho ẩn khi đang lọc chip/tìm từ khoá; ô chú giải "thiếu từ 3 món" viền `--line`; chữ badge "Ráp được" màu mực, icon xanh (chữ xanh của artboard chỉ 4,47:1)

## Token & component

`tokens.json` là **golden master vi mô** (plan.md quyết định #15) và là nguồn duy nhất: màu sáng/tối/phe, font, vai trò chữ (`type`: size + line-height + weight + letter-spacing), thang `space`/`radius`/`control`/`shadow`/`border`/`z`/`motion`/`focus`, và **danh mục component** ở mục `components` (selector, cấu tạo, biến thể, trạng thái, bảng thuộc tính → token, artboard nguồn, phase sở hữu, phase dùng). Mỗi token ghi `source` (artboard, `renderVals`, StyleGuide hoặc CSS cũ). Không chép lại bảng giá trị ra tài liệu khác.

| Việc | Lệnh |
|---|---|
| Báo cáo tần suất giá trị artboard + giá trị thô của `css/styles.css` | `node scripts/design-tokens.mjs --extract [--report <file>]` |
| Soát khối `:root` khớp `tokens.json`, không mã màu ngoài khối token, không giá trị thô ngoài khối legacy | `node scripts/design-tokens.mjs --check` |
| So ảnh bố cục (vĩ mô, người duyệt — không pass/fail pixel) | `pnpm run build && pnpm run preview` rồi `node scripts/design-compare.mjs --phase NN [--theme dark]` |
| Đo computed style so với token (vi mô, tự động) | `node scripts/design-compare.mjs --tokens --phase NN [--theme dark] [--base http://127.0.0.1:4321]` |

Quy tắc:

- **Thêm token trước, dùng sau.** Giá trị mới phải có mục trong `tokens.json` kèm `source`, rồi CSS mới dùng `var(--…)`; không viết px/hex/`rgba()` trực tiếp. `--check` chặn giá trị thô và mã màu ngoài khối token.
- **Hai theme.** Token chỉ khai ở `color.light`/nhóm dùng chung = áp cho cả hai theme; chỉ khai `dark` khi bảng tối StyleGuide có giá trị tương ứng, hoặc khi ngưỡng tách lớp/tương phản của theme tối (`meta.contrast`) đòi giá trị khác — ghi lý do và tỉ lệ đo được ở `source`/`note`. Theme tối 2026-09-28 đã rời `renderVals dark` ở nền/thẻ/viền/son để đạt các ngưỡng đó.
- **Danh mục trước CSS.** Component mới phải có mục trong `components` trước khi viết CSS (thiếu thì bổ sung danh mục, không viết CSS riêng cho một trang).
- **Khối `legacy`** trong `css/styles.css` là CSS cũ đang thu dần: mỗi phase xóa phần mình viết lại khỏi khối và hạ `ceiling` trong comment `/* legacy:start ceiling=N */` xuống đúng số còn lại (không phase nào được tăng); Phase 10 đưa về 0.
- **Giá trị artboard không làm tròn**; chỗ contract thắng artboard (brainstorm §11.4) ghi ở `note` của token (ví dụ vùng bấm 40px → 44px).
- Vai trò chữ sinh ra `--type-<vai trò>` (font shorthand) và `--type-<vai trò>-spacing` khi có letter-spacing; thứ tự khai trong `tokens.json` chính là thứ tự trong `:root`.

## Font self-host

Font nằm ở `public/fonts/` (deployment copy nguyên trạng vào `dist/fonts/`, `_headers` có rule `/fonts/*`, verifier khóa từng byte). `@font-face` khai trong `css/styles.css` với `font-display: swap`, giữ đúng `unicode-range` ba subset của Google Fonts; `SiteLayout.astro` (mọi trang, kể cả Landing) preload 4 file dùng ngay màn đầu: Be Vietnam Pro 400 và Noto Serif Display 700, mỗi font hai subset latin và vietnamese (chữ có dấu nằm ở subset vietnamese).

**Nguồn gốc (tải 2026-09-25)** bằng `curl` với User-Agent Chrome hiện đại (Chrome/140):

```
https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Noto+Serif+Display:wght@700&display=swap
```

| File | Font | Subset | Byte | SHA-256 | URL nguồn (gstatic) |
| --- | --- | --- | --- | --- | --- |
| `be-vietnam-pro-400-vietnamese.woff2` | Be Vietnam Pro 400 | vietnamese | 4720 | `b0d9b8aec7f47207ce4065be34286203e0741c8329be6d05986b149f991f84c1` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVPSTAyLFyeg_IDWvOJmVES_Hw4BXoYZ7AjSh8.woff2` |
| `be-vietnam-pro-400-latin-ext.woff2` | Be Vietnam Pro 400 | latin-ext | 6880 | `c2ae124f149371e1b6209cbba234852310caeee3c32990a56ccb93ac1c7edb9a` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVPSTAyLFyeg_IDWvOJmVES_Hw5BXoYZ7AjSh8.woff2` |
| `be-vietnam-pro-400-latin.woff2` | Be Vietnam Pro 400 | latin | 12908 | `d25f70ff7404fddbeb150c9c687bf37069468a5cdf59117b2a30226d1ebfa5c0` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVPSTAyLFyeg_IDWvOJmVES_Hw3BXoYZ7Aj.woff2` |
| `be-vietnam-pro-500-vietnamese.woff2` | Be Vietnam Pro 500 | vietnamese | 5100 | `e83829fe40a88cff1c6ee213801661468bfed922771d1c382b4c1fdc269a5648` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HTEJm86Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-500-latin-ext.woff2` | Be Vietnam Pro 500 | latin-ext | 7184 | `83b86791eb0ebfca23daa3f70ee179f13638c69441b69a6d2deb6b96a95385ea` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HTEJm87Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-500-latin.woff2` | Be Vietnam Pro 500 | latin | 13324 | `0336df67f25be86ea38a6f37b11ffb4901c1ed65ce06ba99d6a304913e997e52` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HTEJm81Rb0JcBao.woff2` |
| `be-vietnam-pro-600-vietnamese.woff2` | Be Vietnam Pro 600 | vietnamese | 5124 | `843908240371827470dd178e284ffbbeb85f1563bf47e5b9c9db58526fb7f6e0` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HToIW86Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-600-latin-ext.woff2` | Be Vietnam Pro 600 | latin-ext | 7152 | `90c10a1f4fdd8aa634b70bfc22ca991f12bba15b1661ea2390443e31888e1f5b` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HToIW87Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-600-latin.woff2` | Be Vietnam Pro 600 | latin | 13428 | `14950d0af319bbc1f7a26ed08bf1ba7a9e18324111056bb0c81eef0983a931c0` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HToIW81Rb0JcBao.woff2` |
| `be-vietnam-pro-700-vietnamese.woff2` | Be Vietnam Pro 700 | vietnamese | 5132 | `141f6c45010274d7d3625d0554476ec1161274d9eb09a38135977ea1b2b84895` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HSMIG86Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-700-latin-ext.woff2` | Be Vietnam Pro 700 | latin-ext | 7164 | `f446d28e986c5695283afcb13a7719dabd9f2cec28ab49ecb43a328efa009f05` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HSMIG87Rb0JcBaoUUU.woff2` |
| `be-vietnam-pro-700-latin.woff2` | Be Vietnam Pro 700 | latin | 13348 | `cf841d2b615f068e77a918114f44c17d51d0b73314fdff81eae95f528387c391` | `https://fonts.gstatic.com/s/bevietnampro/v12/QdVMSTAyLFyeg_IDWvOJmVES_HSMIG81Rb0JcBao.woff2` |
| `noto-serif-display-700-vietnamese.woff2` | Noto Serif Display 700 | vietnamese | 5488 | `c2d298af7f9d27b5c981cc08f47092d155c54bf8e90a64928e61db89738bd54d` | `https://fonts.gstatic.com/s/notoserifdisplay/v29/buERppa9f8_vkXaZLAgP0G5Wi6QmA1QaeYah2sovLCDq_ZgLyt3idQfktOG-PVq65egCYjQfg-zDkf4QrQ.woff2` |
| `noto-serif-display-700-latin-ext.woff2` | Noto Serif Display 700 | latin-ext | 55068 | `c2a0e6354dd75490e665692a6c5e81c7ea88d4e04a15ad5c52d9de6dff188a9d` | `https://fonts.gstatic.com/s/notoserifdisplay/v29/buERppa9f8_vkXaZLAgP0G5Wi6QmA1QaeYah2sovLCDq_ZgLyt3idQfktOG-PVq65egDYjQfg-zDkf4QrQ.woff2` |
| `noto-serif-display-700-latin.woff2` | Noto Serif Display 700 | latin | 14484 | `efa81fbf31ef67ef4964f66e4404d72d462da368f2ea8711940a8b2bdccb40e8` | `https://fonts.gstatic.com/s/notoserifdisplay/v29/buERppa9f8_vkXaZLAgP0G5Wi6QmA1QaeYah2sovLCDq_ZgLyt3idQfktOG-PVq65egNYjQfg-zDkf4.woff2` |

Tổng **176.504 byte** (15 file, đúng ngân sách 150–250 KB). Mỗi dòng kèm URL `fonts.gstatic.com` mà CSS2 API trả về cho đúng weight/subset — tải lại bằng URL đó (UA Chrome hiện đại) phải ra đúng byte và SHA-256 trong bảng. `public/fonts/OFL.txt` giữ nguyên văn bản quyền + SIL Open Font License 1.1 của cả hai font (`google/fonts`: `ofl/bevietnampro/OFL.txt`, `ofl/notoserifdisplay/OFL.txt`).

Cập nhật font: tải lại CSS2 như trên (UA Chrome), giữ đúng ba subset, ghi lại URL + SHA-256 ở bảng này, rồi chạy `pnpm run verify`.

### Ấn 兵

Glyph 兵 vẽ bằng SVG path (không tải font CJK) và lưu trong `tokens.json` ở component `an-binh-phap` (`svg.viewBox`, `svg.path`, `svg.provenance`). Nguồn: **Noto Serif TC** (variable, instance `wght=700` trên Google Fonts), tải 2026-09-25:

```
https://raw.githubusercontent.com/google/fonts/main/ofl/notoseriftc/NotoSerifTC%5Bwght%5D.ttf
sha256: 0077e18f57c6908f4a000969880940bdb0dad057c0e8d98b49dc364c3d1b09c6
```

Trích một lần bằng `fontTools==4.59.2` trong venv tạm **ngoài repo** (`python3 -m venv /tmp/tqccl-seal-venv && pip install fonttools==4.59.2`); font CJK không được commit. Script trích (chạy trong venv đó, cần `NotoSerifTC[wght].ttf` cùng thư mục):

```python
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen

font = TTFont('NotoSerifTC.ttf')
instance = instantiateVariableFont(font, {'wght': 700}, inplace=False, updateFontNames=False)
glyphs, name = instance.getGlyphSet(), instance.getBestCmap()[0x5175]
bounds = BoundsPen(glyphs)
glyphs[name].draw(bounds)
x_min, y_min, x_max, y_max = bounds.bounds

class Flipped(SVGPathPen):  # hệ trục font (y lên) → SVG (y xuống)
    def _moveTo(self, pt): super()._moveTo((pt[0] - x_min, y_max - pt[1]))
    def _lineTo(self, pt): super()._lineTo((pt[0] - x_min, y_max - pt[1]))
    def _curveToOne(self, *pts): super()._curveToOne(*[(p[0] - x_min, y_max - p[1]) for p in pts])
    def _qCurveToOne(self, *pts): super()._qCurveToOne(*[(p[0] - x_min, y_max - p[1]) for p in pts])

pen = Flipped(glyphs, ntos=lambda value: f'{round(value, 1):g}')
glyphs[name].draw(pen)
print(f'viewBox="0 0 {x_max - x_min:g} {y_max - y_min:g}"')
print(pen.getCommands())
```

Kết quả: `viewBox="0 0 939.199 940.119"`, 7 subpath (U+5175, `wght=700`). Phase 3 chép path vào SVG tĩnh trong Astro.

### Ảnh chia sẻ `og:image`

`public/og-image.png` (1200×630, khai ở `og:image` mọi trang) là logo `public/logo.png` trên nền `--bg` sáng cùng tên logo "Cẩm Nang Game Tam Quốc Chí - Chiến Lược" (ngắt 2 dòng sau "Game") bằng Noto Serif Display 700 self-host. Sinh lại 2026-09-28 bằng Chromium của Playwright, chạy ở gốc repo; màu theo token sáng (`--bg`, `--ink`):

```bash
node --input-type=module <<'EOF'
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const logo = (await readFile('public/logo.png')).toString('base64');
const font = async (name) => (await readFile(`public/fonts/${name}`)).toString('base64');
const faces = await Promise.all(['latin', 'latin-ext', 'vietnamese'].map(async (subset) =>
  `@font-face{font-family:"Noto Serif Display";font-weight:700;src:url(data:font/woff2;base64,${await font(`noto-serif-display-700-${subset}.woff2`)}) format("woff2");}`));
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${faces.join('')}
html,body{margin:0;width:1200px;height:630px;background:#F3EEE3;}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:36px;}
img{width:200px;height:auto;display:block;}
h1{margin:0;font:700 72px/1.15 "Noto Serif Display",serif;color:#1E1B16;text-align:center;}
</style></head><body><img src="data:image/png;base64,${logo}" alt=""><h1>Cẩm Nang Game<br>Tam Quốc Chí - Chiến Lược</h1></body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og-image.png', type: 'png' });
await browser.close();
EOF
```

Sinh lại ảnh thì chạy `pnpm run verify` (verifier so byte `public/og-image.png` với `dist/og-image.png`).

## Artboard → bước trong plan

| Bước | Nội dung | Artboard |
|---|---|---|
| 1 | Token sáng/tối, font, component chung | `StyleGuide` |
| 2 | Header 1 hàng + menu thả Công cụ/Game, menu mobile | header của mọi artboard trang trong, `LandingMenu`, `LandingMenuMobile` |
| 2b | Landing `/`, footer toàn site, mục Tải game | `Landing`, `LandingMobile` |
| 3 | Đội chuẩn/Đội khác: lọc, thẻ, Thẻ/Bảng | `Main`, `MainTable`, `MobileList`, `MobileTable`, `MobileFilters` |
| 4 | Chi tiết đội | `TeamDetail`, `TeamDetailMobile` |
| 5 | Tra cứu + hồ sơ | `Lookup`, `LookupTactics`, `LookupProfile`, `LookupTacticProfile`, `LookupEquipment`, `LookupAdvisors`, `LookupTroops`, `LookupBuildings`, `LookupMobile`, `LookupProfileMobile`, `LookupTacticProfileMobile`, `LookupEquipmentMobile`, `LookupEquipmentDetailMobile`, `LookupAdvisorsMobile`, `LookupAdvisorsDetailMobile`, `LookupTroopsMobile`, `LookupTroopsDetailMobile`, `LookupBuildingsMobile`, `LookupBuildingsDetailMobile` |
| 6 | Cùng Tồn + Khai hoang | `Coexist`, `CoexistMobile`, `Khaihoang`, `KhaihoangMobile` |
| 7 | 3 công cụ Beta | `Recruit`, `RecruitMobile`, `Analyze`, `AnalyzeMobile`, `Roster`, `RosterMobile` |

## Cập nhật bản chụp

Khi canvas thay đổi: đọc lại toàn bộ `project/` từ canvas, ghi đè `*.dc.html` và `canvas.json` (**giữ nguyên `support.js`**), chạy `node scripts/design-capture.mjs` (ảnh của artboard đã bỏ khỏi canvas tự bị xóa), cập nhật "Phiên bản chụp", "Ngày chụp", "Ảnh chuẩn" ở trên, commit chung một commit `docs(design): …`. Không sửa tay file `.dc.html` ở đây — sửa trên canvas rồi chụp lại. Artboard mới dùng cấu trúc shim chưa hiểu → script báo lỗi; bổ sung shim trong cùng commit.
