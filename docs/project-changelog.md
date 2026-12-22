# Project Changelog

## 2026-12-20 (MCP playbook research: requiredRules bản gọn, #121)

- Changed: `tqccl_get_playbook` intent `research` không gửi `stage` trả `requiredRules` bản gọn (`ruleId`, `title`, `action`, `stage`, `conditionStatus`) thay vì explanation/sourceRefs đầy đủ. Payload research trên dữ liệu thật giảm mạnh dưới trần 40.000 ký tự; test headroom khôi phục 15%. Bản đầy đủ lấy bằng `stage` (required rules của giai đoạn đó) hoặc tham số `ruleIds` (`requiredRuleDetails`), hoặc CLI `search-rules`. Lookup/coexist không đổi. Schema output thêm `requiredRulesDetail` và `requiredRuleDetails`; client cần refresh `tools/list`.

## 2026-12-15 (CI: workflow deploy community-worker)

- Added: `.github/workflows/community-worker-deploy.yml` deploy Worker `tqccl-community` từ tip `main` khi push chạm `community-worker/`, `shared/`, `worker/src/`, hoặc chạy tay. Thứ tự `typecheck` + `test` → so migration D1 production với `community-worker/migrations/` → `wrangler deploy`. Việc so dùng `scripts/check-d1-migrations.mjs` trên kết quả chỉ đọc `SELECT name FROM d1_migrations` (`wrangler d1 migrations list` có chạy `CREATE TABLE` nên không dùng). Dừng, không deploy, khi còn migration chưa áp, khi production đã áp migration mà `main` chưa có, hoặc khi không đọc được; không bao giờ tự áp migration. Token chỉ ở bước kiểm token, kiểm migration và deploy. Repository variable `COMMUNITY_WORKER_AUTODEPLOY=off` tắt tự deploy khi push (chạy tay vẫn được). Cần secret `CLOUDFLARE_WORKERS_API_TOKEN` (Workers Scripts Edit + D1 Read).
- Tests: `tests-js/community-worker-deploy-contract.test.mjs` giữ thứ tự bước, cấm `continue-on-error`/`|| true`, bước tự áp migration và `migrations list`, giữ token ngoài env cấp job, giữ công tắc tắt tự deploy. `tests-js/check-d1-migrations.test.mjs` thử các trường hợp khớp, còn migration chưa áp, production đi trước `main`, và JSON hỏng.
- Docs: `docs/community-worker.md` mục "Deploy Worker", có trình tự cho thay đổi cần thứ tự: tắt tự deploy, rồi migration cộng thêm (migrate → Worker → merge), migration phá bỏ (Worker → kiểm `tqccl.com` → migrate → merge) hoặc chỉ Worker (Worker → merge), xong bật lại và chạy tay workflow một lần. Sau khi tắt tự deploy, đợi mọi run `community-worker-deploy` đang chạy hoặc đang xếp hàng chạy xong (không huỷ giữa chừng) rồi mới deploy hoặc migrate tay, vì công tắc chỉ được đọc lúc job bắt đầu và `cancel-in-progress: false`.

## 2026-12-04 (Nhật ký quản trị: pageSize từ worker, #148)

- Changed: `GET /api/admin/audit` trả `pageSize` (đúng `PAGE_SIZE` của `community-worker`). Khu Nhật ký hiện "mỗi lần tải N mục" theo field đó; worker cũ chưa trả field thì nhãn không kèm số. Không còn câu chép tay "20 mục" ở client. Deploy worker làm riêng.

## 2026-12-03 (Ủng hộ tác giả: thêm Ko-fi và Zypage cho người đọc ở nước ngoài)

- Added: hộp thoại "Ủng hộ tác giả" ở footer có thêm link tới trang Ko-fi (PayPal, thẻ quốc tế) và Zypage (VietQR, MoMo, PayPal), mở tab mới. Link khai báo ở [`src/lib/donate-links.ts`](../src/lib/donate-links.ts); link trống hoặc sai host (`ko-fi.com`, `zypage.com`) thì mục đó không hiện, và khi chưa có link nào thì hộp thoại giữ nguyên như cũ (chỉ QR). Bản vi đặt link sau mã VietQR, bản zh/ja đặt trước vì khoảng một nửa lượt nhấp đến từ Nhật, Đài Loan, Hong Kong (lý do chọn nền tảng: `plans/reports/261203-2120-research-ung-ho-tu-nuoc-ngoai.md`).
- Changed: ghi chú dưới QR ở bản zh/ja nói rõ đây là VietQR, quét bằng app ngân hàng/ví Việt Nam; câu dẫn nhắc cả link khi có link.
- Added: sự kiện GA `feedback` với `action: donate_link` và `method: kofi | zypage` khi bấm link (dùng lại khóa `method` có sẵn).
- Localization: re-pin hash `src/layouts/SiteLayout.astro` (inventory không đổi: `bdb3204a…`, 76818 vị trí), publish generation Recommended `d84d22b0…` (sau khi merge thay đổi Liên hệ bên dưới; generation cũ `2c087f67…` đã prune), rebind ledger route (1681/443/20 handle, không đổi).
- Tests: `tests-js/donate-links.test.mjs` (lọc link theo https/host/đường dẫn, chữ theo locale); e2e `landing` (link mở tab mới với `rel`, thứ tự so với QR theo locale) và `analytics-events` (`feedback.donate_link`). Khi chưa khai báo link, `landing` kiểm hộp thoại không có khối link còn test analytics tự bỏ qua.

## 2026-12-03 (Link CSKH không còn qua Cloudflare email-protection, trang Liên hệ, #192)

- Fixed: link "Chăm sóc khách hàng" ở menu thả, menu mobile và footer từng là `mailto:s3g.service@…`; Cloudflare Email Address Obfuscation viết lại mọi `mailto:` và email thô trong HTML thành `/cdn-cgi/l/email-protection#…`, và URL đó trả 404. Giờ link trỏ trang `/lien-he/` (vi/zh/ja, có trong nhóm "Về cẩm nang" và sitemap), nơi có nút mở form "Góp ý, sửa lỗi" sẵn có và email CSKH nhà phát hành ở dạng `s3g.service [at] thienthuonghoa.com`; `js/contact-email.js` ghép lại thành link `mailto:` trong trình duyệt (Cloudflare không đụng DOM dựng bằng JavaScript). Không đổi cấu hình Cloudflare.
- Changed: câu liên hệ của bốn trang chính sách (`PolicyPage` `contact`) trỏ trang Liên hệ thay cho hộp thư quản trị. Ngày hiệu lực của Điều khoản, Bảo mật, Quy tắc cộng đồng, Miễn trừ đổi sang 03/12/2026. Yêu cầu xoá dữ liệu (Bảo mật) gửi qua form góp ý khi đã đăng nhập; chủ tài khoản xác định bằng mã tài khoản máy chủ ghi theo phiên đăng nhập (`feedback.user_id`), không bằng ô email của form (ai cũng sửa được, API nhận cả khách). Người không đăng nhập được (tài khoản bị khoá hoặc đang xoá bị từ chối phiên) gửi email tới hộp thư quản trị, hiện dạng `nguyennlt.ncc [at] gmail.com` (`POLICY_CONTACT_EMAIL` tách đôi trong `src/lib/policy-pages.ts`, `PolicyPage` `contactEmail`, ghép thành `mailto:` bằng `js/contact-email.js`); chỉ xoá sau khi Gmail đã lưu của tài khoản trả lời thư xác nhận.
- Changed: `SiteLink` (`src/lib/official-links.ts`) chỉ nhận http(s) hoặc đường dẫn trong site và báo lỗi build nếu gặp email; link trong site đi qua `localePath` nên `/zh/`, `/ja/` trỏ đúng bản ngôn ngữ, không mở tab mới, không chỉ báo ↗. Blog bỏ href `mailto:` và che email (`src/lib/cloudflare-safe-email.ts`, `maskEmailAddresses`) trong thân bài, mục lục, `title`/`alt`, tiêu đề, mô tả, FAQ, tag, tác giả; link `[Liên hệ](mailto:…)` giữ địa chỉ đã che cạnh chữ link (`Liên hệ (ten [at] mien.vn)`) để người đọc chép được. Đội cộng đồng che email ở tiêu đề, tác giả và phần phân tích.
- Added: `scripts/verify-astro-dist.mjs` (`npm run verify`, chạy trong `pages-deploy`) từ chối bản dựng có HTML chứa `mailto:`, địa chỉ email hoặc `/cdn-cgi/l/email-protection`. Test: `astro-dist-contract` (quét mọi trang HTML của dist thật; CSKH ở ba bề mặt trỏ `/lien-he/` theo locale; trang Liên hệ có nút form và email đã tách), `frontend-shell-contract-assertions`, `blog-posts`, `community-teams`, `pages-headers-contract` (`/lien-he/*` revalidate); e2e `spa-parity` cập nhật theo.
- Localization: mô tả CSKH đổi thành "Cách liên hệ CSKH nhà phát hành"; re-pin `src/layouts/SiteLayout.astro`, `src/lib/official-links.ts`; publish generation Recommended `2c087f67…` (generation cũ đã prune), rebind ledger route.

## 2026-12-02 (CI: gate PR chạy test Workerd, #175)

- Changed: `mcp-gate.yml` có bước riêng `Run Workerd runtime gates` (`npm run test:worker` trong `mcp-worker`), sau khi dựng Worker assets và trước `check:repository`. Trước đó bộ Workerd (`test/transport/**/*.workerd.test.ts`, `test/performance/**/*.workerd.test.ts`) chỉ chạy trong `mcp-release.yml` sau merge, nên test hỏng qua được PR (PR #169) và chặn release.
- Tests: `tests-js/ci-workflow-contract.test.mjs` giữ bước đó: có mặt, đúng thứ tự, `working-directory: mcp-worker`, không `if:`/`continue-on-error`/`||`.

## 2026-12-02 (Chuyển npm sang pnpm 12)

- Changed: root, `community-worker/`, `mcp-worker/` và `worker/` cài bằng pnpm `12.15.0` (`packageManager` ở `package.json` gốc). Mỗi package giữ lockfile riêng (`pnpm-lock.yaml`, sinh bằng `pnpm import` từ `package-lock.json` cũ, cùng version đã resolve); không dùng pnpm workspace. `pnpm-workspace.yaml` trong từng Worker chỉ khai `allowBuilds` (esbuild, workerd, sharp) để script cài đặt chạy như với npm. Lệnh: `pnpm install --frozen-lockfile`, `pnpm run <script>`, `pnpm exec <bin>`; đối số cho script đặt thẳng sau tên script, không có `--`.
- Deps: khai rõ phụ thuộc mà npm chỉ có nhờ hoist, đúng version npm đã resolve: `@better-auth/core` 1.7.6 (test `community-worker`), `ajv` 8.20.0 (test `mcp-worker`), `vite-node` 2.1.9 (script `eval:vision` của `worker`), `@emnapi/runtime` 1.11.3 (root; giữ peer của `@astrojs/check` như cây npm, nếu không `astro check` bỏ qua kiểm tra mà vẫn exit 0). Không nâng version nào.
- CI: mọi workflow dùng `pnpm/action-setup` + `actions/setup-node` (`cache: pnpm`); `.githooks/pre-push`, `check:repository` và Playwright `webServer` gọi pnpm.

## 2026-12-01 (Gợi ý đội: đội cũ thiếu chiến pháp không chiếm chỗ ở chế độ Nhiều hột, #135)

- Fixed: chế độ "Nhiều hột" xếp đội theo số ô chiến pháp chưa kiểm được (ô nguồn chưa đọc được `?` và tên chưa đối chiếu) trước số hột. Full-box Nhiều hột tối đa số đội đủ chiến pháp (0 ô chưa kiểm được) trước, rồi số đội, tổng số ô chưa kiểm được, tổng hột: không đổi một đội đủ lấy nhiều đội thiếu ô; cận cắt nhánh tính theo số đội đủ còn lại. Đội YouTube thiếu chiến pháp (`unreconciled`, vẫn không bao giờ `build-now`) chỉ lấp chỗ trống, không đẩy đội đủ 6 chiến pháp ra. "Meta" xếp số ô này ngay sau bậc, trước bản đã thay, ở cả tham lam và full-box: `rankingTuple` của entry là bậc, số ô chưa kiểm được, bản đã thay, hột, khóa đội. Entry mang `redCopyScore`, `unresolvedCount`. Engine dùng chung với MCP nên `WORKFLOW_BUILD_ID` đổi.
- Fixed: ô "?" trên thẻ kết quả ghi "chưa đọc được từ nguồn" (zh 来源未能识别, ja 出典から読み取れず) thay vì "chưa đối chiếu"; ghi chú dưới thẻ đếm số ô chưa đọc được, tên chưa đối chiếu vẫn liệt kê theo tên. Chữ mới `authored-vi` qua gate dịch (`ui:roster/tactic-unread`, `ui:roster/tactic-unread-note`); re-pin hash `js/roster-recommend-ui.js`, baseline inventory 76818 → 76820. Sau khi merge main (#187, #188), policy mang hash nguồn của cả hai phía nên publish lại generation Đội chuẩn `d65bc67a…` (dữ liệu không đổi so với `44b4c80f…`/`311f4b6d…`, chỉ khác `localizationInputsHash`; prune `311f4b6d…`), rebind giữ 1681/443 handle, receipt không đổi.
- Tests: `tests-js/roster-season-candidates.test.mjs` (Nhiều hột greedy và full-box: một đổi một, một đổi hai, cùng số đội; Meta đủ ô có món bù với thiếu ô, greedy và full-box), `tests-js/roster-unresolved-tactic-labels.test.mjs`.

## 2026-12-01 (Đội chuẩn: thanh kho có sẵn chỗ, hết đẩy danh sách khi kho tới, #181)

- Changed: bản dựng sẵn của `/doi-chuan/` phát thanh kho ở trạng thái `prepaint` (khối dẫn nhập kho, hoặc khung thanh có kho khi script bảo vệ đoán máy có kho từ storage), nên thanh kho hiện ra không còn đẩy thẻ đầu xuống (trước đó ~1 hàng với khách, ~318px ở 390px và ~135px ở 1440px với máy có kho). Huy hiệu số lọc của nút "Bộ lọc" trên mobile nằm đè góc nút, nên `?kho=` đếm muộn không làm thanh công cụ xuống dòng (+54px). Spec layout-shift: thẻ đầu lệch ≤1px ở 390px và 1440px cho khách, máy có kho và URL `?kho=`/`?xep=`.
- Fixed (review PR #188): khung giữ chỗ không còn phình ở desktop. Thanh có kho dùng hai cột chia đôi thay vì cột nút `auto`: số giữ chỗ (nút "Thiếu tối đa 2" còn mang 1776) và ghi chú sắp `width: 100%` từng nới cột nút, bóp cột tóm tắt (1440px: vi 185px thay vì 123px; ja `?xep=de-rap` 1322px thay vì 620px) rồi `min-height` giữ nguyên chiều cao phình. Chỗ giữ giờ chỉ sống tới lần vẽ thanh kế tiếp hoặc khi bề rộng thanh đổi (trước đó trang về từ bfcache hay đổi viewport vẫn mang `min-height` cũ). Số đội trên thanh công cụ mobile lấp phần còn lại của hàng nút và tự xuống dòng bên trong, nên `/ja/` 390px `?kho=rap-duoc` không còn dịch −54px khi số đổi từ 169/169 sang 2/169. Spec layout-shift chạy ma trận vi/zh/ja × 390/1440px × kho local / kho tài khoản / đã đăng nhập chưa có kho × `kho`/`xep` (cả tổ hợp), đo cả chiều cao tự nhiên của thanh, và thêm ca bfcache/đổi viewport. Generation Recommended mới `311f4b6d` (dữ liệu không đổi, chỉ ghim lại hash nguồn của `js/team-filter-section.js`).

## 2026-11-26 (URL cũ `?variant=` của Đội khác hiện nội dung dựng sẵn, #172)

- Fixed: URL cũ `/doi-khac/<handle>/?variant=<mã>` (đã chia sẻ hoặc bị index trước khi link bỏ `variant`) không còn ẩn thân dựng sẵn. Mỗi đội gốc có trang đúng một phương án; đo cả 255 phương án đủ dữ liệu, nội dung tải lại trùng bản dựng sẵn, chỉ thêm khối kỹ thuật "Biến thể đã đối chiếu / Vân tay nội dung". Trang nhúng mã phương án vào `#team-detail-root[data-legacy-variant-id]`; script inline chỉ ẩn thân khi `variant` khác mã đó; `js/team-detail.js` nhận lại bản dựng sẵn (không tải `teams.json`/`website-display.json`) và `replaceState` bỏ `variant`. Mã lạ vẫn tải, đối chiếu và báo lỗi như cũ.
- Changed: "Lưu vào Đội của tôi" từ URL cũ đó lưu như trang canonical (nguồn `legacy`, key `<x>` thay vì `<x>~<mã>`), khớp cách lưu từ link nội bộ kể từ khi bỏ `variant`. Đội đã lưu trước đó với key `<x>~<mã>` giữ nguyên (chỉ mục nguồn còn đủ 392 key biến thể). Bản lưu dở chờ đăng nhập mang key cũ của đúng phương án trang được dùng lại id khi lưu từ key mới (`legacyAliasKey`, `js/my-teams-save-button.js`), nên không phát lại thành đội trùng.
- Fixed: nháp lưu của trang Đội khác dựng từ đội đã bản địa hoá theo ngôn ngữ trang (`src/lib/team-detail-pages.ts`), như nội dung đang hiện; trước đây bản vi giữ ghi chú chữ Hán nguồn ở 3 đội (`team-intro-50`, `-51`, `-55`, ví dụ `天公盾` thay vì `Thiên Công Thuẫn`). `contentHash` vẫn tính trên đội nguồn thô.
- Added: verifier báo link nội bộ tới trang chi tiết Đội chuẩn/Đội khác mang `variant` (Khai hoang vẫn được, cho cấu hình không mặc định; đường dẫn thiếu `/` cuối cũng tính), kiểm `data-legacy-variant-id` trên chính `#team-detail-root` và chỉ chấp nhận đúng script guard của `src/lib/legacy-variant-guard.ts` trong thân trang. Link đổi ngôn ngữ cập nhật ngay khi trang bỏ `variant` (`LOCATION_REPLACED_EVENT`, `js/site-chrome.js`).
- Fixed: lần quét script trong `#team-detail-root` dùng regex phân biệt hoa thường, nên thêm `<SCRIPT>…</SCRIPT>` (hoặc thẻ đóng khác hoa thường) chứa guard cũ ngay cạnh guard đúng vẫn qua gate trong khi trình duyệt chạy script đó và ẩn thân cả với mã của trang. Tên thẻ không phân biệt hoa thường tại helper `htmlTag`/`htmlElements`, dùng cho lần quét root và các lần quét script/h1 cùng kiểu trong `scripts/verify-astro-dist.mjs`.
- Merged: gộp `origin/main` (`4318e88a`). Publication lấy generation Recommended của main `311f4b6d…` làm gốc (giữ hash `data/khaihoang.json` `02700333…` từ #93 và `js/reference-shell-tree.js` từ #184), ghim lại hash `js/team-detail.js`, publish generation `02e8c90e3f72468d76b6c8248d6282bde6bb251b1f000012172f48440ea8407d` (prune `311f4b6d…`), rebind route handles 1681/443/20 (không đổi handle). `data/website-display.json` sinh lại cùng pin đó.

## 2026-11-26 (Đội chuẩn / Đội khác: dựng sẵn khung bộ lọc lúc build, hết nhảy bố cục khi boot)

- Changed: build phát sẵn cả khung bộ lọc quanh danh sách của `/doi-chuan/` và `/doi-khac/` (vi/zh/ja) ở trạng thái mặc định: ô chọn mùa (Đội khác là nhãn mùa tĩnh), thanh công cụ, sidebar lọc có chip đã đếm và hàng "Xem thêm". Trước đó `recommendedSectionTrees` chỉ phát đầu mục và danh sách; phần còn lại do `createRecommendedSection` dựng sau khi `js/app.js` tải xong dữ liệu, nên lúc boot danh sách bị đẩy ngang 308px (cột sidebar 272px + gap 36px) và xuống một hàng thanh công cụ (nợ ghi ở `plans/261015-1658-seo-ai-render-san/reports/phase-02.md`). Plan `plans/261126-0819-dung-san-khung-bo-loc-doi-chuan-doi-khac/` (3 phase).
- Changed (phase 1): khung là một bộ cây thuần dùng chung, `js/reference-shell-tree.js` (`referenceShellTree` cho thanh công cụ, sidebar và thân kết quả); `createRecommendedSection` dựng khung bằng `treeToDom` và gắn sự kiện bằng delegation ở các gốc ghi rõ (thanh công cụ, sidebar, ô chọn mùa; chip của thanh kho không bị bắt nhầm). Thứ tự chip tất định giữa Node và Chromium (`Intl.Collator` theo locale của trang, khóa cuối là mã thô; tier theo `SOURCE_TIER_ORDER`); `sourceLabel` dùng `Object.hasOwn` nên `?source=__proto__` không làm `t()` lỗi.
- Changed (phase 2): mọi `button`/`input`/`select` của khung ra HTML `disabled` + `aria-disabled` (`disableControls` thay `disableButtons` ở `js/view-tree.js`; `inertUntilBound`/`NEEDS_SCRIPT` giữ nguyên nên HTML Khai hoang và Cùng Tồn không đổi byte). Trình duyệt nhận lại khung tại chỗ (giữ node `.reference-head`/`.reference-browser`/`.reference-results`/`.reference-results-body`/`.reference-view`, không `mount.replaceChildren`: người đã Tab vào thẻ trước khi boot không mất focus) và chỉ thay con của ô chọn mùa, thanh công cụ, sidebar. `referenceMoreTrees`, `referenceListTexts`, `referenceHeadTree` dùng chung với bản dựng sẵn (số đếm, chip, cờ `hidden` tính bằng cùng hàm với `render()`). CSS: URL ở trạng thái khác mặc định (`data-ssr-stale`) giữ chỗ nhưng ẩn chip, "Xóa lọc", số đếm, nút kiểu hiển thị, ô tìm và ô chọn mùa kèm huy hiệu "Đang diễn ra"; khung chết (không JavaScript, hoặc `data-ssr-failed` khi dữ liệu/boot lỗi) bị ẩn để danh sách đọc được chiếm cả hàng; quay lại trên mobile khi panel lọc đang mở thì `data-ssr-filters-open` (script bảo vệ đọc snapshot theo đúng luật của `restoreReturnState`) mở sẵn panel. Verifier `dist/` đòi `reference-toolbar` và `reference-filters` ở hai trang. HTML mỗi trang tăng +9,1 đến +13,6 KB thô (gzip +1,5 đến +2,2 KB, brotli +1,2 đến +1,5 KB); số đo ở `plans/261126-0819-dung-san-khung-bo-loc-doi-chuan-doi-khac/reports/phase-02-size.md`.
- Changed (phase 3): `#season-controls` (khối phạm vi mùa mà layout phát cho Đội chuẩn, Đội khác, Cùng Tồn) ra HTML đã `hidden`, vì `js/app.js` luôn ẩn nó; trước đó lề dưới 16px của khối rỗng làm cả mục dịch lên 16px khi boot (lệch có từ trước khung, spec layout-shift mới đo ra). Độ lệch dọc duy nhất còn lại là thanh gợi ý kho của Đội chuẩn (#181), cả khi là khách lẫn khi máy có kho (thay đổi phạm vi, review PR #184: máy có kho cũng thuộc #181): spec khẳng định đúng bằng chiều cao thanh cộng gap và không giấu thanh.
- Fixed (review PR #184): script bảo vệ chống nháy (`ssrStaleGuardScript`) là con ĐẦU của mount `<section>` (`SectionPage.astro` đặt nó trong mount, ngay trước thân dựng sẵn), không còn đứng sau cả danh sách. HTML về dần và trình duyệt vẽ phần đã tới, nên trước đó `/doi-chuan/?season=pk-s24` hiện ô chọn mùa, huy hiệu và chip của mùa mặc định suốt lúc danh sách còn đang về. Cơ chế dùng chung cho cả bốn mục: Cùng Tồn và Khai hoang cũng có script ở đầu mount (script và thân dựng sẵn của hai mục này không đổi byte, chỉ script đổi chỗ). Verifier `dist/` đòi script là con đầu của mount (kèm ca âm tính trong `astro-dist-contract`); test `astro-dist-contract` cắt thân mục tới script nạp `app.js` thay vì tới `<script` đầu tiên.
- Fixed (review PR #184): quay lại trên mobile khi URL có `?kho=`/`?xep=` không còn dịch danh sách. Script bảo vệ bỏ điều kiện `kho`/`xep` nên `data-ssr-filters-open` mở sẵn panel; `restoreReturnState` mở panel lọc ngay cả khi hoãn khôi phục (panel không phụ thuộc danh sách), chỉ thẻ đích, chi tiết đã mở, focus và cuộn chờ kho. Trước đó panel bị hoãn cùng các bước còn lại: dấu mở sẵn bị gỡ khi boot kết thúc và panel chỉ mở lại khi bước hoãn chạy (e2e mới trên bản cũ: panel đóng sau boot), nên danh sách dịch.
- Changed (scope, review PR #184): thanh kho thuộc #181 cả khi máy có kho, không chỉ khi là khách. Spec layout-shift đặt cùng một luật cho hai trường hợp (tham số `rosterBar181`, tên test ghi #181); `plan.md` và phase 3 ghi lại thay đổi phạm vi.
- Merged: gộp `origin/main` (`772ad109`: nhật ký thực chiến Khai hoang, tên mùa Nhật 漢焔不滅, generation `6c504e92…`). Xung đột nguồn ở `js/team-filter-section.js` giải bằng cách giữ cả hai ý: bộ hằng/hàm facet ở `js/reference-shell-tree.js`, còn `sourceSeasonName` (`localSeasonName` của `js/ja-season-names.js`) nằm ở `seasonNameText`/`seasonTitleText`. File sinh ra (generation, `data/website-display.json`, `pipeline/team-route-handles.json`, ghim và digest của policy) lấy bản của main làm gốc rồi re-pin/publish lại từ cây đã gộp.
- Added: `tests-e2e/team-ssr-layout-shift.spec.mjs`: giữ `app.js`, chuẩn bị đo (stylesheet đã áp, font đã tính nạp xong, đo trong `requestAnimationFrame`), đo thẻ đầu và sidebar trước/sau boot ở 1440×900 và 390×844, vi/zh/ja, cả hai trang (x, width ≤1px; y chỉ lệch đúng thanh kho + gap), rồi so `outerHTML` của `.reference-head`/`.reference-results` trước/sau boot sau khi bỏ các khác biệt có chủ đích. Helper `tests-e2e/helpers/boot.mjs` (`gotoBooted`, `holdBoot`, `bootWithProbe`): spec nào thao tác khung lọc ngay sau khi mở trang phải chờ `body[data-boot=ready]` vì khung dựng sẵn còn khoá tới lúc đó. `team-ssr-parity.spec.mjs` thêm locale `ja`.
- Localization: re-pin hash nguồn `js/app.js`, `js/reference-shell-tree.js`, `js/team-filter-section.js` (phase 2) và `src/layouts/SiteLayout.astro` (phase 3); nhãn `owner` của 6 obligation UI (`ui:recommended/introduction`, `kicker`, `season-label`, `empty-match`, `more`, `more-note`) đổi về symbol thật (`referenceHeadTextTree`, `referenceSeasonFieldTree`, `referenceListTexts`, `referenceMoreTrees`) kèm `concreteInventorySha256` mới. Sau khi gộp main và sửa review PR #184: re-pin `js/app.js`, `js/render.js`, `js/team-filter-section.js`, `src/components/pages/SectionPage.astro` và `concreteInventorySha256` `bdb3204a…` (76818 vị trí, `unknownLocations` 0); publish generation Recommended `8e449aef…` (từ `6c504e92…` của main: 92/93 file giống hệt, chỉ `manifest.json` đổi `generationId` và `localizationInputsHash`; generation cũ đã prune), rebind ledger route (1681/443/20 handle, 46 segment retired; `khaihoangSha256` của main `02700333…` giữ nguyên). Quy trình re-pin có ở `docs/deployment-guide.md`.
- Tests: `tests-js/team-section-ssr.test.mjs` (khung dựng sẵn theo family × locale: cấu trúc, điều khiển bị khoá, ô chọn mùa/nhãn tĩnh, số đếm và chip tính lại từ dữ liệu, cờ `hidden`, Khai hoang không đổi, `data-ssr-filters-open` kể cả khi URL có `kho`/`xep`), `tests-js/reference-shell-tree.test.mjs`, `tests-js/astro-dist-contract.test.mjs` (marker khung, script bảo vệ là con đầu của mount, kèm ca âm tính); e2e `team-ssr-adopt` (khung khoá trước boot và dùng được sau boot, node khung được giữ, Tab giữ focus, ca stale của khung, dữ liệu không tải được, quay lại 390px; review PR #184: HTML phát thành hai đoạn qua máy chủ proxy cục bộ `tests-e2e/helpers/stream.mjs`, cắt trước danh sách, đo khung ở giữa hai đoạn cho `?season=`, `?faction=` của Đội chuẩn/Đội khác và ca mặc định; quay lại 390px với `?kho=`/`?xep=`, và máy có kho khi kho tới muộn, `tests-e2e/helpers/roster-fixture.mjs`), `team-ssr-nojs`, `team-ssr-parity`, `team-ssr-layout-shift`; `recommended-browser`, `selected-state-contrast`, `bai-viet-kho-redesign`, `analytics-events` và `season-lookup` chuyển sang `gotoBooted`.

## 2026-11-26 (Khai hoang: nhật ký thực chiến Lục Tốn · Tả Từ · Trương Xuân Hoa)

- Added: trường `teams[].fieldLog` (chỉ đội `luc-ton-ta-tu-truong-xuan-hoa`; thuộc bộ ba như `guide`, không thuộc `variants[]`): `account`, `region`, `note`, `phases[]` (đất 4 / 5 / 6 theo cấp tướng; mỗi trận có thủ quân, binh trước–sau hoặc `lost`, thương binh, EXP, chiến pháp phát động/diệt/cứu viện, `images[]`) và `recommendations[]` (`id` + `note` vi). Số liệu thật của tài khoản HLxThanos (Ba Thục), mẫu nhỏ, không phải xếp hạng meta. `lost` là tổng hao gồm thương binh (cột "Tổn thất" của báo cáo trận), nên số chết = hao − thương binh; khuyến nghị chỉ trích số tính lại được từ 6 trận đã ghi, kèm cỡ mẫu n. Đầy binh là 100 binh mỗi cấp mỗi tướng (đầy 2.400 ở cấp 8, 6.000 ở cấp 20), nên trận đất 6 ở cấp 28 xuất quân thiếu binh (5.992/8.400); khuyến nghị không kết luận loại thủ quân nên đánh trước, cũng không đưa mốc Tốc vì log không ghi chỉ số thuộc tính.
- Added: trang `/khai-hoang/<handle>/`, `/zh/` và `/ja/` dựng khối "Nhật ký thực chiến" sau Hướng dẫn: 3 giai đoạn, thư viện ảnh báo cáo (lazy-load, chú thích, bấm mở ảnh gốc tab mới) và 5 khuyến nghị; trận chỉ có `lost` vẫn hiện số chết (`fieldLogBattleDead`, bỏ qua số vô lý). Bản zh/ja dựng câu từ trường có cấu trúc, khuyến nghị có bản zh/ja trong `FIELD_LOG_RECOMMENDATIONS` (`js/render.js`); tướng thủ đất không có trong từ điển tướng (駱統, 凌操, 戴陵) lấy chữ Hán từ bảng `FIELD_LOG_DEFENDER_NAMES`, còn thiếu thì giữ chỗ bằng "…" thay vì hiện "—" hay tên Việt. `alt` ảnh là mô tả ngắn, không lặp chú thích.
- Added: 5 ảnh báo cáo trận 1296×728 WebP ở `public/khai-hoang-log/` (cắt thanh tiêu đề cửa sổ; chỉ giữ tên tài khoản của chính người đóng góp, tag người chơi khác trong ảnh thống kê trận đất 6 đã được che).
- Changed: ghi chú log đất 4 từ `openingNote` chuyển thành giai đoạn 1 của `fieldLog`. `pipeline/site_localization.py` thêm `account` vào trường miễn phân loại; ghim lại hash `data/khaihoang.json`, `js/render.js` và baseline inventory, publish generation mới và rebind sổ route; `public/khai-hoang-log` vào allowlist dist.
- Tests: `tests-js/khaihoang-data.test.mjs` (số liệu trận; mọi số trong khuyến nghị suy ra được từ các trận và ba bản vi/zh/ja dùng cùng tập số; trận đất 6 không bị gọi là đầy binh; đủ bản zh/ja; `fieldLogBattleDead`), `tests-js/team-view-trees.test.mjs` (vi/zh/ja: 3 giai đoạn, ảnh lazy với `alt` riêng, số chết cả trận chỉ có `lost`, tên tướng thủ zh/ja, cảnh báo mẫu nhỏ một lần).

## 2026-11-26 (Bản ja: tên mùa Nhật, ô dán và ô tìm kho nhận tên Nhật, #153, #162)

- Changed: bản ja hiện tên mùa chính thức của server Nhật thay cho tên mùa nguồn: PK-S27 là **漢焔不滅** (trước đây 漢焰長明 ở ô chọn mùa, chip mùa Gợi ý đội, nhãn mùa Đội khác, Soi đội, Đội của tôi; 漢焔長明 ở trang mùa và trang đội dựng sẵn). Bảng `js/ja-season-names.js` là bản chiếu các thuật ngữ mùa có nguồn của `pipeline/ja-glossary.json` (test giữ hai nơi khớp nhau); bộ tra tên ja (`createJaNameResolver().fromRaw`) dùng bảng này nên mọi trang dựng sẵn đổi theo, và nhãn mùa Đội cộng đồng (`seasonLabel`, dạng `PK-S27 · …`) cũng vậy. Mùa chưa có tên Nhật đã xác minh không tự dịch (ô chọn mùa hiện tên nguồn, trang dựng sẵn đổi tự dạng như trước), liệt kê ở mục "Tên mùa" của [ja-gaps.md](ja-gaps.md); mục này đọc generation đang pin nên chuỗi publish chạy lại `node scripts/report-ja-gaps.mjs` ([season-team-data.md](season-team-data.md)). Bản zh không đổi.
- Changed: Gợi ý đội bản ja: ô "Dán danh sách tên" và ô tìm của bảng chọn nhanh nhận tên Nhật (lớp `data/lookup-ja.json`, như Soi đội) và chữ Hán viết kiểu Nhật (`関羽`, `蔡文姫`); helper `withJaInventoryNames` (`js/locale-name-aliases.js`), bộ tra tên ja có thêm `shinjitai`. Câu gợi ý ja ghi thêm 日本語名. Kho vẫn lưu theo mã và tên Việt chuẩn.
- Generation Recommended `462d8f12…` (chỉ ghim lại hash nguồn, không đổi bản dịch); handle 1681/443/20 (không đổi).
- Tests: `tests-js/ja-season-names.test.mjs`, `tests-js/roster-ja-inventory-names.test.mjs`, `tests-js/doi-khac-single-season.test.mjs` (bản ja); e2e `tests-e2e/ja-locale.spec.mjs` (ô chọn mùa ja/zh), `tests-e2e/roster-bulk-add.spec.mjs` (dán và tìm tên Nhật).

## 2026-11-20 (Bỏ `?from=` khỏi link nội bộ tới trang chi tiết đội)

- Changed: link nội bộ tới trang chi tiết (thẻ Đội chuẩn/Đội khác/Khai hoang, Soi đội, Gợi ý đội, "Đội tiêu biểu" của Tra cứu, link đổi ngôn ngữ) chỉ còn URL canonical, kèm `variant` khi nó chọn nội dung; không còn `?from=`. Số liệu production 2026-11-20 (cả vi/zh/ja): `/doi-chuan/` 338 thẻ có `from` / 0 sạch (169 href khác nhau), `/doi-khac/` 120 / 0, `/khai-hoang/` 40 / 0 (20 giá trị `from`). Canonical vốn đã sạch, nhưng link nội bộ trỏ URL không canonical (Google khuyên trỏ canonical) và số biến thể URL không có trần vì client dùng `location.href` làm `from`.
- Changed: đích nút "Quay lại" do chính trang chi tiết quyết định (`resolveDetailReturn`, `js/team-detail-navigation.js`): `history.state.teamDetailReturn` → `?from=` của link cũ → `document.referrer` cùng origin → sessionStorage `tqccl:team-detail-return:v1` theo pathname trang chi tiết bỏ locale (tối đa 32 mục; chỉ đọc khi referrer rỗng, hỏng, khác origin hoặc là chính trang chi tiết đó, nên vào lại từ trang riêng Tra cứu, trang mùa, Landing, Đội của tôi hay trang đội khác không lấy đích cũ của phiên) → link họ đội dựng sẵn. Đích tìm được ghim vào `history.state` (reload, đổi variant) và sessionStorage (đổi ngôn ngữ, quay về sau đăng nhập Google, skip-link rồi reload, nút "Xem cấu hình mặc định" là entry mới mà referrer vô dụng), rồi `?from=` cũ được dọn khỏi thanh địa chỉ; link cũ vẫn chạy. Mọi nguồn qua `safeReturnUrl` với `origin` là `location.origin`; nguồn độc bị bỏ qua và nguồn kế tiếp thắng. Khai hoang: đích lấy từ referrer thì cặp `khTeam`/`khVariant` bị ghi đè bằng đội của trang và cấu hình lúc vào (chỉ khi là chip có thật), nên Cmd/Ctrl-click thẻ B không còn quay về cặp của thẻ A; `?from=` cũ giữ nguyên cặp của nó.
- Changed: `safeReturnUrl` giữ `kho`/`xep` của Đội chuẩn (Đội khác vẫn bỏ), nên Quay lại về đúng danh sách đã lọc/sắp theo kho; `SSR_STALE_EXEMPT_KEYS` loại hai khóa này khỏi bảo vệ chống nháy. Chữ ký prerender của danh sách (`referenceViewSignature`) bỏ thành phần URL: `[mùa, từ khóa, bộ lọc, kiểu xem, số đội]` (`?kho=` không làm mất lần nhận lại danh sách dựng sẵn khi máy không có kho). `restoreReturnState` hoãn bước mở thẻ + cuộn tới lần áp kho đầu tiên khi URL có `kho`/`xep` (một lần, bỏ nếu người dùng đổi bộ lọc, cuộn, chạm hay bấm phím trước, hoặc kho chưa áp xong sau 3 giây), để vị trí không rơi vào danh sách chưa lọc.
- Changed: link đổi ngôn ngữ (`syncLanguageSwitch`) không phát lại `from` còn sót trong URL; không có `from` thì giữ nguyên chuỗi query (không re-encode). Builder `teamDetailHref`/`referenceDetailHref`/`khaiHoangCardHref`/`representativeTeamHref` không còn nhận `from`/`origin`; xoá `returnHrefFor`; `khaiHoangDetailVariantUrl` bỏ `from`; `migrateLegacyReferenceUrl` không gắn `from` (đích Quay lại là referrer của lần `location.replace`).
- Added: `public/_headers` đặt `Referrer-Policy: strict-origin-when-cross-origin` cho mọi route (production đã trả giá trị này từ zone Cloudflare; đưa vào repo để test khóa nó). Verifier `dist/` quét mọi trang HTML: `internalLinksWithReturnQuery` (`scripts/verify-astro-dist.mjs`) parse `<a href>` bằng URL (bỏ chú thích/`<script>`/`<style>`, giải mã entity, `new URL(href, trang)`; nội bộ là origin `site` và `LEGACY_HOSTS` của cầu chuyển domain) và báo link nội bộ có query `from` hoặc link tới trang chi tiết có `rel="noreferrer"`. `LEGACY_HOSTS` export từ `src/lib/host-bridge.ts`.
- Non-goal đã chấp nhận: copy href thẻ Khai hoang rồi mở trong cùng tab (không referrer, chưa có đích ghim cho đội đó) thì Quay lại về `/khai-hoang/`, chip khôi phục từ snapshot phiên; URL danh sách không còn `khTeam`. Link mới tới Đội khác cũng không còn `?variant=` (thay đổi gộp team Đội khác ngay dưới), nên mọi link nội bộ tới trang chi tiết Đội chuẩn/Đội khác là URL canonical.
- Tests: `tests-js/team-detail-navigation.test.mjs` (builder sạch, `resolveDetailReturn` đủ thứ tự nguồn + ca độc hại ở từng vị trí + origin, `rememberDetailReturn`, `detailUrlWithoutReturn`, `kho`/`xep`), `tests-js/team-section-ssr.test.mjs` (link dựng sẵn vi/zh/ja sạch, chữ ký không URL, bảo vệ chống nháy với `kho`/`xep`), `tests-js/site-chrome.test.mjs` (mới), `tests-js/pages-headers-contract.test.mjs`, `tests-js/host-bridge.test.mjs`, `tests-js/astro-dist-contract.test.mjs` (verifier link: entity, host cũ, JSON-LD/script/style; fixture dist từ chối); E2E `tests-e2e/team-detail-return.spec.mjs` (mới: click thường, Cmd/Ctrl-click, Khai hoang A/B, đổi ngôn ngữ, đăng nhập giả, link cũ + skip-link, quét `from` sau hydrate), cùng `team-detail-pages`, `khaihoang-options`, `spa-parity`, `team-ssr-adopt`, `unified-lookup`, `doi-chuan-roster-badges`.

## 2026-11-20 (Đội khác: gộp theo team, chỉ hiện phương án đủ dữ liệu)

- Changed: Đội khác (`/doi-khac/`, `/zh/`, `/ja/`) liệt kê theo **team** = bộ 3 tướng (`heroIdentityId`) + binh chủng; mỗi cấu hình khác chiến pháp hoặc binh thư là một **phương án** có trang riêng (một `legacyTeamId` ↔ một `legacyVariantId`). Website chỉ hiện phương án **đủ dữ liệu** (3 tướng, mỗi tướng ≥2 chiến pháp và ≥1 binh thư): 180 team, 255 phương án trên 392 phương án đã nhận. Mỗi thẻ dựng từ phương án đại diện, ghi số phương án; đếm, facet và phân trang theo team; lọc khớp bất kỳ phương án nào và link tới trang của phương án khớp ([`js/other-team-groups.js`](../js/other-team-groups.js)).
- Changed: builder gắn `teamGroupKey`, `teamGroupId`, `dataComplete`, `optionRank` vào record `other-teams.json` và bảng `teamGroups`, kiểm bất biến fail-loud ([`pipeline/other_team_groups.py`](../pipeline/other_team_groups.py)). Gộp trùng nội bộ Đội khác dùng khóa v2 (thêm binh thư + binh chủng; so với Đội chuẩn giữ khóa cũ), 5 phương án chỉ khác binh thư trở lại admitted. Hồ sơ tướng/chiến pháp chỉ tính phương án đủ dữ liệu.
- Changed: route Đội khác chỉ dựng cho phương án đủ dữ liệu (255/443 đội gốc); 188 đội gốc còn lại (`hiddenLegacy` của catalog) trả 404, ra khỏi sitemap/llms nhưng giữ handle để quay lại đúng URL. Trang phương án có khối "Các phương án khác của team" (link thật, tô ô chiến pháp/binh thư khác); link mới tới Đội khác bỏ `?variant=`, `/<A>/?variant=<phương án của B>` báo lỗi thay vì dựng nội dung trộn. Gỡ binh thư tham khảo theo tướng (#170) vì không còn trang nào thiếu binh thư.
- Changed: Landing đếm Đội khác theo team có phương án đủ dữ liệu (số tính từ `teamGroups`); đội sợ và thay thế cũng đếm theo team; câu "đội có phương án thay thế" đổi thành "đội có tướng/chiến pháp thay thế" (zh 替换武将/战法, ja 代替の武将・戦法) để không trùng nghĩa "phương án". `/llms/doi-khac.txt` nhóm phương án theo team.
- Changed (MCP): `collection:"other"` của `tqccl_find_teams`/`tqccl_get_team` chỉ gồm phương án admitted + đủ dữ liệu như website, giữ ref `other:<legacyTeamId>` và trang riêng; mục thêm `teamGroupId`, `optionCount` (output schema strict, mô tả tool). Builder MCP kiểm lại bất biến `teamGroups` (`verifyOtherTeamGroups`). `tools/list` bỏ cận ±`MAX_SAFE_INTEGER` mà Zod tự thêm cho `.int()` để giữ dưới trần 90 KiB (Zod vẫn kiểm output).
- Generation Recommended `6955743b…`; handle 1681/443/20 (không đổi).
- Tests: `tests/test_other_team_groups.py`, `tests/test_recommended_team_dedup.py` (khóa team, cờ đủ dữ liệu, bất biến, khóa gộp v2); `tests-js/recommended-reference-state.test.mjs` (team, đại diện, lọc theo phương án), `tests-js/team-detail-routes.test.mjs`, `tests-js/seo-dist-contract.test.mjs`, `tests-js/team-view-trees.test.mjs`; e2e `team-detail-pages`, `doi-khac-single-season`, `landing` (số team); `mcp-worker/test/research/doi-khac-web-parity.test.ts` (tập `teamGroupId`, phương án đại diện và `optionCount` của MCP = danh sách web trên cùng generation; validator từ chối payload lệch), `team-tools.test.ts`.

## 2026-11-19 (Normalize nhận đủ kho thật, #165, #166)

- Changed: `tqccl_normalize_entities` trả kết quả gọn: state không còn tên/`evidence`/`confidence`; `unresolved` không còn `observedText`/`evidence`, `candidates` khử trùng và tối đa 20; `observations[]` thay bằng `resolvedIds` theo vị trí đầu vào (`null` khi client gửi sẵn id hoặc mục chưa rõ/bị thay thế/xung đột); `manual: true` cho mục sửa tay; provenance `canonical-state` mang `trust: "untrusted"`; quá 100 cảnh báo thì gộp phần dư thành `summary:<loại>:<số>`. Thuật toán chuẩn hoá và digest không đổi. Trần đầu vào 100 mục / 16 KiB → 300 mục / 60 770 B, `observationId` ≤ 64 ký tự; kho ≤ 300 mục (id ≤ 32 ký tự) với ≤ 60 mục chưa rõ (tỉ lệ tướng/chiến pháp như kho thật) lọt trần kết quả 40 000 ký tự. `--input -` từ chối stdin TTY.
- Changed: `tqccl_recommend_teams` lấy tên tướng/chiến pháp từ catalog theo `canonicalId`; `displayName` trong `canonicalState` thành tuỳ chọn và bị bỏ qua (#166: tướng chọn danh tính bằng `canonicalId` không còn tên rỗng).
- Added: CLI `--input -` (stdin) và `--input-file <path>`, đọc có giới hạn 256 KiB, chỉ nhận regular file, UTF-8 không BOM.
- Breaking: output schema normalize và `WORKFLOW_BUILD_ID` đổi → consumer MCP refresh `tools/list`; mọi binding đã xác nhận phải normalize + xác nhận lại. Release không dùng `rehearse_rollback` (catalog bản trước khác); rollback cũng làm binding mất hiệu lực lần nữa.
- Docs: `docs/goclaw-mcp-skill-handoff.md` sửa trần phản hồi ghi nhầm 131072 → 98304.

## 2026-11-19 (Đội khác: binh thư tham khảo theo tướng)

- Added: trang chi tiết Đội khác (`/doi-khac/<handle>/`, `/zh/`) hiện binh thư tham khảo cho tướng mà đội không ghi binh thư: top binh thư tướng hay dùng trong các đội có nguồn, lấy từ `hero-summaries.json` của generation đang pin (nối theo tên Việt `searchName`, tên trùng giữa hai mục thì bỏ), chữ nhạt kèm ghi chú "Tham khảo theo tướng: binh thư hay dùng trong N đội có nguồn" để không lẫn với binh thư của đội. SSR tính bảng (`legacyBookHints` ở `src/lib/team-ssr.ts`) và nhúng vào `data-book-hints`; nhánh `?variant=` của `js/team-detail.js` dựng lại bằng cùng bảng. Đội chuẩn không đổi.
- Tests: `tests-js/team-view-trees.test.mjs` (vi/zh: tướng thiếu binh thư có khối tham khảo, tướng có binh thư thì không, gợi ý rỗng giữ "Chưa có dữ liệu").

## 2026-11-18 (Google Analytics 4 + Consent Mode v2)

- Added: Google Analytics 4 (`G-0K23EKM76G` ở `ANALYTICS_CONFIG` của `js/config.js`) ở Consent Mode v2 chế độ advanced. Script inline thứ hai của `<head>` (`src/lib/analytics-loader.ts`, do `SiteLayout` phát ngay sau cầu chuyển domain) dựng `dataLayer`/`gtag`, khai consent mặc định từ chối (`analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`, `wait_for_update` 500), áp lựa chọn đã lưu nếu là "granted" (chỉ `analytics_storage`), rồi `js` + `config` (`send_page_view: false`; Google Signals và cá nhân hoá quảng cáo tắt), gửi `page_view` đầu tường minh với `page_location` chụp ở `<head>` (vì `js/app.js` gỡ `utm_*`/`gclid` khỏi URL trước khi gtag.js tải xong) và nạp gtag.js bất đồng bộ. Chỉ `tqccl.com` gửi số liệu (localhost, `*.pages.dev`, `www.tqccl.com`, bản build test thì không); `/quan-tri/` ở mọi locale không có gtag, thanh đồng ý hay nút cookie trong HTML (`SiteLayout analytics={false}`), `scripts/verify-astro-dist.mjs` chặn bằng `ADMIN_ANALYTICS_MARKER`.
- Added: thanh đồng ý cố định ở đáy trang (`#consent-banner`, `js/consent-banner.js`, vi/zh/ja; hai nút Từ chối/Đồng ý cùng kiểu `.ana-btn`, region có tên, không giam focus, đứng ngay sau link bỏ qua điều hướng trong DOM) và nút "Cài đặt cookie" ở footer mở lại (mang `aria-expanded` theo trạng thái thanh; lần hỏi đầu chọn xong thì focus chuyển tới `#main-content` thay vì rơi về `<body>`). Lựa chọn ở `localStorage.analyticsConsent` (`{v:1, choice, at}`) hết hạn sau 12 tháng; rút lại đồng ý xoá cookie `_ga*`; tab khác đổi lựa chọn hoặc bfcache dựng lại thì trang áp theo. Khi thanh mở, `js/consent-banner.js` ghi `--consent-banner-height` trên `<html>` để CSS đệm cuối trang (`body`) và `scroll-padding` đúng bằng chiều cao thanh, nâng nút chuyển nhanh tròn, thanh dính đáy (`.ana-editor-foot`, `.roster-actionbar`) và toast (`.rt-toast`, `.mt-toasts`) lên trên thanh; màu theo token, không thêm token mới.
- Added: `js/analytics.js` (`track(name, params)` no-op khi GA tắt hoặc không có `window`, không ném lỗi, chỉ giữ chuỗi/số/boolean; `getConsent`, `setConsent`, `applyConsent`, `isAnalyticsEnabled`) và danh mục sự kiện tuỳ chỉnh `scan_team`, `suggest_teams`, `search`, `select_content`, `save_my_team`, `login`, `feedback`, `filter_change` (tham số chỉ id công khai/enum). Riêng `search` (từ khoá Tra cứu, debounce, tối đa 50 ký tự) bị `track()` bỏ khi chưa có lựa chọn "granted": từ chối hay chưa chọn thì gtag vẫn gửi tín hiệu không cookie kèm tham số của mọi sự kiện. Entry `analytics`, `consent-banner` và `lookup-search-tracking` trong `src/lib/public-artifact-manifest.mjs`.
- Changed: Chính sách bảo mật (vi/zh/ja) bỏ câu "không dùng công cụ phân tích hay theo dõi của bên thứ ba và không đặt cookie khi bạn chưa đăng nhập"; thêm mục "Phân tích truy cập (Google Analytics)" (thu gì; cookie `_ga` và `_ga_<mã đo>` chỉ sau khi đồng ý; khi từ chối hoặc chưa chọn thì không cookie và không mã nhận dạng lâu dài nhưng vẫn gửi lượt xem trang và sự kiện tính năng dưới dạng tín hiệu không cookie, riêng từ khoá tìm kiếm chỉ khi đã đồng ý; cách đổi/rút lại; link chính sách của Google), Google Analytics trong danh sách bên xử lý, thời gian lưu và dữ liệu trên thiết bị; ngày hiệu lực 2026-11-18. Thanh đồng ý nói đúng như vậy. `PolicyPage` thêm trường `link` (link ngoài mở tab mới).
- Docs: `docs/deployment-guide.md` ghi `ANALYTICS_CONFIG` và checklist cài đặt phía GA4 (tắt "Page changes based on browser history events" và Site search, che query `q`, loại `accounts.google.com`, Google signals tắt, không liên kết quảng cáo, retention 14 tháng); `README.md` và `docs/code-standards.md` cập nhật theo.
- Tests: `tests-js/analytics-consent.test.mjs`; `tests-js/analytics-events.test.mjs` và `tests-e2e/analytics-events.spec.mjs` (sự kiện tính năng); `tests-e2e/analytics-consent.spec.mjs` (route `https://tqccl.com` về preview bằng `tests-e2e/helpers/production-host.mjs`: Vite preview trả 403 cho `Host: tqccl.com` nên không dùng `--host-resolver-rules`; `playwright.config.mjs` chặn mạng Google); `tests-js/astro-dist-contract.test.mjs` (loader là script head thứ hai, admin không có GA, verifier từ chối admin có GA).

## 2026-11-18 (Release gộp #143 #139 #142 #144 #149 #150 #151 trên bản `/ja/`)

- Gộp bảy PR đã review vào nhánh `release/261118` từ main có bản tiếng Nhật (#133). File sinh (generation Recommended, `website-display.json`, ledger route, bundle Tra cứu, `workflow-build.ts`, zh/ja-gaps) không gỡ xung đột bằng tay: lấy bản main rồi dựng lại một lần.
- Tra cứu `lookup:f9540053…` (heroes-dict trùng byte #143, tactics trùng byte #139), ledger slug 1029 id; lớp ja dựng lại, dịch bù 4 mẫu câu ghi chú phe Hán mới và hiệu ứng 衡軛陣 (ja-gaps 148/1029).
- Generation Recommended `6e5fa85d…` (policy `site-vi-261118-release`, baseline 75582 location = 75267 + 27 máy tính công trình + 126 Cùng Tồn + 162 Khai hoang, receipt 6409/6409); handle 1681/443/20 (thêm 2 handle Khai hoang như #151).
- Added: bản ja cho chuỗi UI mới của lô (hộp thoại Token API, máy tính công trình, ô dán danh sách tên, nút thêm hết món thiếu, nhãn Thẻ Kỳ Lược), qua review dịch độc lập (`plans/reports/translation-review-261118-2030-ja-release-ui.md`).
- Fixed: `/ja/cung-ton/` dừng build vì bảng tra Thẻ Kỳ Lược thiếu tên Nhật; bảng nhúng thêm `jaNames` từ lớp lookup-ja.

## 2026-11-18 (MCP: Gợi ý đội mode meta tìm danh sách thay vì tham lam)

- Changed: `tqccl_recommend_teams` mode `meta` tìm danh sách bằng DFS cắt nhánh theo khóa thứ tự (số đội T0+T0.5, số T0, số đội, tổng điểm nguồn, tổng hột) thay vì lấy đội đầu bảng trước. Ca PK-S27 của issue: 4 đội T0/T0.5 (Hoàng Mã Thương bản cùng tồn A Diễm, SP Tuân Úc Cung chống chịu, Hổ Thần Cung, Khống Chế Thương) thay vì đội T0 Ôn Hầu Cung chặn các bộ Hoàng Mã. Pool tìm kiếm luôn gồm mọi đội T0/T0.5 đủ kho, cộng đội bậc khác tới 60; đội bậc khác ngoài pool được lấp chỗ trống sau khi tìm, kèm cảnh báo `portfolio-search-pool-truncated`. Kho đủ cả mùa PK-S27, 10 đội: 8 đội T0/T0.5 (3 T0, điểm nguồn 862; pool 60 cũ chỉ ra 6). Trần 250000 nút giữ nguyên; chạm trần trả danh sách tốt nhất đã thấy kèm cảnh báo `portfolio-search-capped` (ca PK-S27 trên chạm trần nhưng trùng kết quả duyệt hết 1,14 triệu nút). Hai cảnh báo tính cả lượt bù đội cũ. Đo CPU local: roster 61 tướng tối đa ~30 ms; cả kho `maxTeams` 10 tối đa ~0,6 s (PK-S27, chạm trần), PK-S26 ~0,5 s. mcp-worker cần gói Workers trả phí.
- Engine dùng chung: tuỳ chọn mới `metaSearch` (mặc định tắt) của `recommendTeams`; đội mùa mang `score` (điểm nguồn). Trang Gợi ý kho chưa bật nên hành vi web không đổi.

## 2026-11-18 (Dọn khu Quản trị: CSS chết, giới hạn chi tiết người dùng, token avatar)

- Removed: CSS không còn ai dùng `.adm-filters-top`, `.adm-team-field` và token chữ `--type-admin-card-name`, `--type-admin-rank` (`tokens.json` + `css/styles.css`).
- Changed: `GET /api/admin/users/:id` trả `limits: {comments, reports, audit}`; khu Quản trị hiện "N mục mới nhất" theo đúng giới hạn đó thay vì chép tay 10/20 (worker cũ chưa trả thì hiện "Mục mới nhất").
- Added: token màu avatar chữ đầu `--tint-avatar` / `--tint-avatar-ink` (sáng `#EAD9C0`/`#6B4A1E` theo artboard; tối tự suy `#4A3820`/`#EAD9C0`, 8,09:1), nối vào `.cm-avatar` và `.adm-initials` thay cho `panel-2`/`ink-2` tạm; ngưỡng tương phản 4,5:1 khai ở `meta.contrast` cho cả hai theme.

## 2026-11-18 (MCP: Đội khác giữ nhãn Đề cử)

- Fixed: projection Đội khác của `mcp-worker` (`publication-builder.ts`) bỏ field `recommended` của `other-teams.json`. Mỗi biến thể giờ có `recommended` (boolean, hàng thiếu field là `false`); `tqccl_find_teams` (collection `other`) và `tqccl_get_team` trả `recommended` để khớp nhãn "Đề cử" của website. Sinh lại `workflow-build` MCP.

## 2026-11-18 (Bản tiếng Nhật `/ja/`, issue #113)

- Added: locale `ja` (`SITE_LOCALES = ['vi', 'zh', 'ja']`): mọi route có bản `/zh/` có bản `/ja/` cùng đường dẫn (2945 trang; build 8836 trang HTML, sitemap 8823 URL), `<html lang="ja">`, `og:locale` `ja_JP`, hreflang vi/zh-Hans/ja/x-default, cụm nút chuyển ngôn ngữ, khối ja trong `404.html`, luật `/ja/*` trong `_headers`, `_redirects`, `robots.txt`, mục ja trong `llms.txt`.
- Changed: refactor N locale. `pick(locale, vi, zh, ja)`/`L(vi, zh, ja)` chọn biến thể theo vị trí trong `SITE_LOCALES` và ném lỗi khi thiếu; bỏ `=== "zh"`, `otherLocale`, `counterpartPath`, kiểu `"vi" | "zh"`; test arity tĩnh (`tests-js/i18n-call-arity.test.mjs`) và route gương (`locale-route-mirror`). `scripts/compare-locale-output.mjs` chứng minh output vi/zh không đổi ngoài allowlist.
- Added: dữ liệu Nhật cho Tra cứu `data/lookup-ja.json` (`python3 -m pipeline.build_lookup_ja`): tên Nhật `verified`/`derived`, bảng đổi tự dạng `data/ja-kanji-variants.json` (OpenCC, Apache-2.0) dùng chung Python/trình duyệt, mô tả dịch máy từ chữ Trung có kiểm số liệu và glossary `pipeline/ja-glossary.json`; trang ja hiện nhãn 機械翻訳 và 「数値は中国大陸版に基づく」; `docs/ja-gaps.md` (`report-ja-gaps --check` trong `npm run verify`). Ghi chú đội chỉ có chữ Trung bị ẩn ở bản ja kèm dòng báo thiếu.
- Added: Vision Worker nhận `locale: "ja"` (`explainSubstitute`, bốn mode đọc ảnh; prompt vi/zh giữ nguyên byte), 2 ảnh eval client Nhật + fixture, bộ chấm eval dùng alias tên Nhật.
- Added: tier nguồn Nhật cho Đội chuẩn PK-S26 (`pipeline/recommended-jp-tiers.json`, `--jp-tiers`, `tierSources`): 7 đội (2 `exact`, 5 `heroes-only`), facet nguồn `?source=jp` ở cả vi/zh/ja, huy hiệu `JP <tier>` và khối "Tier JP" trên trang chi tiết. PK-S27 theo #115.
- Added: `community-worker` nhận `lang = ja` (migration `0015_lang_ja.sql` dựng lại 8 bảng, rollback viết tay). Phải sao lưu D1, áp `0015` và deploy `community-worker` trước khi merge site ([thứ tự deploy](community-worker.md#thứ-tự-deploy)).
- Ghép `origin/main` lần hai (nhóm Tra cứu Kỳ lược, PR #132): `/ja/tra-cuu/ky-luoc/**` (46 trang), ô Kỳ lược trên trang đội ja dùng tên Nhật; `data/lookup-ja.json` thêm 45 mục Kỳ lược (27 tên `verified`, 18 `derived`; tên từ wiki 貂蝉の三国志真戦, 8 thẻ loại 補 chưa có tên Nhật) và bản dịch máy mô tả/hiệu ứng; thuật ngữ 奇略/方略/loại thẻ trong `pipeline/ja-glossary.json`.
- Fixed: Soi đội bản ja khớp mờ theo tên Nhật (`createEntityIndex` bật `cjkAliases` cho từ điển qua `withLocaleAliases`); `build_lookup_ja --prune-orphans` chỉ ghi file khi dựng thành công; lỗi override ID không còn nêu cách gỡ; test danh sách cho phép tên Nhật trùng chữ Hán nguồn của mục khác.
- Ghép `origin/main` (Cùng Tồn Hán Diễm Trường Minh, sửa bản dịch Đội chuẩn); re-pin hash nguồn, publish generation Recommended mới có `jpTiersHash`, rebind ledger route, sinh lại `workflow-build` của MCP. Bài nháp vi+ja nằm trong `plans/261117-0153-ja-locale/articles/`, chưa publish.
- Ghép `origin/main` lần ba (Đội khác Hán Diễm Trường Minh, PR #131): `/ja/doi-khac/` một mùa với nhãn mùa tĩnh シーズン, nhãn おすすめ cho đội đề cử, nhãn ja cho phe 漢, binh chủng 器械 và nguồn YouTube; bộ tra tên Nhật xét `viet` trước `hanViet` như bản zh. `data/lookup-ja.json` dựng lại theo Tra cứu `lookup:2d9aeca6…` (1310 mục, tên và bản dịch không đổi). Generation Recommended mới có cả `jpTiersHash` lẫn 387 hàng Đội khác; handle giữ nguyên (1681/443/18).

## 2026-11-18 (Tra cứu: ghi chú phe Hán theo bản cập nhật 4/11/2026 — #76)

- Changed: 35 `heroNotes` trong `pipeline/lookup-client-heroes.json` (4 mẫu câu, cả `textVi`/`textZh`) bỏ lời "Mùa Hán Diễm Trường Minh (PK-S27, client 24.547): phe Hán…", ghi phe Hán là thay đổi vĩnh viễn từ bản cập nhật 4/11/2026; chỉ việc đổi phe ở Sảnh Chính › Hán Thất là theo mùa. Kiểm tay trên client sau khai mùa PK-S27 (17/11/2026) khớp nên `faction` toàn cục giữ nguyên. Giữ `50K「Châu」` (chờ nguồn, #87/#130).
- Promote Tra cứu `lookup:1b96b789…` (transaction `lookup-261118-hero-notes-phe-han`; chỉ `heroes-dict.json` đổi, 35 tướng ở `lookup.conditions`), ledger route giữ 1028 handle. Publish generation Đội chuẩn `6b47bccb…` (prune `95de17f0…`), rebind giữ nguyên handle (1681/443/18, 46 tombstone). Receipt dịch không đổi (6409/6409); 4 mẫu câu mới được reviewer độc lập chấp nhận.

## 2026-11-18 (Tra cứu: Hành Ách Trận — #125)

- Added: chiến pháp `tactic:hanh-ach-tran` (衡軛陣, Hành Ách Trận), trận pháp mới mùa Hán Diễm Trường Minh, qua `newTactics` + `tactics` của `pipeline/lookup-client-tactics.json`: phẩm S, Pháp trận, 100%, đủ 5 binh chủng, Mục tiêu "Tập thể quân ta (3 người)", Buff Tăng ích, chữ Việt theo thẻ Xem Chiến Pháp của client Global; `zhEffects` kind `translation`. `data/tactics.json` 422 → 423, ledger route cấp 1 handle mới.
- Đội chuẩn: ô 衡軛陣 của 2 đội PK-S27 (Trình Phổ Đô Đốc Cung, đội Tả Từ) nối được hồ sơ Tra cứu; `tactic-summaries.json` có mục Hành Ách Trận. Publish generation hiển thị mới, rebind `team-route-handles.json`, sinh lại `docs/zh-gaps.md`.
- Merge `origin/main` (Đội khác Hán Diễm Trường Minh #131, Kỳ lược #132): promote lại Tra cứu `lookup:48af6eb3…` (transaction `lookup-261118-hanh-ach-tran`; so với main chỉ thêm `tactic:hanh-ach-tran`), ledger route 1029 handle. Publish generation Đội chuẩn `b2baddfc…` (prune `95de17f0…`), rebind giữ nguyên handle (1681/443/18, 46 tombstone), receipt dịch không đổi (6409/6409). Test: bỏ "Hành Ách Trận" khỏi danh sách chiến pháp chờ nguồn; sitemap 6386 + trang mùa.
- Chưa làm ở đây (#141): `stableId` cho 衡軛陣 trong `pipeline/recommended-identity-map.json` và ledger Đội khác. Identity map là nguồn glossary của gate dịch, đổi nó làm stale cả 6409 receipt; chạy thử cho 12 đội dùng 衡軛陣 thành `distinct` (pending 20 → 9). Gom với lần đổi glossary kế tiếp để chỉ duyệt lại một lần.

## 2026-11-18 (Lô publish Đội chuẩn #88/#85/#69/#89/#104/#97: merge main, re-pin, generation mới)

- Merge `origin/main` (Đội khác Hán Diễm Trường Minh #131, Kỳ lược #132, generation `95de17f0…`). Xung đột: `createRawNameResolver` giữ cả hai thay đổi (main: `viet` mọi mục trước `hanViet`; nhánh: `aliases` lượt hai), hai test cùng giữ; `docs/design-guidelines.md` giữ mô tả Đội khác một mùa của main và ngoại lệ thân dựng sẵn của #88.
- Re-pin hash nguồn `js/app.js`, `js/recruit-tracker.js`, `js/team-filter-section.js`, `js/website-display.js`, `src/components/pages/SectionPage.astro`; policy `site-vi-261118-doi-chuan-lo-publish`. Inventory không đổi (75267 location, digest `ae779806…`), không đổi obligation `translate` nên receipt dịch giữ nguyên (6409/6409); chuỗi mới lớp `authored-vi` (UI token API, lead "các mùa khác"/其他赛季) qua review dịch độc lập (`plans/reports/translation-review-261118-1900-lo-publish-doi-chuan.md`).
- Publish generation Đội chuẩn `80e88cb4…` (thay `240c7398…` của lượt đầu PR, prune `95de17f0…` và `240c7398…`), rebind ledger route giữ nguyên mọi handle (1681 Đội chuẩn, 443 Đội khác, 18 Khai hoang, 46 tombstone), sinh lại `workflow-build` MCP vì `js/website-display.js` đổi.
- Sửa sau review PR: gỡ `kho`/`xep` khi mùa không có độ phủ giờ chỉ bỏ hai khóa khỏi trạng thái của mục và `replaceState` URL qua `onReplaceQuery` (`replaceReferenceQuery` trong `js/app.js`), không còn đi qua `navigateReference` (vẽ lại cả mục, bỏ DOM dựng sẵn và trạng thái mở/đóng khôi phục khi quay lại); e2e đếm lượt vẽ khi kho trên mây tới muộn. Hộp thoại token: đóng (kể cả do phiên hết/đăng xuất, khi đó hộp thoại tự đóng) là bỏ cả nội dung nên token thô không còn trong DOM. Spec mới `tests-e2e/recruit-tokens.spec.mjs` (mock `/api/tokens`: tạo, hiện một lần, thu hồi hai bước, `token_limit`, đóng/đăng xuất). `recommended-browser` so lại đúng danh tính lượt đầu 60 đội sau Back. `js/recruit-tokens.js` không vào `sourceFiles` (như `community-api.js`, `roster-list-badges.js`: chỉ entrypoint của section bị ghim).

## 2026-11-17 (Đội chuẩn: nhận lại đủ danh sách dựng sẵn, số đội truyền thẳng vào nút kho, gỡ kho/xep khi mùa không có độ phủ; issue #88, #85, #69)

- Fixed (#88): mùa mặc định hơn `PAGE_SIZE` đội (nay PK-S27 có 169 đội; PK-S28 sẽ có 192): `renderView` của `js/team-filter-section.js` thử thêm dấu danh sách với tổng số đội (`filteredRows.length`) sau dấu lượt đầu; khớp thì đặt `shown = filteredRows.length` và giữ nguyên mọi node dựng sẵn, không còn bỏ phần sau lượt đầu rồi dựng lại (người đã cuộn qua thẻ 60 trước khi `app.js` boot không mất vị trí). SSR vẫn dựng đủ đội, `PAGE_SIZE` không đổi, không ẩn danh sách bằng `data-ssr-stale`. Đổi mùa/lọc/từ khóa/kiểu hiển thị vẫn về lượt đầu 60 đội. Test lật: `season-pages` 6b (dấu mang tổng số đội), `team-ssr-adopt` (không còn nhánh theo số đội: đủ node dựng sẵn được giữ), `team-ssr-parity` (client tự dựng bấm "Xem thêm" hết rồi so), `doi-chuan-roster-badges` và `recommended-browser` (baseline là cả mùa mặc định, Back dựng lại lượt đầu).
- Changed (#85): `rosterControlNodes` nhận `summary` và tự vẽ số đội lên "Ráp được N" / "Thiếu tối đa 2 N"; `team-filter-section.js` truyền `null` khi đang lọc chip/tìm từ khóa (số cả mùa sẽ lệch danh sách đang hiện). Bỏ `fillControlCounts` (`queueMicrotask` điền số vào phần tử anh em) và `listNarrowed` (đọc DOM của khu danh sách); `rosterSummaryNode` không còn tác dụng phụ. E2E số trên nút ở `bai-viet-kho-redesign` giữ nguyên và đúng.
- Fixed (#69 mục 2): máy có kho nhưng mùa đang xem không có độ phủ (không có đội nào để đối chiếu, ví dụ PK-S21): `kho=`/`xep=` bị gỡ khỏi URL bằng replaceState, đổi sang mùa có độ phủ không bật lại bộ lọc ngầm. Chưa biết kho (đang tải/hỏi lại phiên, `undefined`) hoặc máy chưa có kho (`null`) thì giữ nguyên tham số, vì lúc đó chưa biết mùa có độ phủ hay không. Test mới ở `doi-chuan-roster-badges`. Hai mục còn lại của #69 đã xong từ trước.

## 2026-11-17 (Dot 2: bản zh tra alias tên Hán, nhãn mùa khác, UI token API recruit)

- Fixed (#104): `createRawNameResolver` (`js/website-display.js`) index thêm `aliases` của từ điển ở lượt hai, sau `viet`/`hanViet` của mọi mục, nên alias chỉ lấp chỗ trống và không đè tên chính. "SP Lô Trực" (alias của SP Lô Thực) ra `SP 盧植` ở bản zh thay vì `—`. Không đổi dữ liệu, ledger, URL. Test: `tests-js/website-display.test.mjs` (alias không đè tên chính), `tests-js/team-view-trees.test.mjs` khoá thứ tự thẻ Khai hoang theo `recommendedOrder` 1-2-3. `js/website-display.js` bị ghim hash và kích hoạt release MCP.
- Fixed (#89, phần còn lại): lead khối "Các mùa khác" của `/doi-chuan/` (`SectionPage.astro`) không còn gọi mùa mới hơn mùa mặc định (ví dụ PK-S28) là "mùa cũ": vi "các mùa khác", zh 其他赛季. Nhãn "mùa cũ" ở trang mùa/trang đội giữ nguyên. Không test nào khoá câu cũ.
- Added (#97): UI quản lý token API cá nhân trên Theo dõi chiêu mộ (cherry-pick `adac1f8` từ `nguyennguyenit/recruit-token-ui`, khớp hợp đồng `/api/tokens` của `docs/community-worker.md`): mục menu ⋯ "Token API cho công cụ" (`js/recruit-tokens.js`, chỉ khi đã đăng nhập) tạo token (tên + hạn), hiện token một lần + Sao chép, liệt kê, thu hồi hai bước; vi + zh. `js/community-api.js` thêm câu cho `token_limit` (trần 10 token). `js/recruit-tracker.js` bị ghim hash trong `pipeline/site-localization-policy.json`.

## 2026-11-18 (Tra cứu Công trình: máy tính nâng cấp nhiều công trình, #60)

- Added: khối gập "Tính tài nguyên nâng cấp" trên danh sách `/tra-cuu/cong-trinh/` (và `/zh/`), không có route mới. Mỗi dòng chọn công trình, cấp hiện tại, cấp đích; thêm/bỏ dòng; tổng gỗ/đá/sắt và thời gian (ngày/giờ/phút/giây). Cấp thiếu `costs` hoặc thời gian ghi "Thiếu dữ liệu cấp N" (Quân Xá cấp 1–2) và không cộng vào tổng. Các dòng nằm trên query `?nang=<công trình>.<cấp hiện tại>.<cấp đích>` (replaceState, giữ `?id=`).
- Hàm thuần `js/building-upgrade-totals.js` (khoảng 0 → cấp tối đa bằng đúng `buildingTotals` cho cả 41 công trình), giao diện `js/building-upgrade-calculator.js`; test node + e2e (query, zh, mobile 390px).
- 27 obligation `authored-vi` `ui:building-calc/*`, duyệt độc lập (`plans/reports/review-261118-1843-may-tinh-cong-trinh-ban-dich.md`). Re-pin hash nguồn (`js/app.js`, `js/building-upgrade-calculator.js` mới, `LookupGroupPage.astro`), baseline inventory 75294 location (= 75267 + 27), policy `site-vi-261118-may-tinh-cong-trinh`, publish generation Đội chuẩn `9e28aa11…` (prune `95de17f0…`), rebind giữ nguyên mọi handle (1681/443/18, 46 tombstone). Receipt dịch không đổi (6409/6409).

## 2026-11-18 (Cùng Tồn PK-S27: Thẻ Kỳ Lược link Tra cứu, nhãn cấp đội 3 dòng — #137, #122)

- Added: `pipeline/coexist_qilue.py` nối từng tên trong `strategyCardsRaw` (theo thứ tự hiệp, tách bằng `→`) với mã `qilue-card:*` của `data/lookup-catalog.json`; hai tên sheet lệch tên client 24.547 đi qua bảng alias có nguồn `pipeline/coexist-qilue-aliases.json` (Phong Lang Cư Tế → Phong Lang Cư Tư 封狼居胥, Trấn Giữ Quân Diên → Trị Duyên Quân Thế 治延軍勢). Tên lạ, alias trỏ sai thẻ (kiểm chữ Hán), hay chuỗi sai luật game (3–5 thẻ không trùng, ≤1 thẻ hiếm, loại thẻ thuộc một phương lược) làm `build_content_links` và `python3 -m pipeline.build_season_data` dừng. Không suy phương lược.
- Changed: 25 đội Hán Diễm Trường Minh mang `strategyCardIds` trong `season-content-links.json`. Trường này là projection nên `content_fingerprint` (Python) và `contentFingerprintProjection` (JS) bỏ qua: bản đồ record đã duyệt không đổi. Validator Python/JS chỉ nhận trường ở đội bảng 11 cột, mảng mã `qilue-card:<slug>` không trùng; `build_season_data` nối lại từ chữ nguồn với catalog đang pin và từ chối mã lệch.
- Changed: chân thẻ Cùng Tồn hiện ô "Thẻ Kỳ Lược" / 奇略卡 theo hiệp (Hiệp 2…), mỗi thẻ là ô kỳ lược của Đội chuẩn (`qilueCard`: tên client hoặc `nameZh`, nhãn loại, Hiếm) link `/tra-cuu/ky-luoc/<slug>/`; bản zh trước đây ẩn dòng này. Build đăng ký bảng tra từ lookup-catalog đã pin (`setCoexistQilueTable`), trang `/cung-ton/` nhúng bảng gọn `#coexist-qilue-table` để trình duyệt dựng lại khi đổi mùa/nhóm.
- Fixed (#122): `splitTeamName` nhận dòng `\d+C` ở bất kỳ vị trí nào sau tên và tách dòng trong ngoặc thành ghi chú phụ (`.coexist-team-note`, chỉ bản vi): "Tiềm Long Lữ Bố Cung" có lại nhãn `19C`.
- Policy `site-vi-261118-cung-ton-ky-luoc`: `strategyCardIds` vào `EXEMPT_DATA_FIELDS`, obligation `authored-vi` mới `ui:coexist/strategy-cards-label`, baseline 75267 → 75393 location (125 mã thẻ + 1 nhãn), không đổi obligation `translate` (6409/6409). Re-pin `data/season-content-links.json`, `js/render.js`, `js/recommended-reference-render.js`, `src/components/pages/SectionPage.astro`; publish generation Đội chuẩn `91e48750…` (prune `95de17f0…`), rebind giữ nguyên handle (1681/443/18, 46 tombstone); `workflow-build` MCP sinh lại vì `js/season-context.js` đổi.

## 2026-11-18 (Gợi ý đội: thêm hàng loạt vào kho, #61)

- Added: thẻ đội ở mục Thiếu món có nút "Tôi có tất cả món thiếu của đội này" (khi thẻ liệt kê từ 2 món): thêm đúng các món thẻ đang ghi vào kho đang dùng (local với khách, hộp đang chọn khi đã đăng nhập), gợi ý tính lại ngay, thanh thông báo đầu kết quả có "Hoàn tác" gỡ đúng các món vừa thêm. Đội thiếu tướng chỉ thêm tướng (engine chưa xét chiến pháp của đội đó), không thêm hộ món người dùng chưa thấy.
- Added: bảng chọn nhanh của kho có khối "Dán danh sách tên": tách theo dòng, tab, dấu phẩy, chấm phẩy (cả `，；、`), bỏ số thứ tự đầu dòng; chỉ nhận tên khớp đúng (tên Việt, Hán-Việt, chữ Hán giản/phồn, alias; bỏ dấu khi không khớp giữ dấu), không so gần đúng. Xem lại bốn nhóm Khớp / Cần chọn (mặc định Bỏ qua) / Không nhận ra / Chiến pháp tự mang rồi mới ghi; tên không nhận ra ở lại trong ô để sửa. Hàm thuần ở `js/roster-pasted-name-list-match.js`, DOM ở `js/roster-pasted-name-list-panel.js`, nút thêm tất cả ở `js/roster-team-missing-items-bulk-add.js`.
- Re-pin hash nguồn `js/roster-picker.js`, `js/roster-recommend-ui.js`, thêm `js/roster-pasted-name-list-panel.js` vào `sourceFiles` và entrypoint mục `roster-recommend`; policy `site-vi-261118-goi-y-doi-them-hang-loat`, publish generation Đội chuẩn `47d3aa52…` (prune `95de17f0…`), rebind giữ nguyên mọi handle. Receipt dịch không đổi (6409/6409); chuỗi UI mới duyệt độc lập ở `plans/reports/translation-review-261118-1930-goi-y-doi-them-hang-loat.md`.

## 2026-11-18 (Khai hoang: mùa mục tiêu Hán Diễm Trường Minh, #66)

- Changed: `data/khaihoang.json` `season` = Hán Diễm Trường Minh, `seasonNote` nói rõ đội Tiến cử theo đội nhà phát hành giới thiệu mùa PK-S27, lựa chọn "PK-S27" là cấu hình của chính mùa này, đội/lựa chọn còn lại là tham khảo mùa trước hoặc bản CN.
- Added: hai đội từ nhóm Khai hoang PK-S27 của Đội chuẩn (cuối mảng `teams`, giữ khóa receipt `teams[N]`): Trương Phi · Quan Ngân Bình · Thái Văn Cơ (Thương) và Gia Cát Khác · Hà Thị · SP Lô Trực (bản 15 COST; Cung suy từ Vô Đương Phi Quân vì nguồn không ghi binh chủng); handle `/khai-hoang/truong-phi-quan-ngan-binh-thai-van-co/`, `/khai-hoang/gia-cat-khac-ha-thi-sp-lo-truc/`. Bốn lựa chọn `cn-pk-s27` ("CN · PK-S27", vùng Trung Quốc) cho Gia Cát Khác · SP Mã Siêu · Pháp Chính (ghi đúng bản gốc, kèm lưu ý nguồn tự ghi chiêu Pháp Chính/Gia Cát Khác có thể in đảo), Khương Duy · Hạ Hầu Uyên · Gia Cát Khác, Hạ Hầu Uyên · Thái Sử Từ · Hoàng Nguyệt Anh (Cung trước cấp 20, Kỵ sau cấp 20) và Thái Văn Cơ · Khương Duy · Thái Sử Từ. 18 handle cũ giữ nguyên; đội không có nguồn PK-S27 giữ nguyên (ghi chú Lục Tốn · Tả Từ · Trương Xuân Hoa bỏ cụm "meta Binh Diễn Xuân Thu hiện tại"); 5 đội cảm tử dài hạn ở lại Đội chuẩn.
- Chữ mới là `authored-vi` (không chữ Hán) nên không thêm receipt dịch (6409/6409). Re-pin `data/khaihoang.json` trong policy và ledger, baseline inventory 75267 → 75429 location, publish generation Đội chuẩn `807a8934…` (prune `95de17f0…`), rebind giữ 1681/443 handle, Khai hoang 18 → 20.
- Tests: `tests-js/khaihoang-data.test.mjs` (mùa; bảng migration displayNote giữ 30 owner/71 câu, 6 owner PK-S27 ghim ở test riêng; biến thể được đổi binh chủng sau cấp 20 như đội mặc định), `tests/test_team_route_handles.py` (20 handle Khai hoang), `tests-js/team-detail-routes.test.mjs` (2144 trang chi tiết), `tests-js/astro-dist-contract.test.mjs` (sitemap 6388 + trang mùa), e2e `khaihoang-options.spec.mjs` (20 đội) và `landing.spec.mjs` (19 đội đủ trước/sau; ca biên "đội không biến thể" chuyển sang SP Lô Trực · Thái Sử Từ · Trương Xuân Hoa). Nhãn chip của lựa chọn mới không chứa mã mùa, theo quy ước của e2e.

## 2026-11-18 (Đội khác: nhãn zh của facet, khớp tên chiến pháp theo `viet` trước `hanViet`)

- Fixed: `/zh/doi-khac/` còn chip "Khí giới" và "Hán": bảng nhãn zh của giá trị đội gốc (`LEGACY_LABEL_ZH` trong `js/recommended-reference-state.js`) thêm 器械 và 汉; nguồn `youtube` hiện "YouTube" ở cả hai bản (trước là mã thô).
- Fixed: "Lập Lờ Đánh Tráo" là `viet` của 移花接木 nhưng là `hanViet` cũ của 暗渡陳倉. `tactic-summaries` (Đội khác) và bộ tra tên Hán bản zh (`createRawNameResolver`) xét `viet` trước rồi mới tới `hanViet`, như `createTacticNameIndex`: ô của `youtube-208` nối `tactic:di-hoa-tiep-moc` (hết "bỏ 1 ô khớp nhiều ID") và bản zh hiện 移花接木 thay 暗渡陳倉. Chỉ hồ sơ chiến pháp này đổi số liệu.
- Re-pin hash nguồn 3 file `js/`, publish generation Đội chuẩn `b330fb34…` (prune `a4139e59…`), rebind ledger route (giữ nguyên 1681 handle Đội chuẩn và 443 handle Đội khác); `workflow-build` MCP sinh lại vì `js/website-display.js` đổi. Không đổi receipt dịch.
- Merge `origin/main` (Cùng Tồn Hán Diễm Trường Minh, #124): re-pin hash nguồn (`data/season-content-links.json`, `js/recommended-reference-render.js`, `js/render.js`) và baseline inventory 75235 location (= 74423 + 812 của Cùng Tồn), publish lại generation Đội chuẩn `0ac387ca…` (prune `b330fb34…`), rebind giữ nguyên mọi handle (1681 Đội chuẩn, 443 Đội khác, 18 Khai hoang, 46 tombstone), sinh lại `workflow-build` MCP. Receipt dịch không đổi (6409/6409).
- Fixed (review PR #131): Gợi ý đội từ kho coi ô chiến pháp nguồn bỏ trống của đội gốc (74 đội YouTube chưa đọc được chiến pháp) là "không cần chiến pháp", nên `youtube-9` (0/6 ô) ra `build-now` ở chế độ Nhiều hột. Đội gốc giờ đủ 2 ô mỗi tướng, ô thiếu là ô chưa đối chiếu (`?`), nên đội đó là `unreconciled`, không bao giờ `build-now`; dữ liệu đội đem lưu không đổi.
- Changed: nhãn mùa tĩnh của `/doi-khac/` (client và bản dựng sẵn) đọc mùa từ `sourceSeasonIds` của các hàng `other-teams.json` thay vì `defaultSourceSeasonId`; không xác định được đúng một mùa thì không có nhãn. Docs đổi mùa mặc định ghi bước quyết định mùa của Đội khác và chạy lại dedup.
- Miễn dịch `nameZh`/`evidence[].videoId`/`evidence[].at` của gate dịch chỉ áp cho hàng `source == "youtube"` trong `data/teams.json`, không theo tên field cho mọi file data. Generation Đội chuẩn `edc3cdd2…` (prune `0ac387ca…`), handle giữ nguyên, receipt không đổi.
- Merge `origin/main` (Kỳ lược PK-S27, #132): promote lại Tra cứu hợp nhất `lookup:2d9aeca6…` (nhóm Kỳ lược của main + 30 tên Tra cứu đã sửa của branch; transaction `lookup-261118-merge-ky-luoc`), ledger route Tra cứu giữ 1028 handle (gồm 45 handle Kỳ lược). Bản dịch Đội chuẩn hợp nhất: 71 ghi chú đổi tên thẻ Kỳ lược theo main (2 ghi chú gộp thêm sửa câu của branch); vì receipt Kỳ lược của main ký theo glossary cũ, duyệt độc lập lại 71 vị trí đó cùng 909 vị trí còn lại của 3 batch phải nghỉ (`doi-khac-ky-luoc-261118-*`): 8 bị từ chối vòng 1, sửa rồi duyệt lại vòng 2 đạt (4 thẻ Kỳ lược theo `recommended-qilue-overrides.json`, 本 = cấp thành chính, Kết Nghĩa Vườn Đào, Lính Thanh Châu, Né Tránh, chủ ngữ A Diễm, điều kiện 101 điểm). Baseline inventory 75267 location, policy `site-vi-261118-doi-khac-ky-luoc`, generation Đội chuẩn `95de17f0…` (59 hàng có `qilue` như main), handle giữ nguyên (1681/443/18, 46 tombstone).
- E2E chọn dữ liệu theo thứ tự trang đang hiện (đội đề cử đứng đầu, 60 đội mỗi lượt) thay vì bản ghi khớp đầu tiên của `other-teams.json`.

## 2026-11-17 (Đội khác mùa Hán Diễm Trường Minh: publish generation, handle đội gốc mới)

- Generation Đội chuẩn `a4139e59…`: `other-teams.json` 387 hàng (240 đề cử từ YouTube), mọi hàng `sourceSeasonIds: ["pk-s27"]`. Glossary đổi (`sha256:558beac2…`) nên duyệt độc lập lại toàn bộ 6409 vị trí (18 batch `doi-khac-261117-*`); sửa 15 ghi chú Đội chuẩn và 30 mục Tra cứu theo tên client VN, promote Tra cứu `lookup:fc439e63…` (transaction `lookup-261117-doi-khac-review`).
- `team_route_handles --rebind --append-legacy`: giữ 166 handle Đội khác đã công bố, cấp 277 handle mới (team-intro-56..65, `youtube-*`); trùng handle đang sống thì thêm slug id đội (vd `uc-hu-di-team-intro-62`). Recommended giữ 1681 handle, 46 tombstone không đổi.
- Test: ghim 443 đội gốc, sitemap 6292 + trang mùa; "Hành Ách Trận" vào danh sách chiến pháp chờ nguồn (Tra cứu chưa có bản ghi).

## 2026-11-18 (Kỳ lược: publish bản dịch hiển thị)

- Bản dịch: thêm 32 obligation `authored-vi` cho chữ mới của nhóm Kỳ lược: `ui:recommended/detail-qilue`, `-strategy`, `-round`, `-unordered`, `-copy` (ô Kỳ lược trên trang đội); `ui:lookup-master/*-qilue*` (21 nhãn danh sách, bộ lọc, chi tiết thẻ/phương lược); `ui:lookup/unit-qilue`, `ui:lookup/qilue-rarity-common`/`-rare`; `ui:layout/lookup-desc-qilue`; `ui:lookup-item/description-qilue-strategy`/`-card`. Mục lục `/tra-cuu/` (vi/zh) liệt kê thêm kỳ lược trong mô tả meta và dòng dẫn (`ui:section-page/tra-cuu`, `ui:lookup/lead`). Không đổi obligation `translate`. Policy `site-vi-261118-ky-luoc`, baseline 67361 → 67393 location; re-pin `js/lookup-data.js`, `js/lookup-detail.js`, `js/lookup-master.js`, `js/lookup-page.js`, `js/recommended-reference-render.js`, `js/unified-lookup.js`, `src/components/pages/LookupHubPage.astro`, `src/lib/lookup-item-pages.ts`, `src/lib/lookup-pages.ts`. Publish generation Đội chuẩn `68095760…` (prune `472a32e9…`), 59 đội PK-S27 có `qilue`; re-pin `pipeline/team-route-handles.json`; `docs/zh-gaps.md` thêm nhóm Kỳ lược (0/45); `WORKFLOW_BUILD_ID` MCP sinh lại.
- Fixed: `prepare_publication_inputs` gắn `qilue` cho hàng detail theo khóa scope của nhóm `details` (hàng detail của source pack không có `safeScopeKey`), trước đó publish thật dừng ở "Recommended index/detail qilue differ". Fixture test dùng hàng detail không có `safeScopeKey` như source pack.
- Fixed: nhãn mùa dài trong chi tiết Tra cứu (`.lookup-detail-badges .badge.badge-scenario`) xuống dòng, chi tiết kỳ lược không còn tràn ngang ở 320px.
- Tests: kỳ vọng số nhóm Tra cứu cập nhật cho nhóm thứ tám (`tests/test_lookup_route_handles.py`, `mcp-worker/test/data/publication-snapshot.test.ts`, `mcp-worker/test/research/catalog-tools.test.ts`, `BOOT_DATA.qilue` trong `tests-e2e/unified-lookup.spec.mjs`); `QILUE_NAME_COLLISIONS_ALLOWED` thêm `久戰` / `book:chien-dau-truong-ky` trong test.

## 2026-11-17 (Cùng Tồn: kịch bản PK-S27 · Hán Diễm Trường Minh)

- Added: kịch bản `han-diem-truong-minh` (đứng đầu registry, mặc định của `/cung-ton/`) với 5 nhóm / 25 đội từ tab Cùng Tồn của Google Sheet sau khi chủ sheet ghi đè Binh Diễn Xuân Thu; snapshot ghim ở `plans/261117-0206-cung-ton-han-diem-truong-minh/research/`, bản đồ record `pipeline/coexist-han-diem-source-record-map.json`, hai evidence (xác nhận kịch bản, quan sát snapshot). Link Binh Diễn và Anh Hùng Mệnh Thế giữ nguyên byte.
- Changed: `pipeline/parse_coexist_csv.py` nhận thêm bảng 11 cột theo header (Trang Bị theo tướng → `equipmentRaw`, Thẻ Kỳ Lược theo đội → `strategyCardsRaw`; không tái dùng `unitTacticEffectsRaw`), "Ghi Chú" không phân biệt hoa thường; validator Python/JS nhận hai dạng, từ chối trộn. Thẻ Cùng Tồn hiện "Trang bị: …" dưới cộng điểm và "Thẻ Kỳ Lược: …" ở chân thẻ (bản zh ẩn).
- Re-pin hash nguồn + baseline inventory (thêm `equipmentRaw`/`strategyCardsRaw` vào `AUTHORED_VI_DATA_FIELDS`, hai nhãn UI mới), publish generation hiển thị, rebind ledger route.

## 2026-11-17 (Khai hoang: Bạch Nhị theo tên Đội chuẩn)

- Fixed: ghi chú chia đội Thương/Kỵ trong `data/khaihoang.json` ghi "Hoàng Nguyệt Anh (Vô Đương / Bạch Nhị)" thay "Bạch Nhĩ", cùng cách viết 白毦 = "Bạch Nhị Binh" của Đội chuẩn (#64). Ghi chú lớp `authored-vi`, không có bản zh.
- Re-pin hash `khaihoang.json` trong policy và ledger route, publish generation hiển thị mới, rebind, prune generation cũ. Handle URL không đổi.

## 2026-11-17 (Đội chuẩn: Tàng Khí Đợi Thời, Bạch Nhị Binh, provenance trước cấp 20 — #47, #64)

### Changed
- `pipeline/recommended-identity-map.json`: 藏器待時 = "Tàng Khí Đợi Thời" (tên client, `data/tactics.json` `viet`) thay "Tàng Khí Đãi Thì", kể cả 2 tên đội 藏器待時…; "Ngũ Mưu Cung (chuyển · Bạch Nhị Binh)" thay "Bạch Nhĩ Binh"; dấu ngăn tên đội "chuyển" thống nhất `(chuyển · …)` cho Ngũ Mưu Cung, Thái Sư Cung (trước là ngoặc toàn chiều rộng) và Đô Đốc Cung. 11 ghi chú dịch có "Tàng Khí Đãi Thì" đổi theo. Handle URL đóng băng nên không đổi đường dẫn.
- `pipeline/tactic_summaries.py`: `provenance.recommendedJoin` ghi cả `heroes[].tacticBeforeLevel20Raw`.
- Đổi identity map làm glossary digest đổi (`sha256:e00b61a0…`), nên duyệt độc lập lại toàn bộ 6409 vị trí (2812 site + 3597 Tra cứu): 16 batch `doi-chuan-261117-r1-*`, mỗi batch một reviewer. Vòng 1 chấp nhận 6397, từ chối 12. Sửa 7 mục: "nhiều tiên công" (2), đội tốc độ trung bình *khắc chế* Quán Quân Thương / SP Quan Vũ (2), "CO Vô Song Tinh Thái", tùy chọn cải tạo 飛馳 = "Tật Trì" (2). 5 mục bị từ chối nhầm, vì reviewer áp tên client, trong khi ghi chú dùng identity map (Hãn Thiên Sí Địa) và tên client "SP Lô Trực" ở Đội khác. 12 mục được duyệt lại ở batch `r2-000` và chấp nhận hết. Output review cũ `doi-chuan-261116-*` bị thay như lần refresh trước; Git giữ lịch sử.
- `pipeline/recommended-other-teams.json` ghim lại hash identity map. Generation Đội chuẩn mới publish lại, ledger route rebind.

## 2026-11-16 (Dọn CSS chết sau Thiết kế mới, Đội của tôi giữ bản soạn)

- Removed (#83): quy tắc `.blog-*` không còn trang nào dùng trong `css/styles.css` — `.blog-author`, `.blog-translation`, `.blog-cover`, `.blog-summary*`, `.blog-toc*`, `.blog-faq*`, `.blog-related` (bài chi tiết đã chuyển sang `bv-*`), kèm các selector tương ứng trong nhóm chung `.blog-body h2` và media 680px. Giữ phần còn dùng: danh sách `/bai-viet/` (`.blog-index*`, `.blog-card*`, `.blog-tag*`, `.blog-list`, `.blog-empty*`, `.blog-breadcrumb`, `.blog-lead`) và trang chính sách (`.blog-article*`, `.blog-body`).
- Removed (#80): CSS `adm-*` cũ không còn JS nào dùng, nằm ngoài khối `moi:quan-tri` — `.adm-provider*`, `.adm-rank`, `.adm-group` / `-head` / `-title` / `-foot`, `.adm-chain-row`, `.adm-chain-index`, `.adm-timing`, `.adm-scan-name(s)`, `.adm-block(-head)` và các dòng tương ứng trong media 680px. Giữ `.adm-groups` (còn dùng ở `js/community-admin-ai.js`).
- Docs (#80): `docs/design/so-binh-phap/README.md` mục Khu Quản trị bỏ câu "thêm khu Soi đội (chưa có artboard)" (đã có `AdminAnalyze`); `docs/system-architecture.md` đã liệt kê đủ `community-admin-{ai,audit,dialogs,scan}.js`.
- Fixed (#86): `/doi-cua-toi/` không còn mất bản soạn chưa lưu ở hai đường cuối — (1) rời trang (link, đóng tab, tải lại) khi trình soạn có thay đổi: `beforeunload` hỏi lại, chỉ gắn khi trình soạn đang mở và gỡ khi đóng / lưu xong; (2) đội đang sửa bị xóa hoặc chuyển hộp từ máy khác: trình soạn không tự đóng nữa, hiện thông báo "Đội này đã bị xóa hoặc chuyển hộp ở thiết bị khác" (có bản zh); Lưu ghi thành đội mới (id mới, hộp đang xem, nhóm / đội thay thế ngoài hộp đó bị bỏ), Hủy thì bỏ bản soạn. Đồng bộ nền chỉ vẽ lại khi trạng thái "đội còn / mất" đổi (giữ focus và con trỏ). Tạo / xóa hộp tự đóng trình soạn trước khi vẽ (trước đây nhờ `paint()` đóng im lặng).
- Tests (#86): `tests-e2e/my-teams-redesign.spec.mjs` — `beforeunload`, đội bị xóa → Lưu thành đội mới, đội bị chuyển hộp → Hủy, bản zh.
- Fixed (#86, review Astra): (1) đội gốc xuất hiện lại sau khi đã chọn "lưu thành đội mới" không còn kéo lần "Lưu lại" về ghi đè đội gốc — id và hộp của đội mới được chốt một lần cho mọi lần thử lại; (2) Lưu không còn ghi đè việc xóa / chuyển hộp từ máy khác mà trang chưa kéo: trước lần ghi đầu tiên `api.refresh()` (`js/my-teams-api.js`) kéo trạng thái server, đội đã mất thì báo "Đội này vừa bị xóa hoặc chuyển hộp ở thiết bị khác. Chưa ghi gì" (Lưu lần nữa = đội mới, Hủy = bỏ), nội dung đội bị sửa ở máy khác thì hiện hai bản để chọn (như xung đột cũ) thay vì thắng im lặng; không kéo được thì báo mất kết nối và không ghi gì. Không đổi worker / schema.
- Tests (#86, review): `tests-e2e/my-teams-redesign.spec.mjs` — lưu mới mất phản hồi rồi đội gốc quay lại; chuyển hộp chưa kéo.
- Fixed (#86, re-audit Astra): Lưu không còn hoàn tác việc máy khác chuyển nhóm của đội đang sửa. Sau khi kéo server: người dùng không đổi nhóm trong trình soạn thì giữ nhóm hiện hành trên server; cả hai bên đổi sang nhóm khác nhau thì hiện hai bản để chọn (Giữ bản của tôi = nhóm đã chọn); server tự dồn về Ghép Team vì nhóm cũ bị xóa không tính là chuyển nhóm. E2E: `my-teams-redesign.spec.mjs` (2 ca nhóm).
- Fixed (#86, vòng 3): "Lưu lại" sau lỗi không còn dính nhóm giữ từ server khi người dùng đã chọn nhóm khác; nhóm giữ từ server chỉ áp khi ô Nhóm vẫn đang ở nhóm lúc mở. E2E có ca Lưu lỗi 500 → chọn nhóm khác → Lưu lại.
- Docs (#81): chú thích `mountComments({ count })` và hai e2e community-teams nêu đúng — từ PR #108 worker đếm theo điều kiện hiển thị, worker cũ đếm cả bình luận người bị ẩn; fallback theo danh sách đã nạp hết giữ nguyên.

## 2026-11-16 (Nhãn "mùa cũ" không gắn cho mùa mới hơn mùa mặc định, issue #89)

- Fixed: `isOldSeason` (`src/lib/season-pages.ts`) trước coi mọi mùa khác mùa mặc định là "mùa cũ", nên PK-S28 (mới hơn mặc định PK-S27) bị gắn nhãn sai. Nay chỉ mùa có SỐ MÙA nhỏ hơn số mùa mặc định mới có nhãn.
- Thứ tự mới/cũ lấy từ số trong id mùa (`/^(?:pk-)?s(\d+)$/`: `s1`..`s3`, `pk-s4`..`pk-s28` là một dãy liên tục), KHÔNG lấy từ vị trí trong `seasonOptions`/`sourceOrder`: đó là thứ tự ô chọn của trang nguồn và đổi giữa các lần crawl (generation #103 xếp PK-S27, PK-S28 … S1, OG). Mùa mặc định, mùa mới hơn nó, mùa không đọc được số (OG, họ mùa mới), mùa/mặc định thiếu đều không có nhãn; mặc định là OG thì không mùa nào có nhãn. Hàm thuần, không nhận thứ tự registry; `SeasonPage.older` mang kết quả cho trang mùa.
- Changed: trang mùa (`SeasonPage.astro`) chỉ hiện nhãn khi `older`, câu "Đội của mùa hiện tại xem ở Đội chuẩn" giữ cho mọi trang mùa. Chưa đổi: lời dẫn khối "Các mùa khác" trong `SectionPage.astro` còn ghi "các mùa cũ" (file bị ghim hash trong `pipeline/site-localization-policy.json`, cần ghim lại hash mới sửa được). URL, redirect 301 và danh mục trang không đổi.
- Tests: `tests-js/season-pages.test.mjs` (kể cả thứ tự nguồn của #103: PK-S27 đầu, OG cuối), `tests-js/seo-dist-contract.test.mjs` (nhãn trang mùa và trang đội theo số mùa).

## 2026-11-16 (Worker: commentCount đúng số hiển thị, dọn token API cũ)

- Fixed: `commentCount` của đội cộng đồng (#81) join `"user"` và lọc `visibleUserSql` như `GET /api/comments`, không còn đếm bình luận của user bị khoá/đang xoá; vẫn tra theo `page_key` (index `comments_page_lang_created_idx`). `TEAM_SELECT` có thêm một `?` nên mọi truy vấn đội bind `now` hai lần trước điều kiện where. Test thêm ở `test/teams.test.ts`.
- Added: `POST /api/tokens` xoá token của chính user đã thu hồi/hết hạn quá 30 ngày (#105 mục 3); không cron, không migration, token còn hiệu lực không bị ảnh hưởng. Test thêm ở `test/tokens.test.ts`.

## 2026-11-16 (Ép LF cho working tree, gate community-worker thêm client store, issue #100/#105)

- Fixed: `.gitattributes` thêm `* text=auto eol=lf` — checkout Windows (`core.autocrlf=true`) không còn tạo file CRLF làm lệch digest pipeline/MCP. `*.csv -text` và rule `coexist-binh-dien-xuan-thu.csv` đặt sau để vẫn thắng; `git add --renormalize .` không đổi file nào khác (ba CSV snapshot CRLF được giữ nguyên byte nhờ `*.csv -text`). Clone Windows cũ: xem `docs/deployment-guide.md` (Prerequisite).
- Fixed: `community-worker-gate.yml` (pull_request và push) thêm `js/recruit-tracker-store.js` và `js/i18n.js` vào `paths` — `community-worker/test/recruit-pulls.test.ts` import trực tiếp hai file này.

## 2026-11-16 (Đội chuẩn: refresh SGSDeck, thêm 41 cấu hình bản chính thức máy chủ Đài Loan, duyệt lại toàn bộ bản dịch)

### Changed
- Crawl lại toàn bộ SGSDeck Recommended (inventory `sha256:84c691da…`, 1762 trang). Generation Đội chuẩn `01b06ba2…` (dựng lại sau khi rebase lên các PR Khai hoang #95/#96): 1681 cấu hình (trước 1640), giữ handle của 1640 hàng cũ, cấp handle cho 41 hàng mới, không gỡ hàng nào. 41 hàng mới là cấu hình PK-S27 từ fanpage chính thức máy chủ Đài Loan và sách trắng ngày 10/11: 23 đội 交戰 (12 T0, gồm Tam Thế 40Y Lữ Bố Thuẫn, Tàng Khí Đãi Thì Tam Thế 40Y Lữ Bố Thuẫn, 40Y Lữ Điêu Lư Cung, Nhị Kiều Cung, Đại Hán Cung, Pháp Quan Thuẫn) và 18 đội khai hoang / cảm tử hai–ba người.
- Glossary: 33 tên đội, 2 tướng (何氏 = Hà Thị; 城衛 = Thành Vệ, đơn vị thủ thành trong ảnh chính thức, không phải tướng trong đồ giám) và 3 mẫu cộng điểm (`統率 一速`, `統率 武力`, `武力 一速`). Đổi glossary làm stale toàn bộ receipt, nên duyệt độc lập lại toàn bộ 6409 vị trí (2812 site + 3597 Tra cứu) theo glossary `sha256:023394a9…`. Receipt mới gồm 75 batch `doi-chuan-261116-*` và thay receipt cũ. Vòng 1: 6375 chấp nhận, 34 từ chối. Sau xử lý theo bảng quy tắc ngày 03/11, vòng 2–3 chấp nhận hết. Khi review merge (Astra), sửa thêm 3 ghi chú dịch sai nghĩa (`s27-ofw-kh-heshi`: 全賽季漢陣營武將 = tướng Hán dùng được ở mọi mùa; `s27-ofw-pc2/pc3-zhangrang`: 有張讓推薦 = nên dùng nếu có Trương Nhượng). Hai batch `r1-029`, `r1-030` (97 vị trí) được duyệt lại thành batch `r4-000`, nên receipt hiện còn 74 batch; output `r1` cũ vẫn giữ.
- Bản dịch: 118 khối ghi chú mới. Sửa 16 ghi chú cũ theo reviewer: tên chiến pháp viết tắt mở rộng thành tên đủ (Lâm Nguy Cứu Chủ; Trầm Đoạn Cơ Mưu + Giám Thống Chấn Xa + Khiêu Chiến Quần Hùng sau Trị Quân), thứ tự tên đội (Quần Yêu Thuẫn, Ngụy Hổ Vệ, Hãm Trận Pháp Quan, Hạt Nhân Thuẫn, Pháp Kỵ). Giữ `據水斷橋` = Cứ Thủy Đoạn Kiều theo identity map.
- Tra cứu: sửa 3 mục ledger rồi promote generation `lookup:adf392a0…` (transaction `lookup-261116-doi-chuan-review`, chỉ `lookup-catalog.json` đổi byte). Ba mục gồm: `usageVi` của quân sư Gặp Địch Ứng Biến (碰瓷 = cảm tử); `targetViet` và `effectTypeVi` của Kết Nghĩa Vườn Đào, nay theo đúng chữ client Global. Hai mục sau vốn bị chữ client ghi đè khi build nên trang không đổi. Giữ nguyên chữ client Global ở 15 mục reviewer báo lệch số so với nguồn TW (11 lựa chọn cải tạo của Phi Hùng Quân / Tây Lương Thiết Kỵ / Vô Đương Phi Quân, 3 mục đối tượng và 1 điều kiện đổi), theo quy tắc 2.
- Test: ghim lại số đếm 1640 → 1681 cấu hình, 2590 → 2708 khối ghi chú, 2694 → 2812 obligation site, sitemap (cùng 18 trang Khai hoang) 5656 → 5738; baseline inventory 67361 vị trí.

### Hạ tầng
- Pipeline Python dùng `fcntl` nên chỉ chạy trên POSIX. Lần này chạy trong clone WSL với `core.autocrlf=false`. Clone Windows mặc định CRLF làm lệch digest Tra cứu (issue #100).

## 2026-11-16 (Đội cộng đồng: người dùng chọn mùa, mùa lấy từ Đội chuẩn)

- Changed: form đăng đội có ô "Mùa bạn đang chơi" (bắt buộc, chọn sẵn mùa hiện hành của Đội chuẩn `pk-s27`); `POST /api/community-teams` nhận `season`. Danh mục mùa = `seasonOptions` của Đội chuẩn đang publish, Worker đọc `/data/recommended/*` lúc chạy (xác minh hash, cache isolate) qua `community-worker/src/season-catalog.ts` — mùa mới thêm vào Đội chuẩn tự có ở Đội cộng đồng sau khi site deploy. `GET /api/community-seasons` → `{current, seasons}`; danh sách mặc định lọc `current`.
- Removed: mở/đóng mùa — route `POST /api/admin/community-seasons`, khối "Mùa đang mở"/"Mở mùa mới" ở `/quan-tri/`, trường `seasonOpen`, mã lỗi `season_not_open`/`season_closed`/`season_exists`/`season_conflict`. Mọi mùa nhận đội, vote, chiến báo. Mã mới: `invalid_season` (400), `season_catalog_unavailable` (503).
- Migration `0012_community_season_catalog.sql`: gỡ unique index "một mùa mở" và cột `closed_at`, chuyển `binh-dien-xuan-thu` → `og-兵演春秋` (đội + chiến báo). Rollback chạy tay `rollback/0013_restore_community_season_open.sql`. Thứ tự triển khai: deploy Worker → kiểm `tqccl.com/api/community-seasons` → migrate → merge.
- Fixed: chiến báo trên trang đội cộng đồng lấy mùa của đội ngay trong câu `insert … select` (trước đây bind giá trị đọc ở preflight).

## 2026-11-15 (Token API cá nhân cho Theo dõi chiêu mộ)

- Added: bảng D1 `api_tokens` (migration `0014_api_tokens.sql`; `0012` đã thuộc catalog mùa, `0013` thuộc rollback; chỉ lưu SHA-256 của token, cascade khi xoá user). Route `GET/POST /api/tokens`, `DELETE /api/tokens/:id` (cookie): mọi user đăng nhập tạo token `tqccl_pat_…` scope `recruit:write`, hạn 30/90/365 ngày hoặc không hạn (mặc định 90), tối đa 10 token còn hiệu lực; token thô chỉ trả một lần.
- Added: `POST /api/recruit/pulls` (Bearer, không cần Origin/cookie) cho tool như `tqkh`: nhận `{accountName, banner: "danh-tuong-pk", timeZone?, pulls}` (1–4 lượt), dựng event schema v2 `pulls: 1`, chỉ insert vào `recruit_records` (trùng khoá bỏ qua, không sửa event đã có); chống trùng theo `key` (`evt_ext_<key>`), chặn vượt 4 lượt rẻ/ngày/tài khoản ngay trong câu ghi (409, không ghi gì; request song song không vượt), ngày theo `timeZone` IANA mặc định `Asia/Ho_Chi_Minh`, chỉ lưu tên tướng cho lượt 5★. Rate `recruit_token_push` 120/giờ, `token_create` 20/ngày (trần 10 token kiểm trong câu insert).
- Changed: middleware `/api/*` miễn kiểm Origin chỉ cho `/api/recruit/pulls` khi có Bearer và không có cookie phiên.
- Tests: `community-worker/test/tokens.test.ts`, `test/recruit-pulls.test.ts`.
- Chưa làm: UI quản lý token trên trang Theo dõi chiêu mộ (cần ghim lại hash `js/recruit-tracker.js` + publish generation); client `tqkh` và skill `quay-tuong` gọi endpoint mới.

## 2026-11-15 (Khai hoang: đội Chạm Sứ / Ăn vạ theo ảnh chính thức)

### Changed
- `chamSuTeams` trong `data/khaihoang.json` (curate tay) đối chiếu ảnh "Tham Khảo Đội Hình Ăn Vạ": giữ 8 đội cũ (kể cả Mã Siêu·Hoàng Nguyệt Anh, Thái Sử Từ·Lăng Thống, Hạ Hầu Uyên·Tào Thuận không có trong ảnh), cập nhật ghi chú đặc điểm cho 5 đội trùng, thêm 5 đội ba ô (bảng thứ hai của ảnh) gồm ô "Vệ thành" (= tướng Vệ Thành trong từ điển) và "Tử Binh" (= tướng Tử Sĩ 死士, user xác nhận; dùng tên từ điển để bản zh có chữ Hán).
- Đội Tiến cử: `recommended` + `recommendedOrder` như đội khai hoang (Trương Nhượng·Hoàng Nguyệt Anh, Lữ Mông·Giả Hủ, Giả Hủ·Thái Sử Từ·Tử Sĩ); thẻ hiện huy hiệu Tiến cử/推荐 và xếp lên đầu lúc render qua `khaihoangRecommendedFirst`.
- Trường mới `chamSuTip` (tips của ảnh: reset Điểm Chiến Pháp cho đội khai hoang Chủ Lực…) hiện đầu khối Chạm Sứ ở bản Việt; thêm vào `AUTHORED_VI_DATA_FIELDS` của `pipeline/site_localization.py`.
- Chiến pháp ba ô dùng tên client: `Trưởng Giả Chi Phong` (ảnh ghi "Trường"), lựa chọn `A/B` cho ô Vệ Thành.
- Re-pin hash nguồn + baseline inventory, publish generation hiển thị, rebind ledger route.

## 2026-11-15 (Khai hoang: đối chiếu ảnh tham khảo chính thức)

### Changed
- `data/khaihoang.json` (curate tay): `gia-cat-khac-thai-su-tu-ta-tu` ghi rõ Tả Từ sau cấp 20 chỉ giữ Vô Đương Phi Quân + Thời Cơ Chiến Thắng (không thêm Cắt Xương Trị Độc) kèm thực chiến cấp 24–25 thắng thủ quân cấp 6 (15K) hai lần; `khuong-duy-ha-hau-uyen-gia-cat-khac` thêm cấu hình `tham-khao-thoi-phong` (chỉ mùa có Thôi Phong Đoạn Nhẫn) và ghi Khương Duy trước cấp 20 dùng Hoành Tảo Thiên Quân/Vô Đương Phi Quân; `gia-cat-khac-quan-ngan-binh-nhac-tien` thêm lựa chọn Tam Thế Trận (khuyến nghị)/Tiềm Long Trận, Gió Táp Mưa Sa/Dùng Nước Đẩy Cầu, Văn Võ Song Toàn/Lính Thanh Châu/Nhanh Chân Tranh Đất.
- Chiến pháp 據水斷橋 trong `khaihoang.json` dùng tên client `Dùng Nước Đẩy Cầu` (trường `viet`) thay `Cứ Thủy Đoạn Kiều` (hanViet); `Hoành Tào Thiên Quân` ở đội sửa được đổi thành `Hoành Tảo Thiên Quân`.
- Thục Kỵ (`khuong-duy-quan-ngan-binh-thai-van-co`) và Hỗn Hợp Lính Cung (`sp-vien-thieu-ha-hau-uyen-truong-xuan-hoa`) chốt theo ảnh chính thức, cấu hình cũ của website giữ dạng lựa chọn `A/B` (vế ảnh đứng trước).
- Thêm đội `sp-lo-truc-ha-hau-uyen-tran-cung` (SP Lô Trực Cung, theo ảnh chính thức; chỉ build được ở mùa có Thôi Phong Đoạn Nhẫn) kèm route handle Khai hoang mới (18 handle).
- Huy hiệu "Tiến cử" (`推荐`) cho 7 đội trong ảnh: trường `recommended: true` + `recommendedOrder` (1–7, thứ tự ảnh) trong `khaihoang.json`; thẻ danh sách và trang chi tiết hiện huy hiệu (`badge-band`), danh sách Khai hoang xếp 7 đội này lên đầu qua `khaihoangRecommendedFirst` (render, không đổi thứ tự dữ liệu để khoá bản dịch theo `teams[N]` còn đúng). Không đổi điểm/tier.
- Re-pin hash `khaihoang.json` và baseline inventory trong policy, publish generation hiển thị mới, rebind ledger route.

## 2026-11-13 (Thiết kế mới: dựng 28 artboard vào site — nền dùng chung và 4 nhóm, issue #74)

### Nền dùng chung
- Added: component `chip-chon-mot` (`.chip-chon`, nhóm radio chọn một giá trị, chấm binh chủng) và `hop-xac-nhan` (`.hop-xac-nhan`) kèm `js/inline-confirm.js` — hộp xác nhận trong trang thay `window.confirm`, có `role="alertdialog"`, focus vào Huỷ, Tab vòng trong hộp, Escape, lỗi giữ hộp mở. Chưa trang nào dùng; các nhóm tự chuyển.
- Added: token `size.dialog-confirm`, `shadow.ring-select-ink`; `scripts/design-canvas/compare-moi.mjs` so ảnh artboard với trang thật có mock `/api/**` (khách / đăng nhập / quản trị root / bị khoá có hạn) và chặn tràn ngang ở 390px; cặp mỗi nhóm ở `scripts/design-canvas/moi-pairs/<nhóm>.mjs`. Dữ liệu mẫu Đội cộng đồng tách từ `capture-community.mjs` sang `community-samples.mjs`.
- Added: 4 khối CSS rỗng `/* moi:<nhóm>:start */ … end` và neo `tokens.json` riêng cho từng nhóm (README thiết kế, mục "Tình trạng dựng vào site").
- Fixed: `node scripts/design-tokens.mjs --check` đỏ từ trước — `--f-han`, `--f-han-select` có trong CSS nhưng thiếu `tokens.json` (thêm `color.faction.han`/`han-select`); hai `font-weight: 600` thô ở khối Độ phủ kho đổi sang `--weight-semibold`.
- Fixed: `hop-xac-nhan` — bấm đúp / chạm đúp nút mở không còn làm cú bấm thứ hai trúng nút Xoá (hay Huỷ) của hộp vừa hiện: bỏ qua cú bấm chuột có `detail > 1` và cú chạm trong 300 ms đầu; bàn phím không bị chặn. Bấm nền vẫn cần nhấn và thả trên nền sau 300 ms.

### Đội cộng đồng
- Changed: `/doi-cong-dong/` (và `/zh/`) dựng theo 10 artboard `DoiCongDongMoi`, `…DetailMoi`, `…NewMoi`, `…MineMoi`, `BanNoticeMoi` (+ Mobile). Đầu trang chung (nhãn mùa, một h1 "Đội cộng đồng", lời dẫn, nút "Đội của tôi"/"Đăng đội" hoặc tab); danh sách có thanh lọc (ô Mùa, sắp xếp Hot/Mới/Top dạng nhóm nút `aria-pressed` thay select, ô lọc tướng gập trên mobile) và lưới thẻ ảnh (thẻ không ảnh có trạng thái "Chưa có ảnh đội"); trang đội (tĩnh và `?id=`) hai cột: tên đội là h1 + bảng "Điểm cộng đồng", Đội hình (thẻ tướng, chiến pháp A/B dẫn sang Tra cứu), Phân tích, chiến báo + bình luận, cột Ảnh đội + Đội tương tự; chế độ `?id=` ẩn đầu trang danh sách để chỉ còn một h1.
- Changed: form đăng đội ba bước (ảnh 1–3 đọc AI từng ảnh, khối tình trạng 9 ô kiểu Soi đội + nút nhảy tới ô cần chọn, thông tin đội) và cột "Gửi để duyệt" có danh sách kiểm tra; binh chủng chọn bằng chip radio (component `chip-chon-mot`) thay `<select id="cm-team-troop">`, giá trị gửi đi giữ mã API.
- Changed: xoá đội (trang đội của chủ đội và "Đội của tôi") hỏi lại bằng hộp xác nhận trong trang `confirmInPage` thay `window.confirm`; lỗi xoá hiện trong hộp. "Đội của tôi" có thẻ ngang theo trạng thái, bảng "Tình trạng" và các bước duyệt.
- Changed: khối chiến báo trên trang đội hiện tên tướng (chiến báo, đối thủ thường gặp) theo từ điển — tên Việt ở bản vi, chữ Hán ở bản zh, tên không tra được giữ chữ gốc; từ điển chỉ nạp khi có chiến báo để hiện. Tiêu đề "Bình luận" kèm số bình luận của đội, cộng/trừ khi đăng/xoá. `mountReports({ heroNames })`, `mountComments({ count })`, `heroNameResolver` trong `community-team-data.js`; trang khác dùng hai component không truyền thì giữ như cũ.
- Changed: thông báo đăng nhập bị chặn có dòng đậm "Tài khoản đã bị khoá đến <ngày giờ>." / "… vĩnh viễn." (từ `until` của `/api/ban-notice`), lý do, gợi ý, link Quy tắc cộng đồng, nút đóng cùng hàng.
- Added: token `type.cm-card-title`/`cm-section-title`/`cm-stat`, `size.cm-*` (cột phải, ô ảnh, ô Mùa, hộp thông báo…), component `dau-trang-doi-cong-dong`, `the-doi-cong-dong`, `chi-tiet-doi-cong-dong`, `form-dang-doi`, `the-doi-cua-toi-cong-dong`, `thong-bao-khoa`; JS tách `community-team-ui.js`, `community-team-cards.js`, `community-team-detail.js`, `community-team-form-parts.js`; model trang đội thêm `tacticPaths`, `heroPortraits`. E2E mới `tests-e2e/community-teams-redesign.spec.mjs`.
- Không vẽ dòng "Binh thư: Tác giả không ghi" của artboard: đội cộng đồng không lưu binh thư. Câu hỏi thường gặp (nguồn FAQPage JSON-LD) giữ trong khối gập cuối cột trái.
- Fixed: trang đội `?id=` (đội chờ duyệt / chưa có trang tĩnh) dẫn tên tướng và chiến pháp A/B sang Tra cứu như trang tĩnh (trước đây chỉ là chữ). Tiêu đề "Bình luận" lấy theo danh sách đang hiện khi đã nạp hết — số của worker đếm cả bình luận đã ẩn nên từng hiện "Bình luận 3" trên dòng "Chưa có bình luận nào".

### Quản trị
- Changed: 12 artboard khu `/quan-tri/` dựng vào site (`AdminTeamsMoi`, `AdminAnalyze`, `AdminAIFeatures`, `AdminUsersMoi`, `AdminUserBanMoi`, `AdminAuditMoi` + Mobile); CSS trong khối `moi:quan-tri`, component mới sau neo `trinh-soan-bai`.
- Changed: Nhật ký nhóm theo ngày ("Hôm nay · 11 thg 11, 2026", "Hôm qua · …", ngày khác) theo múi giờ của người xem, bảng Giờ / Hành động · Đối tượng / Người làm / Kết quả; "Tải thêm" nối vào nhóm ngày đang có, không lặp đầu nhóm.
- Changed: hộp thoại Khoá tài khoản chọn thời hạn bằng thẻ radio, hiện "Tự mở khoá lúc … nếu khoá ngay bây giờ" theo thời hạn đang chọn, nút xác nhận đổi nhãn "Khoá 1 ngày / 7 ngày / 30 ngày / vĩnh viễn"; request vẫn `{duration, reason}`. Khu Người dùng dạng bảng, lọc trạng thái bằng chip (`status=banned|deleting|…`), dòng đếm không đoán tổng khi còn trang sau.
- Changed: Soi đội hiện tên tiếng Việt (bản zh: chữ Hán) cho tướng/chiến pháp/binh thư của đội xác nhận thay id thô, tra bằng từ điển Đội cộng đồng có sẵn; id không tra được hiện id kèm "chưa tra được"; nhãn "đã sửa" khi ô khác ô AI đọc (cùng quy tắc với cột "% ô sửa", bỏ dòng chiến pháp tự mang), "Để trống" cho ô bỏ trống.
- Changed: khu AI có thẻ tóm tắt Tính năng (Chạy được / Báo lỗi suy từ cấu hình), dòng nối mắt xích, cảnh báo nhà cung cấp đang tắt, câu "Có thay đổi chưa lưu" và nút Lưu ở đầu + cuối khu. Đội cộng đồng: bộ lọc trạng thái dạng nhóm nút `aria-pressed`, thẻ mùa đang mở + form mở mùa, "Xem/Ẩn phân tích" có `aria-expanded`.
- Tests: `tests-e2e/admin-nguoi-dung-moi.spec.mjs`, `admin-soi-doi-ai-moi.spec.mjs`, `admin-doi-cong-dong-moi.spec.mjs`.

### Đội của tôi
- Changed: `/doi-cua-toi/` và `/zh/doi-cua-toi/` dựng theo artboard `DoiCuaToi` + `DoiCuaToiMobile` — kicker + khối "Thêm đội bằng nút Lưu vào đội của tôi" với lối vào 5 trang nguồn (HTML tĩnh), thanh hộp có số đội mỗi hộp và tình trạng kho ("Kho của hộp: n tướng · m chiến pháp" hoặc "Hộp này chưa có kho" + link Gợi ý đội), cảnh báo trùng có link tới từng thẻ, đầu nhóm có số đội, thẻ đội có dòng nguồn · mùa · hạng và viên Thiếu n món / Ráp được / Bản gốc đã cập nhật / Thay thế cho / Trùng với, thẻ mời đăng nhập cho khách.
- Changed: trình soạn mở tại chỗ thay thẻ đội (các thẻ khác vẫn hiện), hai cột cấu trúc / chữ tự do, bảng chọn món mở ngay dưới ô thay hộp thoại (`js/my-teams-inline-picker.js`, Escape/Xong trả focus về nút đã mở), viên kho theo tướng và dòng tóm tắt món thiếu; ô Mùa thành danh sách chọn từ `seasons.json` đã pin (giá trị cũ ngoài danh sách vẫn giữ); mobile mỗi tướng là một khung thu gọn. Bảng chọn giữ bộ lọc của bảng chọn cũ dưới dạng hàng chip gọn mở bằng nút "Bộ lọc"; binh thư không gắn nhãn kho; "Ráp được" chỉ hiện khi đội đủ dữ liệu. Ô "Binh chủng / ghi chú" giữ chữ tự do, dữ liệu lưu không đổi.
- Changed: đang sửa đội mà đổi hộp, tạo / xóa hộp hoặc mở đội khác thì hỏi "Bỏ thay đổi chưa lưu?" khi bản soạn có thay đổi (Hủy giữ nguyên); nhóm của đội bị xóa trong lúc soạn thì lưu vào Ghép Team.
- Fixed: đang chờ Lưu mà bấm Sửa đội khác / đổi, tạo, xóa hộp thì không đóng trình soạn (báo "Đang lưu đội đang sửa…") — trước đây lưu xong muộn đóng nhầm trình soạn đội mới mở và mất bản soạn của nó; lời gọi lưu xong / giữ bản máy chủ của trình soạn đã đóng không còn đụng trình soạn khác.
- Changed: xóa hộp, nhóm, đội dùng hộp xác nhận trong trang `confirmInPage` (`js/inline-confirm.js`) thay hộp thoại riêng; Hủy / Escape trả focus về nút Xóa, xóa xong focus sang ô chọn hộp hoặc tên nhóm, thao tác lỗi giữ hộp mở và nêu lý do.
- Added: token `type.mt-*` (8), `size.mt-*` (7), `color.warn-ink` (sáng + tối); component `trang-doi-cua-toi`, `the-doi-cua-toi`, `trinh-soan-doi-cua-toi`; e2e `tests-e2e/my-teams-redesign.spec.mjs`.

### Bài viết + Đội chuẩn có kho
- Changed: thẻ Đội chuẩn có kho hiện tên món thiếu ngay trên thẻ ("**Thiếu:** tướng …, chiến pháp …") dưới badge "Ráp được / Thiếu N món" có icon, theo artboard `MainKho` (+ Mobile); trước đây tên món chỉ nằm trong `title` nên màn hình cảm ứng và trình đọc màn hình không đọc được (issue #69 mục 1). Có ở Thẻ / Thẻ gọn và trang mùa cũ; kiểu Bảng giữ badge trong ô đội (`th scope=row`), danh sách nằm ở hàng phụ ngay dưới, badge trỏ tới bằng `aria-describedby`. Badge thiếu không lặp danh sách vào `title`.
- Changed: thanh kho `/doi-chuan/` thành khung thẻ: câu "ráp được X / Y", thanh đo `role="meter"` (ráp được / thiếu 1–2 món), chú giải ba mức, nguồn kho "Theo kho đã lưu trên máy này: N tướng · M chiến pháp. Sửa kho" (kho tài khoản ghi rõ), nhãn "Lọc và sắp theo kho", số đội trên nút "Ráp được" / "Thiếu tối đa 2" (ẩn khi đang lọc chip hoặc tìm từ khoá vì số tính cho cả mùa), ghi chú khi đang sắp "Dễ ráp nhất". Máy chưa có kho: khung viền đứt có biểu tượng kho, dòng dẫn sang Gợi ý đội (câu theo trạng thái đăng nhập) và nút "Nhập kho". `buildListCoverage` trả thêm trong `summary` số đội `near` (thiếu 1–2 món), `far` (thiếu từ 3 món) và `roster` (cỡ kho đã đọc); `rosterSummaryNode` vẽ cả khối khi có các trường đó (`{ line: true }` cho trang mùa cũ giữ một câu), `rosterHintNode` trả fragment ba phần tử; `js/team-filter-section.js` không đổi.
- Changed: trang bài viết `/bai-viet/<slug>/` (và `/zh/`) dựng theo artboard `BaiVietDetail` (+ Mobile): kicker "Bài viết · <chủ đề đầu>", tiêu đề serif lớn, dòng meta có phút đọc, chip chủ đề + link bản dịch, ảnh bìa 21:9, hộp Tóm tắt, mục lục ở cột phụ dính có số thứ tự (desktop ≥1100px) hoặc khối mở/đóng sau Tóm tắt (mobile), thân bài (h2 có vạch, trích dẫn có dấu “, bảng trong khung cuộn ngang có tên; cột đầu là tiêu đề hàng khi là cột nhãn), FAQ dạng thẻ mở/đóng, khối "Trong cẩm nang" chọn mục theo chủ đề bài (khớp nguyên từ sau NFC; số đội tính một lần mỗi build), bài liên quan hai cột. Cột phụ dính cao tối đa bằng cửa sổ, cuộn được. SEO giữ nguyên (canonical, hreflang, BlogPosting, BreadcrumbList, FAQPage).
- Added: `js/blog-article.js` đánh dấu mục đang đọc trong mục lục (`aria-current="location"`, gắn bằng JS) và bỏ `role=region`/`tabindex` khỏi bảng không cuộn ngang; `src/lib/blog-guide-link.ts`; `src/components/blog/BlogRelatedCard.astro`; bảng Markdown bài viết đổi căn lề cột sang class (không còn `style` nội tuyến).
- Added: token `type.bai-viet-*` (14), `type.kho-summary`, `size.bai-viet-page|col|side|crumb`, `size.kho-meter`; component `the-doi-kho`, `bai-viet-chi-tiet` (sau neo `components.the-doi`). `scripts/design-canvas/bai-viet-fixture.mjs` chạy dev server có bài viết mẫu (API `/api/posts` cục bộ) cho so ảnh và e2e; không ghi vào dữ liệu thật. `playwright.config.mjs` có webServer thứ hai (cổng 4175) chạy script này cho e2e bài viết.

## 2026-11-13 (Đội chuẩn: mùa mặc định là PK-S27 Hán Diễm Trường Minh)

### Changed
- Mùa mặc định của Đội chuẩn đổi từ OG Binh Diễn Xuân Thu (25 đội) sang PK-S27 Hán Diễm Trường Minh (128 đội). Trước đây builder tự lấy mùa `available` đầu tiên theo thứ tự SGSDeck, nên mùa mặc định luôn là OG. Nay mùa mặc định do file biên tập `pipeline/recommended-default-season.json` chọn (`schemaVersion`, `defaultSourceSeasonId`, `evidenceRef`). `apply_default_season` báo lỗi nếu mùa trong file không có ở nguồn hoặc chưa `available`. `site_localization build` và CLI `build_recommended_reference` đều áp file này; hash của file nằm trong `localizationInputsHash`.
- File để riêng, không gộp vào `recommended-display-map.json`: display map là nguồn glossary, sửa nó làm stale mọi receipt dịch.
- Generation Đội chuẩn mới là `aa8ff6a8…` (thay `362096e8…`, đã prune). Re-pin `data/website-display.json` và `pipeline/team-route-handles.json`: giữ 1640 handle, không đổi route đội.
- `/doi-chuan/` dựng sẵn đủ 128 đội PK-S27. Chip "Hiện tại" / "Đang diễn ra" chuyển sang PK-S27; OG có trang mùa riêng `/doi-chuan/og/`. `public/_redirects` đổi 301 từ `/doi-chuan/og/` sang `/doi-chuan/pk-s27/` (vi + zh). Playbook MCP đọc mùa mặc định từ publication nên đổi theo.
- Hệ quả của việc mùa mặc định có trên 60 đội: thân dựng sẵn của `/doi-chuan/` có đủ 128 đội, nhưng client chỉ hiện lượt đầu 60 đội nên chữ ký SSR lệch. Vì vậy client dựng lại danh sách thay vì nhận lại node, đúng hợp đồng ghi ở `season-pages` 6b. `team-ssr-adopt` kiểm cả hai nhánh. Việc nhận lại đủ danh sách dựng sẵn theo dõi ở #88, và phải xong trước khi đổi mặc định sang PK-S28 (192 đội). Nhãn "mùa cũ" đang gắn sai cho mùa mới hơn mặc định: #89.
- Test không còn ghim OG là mùa mặc định: `season-pages`, `team-section-ssr` và e2e badge kho đọc mùa mặc định từ generation đang pin.

## 2026-11-12 (Tra cứu: đối chiếu client 24.547 cho mùa PK-S27 — phe Hán, Hà Thị, tướng Hán mới, điều chỉnh cân bằng; issue #70)

### Added
- `heroNotes{id: {conditions}}` trong `pipeline/lookup-client-heroes.json`: ghi chú mùa cho tướng (đã có hoặc tướng client), nối vào `lookup.conditions`, ledger `clientCapture.seasonNote`; mục rỗng, mã lạ hoặc thừa khóa làm build dừng. Test `test_hero_note_appends_season_condition_to_existing_and_client_heroes`.
- 11 tướng Hán chụp ở Thượng Thư Đài + Minh Giám (client 24.547): Trương Doãn, Thuần Vu Quỳnh, Bảo Tín, Hứa Cống, Lưu Ngu, Lưu Đại, Lưu Chương (Tướng Tài 4★), Khổng Trụ, Trương Mạc, Trương Dương (3★), Nguỵ Du (2★, alias "Ngụy Du"). Chỉ số, tăng trưởng, ăn ý, vai trò lấy từ client; chân dung cắt từ trang chi tiết Minh Giám. Chữ Hán tên tướng là phiên âm ngược, khớp danh sách tướng Hán mới của bản CN (17173, 12/1/2026).
- 10 chiến pháp tự mang/kế thừa của các tướng trên (`newTactics`, chữ Việt nguyên văn đầy cấp ở Thượng Thư Đài; phẩm theo chữ cái trên trang chi tiết tướng). `nameZh` đối chiếu `sanzhan.slgsim.com/zh-hans` (bản Đại Lục, ghi phồn thể), `zhEffects` kind `translation`. Nguỵ Du mang Áp Chế-Sơ có sẵn.
- Chân dung Hà Thị (`public/heroes/ha-thi.webp`).

### Changed
- Phe Hán theo Minh Giám (lọc Hán, 38 mục) cho 25 tướng đang ghi Quần (Đổng Trác, SP Đổng Trác, Viên Thiệu, Hoa Đà, Điêu Thuyền, SP Điêu Thuyền, Thái Ung, Thái Văn Cơ, Trương Nhượng, Chu Tuấn, SP Chu Tuấn, Hoàng Phủ Tung, SP Hoàng Phủ Tung, Lô Thực, SP Lô Thực, Khổng Dung, Trương Nhậm, Lưu Biểu, Đào Khiêm, Hà Tiến, Đinh Nguyên, Vương Doãn, Lưu Do, Đổng Thừa; 40Y Lữ Bố theo thẻ sở hữu) và Trần Lâm (Ngụy). Mỗi tướng có ghi chú mùa "phe Hán, trước mùa này là phe Quần/Ngụy"; 15 tướng có trong Sảnh Chính › Hán Thất › Quần Hùng Tịnh Khởi ghi thêm cách chuyển về Quần, 9 tướng Phò Tá Hán Thất (Lữ Bố, Tào Tháo, Tôn Kiên, Giả Hủ, Lưu Bị, Công Tôn Toản, Viên Thuật, SP Viên Thiệu, SP Tuân Úc) giữ phe gốc và ghi cách chuyển sang Hán.
- Hà Thị: bỏ ghi đè ăn ý (Cung A theo fanpage); client ghi Cung B, trùng SGSDeck. Tăng trưởng Trí 1.03 → 1.66.
- Trình Dục: tăng trưởng Thống Soái 1.36 → 1.67. Thập Diện Mai Phục: xác suất 35% → 40%.
- Chữ Việt theo client: Con Gái Tướng Môn (viết lại cả đoạn, thêm "Bắt đầu từ hiệp thứ 3, sau mỗi lần kỹ năng này phát động, tỷ lệ phát động tăng thêm 4%→8%"), Khiêu Chiến Quần Hùng (bỏ "Chuẩn bị 1 hiệp", thêm "sau khi phát động sẽ vào 1 hiệp CD"), Duy Nội Thiện Quyền, Tuyệt Kế Chiết Mưu (phẩm S, Buff/Mục tiêu theo client), Kết Nghĩa Vườn Đào (Mục tiêu Tập thể quân ta (3 người), Buff Tăng ích).
- Ngày nguồn trong `tacticNotes` của ba chiến pháp trên: "khoảng 28/10/2026" → bài fanpage 26/10/2026, kèm mốc đối chiếu client 24.547.
- Promote `issue70-pk-s27-client` (`lookup:453023488b98`): 263 tướng, 422 chiến pháp; ledger slug +21 mã (983); Recommended publish lại (generation `433b7c3c…`), re-pin `pipeline/team-route-handles.json`; `docs/zh-gaps.md` sinh lại.

### Fixed (review PR #71, 2026-11-13)
- Bản zh mất ghi chú mùa của 35 tướng (`docs/zh-gaps.md`: Tướng 0 → 35): `heroNotes` nay bắt buộc `textZh` mỗi dòng; điều kiện của tướng nhận khóa tùy chọn `textZh` (builder, `js/lookup-data.js`), hồ sơ zh hiện chữ Hán kèm cờ "Chữ Hán dịch từ tiếng Việt, chưa đối chiếu". `docs/zh-gaps.md`: Tướng về 0.
- Chữ Hán 2 chiến pháp mới sai do phiên âm ngược: Tiên Tri Nhận Chủ 先知認主 → 識主先知, Uống Hận Di Trừu 飲恨遺讎 → 飲恨遺仇 (theo `sanzhan.slgsim.com/zh-hans`, khớp tướng mang và số đầy cấp); 8 tên còn lại khớp.
- 10 chiến pháp mới của tướng Hán có `source = null` nên rơi vào nhóm "Khác" của bảng chọn kho (lọc "Truyền thừa" bỏ sót): `newTactics` nhận `source`, 10 mục khai `INHERITANCE`; builder dừng khi chiến pháp client mới có tướng truyền thừa mà không khai `INHERITANCE`.
- Bản zh ghi chú mùa bỏ chi phí "50K Châu" (24 ghi chú): ghi đủ `50K「Châu」`; builder dừng khi `textZh` thiếu con số của `textVi`.
- Merge `main` (generation Đội chuẩn của #68), promote lại (`lookup:95080781…`, transaction `lookup-261113-pr71-astra-b`), Recommended publish lại (generation `a92011d4…`), re-pin `pipeline/team-route-handles.json`, hash nguồn `js/lookup-data.js`/`js/lookup-detail.js`/`js/lookup-profile.js` trong policy localization, `mcp-worker` workflow-build.

### Chưa làm
- Hồi chiêu và xung đột từ client (Khiêu Chiến Quần Hùng "1 hiệp CD", Tuyệt Kế Chiết Mưu xung đột Kế Tận): `tactics{}` chưa có khóa `cooldown`/`conflictsVi` (#75).
- Phe Hán chỉ trong PK-S27 hay giữ lâu dài: client không ghi. Hết mùa cần xem lại `faction` và `heroNotes` (#76).
- Nguồn chụp theo từng bản ghi: header `source` của hai file client vẫn ghi 24.526, phần 24.535/24.547 chỉ truy được qua report (#77).
- Đối chiếu chữ Hán ghi chú mùa: tên tiền tệ "Châu" (đang giữ `50K「Châu」`), 群雄並起, 輔佐漢室 (#87).

## 2026-11-11 (Đội chuẩn: badge kho trên danh sách; sửa chữ "null" ở Độ phủ kho)

### Added
- Danh sách `/doi-chuan/` và trang mùa cũ gắn badge "Ráp được / Thiếu N món" theo kho đã lưu trên máy, kèm dòng tóm tắt "ráp được X / Y đội của mùa" (#62). `/doi-chuan/` có lọc `?kho=rap-duoc|thieu-2` và sắp `?xep=de-rap` (trong từng bậc). Máy chưa có kho: không badge, một dòng dẫn sang Gợi ý đội.
- `js/roster-list-coverage.js` (đọc kho trên máy, tính số món thiếu theo `sourceConfigId`), `js/roster-list-badges.js` (hiển thị), `js/season-page-roster-badges.js` (entry trang mùa cũ). `buildRosterCoverage` trả thêm `teams` (mọi đội kèm `missingCount` và món thiếu); `tiers`/`progress`/`unmapped` giữ nguyên.

### Changed
- `projectRecommendedRows` nhận tham số thứ tư tùy chọn (độ phủ kho); không truyền thì kết quả như cũ. `readRecommendedQuery` trả thêm `rosterFilter`/`rosterSort`; tham số `sort` cũ vẫn bị gỡ.
- Badge gắn lên DOM đã dựng thay vì đổi cây view, nên danh sách dựng sẵn lúc build không đổi. Trang mùa cũ có thêm một thẻ script module.

### Fixed
- Khối "Độ phủ kho" của Gợi ý đội hiện chữ `null` khi chưa mở ô nào (#59): `replaceChildren(null)` đổi `null` thành text node.
- Phạm vi "Tất cả" (`?season=all`) của `/doi-chuan/` mất badge, tóm tắt và nút lọc/sắp theo kho: `buildListCoverage` nay tính từng mùa rồi gộp; tóm tắt ghi "đội của mọi mùa".
- Trang trả về từ bfcache (danh sách `/doi-chuan/` và trang mùa cũ) gỡ badge cũ, hỏi lại phiên (`loadSession({fresh: true})`) và đọc lại kho, nên đổi tài khoản/đăng xuất/xoá kho ở tab khác không còn để lại badge của kho trước.

### Ghi chú
- Người đã đăng nhập chỉ thấy badge sau khi mở Gợi ý đội một lần trên máy đó (nơi tạo cache kho tài khoản); trang danh sách không tự đồng bộ kho.
- `node scripts/design-tokens.mjs --check` còn 4 lỗi có sẵn từ trước (`--f-han`, `--f-han-select`, hai `font-weight: 600` của khối Độ phủ kho); không thuộc thay đổi này.

## 2026-11-11 (community-worker: giảm CPU kiểm phiên, mục tiêu dưới 10 ms)

### Fixed
- Worker `tqccl-community` (gói Free, trần 10 ms CPU) vượt hạn trên `/api/me`, `/api/comments`, `/api/roster` (error 1102). Nguyên nhân chính: mỗi request dựng lại Better Auth và mỗi instance mới chạy kiểm schema lúc chạy (~21 câu introspect D1). Nay `createAuth` giữ một instance mỗi isolate (WeakMap theo `env` + origin), bỏ `getSession` khi request không có cookie phiên, và tắt `advanced.database.validateSchema`. Chưa đo CPU trên Workers; kiểm sau deploy qua Observability.

### Added
- Workflow `community-worker-gate.yml`: typecheck + vitest của `community-worker/` trên PR chạm Worker (trước đây không có CI nào chạy). `test/auth-session.test.ts` gọi `explicitSchemaCheck` trên migration thật, thay cho kiểm schema lúc chạy đã tắt.

### Không làm
- `session.cookieCache` của Better Auth: đo cục bộ (Better Auth thật, D1 giả) CPU gần như bằng đọc D1 khi đã tái sử dụng instance, nhưng làm khoá, thu hồi phiên và hạ quyền chậm tới hết `maxAge`, và khiến throttle `last_seen_at` đọc snapshot cũ nên ghi D1 lặp lại.


## 2026-11-06 (Soi đội: mỗi tên một ô ở tab duyệt mẫu)

### Fixed
- `/quan-tri/#soi-doi`: bảng so mẫu hiện tướng, từng chiến pháp, binh thư mỗi tên một ô (`.adm-scan-name`) thay vì nối bằng ` · `, nên tên có sẵn dấu `•` như `Chuyển • Lính Đan Dương` không còn trông như hai chiến pháp. Bỏ `lang="zh-Hans"` ở cột AI đọc vì bản game Việt chép chữ Việt.

### Không làm
- Thử thêm vào prompt `analyzeTeamImage` câu nhắc giữ đủ dấu tiếng Việt và tiền tố `Tinh •`/`Chuyển •`. `eval:vision` trên `battle-vi-1` (`deepseek-v4.1-flash`, effort off, 3 lượt mỗi bản): dòng chiến pháp chép đúng nguyên văn 26/54 → 25/54, ID chiến pháp khớp 24/27 → 19/27; `battle-simplified-1` không đổi. Không cải thiện nên bỏ, prompt giữ nguyên.


## 2026-11-06 (CI/CD: push `main` tự deploy site và tự release Research MCP)

### Changed
- `pages-deploy.yml` chạy thêm khi push lên `main` chạm đầu vào site (`paths-ignore` bỏ `docs/`, `plans/`, `*.md`, `mcp-worker/`, `agent-knowledge/`, `worker/`, thư mục test, workflow MCP); giữ `site-publish`, lịch 03:17 và chạy tay; `timeout-minutes: 10`.
- `mcp-worker.yml` tách thành `mcp-gate.yml` (gate `check:repository` đầy đủ trên pull request, hằng tuần, chạy tay; push mới cùng nhánh huỷ run cũ; `timeout-minutes: 40`) và `mcp-release.yml` (release production khi push lên `main` chạm đầu vào Worker, hoặc dispatch exact-SHA như trước cho bootstrap/rehearsal). Release chỉ chạy gate phạm vi Worker (`check`, `test:worker`, `deploy:dry-run`) thay vì `check:repository` (~13 phút Astro e2e/Python/Vision Worker), không cài Playwright, Python, Vision Worker; bỏ qua run (notice) khi đã có push mới hơn chờ release; `timeout-minutes: 20`; `cancel-in-progress: false` giữ nguyên. Không còn bước dán SHA cho release thường.
- `mcp-edge-security-monitor.yml` bỏ `environment: mcp-production-observe` (không rule, không secret/variable; private Free không có environment), thêm `timeout-minutes: 5`.
- `test/release/workflow-release-contract.test.ts` kiểm `push.paths` của `mcp-release.yml` phủ entrypoints/semanticFiles/buildInputs của `workflow-source-manifest.json`, `data/`, `agent-knowledge/` và publication root, đồng thời loại `data/sgsdeck/`, `mcp-worker/test/`; mọi bước sau chọn target đều gate theo target.
- Docs: README, `deployment-guide.md`, `deployment.md`, `mcp-research-server.md`, `community-worker.md`, `system-architecture.md`, `code-standards.md`, `codebase-summary.md` theo luồng mới (bỏ "push `main` không tự deploy Pages", "mỗi mùa một reviewed version").

## 2026-11-05 (Đội của tôi: toast báo đúng ghi chú bị bỏ khi lưu)

### Fixed
- Toast "Đã lưu" gộp mọi mục `unresolved` thành "N mục chưa đối chiếu được, bạn có thể sửa trong Đội của tôi", kể cả dòng ghi chú bị bỏ vì vượt trần 2000 B (vd `/doi-chuan/pk-s27-cu-ma-cung/`), vốn không có trong đội đã lưu nên không sửa được. Nay `unresolvedNotice` (`js/my-teams-save-button.js`) báo riêng: tên chưa đối chiếu (sửa được), dòng ghi chú và phương án thay vượt trần (không được lưu, bản đầy đủ ở trang nguồn).
- Lưu khi chưa đăng nhập (qua OAuth) mất hẳn thông báo này: bản lưu dở chỉ cất `draft`. Nay `stashPendingSave` cất kèm `unresolved`, toast sau OAuth báo như lưu thẳng.

## 2026-11-05 (Ledger route Đội chuẩn v3: URL đã gỡ không bao giờ cấp lại)

### Changed
- `pipeline/team-route-handles.json` lên schema v3 (#48): thêm `recommendedSeasons` (mùa của mỗi hàng Đội chuẩn đang công bố, 1640 mục) và `retiredRecommended` (segment `<mùa>-<handle>` đã ngừng công bố → `sourceConfigId` từng giữ nó). Migration một lần từ ledger v2 của `main` (generation `000e37a4…`) qua `--rebind` v3: `handles` byte-bằng ledger trước đó (1320 handle giữ nguyên, 320 hàng mới không đổi), 46 tombstone `pk-s28-*` đúng 46 hàng PK-S28 nguồn đã gỡ, hash `data/teams.json`/`data/khaihoang.json` không đổi.
- `--rebind` tự đủ: đọc mùa cũ từ ledger nên không cần generation mà ledger ghim, chạy trước hay sau `site_localization prune` đều được. Tombstone chỉ thêm, không xoá, không cấp lại kể cả cho id quay lại (id SGSDeck không phải căn cước: trong 1320 id giữ lại có ca đổi hẳn đội). Hàng đang sống đổi mùa bỏ segment cũ thành tombstone và nhận handle như hàng mới (in `moved season`). Hàng mới va chạm segment sống hoặc tombstone: hậu tố ASCII từ `sourceConfigId`, vẫn trùng thì `-2`, `-3`… (trước đây dừng lỗi). `--check` thêm ba bất biến: `recommendedSeasons` phủ đúng tập hàng và khớp mùa của từng hàng, khoá tombstone routable, không tombstone nào trùng segment đang sống. `--write` ghi `retiredRecommended: {}` nên từ chối ghi đè ledger đã có tombstone.
- `src/lib/team-detail-routes.ts` và parser MCP (`mcp-worker/src/data/publication-builder.ts`) đọc ledger v3 (chỉ `handles`, bỏ qua hai khoá mới). Re-pin hash `team-detail-routes.ts` trong `pipeline/site-localization-policy.json`, publish generation Đội chuẩn `5e1d2a96…` (prune `a25cd18b…`, dữ liệu không đổi) và `--rebind` ledger sang đó (kept 1640, 46 tombstone giữ nguyên); sinh lại `mcp-worker/src/generated/workflow-build.ts`.
- `docs/deployment-guide.md`: sửa câu "không có Pages Functions" (repo có `functions/api/[[path]].ts`, workflow Pages đóng gói kèm).

### Đã xử lý
- Mục "Ledger route không lưu danh sách segment đã gỡ" ở 2026-11-03: segment đã gỡ nay nằm vĩnh viễn trong `retiredRecommended`.

## 2026-11-03 (Đội chuẩn: refresh SGSDeck, PK-S27 Hán Diễm Trường Minh, 開荒 theo cấp, duyệt lại toàn bộ bản dịch)

### Changed
- Crawl lại toàn bộ SGSDeck Recommended (inventory `sha256:cae5742a…`, 1721 trang). Generation Đội chuẩn `a25cd18b…`: 1640 cấu hình (trước 1366). PK-S27 Hán Diễm Trường Minh 115 交戰 + 13 開荒 (trước 76); PK-S28 177 + 15 (trước 93, nguồn gỡ 49 và thêm 133); PK-S20 119 (trước chưa thu thập; nguồn đổi tên 奇兵八陣 → 奇門八陣, hiển thị Kỳ Môn Bát Trận); PK-S26 thêm 開荒 dạng mới; các mùa cũ có chỉnh nội dung (PK-S24, PK-S26, PK-S19 +4, OG). Mùa mặc định vẫn OG Binh Diễn Xuân Thu theo SGSDeck.
- `pipeline/sgsdeck_recommended.py` theo markup mới: tướng ở `<ul aria-label="陣容">`, phe/điểm lấy từ trang chi tiết (`陣營：`, `來源評分`), thứ tự tướng danh sách/chi tiết luôn đối chiếu, nhãn hàng thẻ tướng là danh sách đóng (nhãn lạ làm trang nguồn bị chặn; `特技`, `替代` biết nhưng chưa đọc). Trước đó parser cũ trả phe/điểm `null` và bỏ qua đối chiếu tướng mà không báo.
- 開荒 theo cấp 「20 級前 / 20 級後」 (31 cấu hình, 93 tướng): trường tuỳ chọn `tacticBeforeLevel20Raw` + `tacticBeforeLevel20Vi`/`Kind`; trang chi tiết hiện dòng "Trước cấp 20" (zh `20级前`), thẻ/bảng/dedup/đối chiếu kho không đổi.
- Glossary: 164 tên đội mới, 3 tướng, 22 chiến pháp (10 tên chưa có trong từ điển dùng Hán-Việt theo quyết định người dùng: Thủ Vọng Tương Trợ, Giám Thời Thẩm Thế, Hành Ách Trận, Bản Thuẫn Hổ Thuẫn và 6 tên viết tắt phiên âm nguyên chữ), 60 mẫu cộng điểm; nhãn phe `漢` → Hán (bộ lọc Phe trước hiện "Nội dung tiếng Việt chưa sẵn sàng"); `桃園結義` → `kind: "tactic"`; binh thư `順天應時` → Thuận Thiên Thuận Tời, `以退為進` → Dĩ Thoái Vi Tiến (không còn trỏ Dĩ Trực Báo Oán), cập nhật tên Hán `以治擊亂`/`顺天应时`/`出奇制胜`, thêm Chia Lời, Tinh Thần Sảng Khoái.
- Bản dịch: 745 khối ghi chú mới; duyệt độc lập lại toàn bộ 6291 vị trí (2694 site + 3597 Tra cứu) theo glossary mới (`sha256:b3fc9a85…`) qua các vòng 8–12, receipt 114 batch `doi-chuan-261103-*` thay toàn bộ receipt cũ (output reviewer cũ không còn batch nào trỏ tới đã xoá). Quy tắc tên/thuật ngữ thống nhất ghi ở `plans/reports/translation-review-261103-doi-chuan-resolutions.md`. Tra cứu: sửa chữ ledger (tên tướng, Kế cùng, Kháng cự, Suy nhược, chức quan, danh hiệu trùng tên chiến pháp viết hoa như `tactics.json`…; trường `effectTypeVi`/`exchangeConditionVi`/`targetViet` và binh chủng theo đúng chữ client Global), promote `lookup-261104-doi-chuan-merge-main2` (`lookup:0c5bfb46…`, dựng trên client Global 24.535 catalog + zh của `main`; `nameVi` lựa chọn cải tạo trong ledger giữ tên Hán-Việt nguồn vì builder dùng nó để giữ mã lựa chọn, tên hiển thị lấy từ client). Khai hoang: 碰瓷 → "cảm tử" theo identity map. Policy `site-vi-261103-doi-chuan-sgsdeck`.
- `pipeline.team_route_handles --rebind`: chuyển ledger sang generation kế tiếp, giữ handle của 1320 hàng còn lại (kể cả 36 hàng PK-S28 nguồn đổi tên), cấp handle cho 320 hàng mới, bỏ 46 hàng PK-S28 nguồn đã gỡ: 46 URL đó trả 404. Segment của hàng đã gỡ không được cấp lại: 5 hàng mới trùng tên và mùa với hàng đã gỡ nhận hậu tố từ `sourceConfigId` (`pk-s28-cau-quan-thuong-0617-hun-13`, `pk-s28-vinh-quang-thuong-0617-wei-12`, `pk-s28-ton-quyen-ngo-thuong-0617-wu-20`, `pk-s28-tam-the-luc-kh-sanshi-lu`, `pk-s28-thuc-ky-kh-shu-qi`), nên không URL cũ nào trỏ sang đội khác. Ràng buộc thứ tự rebind/prune của bản này đã bỏ ở ledger v3 (2026-11-05).

### Fixed (sau review PR #46)
- Lưu đội từ trang chi tiết: payload `#team-save-payload` mang `unresolved` của bộ chuyển lúc build (Đội chuẩn, Đội khác, Khai hoang), nên dòng ghi chú bị bỏ vì vượt trần 2000 B không còn mất im lặng (vd `/doi-chuan/pk-s27-cu-ma-cung/`: 2 mục, thông báo lưu báo số mục). `scripts/verify-astro-dist.mjs` từ chối payload thiếu trường này.
- `fromRecommended`: chiến pháp trước cấp 20 (`tacticBeforeLevel20*`) ghi vào `notes.general` dạng `<tướng>: Trước cấp 20: <chiến pháp>` (kind `bond` bỏ như ô bond) và vào hash nguồn (`before20`, `before20Kind`), nên `contentHash` của 31 cấu hình có trường này đổi một lần.
- `--rebind` không còn cấp lại segment của hàng đã gỡ cho hàng mới (trước đó 5 URL PK-S28 bị chuyển sang đội khác); xem dòng ledger ở trên.
- E2E theo dữ liệu mới: mùa rỗng của Độ phủ kho dùng `pk-s21`, ghi chú Khai hoang theo bản dịch Tật Phong Hào Vũ, test ô bond đổi thành kiểm 桃園結義 là chiến pháp (generation không còn ô bond), số lựa chọn cải tạo được gợi ý theo glossary mới.

### Chưa làm
- `替代` (chiến pháp thay thế từng tướng) và `特技` (đặc kỹ trang bị) trên SGSDeck chưa vào schema.
- Ledger route không lưu danh sách segment đã gỡ: segment chỉ được giữ ở lần `--rebind` gỡ hàng của nó.

## 2026-11-03 (Khôi phục Hà Thị và 3 chiến pháp theo nguồn chính thức VN)

### Changed
- Fanpage chính thức "Tam Quốc Chí - Chiến Lược" ([bài tổng quát cốt truyện Hán Diễm Trường Minh](https://www.facebook.com/tamquocchi.chienluoc/posts/pfbid0ZvCxZgcu7EENxaUmov4npKwhQ69Hit3dpwFXs12FrpZSb5AnCbk2aafTFXaJmekSl), 26/10/2026 14:00) công bố Hà Thị (phe Hán, ăn ý Kỵ C, Khiên C, Cung A, Thương C, Xe C), Duy Nội Thiện Quyền, Tuyệt Kế Chiết Mưu và Chiến Pháp Sự Kiện loại Chỉ Huy Kết Nghĩa Vườn Đào. Quyết định 2026-10-15/18 (bỏ Hà Thị, hai chiến pháp của nàng và `tactic:dao-vien-ket-nghia` vì "không có ở client Việt Nam" / "là duyên phận") bị thay thế.
- `pipeline/lookup-client-heroes.json`: bỏ `hero:ha-thi` khỏi `retired`; `overrides` đặt faction Hán, ăn ý Kỵ C, Khiên C, Cung A, Thương C, Xe C (cost 4 trùng giá trị build nên không ghi). Chỉ số/tăng trưởng giữ của SGSDeck; chưa có chân dung (`iconUrl` null).
- `pipeline/lookup-client-tactics.json`: bỏ ba mã khỏi `retired`; thêm `tactics{}` với chữ Việt nguyên văn từ ảnh fanpage (`quality: null` giữ S của SGSDeck, `troopFit` đủ 5 binh chủng), `tacticNotes` ghi nguồn fanpage VN và rằng chưa có ở client 24.526, `zhEffects` kind `translation`. `tactic:dao-vien-ket-nghia` đổi tên hiển thị thành Kết Nghĩa Vườn Đào (loại COMMAND, tên cũ Đào Viên Kết Nghĩa thành alias).
- Promotion `lookup-ha-thi-rebase-261104` (generation `lookup:637b859d3f17`, sau khi rebase lên client Global 24.535 catalog + zh): 252 tướng, 412 chiến pháp (trước 251/409); ledger slug cấp lại đúng slug đã dành (`ha-thi`, `duy-noi-thien-quyen`, `tuyet-ke-chiet-muu`, `dao-vien-ket-nghia`), 962 mã, +4 route Tra cứu mỗi ngôn ngữ. Recommended publish lại (generation `000e37a48af8`), re-pin `pipeline/team-route-handles.json`.
- `src/lib/lookup-item-pages.ts` (`snippet`): đoạn mô tả meta ngắn kết thúc bằng dấu hai chấm giờ cũng được thay bằng "…" (hiệu ứng Kết Nghĩa Vườn Đào mở đầu bằng "…các hiệu quả sau:"); re-pin hash trong `pipeline/site-localization-policy.json`.
- Test: `tests/test_build_unified_lookup.py` (số tướng có gói thẻ 126, test tướng bị bỏ dùng `retire_heroes`), `tests-js/astro-dist-contract.test.mjs` (+4 route Tra cứu mỗi ngôn ngữ), `tests-js/roster-picker.test.mjs` và `tests-e2e/beta-tools.spec.mjs` (chiến pháp chủ động kế thừa phẩm S: 36 → 37 vì Tuyệt Kế Chiết Mưu).
- `playwright.config.mjs`: `webServer.timeout` 30 s → 120 s. Lệnh webServer chạy lại `astro build` (~28,5 s trên runner) trước preview nên gate E2E hết giờ trước khi chạy test (fail trên `main` từ 2026-11-02).

### Chưa làm
- `桃園結義` trong `pipeline/recommended-identity-map.json` vẫn `kind: "bond"`: file này là nguồn glossary của gate bản dịch, đổi nó làm stale `glossaryDigest` của cả 5668 receipt review độc lập. Người dùng chọn để nguyên tới lần review lại toàn bộ kế tiếp; 5 đội PK-S27 vẫn hiện dòng Duyên phận.

## 2026-10-26 (SP Tào Tháo theo thông báo Global)

### Changed
- SP Tào Tháo lấy dữ liệu từ ảnh thông báo "Võ Tướng Mới & Chiến Pháp" của bản Global: phe **Hán** (trước là Quần theo SGSDeck TW), COST 7 và thích tính Kỵ S/Khiên A/Cung S/Thương A/Xe B (đã khớp).
- Thừa Thiên Tĩnh Thế (Chỉ huy) và Tàng Khí Đợi Thời (Bị động, chuyên Khiên/Xe; tên cũ Tàng Khí Đãi Thì) dùng chữ hiệu ứng Global thay bản dịch từ nguồn Trung; bỏ ghi chú "Chưa có ở client Global". Phẩm, Mục tiêu và Buff không có trong thông báo nên giữ nguyên: mục `tactics{}` của client nay nhận `targetVi`/`effectTypeVi` = `null`.

### Added
- Phe Hán trên giao diện: màu `--f-han` (sáng/tối) cho badge, chip, thẻ tướng Tra cứu và ấn phe Soi đội; nhãn zh 汉; bộ lọc phe ở công cụ chọn tướng (roster).
- Chân dung SP Tào Tháo (`public/heroes/sp-tao-thao.webp`, 300×300) cắt từ tranh trong ảnh thông báo, khai qua `portraits` của `pipeline/lookup-client-heroes.json`; trước đó tướng này không có chân dung.

## 2026-10-22 (Bản zh: chữ Hán cho Quân sư, Công trình, Cải tạo binh chủng, nhãn chiến pháp và tướng)

### Added
- Catalog công khai trường zh: quân sư `nameZh`/`effectZh`/`usageZh`, cải tạo `effectZh`/`appliesToZh`/`suggestedBuildZh`, lựa chọn `nameZh`/`descriptionZh`, công trình `summaryZh`, cấp công trình `effectZh`/`durationZh`, kèm `zhSource` (`source` = SGSDeck TW, `translation` = bản dịch). Tướng thêm `lookup.exclusiveTitleZh`. MCP trả các trường này.
- `zhTexts` trong `pipeline/lookup-client-tactics.json`: 282 mục khóa bằng `viSha256` của chữ Việt client (20 quân sư chỉ có ở client: tên + hiệu ứng; hiệu ứng 39 quân sư có sẵn; 15 tóm tắt công trình; 16 hiệu ứng cải tạo; 69 lựa chọn cải tạo mới và mô tả 123 lựa chọn giữ mã, ghép với bảng lựa chọn chữ Hán SGSDeck cùng binh chủng, số theo client). 20 tên quân sư là tên game lấy nguyên văn từ sanzhan.slgsim.com (khóa `ref`, chỉ vào ledger); hiệu ứng là bản dịch. Bản zh gắn cờ "中文译自越南语，未经核对" (cả ở thẻ danh sách quân sư); bản dịch không vào meta/JSON-LD.
- Client thay chữ Việt thì chữ Hán nguồn đi kèm (bản TW, số liệu có thể khác Global) bị bỏ: hiệu ứng quân sư, tóm tắt công trình, mô tả lựa chọn giữ mã (chỉ giữ tên). Trước đó 11 lựa chọn và khoảng 8 quân sư hiện số khác nhau giữa vi và zh (vd Tây Lương Thiết Kỵ 15 Võ Lực / 40武力). Chuỗi chữ Hán nguồn chứa ghi chú biên tập (`待補全`, `待補充`) không còn được công khai.
- Tên sự kiện chữ Hán (16 sự kiện, đối chiếu sgsdeck.com) cho "Điều kiện đổi"/"Cách nhận" của chiến pháp sự kiện; 5 trạng thái xung đột (抵御, 穷追, 遇袭, 捕获, 看破). Bằng chứng: `plans/reports/261023-zh-quan-su-su-kien-trang-thai.md`.
- Bản zh dịch nhãn chiến pháp chỉ có chữ Việt client (dạng hiệu ứng, mục tiêu, trạng thái xung đột, mùa) bằng bộ giá trị đóng; ghép "Cách nhận" và "Điều kiện đổi" từ tên Hán của võ tướng/sự kiện nguồn; vai trò tướng dùng `roleTag` nguồn.

### Changed
- Báo cáo zh-gaps: 745 → 109 / 958 mục thiếu chữ; Tướng, Quân sư, Cải tạo binh chủng, Công trình về 0. Còn lại là chiến pháp: lịch sử phiên bản chỉ có chữ Việt, ghi chú mùa, và 17 mục có nhãn/sự kiện chưa đối chiếu được chữ Hán (sự kiện liên động Đài Loan, Huy Quân Kết Trận, tướng chưa có trong kho như SP Lư Thực; không đoán tên riêng).

## 2026-10-22 (Binh thư, trang bị, tuyệt kỹ, quân sư, công trình theo client Global 24.535)

### Changed
- Binh thư: `effectViet` của 67/68 mục thay bằng chữ thẻ Thượng Thư Đài client 24.535 (`pipeline/books-han-viet-map.json`), sửa 4 số lệch nguồn Trung: Binh Hành Quỷ Đạo 75%→65%, Tam Quân Chi Chúng 25%→30%, Đánh Bất Ngờ Thắng 50%→55%, Đánh Giá Tình Hình +3%→+5%. Trường mới `effectVietVersion` ("Global 24.535") là mốc của riêng chữ Việt; trang Việt hiện mốc này, trang zh vẫn hiện `effect`/`effectVersion` của nguồn Trung. MCP `tqccl_get_entity` trả thêm trường này. Tên binh thư giữ nguyên (tên nằm trong facet đội và quyết định slug).
- `pipeline/lookup-client-tactics.json` thêm `equipment`, `specials`, `buildings`: tên client làm tên hiển thị (tên cũ thành `aliasesVi`) cho 60 trang bị, 66 tuyệt kỹ (kèm mô tả client) và 39 công trình; `summaryVi` điền cho 15 công trình còn trống, giữ mô tả cũ có mốc Lv10/Lv20.
- Quân sư: 39 mục có sẵn lấy tên, hệ, Điểm Kế Lược, mô tả và tướng mang theo Minh Giám › Quân sư; tên Hán-Việt cũ thành `aliasesVi` (vd Hoành Trưng Bạo Liễm → Sưu Cao Thuế Nặng). Lệch đã sửa: điểm Trương Liêu 10→12, Vu Cát 15→10, Đổng Trác 13→14, Chung Hội 15→13, Chu Thái 20→18, Quách Gia 10→9, Lý Nho 12→20, Hoàng Nguyệt Anh 20→18; hệ Đổng Trác Sơn→Lâm, Viên Thiệu Hỏa→Phong; Tư Mã Ý +5→+8 Trí Lực; nối tướng cho Thống Quân Tái Chiến (Trương Lương), Chấn Phấn Ngang Dương (Hoàng Phổ Tung), Thượng Tướng Uy Danh (Phan Phụng).

### Fixed
- `building:my-binh-dinh` (盾兵營) là Trại Lính Khiên, không phải "My Binh Dinh"; `building:trung-binh-xu` (徵兵處) hiện là Nơi Chiêu Binh. Slug cũ giữ nguyên.

### Added
- `newAdvisors`: 20 quân sư chỉ có ở client (Hiệu Lệnh Thiên Hạ của Tào Tháo, Bá Vương Thảo Nghịch của Tôn Sách, Tây Lương Phi Hùng của SP Đổng Trác…), mỗi mục một trang `/tra-cuu/quan-su/<slug>/`; Tra cứu nay 958 mục. Hồ sơ tướng trỏ ngược quân sư qua `lookup.advisorId` cho cả 59 kỹ năng.
- Báo cáo đối chiếu: `plans/reports/261022-client-binh-thu-trang-bi-cong-trinh.md`.

## 2026-10-22 (Đội cộng đồng công khai)

### Added
- Lối vào "Đội cộng đồng" trong nhóm Cộng đồng của menu (desktop, mobile, thanh chuyển nhanh, footer) và một thẻ mới (sau Chiến báo) trong khối Cộng đồng của landing, ở cả `/` và `/zh/`; khối bốn thẻ trên desktop thành lưới 2×2.
- Trang tĩnh từng đội `/doi-cong-dong/<id>/` và `/zh/doi-cong-dong/<id>/` sinh lúc build cho mọi đội hiển thị công khai: tiêu đề, tác giả (tên rỗng → "Người chơi"/"玩家"), ngày duyệt, ảnh, bảng tướng (link trang Tra cứu) và chiến pháp, FAQ từ phần phân tích. Bản đúng `text_lang` tự canonical và mang JSON-LD `WebPage` + `BreadcrumbList` + `FAQPage` (không `aggregateRating`); bản kia canonical về bản gốc; không hreflang. Vote, bình luận, chiến báo vẫn tải live.
- `GET /api/community-teams/export` (schema v1): mọi đội hiển thị công khai ở mọi mùa kèm `analysis` và `approvedAt`; `author` chỉ `{id, name}` với `name` là `string | null`; `Cache-Control: no-store`. Loader build `src/lib/community-teams.ts` fail-closed như blog.
- `pages-deploy.yml` chạy thêm theo lịch hằng ngày (best-effort) để bắt khoá tự hết hạn và dispatch lỗi.

### Changed
- Dispatch build lại site đổi từ `blog-publish` sang `site-publish` (`community-worker/src/deploy.ts`, chờ tối đa 5 giây) và gửi thêm khi duyệt đội, xoá đội đang `approved`, khoá, mở khoá, xoá tài khoản; kết quả ghi `meta.deploy` của nhật ký. Response `approve`, `ban`, `unban` và staff xoá đội có `deploy`; chủ tự xoá đội không có.
- Danh sách `/doi-cong-dong/` có sẵn link tới trang từng đội; dưới 10 đội thì `noindex`, không canonical, ngoài sitemap. `?id=` của đội đã duyệt chuyển sang URL tĩnh khi trang đã có (kiểm `HEAD`).
- `sitemap.xml` thêm bản gốc mỗi đội (`lastmod` = ngày duyệt); `scripts/verify-astro-dist.mjs` kiểm cặp vi/zh, canonical, JSON-LD, ngưỡng index của danh sách và sitemap.
- Publish lại bản dịch (`site_localization`) vì `SiteLayout.astro` và `Landing.astro` đổi; `pipeline/team-route-handles.json` ghim lại `generationId`.
- Thanh chuyển nhanh có thêm mục nên cao ~492px: chỉ là thanh icon cố định khi cao ≥ 620px (trước 580px), thấp hơn dùng nút tròn (`css/styles.css`, `docs/design-guidelines.md`).
- Triển khai hai bước: PR #32 (Worker + workflow nhận cả `blog-publish` lẫn `site-publish`) đã vào `main` và Worker đã release (#40; production `/api/community-teams/export` trả 200, 0 đội); PR này là bước hai (bỏ `blog-publish`, thêm lịch), sau khi merge phải chạy tay `pages-deploy.yml`, vì build đọc export kiểu fail-closed. Rollback: revert `main` trước, rồi `wrangler rollback` (xem [Community Worker](community-worker.md#triển-khai-và-rollback-1)).

## 2026-10-22 (Roster push vừa gói Workers Free)

### Changed
- `POST /api/roster` nhận tối đa 12 bản ghi mỗi lô (trước: 200) vì tài khoản Cloudflare ở gói Free, trần 50 câu D1 mỗi lần gọi Worker. Lô xấu nhất 37 câu + phiên + rate limit; test `M2` đếm mọi câu D1 của request và chừa 4 câu cho Better Auth thật. Client `PUSH_CHUNK_SIZE` (PR #36) đổi theo. Route chưa release nên không cần tương thích với client cũ.

## 2026-10-22 (Độ phủ kho trên Gợi ý kho)

### Added
- `/goi-y-doi-tu-kho/` (vi + zh) có khối "Độ phủ kho" ở đầu màn kết quả: theo bậc của mùa đang chọn, số đội ráp đủ khi đứng riêng, thiếu đúng 1 món và tổng; bấm ô mở danh sách đội (đội thiếu 1 ghi món thiếu, nút "Tôi có…", "Mở đội"); tiến độ sưu tầm tướng/chiến pháp so với Đội chuẩn của mùa; mùa không có đội hiện trạng thái rỗng, mùa có cấu hình chưa đối chiếu ghi chú số cấu hình không tính. Đội có ô chưa đối chiếu không bao giờ "ráp đủ" (tính "thiếu 1" nếu các ô khác đủ).
- `js/roster-coverage.js` (hàm thuần, có trong `PUBLIC_ARTIFACTS`, không đụng `semanticFiles` nên không đổi hash workflow MCP), test `tests-js/roster-coverage.test.mjs` và ca e2e trong `tests-e2e/beta-tools.spec.mjs` (kho issue #5, mùa rỗng, zh/tối/mobile 390px).
- Publish lại bản dịch hiển thị: re-pin hash `js/roster-recommend-ui.js` và generation Recommended mới.

## 2026-10-22 (Đội tranh món trên Gợi ý kho)

### Added
- `/goi-y-doi-tu-kho/` (vi + zh) có mục "Đội dựng được nhưng tranh món với đội đã chọn" hiển thị `conflictedTeams` của engine: tên đội + bậc, từng tướng/chiến pháp bị tranh kèm tên đội đang giữ (không lộ id), câu giải thích, nút "Mở đội"; tối đa 5 thẻ kèm "và N đội khác". Không có xung đột thì không render mục. Engine và MCP không đổi.
- `js/roster-conflict-view.js` (hàm thuần, có trong `PUBLIC_ARTIFACTS`), test `tests-js/roster-conflict-view.test.mjs` và 6 ca e2e trong `tests-e2e/beta-tools.spec.mjs` (vi, zh, không tranh chấp, "Tôi có…", mobile 390px sáng/tối).
- Publish lại bản dịch hiển thị: re-pin hash `js/roster-recommend-ui.js` và generation Recommended mới.

## 2026-10-22 (MCP route sang trang riêng, #15)

### Changed
- Research MCP: `pagePath` của mọi mục Tra cứu có trang riêng là `/tra-cuu/<nhóm>/<slug>/` (vi và `/zh/...`); `equipment-special:*` chưa có trang nên giữ `/tra-cuu/trang-bi/?id=`. Builder đọc `pipeline/lookup-route-handles.json` (kiểm `generationId`, `booksSha256` theo `books-dict`, `handlesSha256`, tập id) bằng `parseLookupDetailLedger`, nay nằm ở `js/lookup-detail-ledger.js` dùng chung với site; projection ở Worker kiểm route theo mẫu nhóm/slug. Cần release MCP mới (workflow thủ công) để bản chạy trả route mới.

## 2026-10-22 (Trang mùa Đội chuẩn, #6)

### Added
- Trang tĩnh `/doi-chuan/<mã mùa>/` và `/zh/doi-chuan/<mã mùa>/` cho mỗi mùa cũ có đội (slug = `displayCode` viết thường: `pk-s24`, `s1`): H1 "Đội chuẩn mùa <tên> (<mã>)", đủ mọi đội nhóm theo tier với tướng, chiến pháp và link chi tiết, JSON-LD `CollectionPage` + `ItemList` + breadcrumb, canonical + hreflang, có trong sitemap, không có khung comment. Mùa hiện tại (`defaultSourceSeasonId`) và mùa 0 đội không có trang. Chỉ Đội chuẩn: Đội khác không có dữ liệu mùa (40/40 đội `sourceSeasonIds: null`).
- `/doi-chuan/` (và zh) có khối "Các mùa khác" liệt kê mọi trang mùa bằng `<a href>` thật, đặt ngoài vùng client thay thế.
- Trang đội của mùa cũ có nhãn "mùa cũ" (zh: 旧赛季) ở dòng phụ; H1 vẫn là tên đội.
- `public/_redirects`: 301 `/doi-chuan/<slug mùa hiện tại>/ → /doi-chuan/` (vi + zh), sinh bởi `pipeline/lookup_route_handles.py`, nên URL của mùa vừa thành mùa mặc định không 404. `npm run verify` kiểm luật này.
- Verifier: allowlist, so byte sitemap, canonical/hreflang, title/description không trùng, đủ đội và không khung comment của trang mùa.

### Changed
- `/doi-chuan/` dựng sẵn ĐỦ đội của mùa mặc định (trước đó tối đa 60); client vẫn phân trang theo lượt như cũ.
- `js/team-filter-section.js` bỏ hằng số `CURRENT_SOURCE_SEASON_ID`: chip "Hiện tại" lấy `defaultSourceSeasonId` của registry (`seasonOptionText(item, currentSourceSeasonId)`, Gợi ý đội truyền cùng giá trị).
- Không đổi: bộ lọc `?season=`, `js/community-api.js`, `community-worker/**`, `/llms/doi-chuan/*.txt`.

## 2026-10-22 (Báo cáo zh-gaps vào docs)

### Changed
- `scripts/report-zh-gaps.mjs` ghi `docs/zh-gaps.md` (trước đó nằm trong thư mục kế hoạch cũ, đã xóa). Chạy từ thư mục nào cũng cho cùng kết quả; biến môi trường `ZH_GAPS_REPORT_PATH` chỉ để test.
- `npm run verify` thêm `node scripts/report-zh-gaps.mjs --check`: đổi dữ liệu Tra cứu mà không sinh lại báo cáo thì `verify` đỏ. `mcp-worker.yml` lọc `pull_request` thêm `docs/zh-gaps.md`. Test: `tests-js/zh-gaps-report.test.mjs`.

## 2026-10-22 (CI và pre-push hook, #12)

### Changed
- `.github/workflows/mcp-worker.yml`: bỏ trigger `push` (không còn chờ CI ~25 phút khi push thẳng `main`); thêm `schedule` thứ Hai 03:23 UTC chạy cổng credential-free trên `main`; `pull_request.paths` thêm `agent-knowledge/**` (nguồn của knowledge bundle).

### Added
- `.githooks/pre-push` (bật bằng `git config core.hooksPath .githooks`): từ chối working tree bẩn, chạy secret scan, `check:workflow-build`, `check:knowledge-bundle`, `typecheck` (mcp-worker), `npm test` + `typecheck` (community-worker), `python3 -m unittest`; push tới `main` chạy thêm `npm run build && npm run verify`.
- Test `tests-js/ci-workflow-contract.test.mjs` (trigger, paths, schedule, input, điều kiện `production-release`) và `tests-js/pre-push-hook.test.mjs`; README mục "Pre-push hook".

## 2026-10-22 (Đóng băng id binh thư, #14)

### Changed
- 68 id `book:*` ghi cố định trong `pipeline/books-han-viet-map.json` (`"id"` ở từng mục, lấy từ ledger `pipeline/lookup-route-handles.json`, không tính lại) và `build_books_dict` chép sang `data/books-dict.json`. Generator từ chối mục thiếu id, id sai dạng, id trùng và id mới trùng `retired.books`; không bao giờ slug lại tên. Đổi tên Việt: sửa `viet`, tên cũ vào `aliases` (kiểm facet nhận `viet` hoặc một alias). URL `/tra-cuu/binh-thu/<slug>/`, link `?doi=` và lịch sử Soi đội không đổi.
- Mọi consumer đọc `row.id`; `bookLookupId` bị xóa khỏi `js/lookup-ids.js` (thay bằng `bookRowId`, `createBookNameIndex`). Dòng thiếu `id` hợp lệ làm builder corpus, MCP builder, `entity-identity`/`artifact-contracts`/`snapshot-index` và season validator (Python + JS) dừng, không lùi về slug tên. `bookSourceAliases` nối mục danh tính theo `chinese`/`sourceNames` rồi mới theo `viet`/`aliases`.
- Soi đội: `referenceTeam`/`diffTeam`/`compareTeams` nhận `bookIdOf` (khóa cache gồm cả `bookIdOf`), nên đội tham chiếu lưu tên sách cũ vẫn khớp sách id cố định. Sửa `mapName` (`js/analyze-map.js`): `canonicalId` của binh thư là `row.id` thay vì `tactic:<slug>`.
- `pipeline/lookup-route-handles.json`: chỉ đổi `booksSha256` và `note` (68 handle sách giữ nguyên, `retired.books` rỗng). `LEDGER_NOTE` không còn nói tên không suy ra id cho sách.
- Fixture binh thư có `id` (`tests-js/fixtures/season-fixtures.mjs`, `mcp-worker/test/fixtures/release-snapshot` kèm manifest/releaseId sinh lại, các test Soi đội/Tra cứu/MCP/worker). Quy trình thêm/đổi tên/gộp binh thư ở `docs/unified-lookup.md`.
- Publish lại bản dịch hiển thị (file ghim `js/analyze-map.js`, `js/analyze.js`, `js/render.js`, `js/unified-lookup.js` đổi) và re-pin `generationId` trong `pipeline/team-route-handles.json`; sinh lại `mcp-worker/src/generated/workflow-build.ts`.

## 2026-10-22 (Follow-up chữ Hán có nguồn)

### Fixed
- `tactic:dam-tam`, `tactic:tinh-hoa`, `tactic:truy-thuong` (`source`): chữ Hán thêm dải tỉ lệ phát động theo cấp (23%→45%, 30%→45%, 25%→40%) từ cột tỉ lệ của cùng dòng trong bài Bahamut; trước đó bản zh chỉ hiện mức tối đa. Test dữ liệu mới: mọi dải `x→y` của `effectVi` phải có trong chữ Hán của mục `zhEffects`.
- E2E: đổi phiên bản hiệu ứng ở hộp thoại và trang riêng vẫn giữ đúng một cờ chữ Hán dịch (bấm nút thật trên bản ghi `translation` hai phiên bản).

## 2026-10-22 (Đồng bộ kho Gợi ý đội và Đội của tôi)

Issue #21 và #23. Hợp đồng dữ liệu: [roster-sync.md](roster-sync.md). Kế hoạch: `plans/261021-0632-dong-bo-kho-va-doi-cua-toi/`.

### Added

- **Đồng bộ kho tùy chọn** (`js/roster-sync.js`, `js/roster-cloud-store.js`, `js/roster-id-resolve.js`): khách vẫn chỉ dùng kho `localStorage` (`tqccl.rosterRecommend.scanState.v1`, không gọi `/api/roster`); đăng nhập Google thì lần đầu hỏi rồi gộp kho local (kể cả món thêm tay, đội khóa, món bù) vào hộp `main`, sau đó kéo theo `rev` và đẩy bản ghi dirty theo khúc 12 (bằng `ROSTER_MAX_BATCH` của server, gói Workers Free) với đóng dấu Lamport. Cache `tqccl.roster.cloud.v1` ghi trong `navigator.locks`; ID món suy bằng resolver của engine rồi kiểm từ điển (món không qua kiểm chỉ ở máy này); món đã xóa trên cloud không sống lại.
- **Bảng chọn nhanh** (`js/roster-picker.js`): tìm + lọc rồi "Chọn tất cả N mục" để nhập kho hàng loạt. `/goi-y-doi-tu-kho/` chạy khi Worker AI chưa cấu hình; chỉ ẩn đọc ảnh và giải thích AI.
- **Đội của tôi** (`/doi-cua-toi/`, `/zh/doi-cua-toi/`, `noindex`, bắt buộc đăng nhập, không offline): hộp kho tự đặt tên, nhóm (mặc định Khai Hoang, Ghép Team; xóa hộp/nhóm có xác nhận), đội là bản sao độc lập có `source {kind, key, contentHash}`; trình soạn có cấu trúc + cột chữ tự do (đếm byte như server), dấu "chưa có trong kho", cảnh báo trùng tướng trừ cặp "thay thế cho", báo "Bản gốc đã cập nhật" không ghi đè. Nút "Lưu vào đội của tôi" ở chi tiết Đội chuẩn/Đội khác, chi tiết Khai hoang (cả biến thể), Gợi ý đội và Soi đội; khách lưu dở qua OAuth (`sessionStorage`, 30 phút, chỉ xóa khi server xác nhận).
- **`GET /my-teams-source-index.json`** (`src/lib/my-teams-source-index.ts`, 1 601 mục, 83 562 B) và allowlist ở `public/_headers`, `scripts/verify-astro-dist.mjs`, manifest artifact công khai.
- `community-worker`: migration `0011_roster.sql` (bảng `roster_records`, kind `box/owned/season/locked/override/group/team`, `box_id`, cột `deleted`, ba index), `GET/POST /api/roster` với kết quả từng bản ghi (`applied`/`already-applied`/`conflict`/`rejected`, mã `bytes`, `schema`, `clock_skew`, `box_missing`, `group_missing`, `box_changed`, `not_found`, `default_protected`, `quota`, `cap`, `retained_cap`), 409 `user_mismatch`; quota 20 000 bản ghi sống, 20 hộp, 50 nhóm/hộp, 500 đội, 40 000 khóa giữ lại, kiểm trong cùng câu ghi; rate limit `roster_push` 600 lô/giờ và `roster_pull` 1 200 lượt/giờ. Xóa hộp/nhóm theo kết quả LWW của chính bản xóa.

### Changed

- Menu tài khoản: mục tới `/doi-cong-dong/?mine=1` đổi tên "Đội đã đăng" / 我发布的阵容 để "Đội của tôi" (`/doi-cua-toi/`, 我的阵容) là mục duy nhất mang tên đó.
- Trang Quyền riêng tư (vi/zh) nêu kho và đội được đồng bộ lên D1 khi đăng nhập.
- `override` dùng id `${boxId}~${sha256hex16(teamId)}~…` vì 67/1 366 `sourceConfigId` có chữ Hán; `source.key` chỉ ASCII, id có chữ Hán hoặc dài dùng `h-<16 hex>` (xem § "Thay đổi sau duyệt" của roster-sync.md).
- Sửa theo code review roster (chi tiết ở [roster-sync.md](roster-sync.md) § Thay đổi sau duyệt): xóa nhóm có đội không còn báo `conflict`; `GET /api/roster` trả `userId` và client kiểm chủ trước khi áp trang kéo; `signOut` luôn xóa cache roster; lô đẩy tối đa 12 bản ghi (dưới trần 50 câu D1 mỗi lần gọi của gói Free); xóa mềm của Gợi ý đội theo chênh lệch; con trỏ kéo lệch tự về 0; mặc định hộp/nhóm chỉ dựng sau lần kéo thành công; trần 30 đội khóa chỉ khi thêm.
- Sửa theo review PR #36: lưu lại sau khi server từ chối không còn báo thành công giả (kể cả bản lưu dở sau OAuth và `box main`); `clock_skew` không kéo đồng hồ về tương lai mãi; xóa hộp thua `conflict` kéo lại bản con; món chưa đối chiếu được ở Gợi ý đội không mất sau khi ghi cloud; quét đội khóa không cắt đội đã có; chế độ chỉ đọc tự vào cloud khi đồng bộ lại được; `?season=` thắng mùa đã lưu ở lần nạp đầu; nút lưu sau OAuth dùng lại id bản lưu dở (không tạo đội trùng); "Thêm nhóm" chặn bấm hai lần; nhãn cảnh báo zh dùng tên chữ Hán; giữ focus bàn phím sau "Chọn tất cả".
- Bản dịch: re-pin các file nguồn đổi (`js/analyze.js`, `js/detail-actions.js`, `js/khaihoang-detail.js`, `js/roster-picker.js`, `js/roster-recommend-ui.js`, `js/roster-scan-state.js`, `js/team-detail.js`…), generation Recommended cuối `5218bdd490b6bfd21d54f461cdfe886d36a54e409e766256a90ca465a3774bd6` (`data/website-display.json`), re-pin `pipeline/team-route-handles.json`. Các file trong `docs/` và `README.md` không nằm trong `sourceFiles` nên đợt docs này không cần publish lại.

### Tests

- Node 704 (`roster-sync`, `roster-cloud-store`, `roster-id-resolve`, `roster-picker`, `my-teams-model/sources/links/pending/crud`), `test:dist` 52, `community-worker` vitest 570 (trong đó `roster.test.ts` 33 ca trên D1 giả), Playwright 187 gồm `tests-e2e/my-teams.spec.mjs`. Test chạy trên D1 giả và session Better Auth dựng sẵn: không chứng minh Google OAuth thật hay D1 production.

### Deploy

- Chưa rollout. Thứ tự: `cd community-worker && npm run db:migrate:remote` (`0011`) → `npm run deploy` → Pages. Rollback Pages: client cũ chỉ đọc kho local (món thêm lúc rollback không tự lên cloud); rollback Worker: `/api/roster` biến mất, Đội của tôi không lưu được; **không xóa bảng**. Sau rollout kiểm bằng một lượt đăng nhập Google thật và một lượt lưu/đọc trên production (xem [Deployment guide](deployment-guide.md#đồng-bộ-kho-và-đội-của-tôi-roster_records)).

## 2026-10-21 (Đội cộng đồng)

### Added
- Trang `/doi-cong-dong/` và `/zh/doi-cong-dong/`: người dùng đăng đội 3 tướng + 6 chiến pháp kèm 1–3 ảnh, KDV/root duyệt, người khác vote; chi tiết đội có chiến báo và bình luận dùng lại hệ thống cũ với page key `/doi-cong-dong/<id>/`.
- Migration `0008_community_teams.sql`: `community_seasons` (đúng một mùa mở), `community_teams`, `community_team_images`, `community_team_votes`; bộ đếm vote và `evidence_count` do trigger đếm lại; `points`, `hot_rank`, `top_rank` là cột sinh STORED. `hot_rank` dùng `log()` (cơ số 10) của SQLite vì workerd/D1 từ chối `log10`.
- API: `GET /api/community-seasons`, `GET/POST /api/community-teams`, `GET /api/community-teams/:id`, ảnh `/images/:pos`, `PUT .../vote`, `DELETE`, `GET /api/me/community-teams`, ảnh tạm `POST /api/community-teams/uploads` và AI nháp `.../uploads/:id/analyze` (nhóm `teamScan` qua `callModel` của `worker/src/model.ts`); admin: `GET /api/admin/community-teams`, `approve`, `reject`, `POST /api/admin/community-seasons` (chỉ root); `GET /api/admin/counts` thêm `teamsPending`.
- Rate limit `team_upload` 30/ngày, `team_analyze` 20/ngày, `team_analyze_global` 300/ngày cho cả site, `team_post` 5/ngày, `team_vote` 120/giờ. Nhật ký quản trị thêm `team.approve|reject|delete`, `season.open`.
- Trang `/chinh-sach-bao-mat/` (vi + zh) nêu rõ ảnh đội gửi tới nhà cung cấp AI để đọc nháp, ảnh + phân tích công khai sau khi duyệt, ảnh đội bị từ chối bị xoá, ảnh tạm xoá sau 24 giờ và toàn bộ xoá theo tài khoản.
- Rollback thủ công `community-worker/rollback/0009_drop_community_team_triggers.sql` và `0010_restore_community_team_triggers.sql` cho ba trigger evidence trên `battle_reports`.

### Changed
- `PAGE_KEY_RE` nhận `/doi-cong-dong/<id>/`; `GET/POST /api/comments` và `/api/reports` kiểm đội hiển thị ngay trong câu ghi (đội không hiển thị → 404, chiến báo ở mùa đóng → 409 `season_closed`, bình luận mùa cũ vẫn được). `POST /api/reports` từ chối ảnh tạm `pending/team-*`.
- Khoá tài khoản xoá mọi phiếu vote của user (`meta.votesRemoved`); xoá tài khoản dọn thêm ảnh đội và chiến báo/bình luận của người khác trên trang đội của user.
- Xoá đội hai bước: chốt `deleting_at` rồi dọn R2 và D1; lỗi R2 → 502 `delete_incomplete`, gọi lại `DELETE` để hoàn tất (`GET /api/me/community-teams` trả `deleting: true`, admin lọc `status=deleting`).
- Triển khai: migration `0008` → Worker → `main` → chạy tay `pages-deploy.yml`. Không xoá tài khoản khi Worker cũ còn chạy trên DB đã có đội (xem [Community Worker](community-worker.md#triển-khai-và-rollback-1)).

## 2026-10-21 (Redirect 301 chiến pháp gộp, chữ Hán có nguồn, cờ bản dịch)

### Added
- Redirect `301` cho URL cũ của 18 chiến pháp đã gộp (`/tra-cuu/chien-phap/<slug cũ>/` và `/zh/…` → trang mã giữ cùng locale): `public/_redirects` sinh bởi `python3 -m pipeline.lookup_route_handles --write` từ ledger slug + `lookup.formerIds`, `--check` báo file lệch, verifier dist kiểm byte. Mã bỏ hẳn (8 chiến pháp) và Hà Thị vẫn 404. Đã deploy Pages riêng (PR #19).
- `zhEffects` trong `pipeline/lookup-client-tactics.json`: đầu vào duy nhất cho hiệu ứng chữ Hán không lấy từ SGSDeck, mỗi mục khai nguồn (`source` trang công khai 三略庫/Bahamut cùng cơ chế và đủ số cấp 1 → tối đa, `capture` chụp màn 訓兵場 client TW, `translation` dịch từ tiếng Việt) và `viSha256` khoá với `effectViet`. 63 mục (31 pending, 29 chiến pháp mới, 3 dòng chữ Hán baseline lệch số): 31 source, 16 capture (16 chiến pháp binh chủng `Tinh •`), 16 translation; bảng tra và rà độc lập ở `plans/261020-1112-redirect-chu-han-mcp/reports/nguon-chu-han.md`. Không còn chiến pháp `pending`.
- Trường công khai `lookup.effectZhSource` (`null` hoặc `{kind}`), validator Python + JS, allowlist MCP `tqccl_get_entity`. `ref`/`note`/`viSha256` không ra dữ liệu công khai.
- Cờ "Hiệu ứng chữ Hán dịch từ tiếng Việt, chưa đối chiếu" / "中文效果译自越南语，未经核对" cho mục `translation`: hồ sơ chiến pháp vi + zh (trang riêng, hộp thoại), thẻ chiến pháp liên quan bản zh, ô hiệu ứng bảng nhóm zh. Meta description + JSON-LD trang zh của mục đó bỏ đoạn hiệu ứng.

### Changed
- `newTactics` bỏ `effectZh` (clean cutover sang `zhEffects`). Builder dừng khi chữ Hán baseline hoặc chiến pháp mới thiếu `zhEffects`, khi `effectViet` đổi sau lúc gán (`stale zhEffects`), hoặc khi `zhEffects` trỏ tới chiến pháp SGSDeck.

## 2026-10-17 (Gộp mã chiến pháp trùng, chiến pháp mới từ client)

### Added
- 13 chiến pháp chỉ có ở client Global (Trấn Áp Khăn Vàng, Chi Diệp Phù Tô, Thiên Vận, Hộ Vệ, Gan Dạ, Cấp Tốc, Dũng Võ, 5 bản "-Sơ", Tinh • Nhanh Trí Động Não) qua `newTactics` trong `pipeline/lookup-client-tactics.json`, có tên Hán (三略庫/ảnh TW) và hiệu ứng Hán. Chu Tuấn, Lý Nghiêm, Lưu Thiện, Phó Sĩ Nhân và các tướng 1–2★ nối chiến pháp tự mang tương ứng.
- `lookup.formerIds` trên chiến pháp; link, resolver, luật đội và MCP quy mã cũ về mã giữ.
- Đủ 16 chiến pháp binh chủng của mùa Binh Diễn Xuân Thu theo màn Sân Luyện Binh › Binh chủng Xem của client, mỗi binh chủng một mục `Tinh • <binh chủng>`. Hiệu ứng là hướng dẫn gốc của mùa (chưa gồm cải tạo; thay cho bản cấu hình riêng của tài khoản đã chụp trước). 4 cấp cải tạo S/C/B/A (mỗi cấp chọn 1 trong 3) và ghi chú mùa nằm trong `lookup.conditions`. `Chuyển • <binh chủng>` (chọn cải tạo đặc biệt Chuyển, đổi loại binh) là tên khác của cùng mục, có trong alias cùng `轉·…`; câu đầu hiệu ứng khi chọn Chuyển của cả 7 binh chủng lấy từ màn "Hiệu quả Chiến Pháp Xem trước" (chọn thử, không lưu). Chữ Hán `精·` và hướng dẫn lấy từ ảnh màn 訓兵場 client TW (Bahamut). `Tinh • Nhanh Trí Động Não` có ghi chú mùa nêu rõ chỗ khác bản gốc: dùng được cho mọi binh chủng (bản gốc Kỵ binh, Khí giới) và mức tăng 5.5→10 (bản gốc 7.5→15).

### Fixed
- Sau khi gộp `main` (trang dựng sẵn): tên chiến pháp hiển thị của bản Việt tính lúc build (`src/lib/tactic-display.ts`) và nhúng vào trang (`#tactic-display-names`), nên DOM dựng sẵn khớp DOM trình duyệt và trang đội/Khai hoang/Tra cứu không phải tải thêm `data/tactics.json` chỉ để đổi tên.

### Changed
- Cải tạo binh chủng (16 binh chủng, 192 lựa chọn) chỉ giữ một bản client: tên, hướng dẫn mùa, lựa chọn và cấp theo màn Sân Luyện Binh › Binh chủng Xem; bỏ lịch sử bản SGSDeck. Cấp "Cơ bản" đổi thành "Sơ cấp" theo client. 123 lựa chọn giữ mã cũ, 69 lựa chọn mới theo client thay 69 lựa chọn của đợt cũ.
- 5 chiến pháp có bản `Thác-` bán ở Thương nhân › Mùa giải (Đoạt Hồn Hiệp Phách, Dưỡng Sức Đợi Chiến, Thuyền Cỏ Mượn Tên, Cắt Xương Trị Độc, Sĩ Biệt Tam Nhật): cùng hiệu ứng nên thêm tên khác `Thác-…` và ghi chú mùa vào mục gốc. Ghi chú Tinh/Chuyển nêu quy tắc tên đã thử trong client: chọn Chuyển ở cải tạo đặc biệt thì Chiến Pháp hiện `Chuyển • …`, còn lại `Tinh • …`.
- Gộp 18 cặp mã chiến pháp trùng thành một mã (`retired` trong client file). Bỏ `tactic:dao-vien-ket-nghia` vì là duyên phận, không phải chiến pháp (đã đảo ngược 2026-11-03, xem mục đầu file); bỏ 7 chiến pháp chỉ có ở SGSDeck (Thiên Lý Quỹ Lương, Đoan Trang Trì Trọng, Duy Nội Thiện Quyền, Khiên Chế, Thùy Huệ Vạn Vật, Tuyệt Kế Chiết Mưu, Vạn Quân Thủ Tướng) và tướng Hà Thị (`retired` trong `pipeline/lookup-client-heroes.json`). Giữ SP Tào Tháo cùng Thừa Thiên Tĩnh Thế / Tàng Khí Đãi Thì vì bản Trung có (SGSDeck TW, bài 2026 về SP曹操 truyền thừa 藏器待時); hai mục ghi chú "chưa có ở client Global, nội dung theo bản Trung".
- Phẩm chiến pháp lấy theo màu tên trên thẻ tướng client (cam S, tím A, xanh B, xanh nhạt C). 8 mục ghi sai được sửa về A.
- Tách 6 chỗ chữ dính số trong mô tả client ("giảm10%", "2hiệp"…).

## 2026-10-17 (Chiến pháp tự mang/kế thừa theo thẻ tướng client)

### Added

- `pipeline/lookup-client-heroes.json` `overrides` nhận `selfTacticId`/`inheritTacticId` (mã chiến pháp có trong kho, `null` = thẻ ghi chiến pháp không có trong kho). Áp sau khi thêm tướng client (tướng client chỉ nhận hai khóa này); kế thừa cập nhật `lookup.inheritedFromIds` của chiến pháp; ledger `clientCapture.overrides.*`. Test `test_tactic_link_override_sets_links_and_inherited_holders`.
- Kiểm 204 thẻ tướng ở Thượng Thư Đài (trừ 45 tướng xanh lam và SP Lô Trực đã kiểm; Hà Thị, SP Tào Tháo không có ở client Việt Nam; 40Y Lữ Bố tra bằng "40周年吕布", SP tra dạng "X SP"): 80 liên kết được ghi (45 tướng), gồm Chu Tuấn kế thừa Dương Đông Kích Tây (kho ghi nhầm Thiên Lý Trì Viện) và bỏ liên kết tự mang sai của Chu Tuấn (thẻ ghi Trấn Áp Khăn Vàng, chưa có trong kho).
- 6 chiến pháp nội chính/chủ động lấy từ thẻ tướng (387/406): Tranh Phân Đoạt Miểu = Tranh Phân (Lưu Biểu), Tế Trí Nhập Vy = Cẩn Thận Tỉ Mỉ (Bộ Luyện Sư), Án Đồ Tác Ký = Án Đồ Tác Kí (Mã Thiết), Hiểu Tri Lương Mộc = Biết Được Gỗ Tốt (Thái Ung), Thạc Quả Lũy Lũy = Thành Quả To Lớn (Trần Lâm), Nghi Thành Chi Chí = Nghi Thành (Từ Thịnh).

- 9 mã trùng trong kho nhận cùng dữ liệu client với mã đã chụp (tên client do người dùng xác nhận): Trậm Độc = Rượu Độc, Ưng Thị = Ưng Thị Lang Cố, Cương Dũng Vô Tiền = Vô Địch Can Trường, Hỏa Sí Nguyên Liệu = Lửa Lan Khắp Chốn, Hồ Già Thập Bát Phách = Tiếng Sáo Dư Âm, Khắc Tuân Họa Nhất = Khắc Tôn Họa Nhất, Thương Lẫm Nhi Thực = Thành Quả To Lớn, Lục Lực Thượng Tâm = Lục Lực Thượng Quốc, Phá Phong Đoạn Nhẫn = Thôi Phong Đoạn Nhẫn → 396/406. Test ghim tên cũ cập nhật: `tests-js/tactics-data.test.mjs` (Cương Dũng Vô Tiền hiện "Vô Địch Can Trường"), MCP `search-similar-names` (ví dụ tên gần duy nhất đổi sang Bốn Bề Rung Động vì Thôi Phong Đoạn Nhẫn có hai mã), test legacy id dò mã bằng `canonical_id` tên baseline. Promote `client-tactics-261017e` (`lookup:38da921b…`), generation Đội chuẩn `05936770…`.

### Fixed

- `tactic:lap-lo-danh-trao` (暗渡陳倉) là **Ám Độ Trần Thương** (tự mang Đặng Ngải); trước đó nhận nhầm dữ liệu client của Lập Lờ Đánh Tráo (= 移花接木 `di-hoa-tiep-moc`). Bộ tra tên chiến pháp (`js/lookup-ids.js` `createTacticNameIndex`, MCP `createTacticNameResolver`) xét tầng `viet` → `hanViet` → alias, tầng đầu có ứng viên quyết định: tên hiển thị hiện hành thắng tên Hán-Việt cũ trùng chữ.
- Promote `client-tactics-261017c` (`lookup:0cf96fc9…`), generation Đội chuẩn `b4edc034…`; `mcp-worker/src/generated/workflow-build.ts` sinh lại.

## 2026-10-17 (Chiến pháp B từ tướng xanh lam)

### Added

- `pipeline/lookup-client-tactics.json` thêm 9 chiến pháp B chụp ở Thượng Thư Đài qua thẻ tướng xanh lam (380/406): Bác Văn = Uyên Bác (Đặng Chi), Chú Tượng = Thợ Rèn (Gia Cát Chiêm), Xảo Tượng = Nghệ Nhân (Mao Giới), Đàm Tâm = Tâm Sự (Hướng Sủng), Thích Thương = Đâm Thương (Ngô Ý), Điện Hậu = Chốt Đuôi (Ngu Phiên), Khiên Liên = Liên Luỵ (Tôn Hạo), Tiễn Đạp = Giẫm Đạp (Tống Hiến), Truy Thương = Sát Thương Thêm (kế thừa Phan Phụng). Client không hiện chữ Hán nên ID nối theo nghĩa tên Hán-Việt + loại hình. Thêm Quốc Chi Trinh Cán = Nòng Cốt Quốc Gia, chiến pháp tự mang của SP Lô Trực (= SP Lô Thực 盧植, nối theo thẻ tướng) → 381/406. Promote `client-tactics-261017b` (`lookup:8d5c97be…`), generation Đội chuẩn `7b2b20e1…`, re-pin `pipeline/team-route-handles.json`.

## 2026-10-16 (Chiến pháp từ client Global)

### Added

- **`pipeline/lookup-client-tactics.json`**: input capture có hash của `build_unified_lookup` (`inputHashes.clientTactics`, cờ `--client-tactics`) chụp từ client Global 24.526: mục Chiến Pháp (Toàn bộ 182 dòng đầy cấp, Kế thừa 15, Sự kiện 51) và Thượng Thư Đài (thẻ chiến pháp đầy cấp, tra theo tên hoặc mở từ thẻ tướng). 371/406 chiến pháp lấy theo client (ledger `client-tactics`): `effectViet` + bản hiện hành của `lookup.revisions` (371), `targetViet` (369), `lookup.effectTypeVi` (199), `troopFit` (97), `lookup.activationRate` (29), `type` (15), `quality` (9), `lookup.exchangeConditionVi` (47), `lookup.maxUsers` (1). Tên client thay `viet` của 127 chiến pháp (vd Chấn Hãi Tứ Cảnh → Bốn Bề Rung Động); `id` không đổi, tên cũ còn ở `hanViet`. Xem [unified-lookup.md](unified-lookup.md).

### Changed

- Tướng client nối `selfTacticId` cả qua alias trỏ đúng một chiến pháp: 14 tướng client Global có chiến pháp tự mang (vd Đào Khiêm → Viện Cứu "Cứu trợ").
- Test `test_reviewed_activation_rate_correction_is_published_and_ledgered`: Thiên Uy Khiếu Trận phát hành 0.55 theo client (hiệu chỉnh nguồn 0.5 vẫn có trong ledger).
- **Tên chiến pháp trên bản Việt = `viet` của danh mục Tra cứu** (tên chính thức client Global): `createTacticDisplayName` (`js/lookup-ids.js`) đổi tên lưu trong dữ liệu đội/Khai hoang/Cùng Tồn (Việt cũ, Hán-Việt, alias hoặc chữ Hán nguồn) sang `viet` hiện hành, không tra được thì giữ nguyên chuỗi lưu. Dữ liệu đội và ledger băm giữ nguyên tên cũ; chỉ lớp hiển thị đổi (`js/render.js`, `js/recommended-reference-render.js`, `js/roster-recommend-ui.js`, `js/analyze.js`, `js/lookup-profile.js`, `src/lib/landing-stats.ts`), nạp qua `loadTacticDisplayName`/`setTacticDisplayName`. Ô tìm đội khớp cả tên cũ lẫn tên mới. Tên ghép đội hình và văn xuôi không bị viết lại; bản zh giữ chữ Hán. Test `tests-js/tactic-display-name.test.mjs`; `teams-data-integrity`, `khaihoang-data`, `roster-adapter-audit` chuyển bất biến từ "tên lưu = `viet`" sang "tên lưu tra ra mã chiến pháp".
- Định danh chiến pháp theo `id` của danh mục, không suy từ slug `viet` (vì `viet` có thể là tên client): `pipeline/sgsdeck_identity.py` (`canonical_corpus` khóa theo `id`; `nameVi` của snapshot SGSDeck hợp lệ khi bằng `viet` hoặc `hanViet`), `js/lookup-ids.js` (`createTacticNameIndex`/`createTacticIdResolver`: khớp `viet`, `hanViet`, alias, ưu tiên id trùng slug tên), các nơi dùng ở `js/` (công cụ đội, soi đội, gợi ý từ kho, mùa), MCP `mcp-worker/src/data/entity-identity.ts` (`createTacticNameResolver`, id tìm kiếm = id phát hành). 10 cặp ID kho cùng tên client (vd `di-hoa-tiep-moc`/`lap-lo-danh-trao`) khớp tên về id trùng slug.
- Ghim lại hash nguồn đã sửa trong `pipeline/site-localization-policy.json` (15 file `js/`/`src/lib`); `mcp-worker/src/generated/workflow-build.ts` sinh lại.
- Promote `client-tactics-261016e` (`lookup:f7aee7f1…`), generation Đội chuẩn `c47c5c65…` (prune generation cũ), re-pin `pipeline/team-route-handles.json`.

## 2026-10-15 (Tướng từ client Global và chân dung tự lưu)

### Added

- **`pipeline/lookup-client-heroes.json`**: input capture có hash của `build_unified_lookup` (`inputHashes.clientHeroes`, cờ `--client-heroes`, mặc định file này, bắt buộc tồn tại) cho tướng chụp từ client Global (Tam Quốc Chí - Chiến Lược 24.526, màn Võ Tướng > Minh Giám) không có trong baseline/SGSDeck. Gồm `heroes[]` (phát sau tướng cũ, kiểm id = `canonical_id`, không trùng, enum, kiểu số, ảnh), `portraits{}` (ảnh cho tướng đã có mà `iconUrl` đang `null`, không ghi đè URL từ xa), `overrides{}`, `roleTags{}` và `aliases{}` (xem Changed). Ledger ghi `chosenInput: "client-capture"`; `selfTacticId` chỉ nối khi tên khớp đúng một chiến pháp. File rỗng cho output byte-identical.
- **Chân dung tự lưu `public/heroes/<slug>.webp`** (300×300): `portraitUrl` nhận thêm đường dẫn cùng origin `^/heroes/[a-z0-9-]+\.webp$`; `verify-astro-dist` khóa `public/heroes`; `_headers` thêm `/heroes/*` (revalidate); test builder, renderer, headers và dist.

### Changed

- Quyết định C3 "không self-host chân dung" được thay cho tướng client Global vì không có URL ảnh từ xa (xem [unified-lookup.md](unified-lookup.md)).
- **Client Global là nguồn có thẩm quyền cho bản Việt Nam** (user chốt 2026-10-15): `fills{}` bị thay bằng `overrides{}` (áp vô điều kiện lên stats/growth/troopApt/cost/stars/faction của tướng đã có, từ chối mục no-op, ledger ghi hash giá trị cũ), cộng `roleTags{}` (chỉ khi tag build ra đang `null`) và `aliases{}` (nối, không trùng); xem [unified-lookup.md](unified-lookup.md). Số liệu sau promote lần đầu (`client-heroes-261015c`): `heroes-dict.json` 202 → 252 tướng (50 tướng client Global, 79 chân dung gán cho tướng đã có, 14 mục sửa số liệu); tướng `iconUrl` rỗng 91 → 11 (8 CO, 40Y Lữ Bố, Hà Thị, SP Tào Tháo — không có trong Minh Giám Global). Thẻ lính phổ thông (Tử Sĩ, Vệ Thành, Du Kỵ, Quân Sĩ) mang `roleTagViet` "Tốt" (卒) lấy thẳng từ capture, không cần mục dịch mới. Landing đọc số tướng từ `heroes-dict.json` nên tự lên 252.
- Tướng Trương Bảo (張寶, Quần) có `viet` "Trương Bảo Khăn Vàng" (id `hero:truong-bao-khan-vang`): slug `truong-bao` trùng Trương Bào (張苞), và `js/hero-identity.js` bỏ chú thích cuối ngoặc nên tên dạng "(…)" bị MCP coi là trùng ID. Builder từ chối tên client kết thúc bằng ngoặc.
- Sinh lại sau promote: generation Đội chuẩn `707c3a8a…` (hero-summaries, `data/website-display.json`), re-pin `pipeline/team-route-handles.json` và hash `js/hero-portrait.js` trong `pipeline/site-localization-policy.json`, `mcp-worker/src/generated/workflow-build.ts`.
- **Client chốt lại dữ liệu (promote `client-heroes-261015d`, generation Đội chuẩn `302c55d5…`)**: `lookup-client-heroes.json` có 50 tướng, 79 chân dung, 86 `overrides` (stats 63, growth 85, troopApt 56, cost 7), 55 `roleTags`, 14 `aliases`. Các ghim `GOLDEN_HERO_DELTAS` đổi theo giá trị client Global 24.526: Vương Nguyên Cơ mị 50, Nhạc Tiến tốc 68, Trương Xuân Hoa mị 68, Quan Ngân Bình mị 50, Mã Vân Lộc mị 47, Lữ Linh Ỷ mị 34, Đổng Bạch mị 57 (cơ chế ghim giữ nguyên). Nhãn vai trò mới của client: 控/Khống chế, 兼/Kiêm nhiệm, 蠻/Man tộc, 卒/Tốt. Còn 11 tướng `iconUrl` rỗng.
- **Bổ sung CO/40Y từ client (promote `client-heroes-261016b`, generation Đội chuẩn `4c75d964…`)**: 88 chân dung (thêm 9: 40Y Lữ Bố, CO Chân Cơ, CO Chu Nhiên, CO Đại Kiều, CO Lữ Linh Ỷ, CO Quan Bình, CO Tào Phi, CO Tiểu Kiều, CO Tinh Thái), 93 `overrides`, 59 `roleTags`. `overrides` nay nhận cặp `roleTag`+`roleTagViet` (bắt buộc đi cùng, không no-op, ledger ghi giá trị cũ) để sửa câu mô tả dài nằm nhầm ở `roleTag` của CO Đại Kiều (輔 / 聯) và CO Lữ Linh Ỷ (武 / 聯); token mới 聯 / "Liên". Sửa chỉ số: 40Y Lữ Bố (growth chính 0.08, mị 0.58), CO Chân Cơ trí 95, CO Chu Nhiên lực 69, CO Quan Bình lực 82 tốc 57, CO Tinh Thái thống 85; `roleTags` cho CO Chân Cơ, CO Quan Bình, CO Tiểu Kiều, CO Tinh Thái. Nguồn: thẻ cấp 1 Thượng Thư Đài + nhãn vai trò chi tiết Võ Tướng, client 24.526. Tướng `iconUrl` rỗng còn 2.
## 2026-10-17 (Quản trị người dùng: kiểm duyệt viên, khoá, xoá tài khoản, nhật ký quản trị)

### Added

- **Hai cấp quyền**: root (chỉ từ `ADMIN_EMAILS`) và kiểm duyệt viên (KDV, `user.role = 'moderator'`, root cấp/thu trên UI). KDV dùng Duyệt chiến báo, Bình luận, Góp ý, Soi đội, khoá/mở user thường; không dùng AI, Bài viết, xoá user, cấp quyền, nhật ký toàn cục. KDV duyệt được cả chiến báo/mẫu soi đội của chính mình, không khoá KDV khác/root, không đè khoá còn hạn của root. `GET /api/me` trả `user.role` thay cho `isAdmin`.
- **Khu Người dùng** ở `/quan-tri/` (vi + zh, `js/community-admin-users.js`): `GET /api/admin/users` (tìm tên/email, lọc vai trò/trạng thái, 20/trang) và chi tiết user (bình luận, chiến báo, nhật ký theo user). KDV thấy email che (`ng***@gmail.com`, `emailMasked`), không dò email bằng tiền tố; email trong Góp ý cũng che, riêng nội dung `body` góp ý không bị che.
- **Khoá có thời hạn** (1/7/30 ngày/vĩnh viễn, lý do bắt buộc): huỷ mọi phiên, chặn đăng nhập lại, ẩn bình luận/chiến báo/thống kê/ảnh khỏi API công khai, hết hạn hoặc mở khoá thì hiện lại. Chặn ở guard theo request (`deps.now()`) và 4 trigger D1 `before insert` (`session`, `uploads`, `battle_reports`, `scan_samples`, đồng hồ DB). Hook Better Auth `session.create.before` trả `ACCOUNT_BANNED`/`ACCOUNT_UNAVAILABLE` kèm token HMAC; `GET /api/ban-notice?token=` trả lý do cho thông báo ở trang (không đưa lý do qua URL). Khoá chen giữa hook và `insert session` làm lần đăng nhập đó trả 500 một lần (trigger chặn, 0 phiên), lần sau nhận thông báo khoá.
- **Xoá tài khoản** (chỉ root, gõ lại email; 409 `user_banned` khi đang khoá): đánh dấu đang xoá + huỷ phiên, xoá ảnh R2 báo cáo/soi đội (giữ ảnh bài viết, chuyển cho root), `posts.author_id` và `feedback.user_id`/`email` về null (góp ý giữ lại ẩn danh), xoá user (cascade); thử lại được sau `delete_incomplete`.
- **Nhật ký quản trị** `admin_audit` + khu Nhật ký (chỉ root) + `GET /api/admin/audit`: mỗi thao tác ghi có một dòng (ai, hành động, đối tượng, `subject_user_id`, lý do, `ok`/`partial`/`failed`), ghi chung batch D1 với thay đổi; xoá ghi trước câu `DELETE`. Không lưu secret, body thô hay email đầy đủ. Giới hạn: nếu D1 hỏng sau khi R2/KV đã đổi thì dòng `failed`/`partial` có thể mất.
- `user.last_seen_at` (ghi ≤ 1 lần/10 phút). Migration `0006_user_admin.sql`; `community-worker/rollback/0007_drop_user_block_triggers.sql` (không nằm trong `migrations/`) gỡ 4 trigger khi rollback.
- Docs: mục "Vai trò và người dùng" trong `docs/community-worker.md` (ma trận quyền, khoá, guard/trigger, thông báo, xoá, nhật ký, deploy/rollback).

### Changed

- `requireAdmin`/`isAdmin` bị thay bằng `requireStaff`/`requireRoot` và `role`; đổi client và Worker phải đi cùng nhau (client mới cần `role`, client cũ cần `isAdmin`), nên rollback phải khớp phiên bản Pages + Worker.
- Ảnh chiến báo đã duyệt đổi `Cache-Control` từ `public, max-age=3600` sang `public, no-cache` + ETag (304), để ảnh của user bị khoá biến mất ngay.
- Thông báo đăng nhập bị khoá do server xác nhận qua token; URL sạch `error`/`error_description` sau khi đọc.
- `src/lib/public-artifact-manifest.mjs`: thêm `js/community-admin-users.js`.

### Tests

- community-worker vitest: `permissions`, `users`, `visibility`, `audit`, `moderation`, `auth-ban` (Better Auth thật trên D1 giả, Google giả lập; race, trigger, ban-notice). E2E: vai trò KDV/root, hộp thoại khoá/xoá, nhật ký, thông báo khoá, `/zh/quan-tri/`, 390 px. Smoke `wrangler dev` + `wrangler pages dev` với session seed; **chưa thử đăng nhập Google thật**. Trigger và `rollback/0007` đã thử trên D1 cục bộ.
## 2026-10-15 (SEO cho AI: nội dung đội và Tra cứu dựng sẵn, trang riêng từng mục, JSON-LD, llms)

### Added

- **Trang riêng từng mục Tra cứu** `/tra-cuu/<nhóm>/<slug>/` và `/zh/…`: 886 mục × 2 = 1772 trang, hồ sơ đầy đủ dựng lúc build, title/description riêng, canonical, hreflang vi/zh và link quay lại trang nhóm. Trang không nạp `app.js` và không tải dữ liệu; `js/lookup-item-page.js` chỉ gắn chân dung và nút phiên bản hiệu ứng (mọi phiên bản có sẵn trong HTML, mỗi panel mở bằng nhãn phiên bản của nó; có JavaScript thì bản cũ `hidden` và nhãn nhường cho nút, không JavaScript thì CSS hiện mọi bản kèm nhãn và ẩn nút), dùng hai module không phụ thuộc mới `js/lookup-effect-panels.js`, `js/http-source-url.js`. Route `src/pages/{,zh/}tra-cuu/[group]/[slug].astro`, `src/lib/lookup-item-pages.ts`, `src/components/pages/LookupItemPage.astro`.
- **Ledger slug Tra cứu đóng băng** `pipeline/lookup-route-handles.json` (`python3 -m pipeline.lookup_route_handles --write|--check`, mẫu ledger handle đội): slug gán một lần theo mã (trùng trong nhóm thì `-2`, `-3`…; corpus hiện tại không trùng), đổi tên giữ slug, mã rời corpus chuyển sang `retired` và vẫn giữ chỗ slug, mã quay lại nhận slug cũ; `handlesSha256` chặn sửa tay; pin `generationId` Tra cứu và hash `books-dict`. Loader `src/lib/lookup-detail-routes.ts` kiểm ledger lúc build. Trình duyệt suy slug từ hậu tố mã (`lookupDerivedSlug`), chỉ ngoại lệ của ledger được `SiteLayout` nhúng (`#lookup-route-handles`, hiện `{}`). Chạy lại `--write` mỗi khi generation Tra cứu hoặc `books-dict.json` đổi.
- **JSON-LD** (`src/lib/structured-data.ts`): trang chi tiết đội `WebPage` (`about` = tướng có trang riêng, tên đúng như trang hiển thị), trang nhóm `CollectionPage` + `ItemList` đủ mục, trang riêng `ItemPage` (`url`, `inLanguage`, `isPartOf` `VideoGame` `三国志·战略版`) có `mainEntity` là `Thing` (tướng, trang bị, công trình, cải tạo binh chủng) hoặc `DefinedTerm` (chiến pháp, binh thư, quân sư); mọi trang kèm `BreadcrumbList`. Bản Việt chỉ khai `alternateName` chữ Hán khi trang hiện chữ Hán; bản Trung không khai tên Việt.
- **Bộ llms từ một hàm sinh** `llmsDocuments()` (`src/lib/llms-documents.ts`): `/llms/doi-chuan/<mùa>.txt` (Đội chuẩn vượt 300 KB nên tách theo mùa, theo thứ tự registry mùa), `/llms/doi-khac.txt`, `/llms/cung-ton.txt`, `/llms/khai-hoang.txt`, `/llms/tra-cuu/<nhóm>.txt` ×7 và `/llms-full.txt` (nối các file con theo thứ tự cố định). Mỗi mục là `treeToText` (mới, `js/view-tree.js`) của đúng cây mà trang HTML dựng từ, mở bằng dòng link trang riêng; Cùng Tồn không có trang riêng nên mỗi mùa một mục link `/cung-ton/?scenario=…`. `/llms.txt` thêm "Tra cứu theo nhóm" và "Toàn văn chữ thuần theo mục"; route, `llms.txt` và allowlist verifier lấy danh sách file từ cùng hàm. `public/_headers` thêm `/llms-full.txt`, `/llms/*`.
- `scripts/report-zh-gaps.mjs` (`--check` để so, chạy tay): liệt kê mục Tra cứu mà hồ sơ zh bỏ phần chỉ có chữ Việt (`lookupProfile(...).viOnly`) và phần bị thiếu, ghi `plans/261015-1658-seo-ai-render-san/reports/zh-gaps.md` (570/886 mục). `test:dist` chỉ kiểm bất biến (mỗi mục thiếu nêu được phần thiếu, báo cáo sinh từ dữ liệu hiện tại có dòng cho từng mục), không so với file trong thư mục kế hoạch. Không bổ sung dữ liệu zh.

### Changed

- **Builder nội dung đội trả cây view.** `js/recommended-reference-render.js` (thẻ, bảng, nhóm Tier, thân chi tiết Đội chuẩn/Đội khác, thẻ Cùng Tồn) và `js/render.js` (`t`, `svgTree`, `iconTree`, `seasonCoexistGroup`, `khaihoangTableTree`, `khaihoangDetailTrees`) không chạm `document`, nhận `locale` tường minh; build gọi `treeToHtml`, client gọi `treeToDom` rồi gắn sự kiện (chip chiến pháp mang `data-tactic-search` thay closure `onTag`). `js/i18n.js` thêm `withLocale` để build dựng vi/zh trong cùng tiến trình; `treeToDom` tạo SVG bằng `createElementNS`.
- **Trang chi tiết đội dựng sẵn**: 3098 trang (Đội chuẩn 1366, Đội khác 166, Khai hoang 17 × vi/zh) có tướng, chiến pháp, binh thư, ghi chú trong HTML (`src/lib/team-ssr.ts`, `#team-detail-body[data-prerendered]`); bỏ "Đang tải chi tiết…" và noscript "cần JavaScript" (noscript chỉ còn ở ba trang công cụ). Trang mặc định không tải dữ liệu; `?variant=` của Đội khác/Khai hoang ẩn thân dựng sẵn rồi tải, xác minh, dựng như cũ; Khai hoang tải dữ liệu ở lần bấm chip cấu hình đầu, dựng theo `variant` của URL lúc tải xong (lần bấm sau cùng thắng), tải lỗi thì giữ thân dựng sẵn, URL về mặc định và chỉ báo lỗi ở dòng trạng thái. Đường tải/dựng lại client của Đội chuẩn bị gỡ.
- **Trang danh sách đội dựng sẵn** (`src/lib/team-section-ssr.js`, cùng hàm chọn mặc định với client): Đội chuẩn/Đội khác 60 đội đầu của mùa mặc định, Cùng Tồn nhóm đầu của mùa mới nhất, Khai hoang cả trang; mỗi đội 3 tướng + link chi tiết. Client chỉ nhận lại DOM khi `data-ssr-source` khớp pin trang và `data-ssr-signature` khớp trạng thái đầu, lệch thì dựng lại; nút cần sự kiện ra HTML `disabled` tới khi gắn xong. Trang mở ở trạng thái khác mặc định (khóa `SECTION_QUERY_KEYS` trong URL, kiểu xem đã lưu Thẻ gọn/Bảng, lựa chọn Khai hoang khôi phục từ snapshot quay lại) thì script inline sau mount gắn `data-ssr-stale` và CSS ẩn danh sách (giữ chỗ) tới khi `js/app.js` dựng xong hoặc boot lỗi, không để danh sách sai mùa/bộ lọc hiện và bấm được trong lúc tải. Sidebar lọc, chọn mùa, "Xem thêm" vẫn do client dựng.
- **Trang nhóm Tra cứu dựng đủ mọi mục** (202 / 406 / 114 / 68 / 39 / 41 / 16) thay vì 60 mục đầu: mục sau trang đầu mang `data-lookup-later`, CSS chỉ ẩn khi `html[data-lookup-js]`; không JavaScript thì hiện đủ và ẩn hàng "Xem thêm". Hồ sơ tướng/chiến pháp/binh thư thành cây view (`createProfileRenderer` → `renderProfile` cho hộp thoại, `profilePageTree` cho trang riêng); bốn nhóm catalog dùng `masterDetailTree(…, {page: true})`. Nhãn dịch đóng băng lúc nạp module (`lookup-detail.js`, `unified-lookup.js`) chuyển thành hàm.
- **Link Tra cứu là path**: thẻ, hàng, mục danh sách, link quan hệ và ô chiến pháp/binh thư của trang đội trỏ `/tra-cuu/<nhóm>/<slug>/` (`lookupItemPath`/`lookupHref` của `js/lookup-ids.js`); trang đội không còn `?id=`. Trên trang nhóm, click thường vẫn mở hộp thoại/panel bằng `?id=`, Ctrl/Cmd+click mở trang riêng; `?id=` cũ vẫn mở hộp thoại; mã không có trang riêng (đặc kỹ trang bị) lùi về `?id=`.
- Sitemap 3140 → 4912 URL (thêm trang riêng Tra cứu từ `lookupDetailRoutes()`); build 4917 trang.
- `scripts/verify-astro-dist.mjs`: kiểm thân dựng sẵn của trang chi tiết và bốn trang mục đội (không chữ chờ/JavaScript, đúng một `h1`, `data-ssr-source` khớp pin), tập mã trang nhóm đúng corpus, trang riêng khớp ledger (canonical, title/description duy nhất, hồ sơ, một `h1`, link quay lại, không nạp `app.js`), bảng ngoại lệ slug khớp ledger, bộ llms đúng byte với hàm sinh và mọi link `llms.txt` có file.
- Bản dịch: hash nguồn và `concreteInventorySha256` cập nhật; +12 obligation `authored-vi` `ui:lookup-item/*`, gỡ `ui:route-recommended/noscript`, `ui:route-legacy/noscript`; baseline 56826 → 56836 location. `LookupItemPage.astro`, `lookup-item-pages.ts`, `src/pages/tra-cuu/[group]/[slug].astro` vào `sourceFiles`. Publish generation Đội chuẩn `5d9358db…` (prune `ff7b77eb…` và các generation trung gian), re-pin `pipeline/team-route-handles.json`; generation Tra cứu không đổi. `js/i18n.js` đổi nên `WORKFLOW_BUILD_ID` MCP sinh lại.

### Tests

- Node: `team-view-trees` (builder đội chạy trong Node không `document`, vi + zh, dữ liệu thật), `team-section-ssr`, `lookup-profile-trees`, `lookup-detail-routes` (luật slug Python = JS trên mọi tên corpus, ledger sửa tay/retired), `lookup-item-page-deps` (trần module/byte của trang riêng), `view-tree` (`createElementNS`, `treeToText`); dist: `astro-dist-contract` (thân dựng sẵn, trang nhóm đủ mục, 1772 trang riêng, sitemap 4912) và `seo-dist-contract` mới trong `npm run test:dist` (link path, JSON-LD, llms, zh-gaps).
- Python: `tests/test_lookup_route_handles.py` (cấp slug, va chạm, `--check`, retire/giữ chỗ/khôi phục, từ chối ledger sửa tay).
- E2E: `team-ssr-nojs`, `team-ssr-adopt`, `team-ssr-parity` (DOM nhận lại = DOM client dựng), `team-ssr-detail-states`, `lookup-item-pages`; spec cũ đổi theo hành vi chủ động thay đổi (link trang riêng, chờ `data-boot` trước khi thao tác lọc, đường `?variant=` cho test tải/fail-closed).

## 2026-10-15 (Thiết kế lại khu Quản trị theo artboard Admin*)

### Changed

- **`/quan-tri/` và `/zh/quan-tri/` dựng theo 12 artboard `Admin*`** (`docs/design/so-binh-phap/project/`): đầu trang có nhãn caps, h1 serif và thẻ tài khoản quản trị; hàng tab thay bằng cột điều hướng trái dính đầu (≤960px thành hàng chip cuộn ngang); mỗi khu là một `<section>` có h2 + mô tả + nút, mở bằng link hash (`#chien-bao`, `#bai-viet`, `#binh-luan`, `#gop-y`, `#soi-doi`, `#ai`) nên link thẳng và nút Back dùng được. Chiến báo: ô ảnh 280×176, form từ chối nền đỏ nhạt có textarea. Bài viết: bảng (mobile thành thẻ), trình soạn có lưới ô nhập, thẻ ảnh bìa, Markdown + xem trước 2 cột (mobile công tắc Soạn / Xem trước), FAQ, thanh Lưu nháp/Xuất bản dính đáy. Góp ý: badge màu theo loại/trạng thái, mục đã xử lý mờ. AI: thẻ nhà cung cấp có số thứ tự failover, nút lên/xuống dạng icon, thẻ đang sửa viền son; Thêm/Lưu ở đầu khu; mỗi tính năng là một thẻ. Không đổi API hay hành vi lưu.
- CSS mới dùng class `adm-*` và 13 token chữ, 4 token kích thước, `--shadow-dock` thêm vào `tokens.json`; bỏ CSS tab/hàng cũ (`cm-tab*`, `cm-admin-*`, `cm-post-*`, `cm-ai-*`, `cm-faq*`, `cm-markdown*`, `cm-cover*`, `cm-field-grid`, `cm-check`). `reportSummary` nhận `caption` (dòng chú thích cạnh nhãn kết quả, chỉ khu quản trị dùng).
- **Số việc chờ** (`GET /api/admin/counts`, community-worker): badge trên điều hướng cho Duyệt chiến báo (chờ duyệt), Bài viết (bản nháp), Góp ý (chưa xử lý), Soi đội (ảnh chờ duyệt) — ẩn khi bằng 0, link đang chọn đổi sang viên hồng như artboard; khu Góp ý có dòng "x góp ý chưa xử lý · y đã xử lý". Đếm lại sau mỗi lần duyệt/từ chối, đổi trạng thái góp ý, lưu/xuất bản/xoá bài. Deploy worker trước site để badge hiện (worker cũ trả 404 thì badge chỉ không hiện).

### Fixed

- Điều hướng quản trị: Back về URL không hash khôi phục khu Duyệt chiến báo; anchor bỏ qua điều hướng vẫn giữ khu đang mở. Hàng chip mobile giữ mục đang chọn trong vùng nhìn thấy khi badge số chờ hoặc font tải xong.
- Tiêu đề bài viết dài không có dấu cách tự xuống dòng trong thẻ mobile, không làm toàn trang tràn ngang.

## 2026-10-15 (Nhãn chỉ số/binh chủng cho MCP, đoán tên gần có điều kiện)

### Added

- **`fieldLabels` trong `tqccl_get_entity`** (overview): nhãn theo locale cho khoá của `profile.stats` và `profile.troopApt` (vd `thuan` → "Khiên binh"/"盾兵"), chỉ cho khoá có trong hồ sơ. Trước đây agent chỉ thấy khoá thô và đã dịch `thuan` thành "Thuỷ binh" (Dewee R4). Nhãn lấy từ `js/lookup-field-labels.js`, nguồn chung với trang Tra cứu (`js/lookup-detail.js` dùng lại); bản dịch hiển thị đã publish lại (generation `374b8dc2…`).
- **`similarNames[].likely`** trong `tqccl_search`: đánh dấu mục duy nhất cùng loại mà mọi từ có trong tên gõ (bỏ qua dấu; sai một chữ cái chỉ ở từ ≥4 chữ) và phủ đủ số từ của tên gõ trừ tối đa một — tức người dùng gõ thừa một từ, đảo thứ tự hay gõ sai. Ví dụ: "Hổ Báo Thiết Kỵ" → Hổ Báo Kỵ, "Mưu Kế Liên Hoàn"/"Liên Hoàng Kế" → Liên Hoàn Kế; "Thiên Chi Kiếm" (Ỷ Thiên Kiếm thừa chữ "Ỷ") và "Phong Hỏa Liên Thiên" không có mục `likely`. Mục `likely` đứng đầu danh sách.
- **`refNames` trong `tqccl_get_entity`**: tên hiển thị theo locale của mọi ID thực thể có thật nhắc trong `profile` (overview) hoặc `items` (section), vd `selfTacticId: "tactic:thua-thien-tinh-the"` → "Thừa Thiên Tĩnh Thế". Trước đây tool chỉ trả ID nên agent tự dựng tên và viết sai ("Thừa Thiên Thừa Tộ", Dewee R5 câu 1).
- **`build` trong `tqccl_get_team` ở mọi section khác overview** (guide, notes, variants): `{ref, name, heroes}` của chính đội đó, giống `team.heroes` ở overview. Dewee R5b câu 17: agent chỉ đọc section guide, lấy build từ danh sách `tqccl_find_teams` (17 đội Khai hoang trong một khối) và ghép nhầm "Phong Thi Trận" của đội Chu Thái sang Gia Cát Khác.
- **`innateHeroIds` trong `tqccl_get_entity`** (chiến pháp): ID các tướng mang chiến pháp đó làm chiến pháp tự có, tên nằm trong `refNames`. Suy ngược từ hồ sơ tướng: `lookup.selfTacticId`, không có thì tên Hán khớp đúng một chiến pháp (`js/lookup-innate-holders.js`, dùng chung với trang Tra cứu). Dewee 2026-10-15: `tactic:thua-thien-tinh-the` không ghi `sourceHeroCn` nên agent trả lời "dữ liệu không ghi tướng sở hữu", dù SP Tào Tháo trỏ tới nó. 129/141 chiến pháp tự có nay có tướng (35/39 chiến pháp thiếu `sourceHeroCn`).

### Changed

- **Skill `tqccl-lookup`, tên không có trong cẩm nang** (user chốt 2026-10-15 sau debate `next-steps-1/guess`): vẫn mở đầu "không tìm thấy trong dữ liệu cẩm nang" và nêu `similarNames` là tên gần; chỉ mục `likely: true` đúng loại user hỏi mới được đoán và đưa chi tiết — nói là phỏng đoán, chi tiết mang tên của mục đó, không trả lời như thể hai tên là một, kết thúc bằng câu hỏi xác nhận; không áp cho bản SP/CO/base của tên có thật. Rule `lookup-missing-is-not-empty` lên revision 4.
- **Skill `tqccl-coexist-team-builder`** (user chốt sau R5 câu 21): thuộc tính tướng/chiến pháp (thích tính binh chủng, phe, sao, hiệu ứng) chỉ nêu khi lấy từ kết quả tool trong phiên — gọi `tqccl_get_entity` hoặc bỏ qua; `tqccl_get_entity` vào tool surface của skill. Rule `coexist-project-data-first` lên revision 2.
- **Skill `tqccl-lookup`**: build của một đội chỉ lấy từ `tqccl_get_team` của đúng đội đó, không từ danh sách `tqccl_find_teams`. Rule `lookup-khai-hoang-exact` lên revision 2.

### Fixed

- **Gợi ý đội từ kho: nút "Dùng món này" luôn bị vô hiệu**: `el()` gán `disabled="false"` khi chưa chạm giới hạn thay món, và thuộc tính có mặt là đủ để khoá nút. Nay chỉ gắn `disabled` khi `limitReached`. Bản dịch hiển thị publish lại (generation `e079390c…`).
- **Tra cứu, hồ sơ chiến pháp, cột "Cách nhận"**: thẻ tướng "Tự mang" lấy từ cùng quy tắc với hồ sơ tướng, nên tướng chỉ khớp qua tên Hán chiến pháp tự có (vd Tiểu Kiều → Thiên Hương) cũng hiện. Trước đây cột này chỉ dò `selfTacticId`. Bản dịch hiển thị publish lại (generation `989c9919…`).
- **Release MCP Worker fail oan ngay sau khi đổi deployment**: edge còn trả xen kẽ version cũ một lúc, kể cả cho request có Version Override. Run `38743557129` qua smoke rồi fail ở `release:stateless-get` sau promote và rollback; run `38754775623` fail ngay ở smoke (`release:invalid-protocol`) và restore prior; run `38784835089` qua smoke, promote rồi vẫn fail `release:invalid-protocol` sau 5 response đúng liên tiếp (~5,5 giây) và rollback. Driver nay chờ, trước smoke có override, trước mỗi lần verify production và trước khi đọc lại prior trong rollback rehearsal, tới khi có ít nhất 5 response `405` liên tiếp mang đúng `TQCCL-MCP-Worker-Version` kéo dài ≥ 20 giây (tối đa 120 giây, cùng scheduler `1.100 ms`; response `429` không tính dù có header). Evidence ghi thêm `settles` và `lastObservation` (status + loại header của response cuối verifier nhận) để lần fail sau chỉ ra nguyên nhân (`scripts/await-served-version.ts`, `onResponse` của `verifyRelease`).
- **Release MCP Worker để lại candidate `0%` khi POST deployment lỗi** (run `38762022539`): Cloudflare đã tạo deployment smoke nhưng response bị coi là lỗi, lần đọc lại ngay sau vẫn thấy prior nên controller kết luận "prior không đổi" và thoát, không dọn. Controller nay đọc lại có chờ (0–15 giây, ~30 giây tổng) tới khi thấy deployment khác bản trước mutation, cho mọi POST (smoke, promote, restore, rollback); evidence ghi `mutationErrors` với mã lý do cố định từ `CloudflareDeploymentError.reason`. Deployment smoke treo được dọn tay bằng `wrangler versions deploy 1e1b1191…@100%` (2026-10-15 17:58 UTC).

## 2026-10-10 (Tra cứu: tên gần khi không khớp, chỉ dữ liệu cẩm nang)

### Added

- **`similarNames` trong `tqccl_search`** (debate `lookup-miss-1/suggest`): khi `total` là 0, trả tối đa 5 mục catalog `{entityId, kind, displayName, pagePath}` có chung ít nhất 2 từ với truy vấn (sau bỏ dấu; chữ Hán tính từng chữ), xếp theo số từ chung, số từ đúng dấu, rồi độ trùng. `total` vẫn 0, `items` vẫn rỗng; không đủ gần thì không có trường này; không gợi ý đội; không kèm tướng sở hữu. Lõi ở `similarCatalog` (`mcp-worker/src/data/publication-projection.ts`). `tqccl_normalize_entities` dùng cùng lõi cho `candidates` của tên `unknown` khi không có khớp một phần. Website Tra cứu không đổi.

### Changed

- **Skill `tqccl-lookup`** (debate `lookup-miss-1/noweb`): chỉ dùng dữ liệu cẩm nang, không web search/fetch; không có thì nói "không tìm thấy trong dữ liệu cẩm nang"; `similarNames` chỉ được nêu là tên gần, không bao giờ là món được hỏi; cần nguồn ngoài thì đề nghị chuyển research. Rule `lookup-missing-is-not-empty` lên revision 2; mô tả skill thêm "Handbook only, no web."

## 2026-10-09 (Sau đo Dewee R2: hạn mức research, skill coexist, đội tranh tài nguyên)

### Changed

- **Hạn mức skill `tqccl-research`** (user chốt sau debate `research-budget-1`): một ledger/topic với hai hạn mức — nguồn ngoài ≤5 (web, browser, media, child agent, MCP/API khác) và MCP TQCCL ≤5 (playbook ≤1, tool TQCCL khác ≤4, kể cả retry). Trước đây lượt MCP TQCCL remote ăn vào 5 lượt chung. Rule `shared-research-budget`, `budget-counts-all-external-ops`, `budget-report-ledger`, `research-playbook-once-per-topic` lên revision 2.
- **Skill `tqccl-coexist-team-builder`**: chưa có kho thì chỉ hỏi kho; normalize xong phải dừng chờ xác nhận ở lượt riêng rồi mới recommend; báo đủ portfolio, đội tranh tài nguyên, đội thiếu món; món bù chỉ từ `substitutes[]` trong kho. Rule `known-roster`, `review-canonical-state`, `coexist-show-duplicate-tactics`, `coexist-substitution-weaker-variant` lên revision 2.
- **Skill `tqccl-lookup`**: tên đầy đủ không ra kết quả thì thử tối đa 2 lần nữa (tên Hán, sửa dấu/khoảng trắng) rồi kết luận không có trong cẩm nang (Dewee R2b case 11 gọi `tqccl_search` 16 lần). Skill coexist gửi cả kho một lần bằng `observedText`, không search từng món.

### Added

- **`conflictedTeams`** trong kết quả `recommendRoster` (engine dùng chung `js/team-recommend-engine.js`) và `tqccl_recommend_teams`: đội đủ kho khi đứng riêng nhưng không vào danh sách vì dùng chung tướng/chiến pháp với đội đã chọn, kèm món tranh chấp và đội đang giữ. Trước đây các đội này chỉ nằm trong `diagnostics.prunedCandidates` nội bộ nên agent ghi "0 xung đột" (Dewee R2 case 18). Đội bị loại chỉ vì hết chỗ không vào danh sách này. Website chưa hiển thị trường mới.
- **`tqccl_normalize_entities` tự tra tên.** Observation chỉ có `observedText`/`displayName` (không `canonicalId`, `candidates`, `reviewRequired`) được tra bằng lõi search của trang Tra cứu, chỉ nhận khớp đúng tên: một mục → gán `canonicalId`; tên bản thường mà tộc còn bản 40Y/SP/CO, hoặc nhiều mục cùng tên → `ambiguous` kèm mọi bản; không khớp → `unknown` kèm tối đa 5 gợi ý khớp một phần. Trước đây observation thiếu `canonicalId` luôn ra `unknown`, nên agent phải search từng tướng/chiến pháp (Dewee R2b case 18 lượt 1: 2 normalize hỏng + 16 search). Snapshot v1/v2 (không có publication) gửi tên thì trả `CAPABILITY_UNAVAILABLE`.

## 2026-10-08 (MCP + skill: snapshot v3, bề mặt 7 tool P*, knowledge dataset, skill làm lại — CHƯA deploy)

### Changed

- **Snapshot manifest v3** = artifact v2 + publication projection (catalog/reference/recommend read model). v1/v2 vẫn đọc được nhưng catalog/reference/recommend trả `CAPABILITY_UNAVAILABLE` (không bao giờ là mảng rỗng); identity v1/v2 giữ nguyên. Hợp đồng ở `mcp-worker/src/data/artifact-contracts.ts`.
- **Bảy tool P\***: `tqccl_get_playbook`, `tqccl_search`, `tqccl_get_entity`, `tqccl_find_teams`, `tqccl_get_team`, `tqccl_normalize_entities`, `tqccl_recommend_teams`. **Tám tool cũ bị xoá, không alias** (`tqccl_get_data_version`, `tqccl_match_team`, `tqccl_recommend_team`, `tqccl_recommend_coexist`, `tqccl_suggest_replacements`, cùng `tqccl_search`/`tqccl_get_team`/`tqccl_normalize_entities` bản schema cũ); `recommendation-service` và `season-reference-projection` bị gỡ. Schema thuộc `mcp-worker/src/research/research-contracts.ts` (không sao chép vào tài liệu). `tqccl_recommend_teams` gọi đúng `recommendRoster` của trang Gợi ý kho (kết quả `basis:"source-reference-fit"`, `rulesetVerified:false`).
- **CLI**: alias `playbook, search, entity, find-teams, team, normalize, recommend` (bảng `CLI_ALIASES` trong `mcp-worker/src/cli.ts`) cộng lệnh chỉ-CLI `search-rules`.
- **`tools/list` gọn dưới 90 KiB** (output schema bỏ mô tả field lồng, error envelope phẳng dùng chung) nên `TQCCL_MCP_MAX_RESULT_BYTES` giữ 98304; `content[0].text` là JSON tương đương `structuredContent`, trần mỗi kết quả 42 KiB.
- **`tqccl_normalize_entities` không còn `INTERNAL_ERROR` khi agent gửi tướng thiếu `familyId`** (lỗi có từ trước, lộ ra khi đo R0 trên Dewee `tra`): server suy `hero-family:` từ `canonicalId` trong heroes-dict. `canonicalId` tướng không có trong snapshot hoặc `familyId` lệch trả `INVALID_REQUEST` kèm field.

### Added

- **Knowledge dataset** canonical tại `agent-knowledge/` (rules, aliases, workflows, schemas); Worker nhận qua module sinh `mcp-worker/src/generated/knowledge-bundle.ts` từ `mcp-worker/scripts/generate-knowledge-bundle.ts` (`knowledgeVersion` tách khỏi `workflowVersion`). Playbook trả version/capability/luật bắt buộc; `tqccl_search_rules` chỉ là lõi knowledge + CLI, không phải MCP tool.
- **Skill** (`.agents/skills/`): thêm `tqccl-lookup`; làm lại `tqccl-coexist-team-builder` và `tqccl-research` (thêm `evals/`); gỡ helper `scripts/list_candidate_teams.py`.

### Deploy / consumer (chưa thực hiện)

- **Chưa deploy production; Dewee R0–R2 chưa chạy.** Chia Release 1 / Release 2 là vấn đề lịch deploy (xem `plans/260927-1727-mcp-skill-redesign/phase-04-integration.md`), không phải hợp đồng runtime.
- Đổi catalog nên consumer phải reconnect và refresh `tools/list` (Dewee: [dewee#887](https://github.com/nextlevelbuilder/dewee/issues/887)), đổi grant/service key sang tên mới. Rollback: exact Worker version trước đó (code + data cùng lúc). Consumer (GoClaw/Dewee) sở hữu skill/grant/rollout phía họ; hợp đồng ở [goclaw-mcp-skill-handoff.md](goclaw-mcp-skill-handoff.md).
- Tài liệu cập nhật: `docs/goclaw-mcp-skill-handoff.md`, `docs/mcp-research-server.md`, `docs/unified-lookup.md`, `README.md`.

## 2026-10-08 (Gợi ý đội từ kho: sửa adapter dùng chung `recommendRoster` trước khi nối MCP)

### Fixed

Sửa tám lỗi audit ở `js/roster-season-candidates.js`, `js/team-recommend-engine.js`, `js/roster-scan-state.js`, `js/roster-recommend-ui.js` (website và `tqccl_recommend_teams` dùng chung `recommendRoster`):

1. **Cắt pool 60/80 trước khi kiểm kho.** Engine lọc theo kho trước, không cắt số lượng trước khi kiểm; thêm option `poolLimit` (mặc định 60) chỉ giới hạn DFS fullBox, còn bước tham lam dự phòng luôn xét TOÀN danh sách đã qua kiểm kho (không bịa `seasonContext` để né giới hạn). Probe pk-s26 Meta và probe >80 ứng viên: trước đây 0 đội mùa, nay đủ.
2. **Loại đội cũ quá tay.** Đội cũ chỉ bị loại khi trùng bộ 3 tướng với đội mùa ĐÃ CHỌN (`season.addTeams`), không phải với mọi đội mùa.
3. **Món bù không kiểm luật đội** (tối đa 1 trận pháp, 1 binh chủng, binh chủng phải hợp loại binh; suy từ `type`/`troopFit` của `data/tactics.json`). Kiểm cả ở gợi ý (`analyzeTacticSubstitutes`) lẫn ở engine với món bù đã chọn (trạng thái riêng `incompatible`, mảng `incompatibleTeams`, không gộp vào `blockedStrongTeams`). Luật chỉ áp cho món bù do người dùng chọn: 46/1317 đội nguồn tự lệch luật loại binh nên dữ liệu gốc không bị kiểm.
4. **Thiếu `unitTypesRaw`** (48/1336 cấu hình): đội mùa mang `unitType` (và `unitTypesRaw`), rỗng thì không gợi ý và không nhận binh chủng nào (`troop-unit-unknown`).
5. **Món bù đã chọn** tính vào tổ hợp cuối của đội (`finalTeamTactics`); UI truyền `team` + ô thay vì danh sách tên gốc.
6. **Món bù thứ 21 không còn bị bỏ âm thầm:** `setTacticOverride` từ chối ô mới khi đầy `MAX_TACTIC_OVERRIDES` (20), `tacticOverrideBlocked` để UI báo và vô hiệu nút.
7. **Ô chiến pháp chưa đối chiếu với từ điển** (vd. `御敵屏障` ở `s28-wutugu-huangma`): giữ tên Việt dự phòng của nguồn, `unresolved: true`; đội còn ô này có trạng thái `unreconciled` (kèm `unresolvedTactics`), không bao giờ `build-now`; ô này không bắt buộc sở hữu và không là nguồn món bù.
8. **Nhãn bậc biến thể đã thay:** entry có `variantUnrated` + `originalTier`; UI hiện "Bậc cấu hình gốc: Tx · bản đã thay chưa được đánh giá" (zh: 原配置梯度）; bản đã thay xếp sau đội cùng bậc không bị thay (`rankingTuple[1]`).

### Decided

- Chính sách trộn hai nguồn (ghi ở `recommendRoster`): chốt đội mùa trước, đội cũ chỉ dùng tài nguyên còn lại và xếp sau; KHÔNG bảo đảm số đội tối đa khi trộn.
- Giới hạn phe/truyền thừa và luật theo mùa chưa có dữ liệu: không kiểm, không đoán.

### Tests

- `tests-js/roster-adapter-audit.test.mjs` + `tests-js/fixtures/roster-adapter-fixtures.mjs` (fixture dựng từ bản ghi thật, dùng lại cho parity web = MCP): `s28-wutugu-huangma`, `team-831163`, `team-jyspt`, `team-1imndp3`, `team-epoddo` (thiếu `unitTypesRaw`), probe pk-s26 >60/>80, kiểm ba loại sai bằng 0 trên pk-s24/26/28.
- Cập nhật test đang ghim hành vi cũ: ô lạ là điều kiện, đội cũ bị loại theo mọi đội mùa, cắt món bù thứ 21 (`roster-season-candidates`, `roster-scan-state`).

### Publish

- `workflow-build` sinh lại (adapter và `js/roster-scan-state.js` nằm trong semantic closure nên sửa adapter đổi `workflowVersion`).
- Bản dịch hiển thị publish lại theo `docs/deployment-guide.md`: re-pin sha256 nguồn trong `pipeline/site-localization-policy.json`, generation Recommended mới `9945cf05…` (thay `a973b093…`, đã prune), `data/website-display.json` mới, `pipeline/team-route-handles.json` re-pin generation; `site_localization check --stage public` và `team_route_handles --check` đạt.
- `suggestTacticSubstitutes` bị gỡ; dùng `analyzeTacticSubstitutes(...).substitutes` (khoá chiến pháp nhận cả tên lẫn ID `tactic:` nên chiến pháp của đội đã khoá không bị gợi ý làm món bù).
## 2026-10-07 (Dọn bộ logo)

### Removed

- Xoá `docs/design/brand/logo.svg`, `logo.png`, `logo-dark.png`: không còn chỗ nào dùng. Giữ hai file gốc: `logo-concept-v2.png` (nguồn của `public/logo.png`, `favicon.png`, `og-image.png`) và `logo-dark.svg` (nguồn của `public/logo-cam-nang.svg`).

## 2026-10-07 (Tra cứu tướng: Đánh giá của bản thường bị gắn vào bản SP)

### Fixed

- SGSDeck gắn 評價 của bản thường vào bản SP ở 11 tướng (Quan Vũ, Điển Vi, Hứa Chử, Tuân Úc, Mã Siêu, Hoàng Trung, Hoàng Nguyệt Anh, Pháp Chính, Tôn Kiên, Đổng Trác, Điêu Thuyền): nguồn 評價 là danh sách 遊民星空 ngày 2022-01-24 (tới khoảng S11), các bản SP này ra mắt S13–S25, chiến pháp "rã lấy" là truyền thừa của bản thường và bản thường không có 評價 riêng. Người dùng phát hiện ở SP Tuân Úc ("rã lấy Tứ Diện Sở Ca" là truyền thừa của Tuân Úc thường). Bảng `USAGE_REASSIGNMENTS` của `build_unified_lookup` chuyển 11 đoạn sang hồ sơ bản thường, bản SP không còn mục Đánh giá; chữ nguồn lệch, bản thường đã có 評價 riêng hay mục không dùng làm build dừng. SP Chu Du, SP Gia Cát Lượng, SP Viên Thiệu, SP Quách Gia, SP Chu Tuấn (ra mắt ≤ S11) giữ nguyên.
- 11 mục `lookup.usageVi` đổi `entityId` sang bản thường, chữ giữ nguyên; receipt `lookup-tuong-danh-gia-reassign-20261007`, batch cũ bỏ 11 mục tương ứng. Policy `site-vi-261007-danh-gia-ban-thuong` (chỉ đổi digest inventory). Generation Tra cứu `lookup:29322cab…`, Đội chuẩn `a973b093…` (prune `8a5f4b2c…`), re-pin `pipeline/team-route-handles.json`.

## 2026-10-07 (Tra cứu tướng: Đánh giá giữ/rã thẻ và Cách nhận theo gói)

### Added

- **Hồ sơ tướng có mục Đánh giá và Cách nhận.** 94 tướng hiện lời khuyên giữ/rã/đổi thẻ (`評價`, bản Việt đã duyệt; bản zh hiện chữ Hán nguồn), 126 tướng hiện gói chiêu mộ có thể ra tướng: loại gói · tên gói, có phải tướng lõi không, và tỉ lệ ra tướng lõi/thường **của cả gói** (vd SP Điển Vi: Danh tướng lõi 34%/66%, Sưu tầm thường 36%/64%, Động Như Lôi Đình lõi 41%/59%, PK Danh tướng III lõi 47%/53%). Tướng không có dữ liệu ẩn hai mục. Payload tướng thêm `lookup.usageVi`, `lookup.usageZh`, `lookup.cardPacks[]` (`packVi`, `packZh`, `categoryVi`, `categoryZh`, `isCore`, `coreRate`, `nonCoreRate`); `js/lookup-data.js` kiểm hình dạng và tỉ lệ 0–1.
- `pipeline/sgsdeck_source.parse_general_detail` đọc thêm `usage` và `cardPackAppearances` (kiểm tier `core`/`non-core`, tỉ lệ 0–1, gói thuộc đúng tướng, không trùng); `lore`, ảnh vẫn bỏ.
- **`pipeline/sgsdeck-guide.json`** (mới): bảng 16 gói + guide của cả 202 tướng, gắn `snapshotManifestHash` của `data/sgsdeck/manifest.json`. Dựng bằng `python3 -m pipeline.build_sgsdeck_catalog --cache pipeline/sgsdeck-cache --guide-only` từ đúng cache đã dựng snapshot; `query_sgsdeck_catalog.validate_guide_document` kiểm schema, binding và phủ đủ tướng. Guide nằm ngoài snapshot vì byte snapshot bị `pipeline/lookup-identity.json` pin, mà file đó là nguồn glossary của gate bản dịch (đổi là stale toàn bộ review receipt).
- `build_unified_lookup` capture guide cạnh registry (`inputHashes.guide`), dịch tên gói/loại gói bằng bảng `CARD_PACKS`/`CARD_PACK_CATEGORIES` (gói lạ làm build dừng), ghi ledger `guide.usage`/`guide.cardPacks[…]`.
- Bản dịch: 94 mục `lookup.usageVi` duyệt theo `plans/reports/translation-review-261007-tuong-danh-gia-cach-nhan.md`, receipt `lookup-tuong-danh-gia-20261007`; 5 nhãn UI `ui:lookup/hero-usage`, `hero-card-packs`, `hero-card-pack-core`, `hero-card-pack-regular`, `hero-card-pack-rates` (authored-vi). Policy `site-vi-261007-tuong-danh-gia-cach-nhan`, baseline 56727 → 56826 location; re-pin `js/lookup-data.js`, `js/lookup-detail.js`, `js/lookup-profile.js`.
- Promote transaction `site-vi-261007-tuong-guide` (`lookup:8878e4fc…`, chỉ `heroes-dict.json` đổi); publish generation Đội chuẩn `8a5f4b2c…`, re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` sinh lại vì `js/lookup-data.js` đổi. Generation `5a4a1e2b…` chưa prune.

### Tests

- `tests/test_sgsdeck_source.py`, `tests/test_build_sgsdeck_catalog.py`, `tests/test_query_sgsdeck_catalog.py`: đọc guide, gói định nghĩa lệch giữa hai tướng bị từ chối, guide dựng không đổi byte snapshot, guide lệch snapshot/gói/tier bị từ chối.
- `tests/test_build_unified_lookup.py`: SP Điển Vi có đủ 4 gói và bản dịch, 94/126 tướng có dữ liệu, ledger guide, gói lạ làm build dừng, validator từ chối usage/gói sai hình dạng.
- `tests-js/lookup-data.test.mjs`, `tests-js/unified-lookup.test.mjs`: bundle từ chối usage một nửa và tỉ lệ ngoài 0–1; hồ sơ bản Việt/zh hiện hai mục, tướng không có dữ liệu ẩn hai mục. Fixture tướng (JS, E2E, MCP) thêm ba trường mới.

## 2026-10-07 (Tra cứu: hiệu ứng binh thư, link binh thư theo tên nguồn)

### Changed

- **Hồ sơ Binh thư có hiệu ứng.** `pipeline/books-han-viet-map.json` thêm `effect` (chữ phồn thể nguồn), `effectViet` (bản dịch đã duyệt, thuật ngữ theo `effectViet` của `tactics.json`) và `effectVersion` (mốc số liệu: 2021-11 cho bốn nhánh gốc, 2024-07 cho 始計/用間 và 6 binh thư điều chỉnh) cho cả 68 binh thư; `build_books_dict` ném lỗi khi thiếu một phần trong ba trường. Hồ sơ bản Việt hiện `effectViet`, bản zh hiện chữ Hán nguồn, kèm dòng **Số liệu theo bản** (`ui:lookup/book-effect-version`). Nguồn và giới hạn: `plans/reports/research-260928-binh-thu-hieu-ung-va-ten-chua-link.md`.
- Sửa tên Hán trong `books-dict`: `出其不意` (là chiến pháp) → `出奇制胜`, `顺应天时` → `顺天应时`, `以武止戈` → `以治击乱` (Lấy Võ Dẹp Loạn, hiệu ứng khớp client VN). Thêm **Chia Lời** (`分利`) và **Tinh Thần Sảng Khoái** (`神清气净`), hết mục `_unresolved` cũ.
- `books-dict` có `sourceNames` (tên nguồn phồn thể/biến thể chữ của chính binh thư) và `excludedSourceNames` (tên của binh thư khác từng bị dịch nhầm sang tên Việt này: `以退為進` ở Dĩ Trực Báo Oán). Trang chi tiết Đội chuẩn tra binh thư theo tên Hán nguồn khi ô có tên nguồn, chỉ dùng tên Việt khi ô không có (nội dung đội gốc): 21 ô `順天應時` và 8 ô `分利` có link, 6 ô `以退為進` thôi trỏ nhầm sang Dĩ Trực Báo Oán. `sourceNames` cũng là khóa tìm của nhóm Binh thư; tên đã là tên nguồn hiện hành không còn hiện thành `旧名`.
- Không sửa `pipeline/recommended-identity-map.json`: đây là nguồn glossary của gate bản dịch, đổi file làm stale toàn bộ review receipt. Vì vậy chữ trên ô Đội chuẩn vẫn giữ bản dịch cũ ("Thuận Thiên Ứng Thời", "Dĩ Trực Báo Oán" cho `以退為進`) và 3 ô `拓濟世救貧` (= `拓·濟貧好施`) chưa có link.
- Bản dịch: policy `site-vi-261006-binh-thu-hieu-ung`, baseline 56726 → 56727 location, re-pin `js/lookup-detail.js` và `js/unified-lookup.js`; publish generation `5a4a1e2b…` (xoá `499c044a…`), re-pin `pipeline/team-route-handles.json`.

### Tests

- `tests/test_build_books_dict.py`: mang trường hiệu ứng/tên nguồn, từ chối hiệu ứng thiếu một phần và tên loại trừ trùng tên nguồn, mọi binh thư đã xuất bản có hiệu ứng, map khớp byte-đối-byte với `books-dict`.
- `tests-js/lookup-ids.test.mjs`: ô có tên Hán nguồn quyết định hồ sơ (bản dịch lệch hay nhầm không dựng link sai), ô chỉ có tên Việt vẫn tra được; `bookSourceAliases` bỏ tên nguồn hiện hành và tên loại trừ. Fixture cũ ghép `以退為進` với Dĩ Trực Báo Oán được thay.
- `tests-js/unified-lookup.test.mjs`: hồ sơ binh thư bản Việt/zh hiện hiệu ứng và phiên bản, mục chưa có hiệu ứng để trạng thái trống, tìm bằng `sourceNames`.

## 2026-10-05 (Tra cứu: Trang bị, Quân sư, Cải tạo binh chủng, Công trình theo thiết kế mới)

### Changed

- **Bốn trang nhóm catalog** (`/tra-cuu/trang-bi/`, `/quan-su/`, `/cai-tao-binh-chung/`, `/cong-trinh/` và `/zh/…`) bỏ lưới thẻ chữ Hán chung và hộp thoại hồ sơ, dùng bố cục danh sách + chi tiết theo artboard `LookupEquipment`/`LookupAdvisors`/`LookupTroops`/`LookupBuildings` (+ `…Mobile`, `…DetailMobile`). Khung đầu trang (tiêu đề, ô tìm, chip bảy nhóm, dòng trạng thái) giữ nguyên; tướng, chiến pháp, binh thư giữ nguyên hộp thoại.
- Mã mới `js/lookup-master.js` (view thuần dựng bằng cây view, dùng chung build và trình duyệt): chip lọc (trang bị: ô + phẩm; quân sư: hệ; cải tạo: binh chủng; công trình: thành chính/mọi thành), thẻ/hàng danh sách, panel chi tiết. Trang bị: thẻ nhuộm theo phẩm, panel có đặc kỹ độc quyền (T0–T3) và danh sách đặc kỹ chung; mã `equipment-special:*` mở trang bị cha với đặc kỹ tô khung, đặc kỹ không có cha mở chi tiết riêng. Quân sư: thẻ ô chữ hệ + mô tả rút, panel Võ tướng/Điểm chiến pháp/Hiệu quả/Cách dùng. Cải tạo binh chủng: danh sách chia khối theo binh chủng, phiên bản hiệu quả (hiện hành/gốc), cây 4 bậc có dấu "Gợi ý" suy từ tên trong 【…】 của `suggestedBuildVi` (`troopSuggestedIds`, không khớp thì không đánh dấu) và thanh gợi ý build. Công trình: bốn ô số liệu, bảng theo cấp, dòng tổng tài nguyên (`buildingTotals`).
- Desktop chọn sẵn mục đầu (chi tiết dựng sẵn lúc build, không cần JS); bấm mục đổi `?id=` (push, Back về mục trước). Từ 1023px trở xuống danh sách một cột và chi tiết là màn riêng có nút quay lại (`data-lookup-detail-open`), focus vào nút quay lại khi mở và về mục đã bấm khi đóng.
- Corpus: nhóm trang bị chỉ còn 114 trang bị (trước đây gộp 90 đặc kỹ thành 204 mục, chip và mục lục giờ ghi 114 đúng artboard); đặc kỹ vẫn tra được theo mã (`byId`) và tên đặc kỹ gắn trang bị là khóa tìm phụ của trang bị đó. **Đổi có chủ ý:** đặc kỹ chung/chưa rõ trang bị cha không còn là kết quả tìm riêng, chỉ xuất hiện trong chi tiết trang bị (danh sách "Đặc kỹ chung có thể rèn") hoặc qua mã.
- Bỏ mã chết của hộp thoại: `lookup-profile.js` không còn dựng cấp công trình, lựa chọn cải tạo, mục con và quan hệ dạng nút cho nhóm catalog (nhánh hồ sơ "nhóm khác" chỉ còn binh thư), xoá `costText` và CSS `.lookup-level*`/`.lookup-option*`/`.lookup-link-chips`. Hồ sơ dữ liệu của các nhóm này trong `lookup-detail.js` (`lookupProfile`) giữ nguyên.
- Cỡ trang theo nhóm (`lookupPageSize`): trang bị 24, quân sư 18, công trình 20, nhóm khác 60; `lookupMoreTrees` nhận cỡ trang.
- Trang Trang bị và Quân sư nhúng sẵn tướng liên quan (`#lookup-owner-heroes`, `{id, viet, chinese, iconUrl}`) để danh sách và chi tiết ghi tên tướng mà vẫn chỉ tải `lookup-catalog.json` lúc vào (hợp đồng "mỗi trang nhóm chỉ tải payload của nhóm mình" giữ nguyên); `LOOKUP_GROUP_PAYLOADS` của hai nhóm này không còn payload hồ sơ.
- Token: nhóm `color.tint` (`--tint-cam|tim|hoa|phong|lam|son` + `-ink`, `--tint-cam-line`, `--tint-tim-line`; có bản tối), `--ink-body`, `--line-3`, `--accent-line`, `--shadow-selected`, `--size-tile-76|panel-420|panel-440|list-280|col-34|col-36`, 27 vai trò chữ `--type-lookup-*`/`--type-chip-count`. Danh mục component thêm `tra-cuu-danh-sach-chi-tiet`, `the-trang-bi`, `the-quan-su`, `hang-danh-sach`, `panel-chi-tiet-tra-cuu`, `khoi-dac-ky`, `cay-cai-tao`, `bang-cap-cong-trinh`. Bảng màu và vai trò chữ cho Tím/Hỏa/Lâm là suy từ chấm lọc của artboard (artboard chỉ vẽ Cam, Phong, Sơn); chữ tối tự suy.
- `node scripts/design-tokens.mjs --check` đang đỏ sẵn ở HEAD vì 5 giá trị thô (`font-weight` 400/600/700, `line-height: 1`): thêm nhóm token `weight` (`--weight-regular|semibold|bold`) và `leading` (`--leading-solid`), thay 5 chỗ đó, và cho `scripts/design-tokens.mjs` đọc thêm nhóm màu `tint`. Khối legacy vẫn ceiling 0.
- Bản dịch: thêm 66 obligation `authored-vi` `ui:lookup-master/*` cho chữ mới, gỡ `ui:lookup/option-converts` (giao diện lựa chọn cải tạo trong hộp thoại đã bỏ) và đổi biểu thức của `ui:lookup/more-note` (`${pageSize}`); policy `site-vi-261005-tra-cuu-danh-sach-chi-tiet`, baseline 56661 → 56726 location, `js/lookup-master.js` vào `entrypoints`/`sourceFiles` của họ `lookup`, re-pin hash 6 nguồn; publish generation `499c044a…` (xoá `ae77c9c3…`), re-pin `pipeline/team-route-handles.json` (xem commit republish).

### Tests

- `tests-js/lookup-master.test.mjs` (mới): chip lọc và số đếm, bộ lọc giao nhau trước khi cắt trang, thứ tự gom theo binh chủng và mục chọn mặc định, `masterTargetFor` cho mã đặc kỹ (có cha/mồ côi/lạ), đặc kỹ chung theo ô, dấu "Gợi ý", phiên bản hiệu quả, tổng tài nguyên/số nổi bật của công trình, chi tiết bản zh không lọt chữ Việt.
- `tests-js/unified-lookup.test.mjs`: nhóm trang bị chỉ có trang bị (đặc kỹ còn tra được theo mã và là khóa tìm phụ của trang bị cha) — đổi có chủ ý.
- `tests-e2e/unified-lookup.spec.mjs`: các test mở "hồ sơ" của Trang bị/Công trình đổi sang panel chi tiết; thêm nhóm test danh sách + chi tiết (HTML dựng sẵn không JS, chọn mục + Back, chip lọc, mã đặc kỹ, cây gợi ý và thẻ phiên bản, bảng công trình, màn chi tiết mobile + focus, bản zh).

## 2026-10-05 (Gợi ý đội từ kho: giao diện theo thiết kế mới)

### Changed

- **Gợi ý đội từ kho** (`js/roster-recommend-ui.js`, `css/styles.css`) theo artboard `Roster`/`RosterResult` (+ Mobile), chia hai màn. Màn kho: dải 3 bước Đọc kho · Kiểm tra · Gợi ý (`.ana-flow.roster-flow`, trải hết bề ngang, giữ chữ trên mobile); thẻ thiết lập gồm "Mùa bạn đang chơi" + dòng phụ, "Ưu tiên gợi ý" thành radio phân đoạn (thay select), lời nhắc AI; 3 thẻ đọc ảnh có pill "N … đã đọc", khung tối "N ảnh · <lúc đọc>", nút Chọn ảnh (chọn là đọc ngay) + "Đọc lại"/"Đọc ảnh" (gửi lại ảnh vừa chọn); một dòng trạng thái chung dưới thẻ; "Kiểm tra kho đã đọc" hai cột chip (đếm "48 tướng · hiện 16", tối đa 16 tướng / 12 chiến pháp trước "Hiện tất cả"), đội đang khóa có icon khóa + "Bỏ đội"; thanh thao tác Xóa toàn bộ kho | Xác nhận · Gợi ý 5 đội dính đáy ở desktop.
- Màn kết quả: dải tóm tắt kho (mùa, ưu tiên, số tướng/chiến pháp, số đội khóa) + "Sửa kho đã đọc" quay lại màn kho (thay nút đóng/mở khu kiểm tra chỉ có trên mobile); hai cột "Danh sách đội sau khi xây dựng" (pill "Đã đủ 5 đội" hoặc `n/5 đội`, thẻ đội có số thứ tự, pill bậc + trạng thái, hàng tướng → chiến pháp, khối "Đã thay" hổ phách, "Mở đội →"; đội cũ viền đứt) | "Thiếu món" (pill "Thiếu N món", dòng cảnh báo + "Tôi có…", "Món bù có trong kho" dạng "Dùng X thay Y", "Vì sao?" mở khung giải thích). Bỏ mục "Nên thêm" (trùng danh sách trừ đội khóa). Bước 3 là bước đang làm khi xem kết quả.
- Đội khóa đọc từ ảnh không có tướng giữ chiến pháp: thẻ kết quả hiện hai hàng Tướng / Chiến pháp thay vì đoán.
- Kho lưu thêm `scans.{heroes,tactics,builtTeams} = {images, at}` (số ảnh đã đọc, lần đọc gần nhất; giá trị lạ bị bỏ khi đọc lại). `seasonNameText` (tên mùa không kèm số đội) tách khỏi `seasonOptionText`.
- Token: thêm `--warn`/`--warn-bg` (hổ phách: Dùng biến thể, Thiếu N món, Đã thay; theme tối tự suy, ≥ 4,5:1). Danh mục `buoc-cong-cu` viết lại cho `.roster-flow`; `the`, `the-cong-cu`, `tool-notice`, `tool-text-action`, `chip-bo-tuong` cập nhật selector/probe.
- Bản dịch: đổi chữ 14 obligation `authored-vi` `ui:roster/*` theo chữ mới, publish chung với Chiêu mộ (xem mục Chiêu mộ 2026-10-05). Sau đó thêm 27 obligation `authored-vi` cho chữ mới (thẻ thiết lập, thẻ đọc ảnh, đếm chip / Hiện tất cả, kiểm tra kho, tóm tắt kho, pill bậc / `n/5 đội` / Thiếu N món, "Dùng X thay Y", nguồn lời giải thích); không đổi obligation `translate`. Policy `site-vi-261005-goi-y-kho-chu-moi` (baseline 56661 vị trí cụ thể), publish generation `ae77c9c3…` (thay `2919664e…`, đã prune), re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` MCP không đổi.

### Tests

- `tests-e2e/beta-tools.spec.mjs` (Gợi ý đội, Vòng sửa P09, Turnstile báo lỗi): chọn ảnh là đọc, "Đọc lại" chờ token mới, dòng trạng thái chung, khung "N ảnh · vừa xong", dải bước `.roster-flow`, màn kết quả + "Sửa kho đã đọc" giữ focus, pill "Đã đủ 5 đội" / `0/5 đội`, hàng Tướng / Chiến pháp của đội khóa, mobile không tràn ngang và thanh thao tác không dính; `spa-parity`, `season-lookup`, `selected-state-contrast` theo selector mới.
- `tests-js/roster-scan-state.test.mjs`: đếm ảnh theo loại, giữ khi bỏ chip, xoá khi xoá kho, bỏ giá trị lạ.

## 2026-10-05 (Chiêu mộ: giao diện theo thiết kế mới)

### Changed

- **Theo dõi chiêu mộ** (`js/recruit-tracker.js`, `css/styles.css`) theo artboard `Recruit`/`RecruitFiveStar` (+ Mobile): hàng tài khoản có nhãn trên select (mỗi mục "Tên · x/30"), chip ☁ dạng pill, nút + Tài khoản / Xuất JSON / Nhập JSON trên hàng, menu ⋯ chỉ còn Đổi tên / Xóa tài khoản. Lưới 2 cột: thẻ Hôm nay + Nhật ký | Thống kê, Gói hạn giờ, thông báo lưu dữ liệu (cột phụ 380px); ≤980px một cột theo thứ tự RecruitMobile.
- Thẻ Hôm nay: số bảo hiểm serif 84px (mobile 64px), thanh vàng → son có vạch 1/3 · 2/3, "Hôm nay x/4" + 4 vạch lượt rẻ, dòng "Còn N lượt · hôm nay còn M lượt rẻ", "Chỉnh số" lên đầu thẻ; 3 nút ghi nhanh (2 miễn phí, Đủ 4, Có 5★) có dòng phụ nói đúng số sẽ ghi.
- Nhật ký: ngày "Hôm nay"/"Hôm qua"/dd/mm (ngày đủ ở tooltip), dòng phụ "tên gói · Lượt a–b/4" cho lượt rẻ gói ngày, badge phân loại 5★ hoặc "Chỉnh số"; nút sửa/xóa có viền. Thống kê có dòng phụ (so mốc 30, số Chủ lực, ngày liên tiếp), số thập phân theo ngôn ngữ trang.
- Gói hạn giờ: thẻ giấy nhạt, chip hạn (vàng ở ngày cuối, đỏ khi quá hạn), "+ Lượt" mở hộp thoại số lượt (thay hai nút +1/+5), "Có 5★" nền son.
- Hộp thoại Có 5★: kicker "Gói · Tài khoản", thanh chọn lượt trúng (radio native), ô −/+ "Quay tiếp sau đó", gợi ý dưới ô Tướng, Phân loại | Ngày (gói ngày: chỉ đọc, hôm nay), khung xem trước "Sẽ ghi 5★ ở lượt N … tiến độ về x / 30". Mọi hộp thoại của công cụ dùng chung đầu/nút mới; mobile Lưu rộng hết hàng trên Hủy.
- Store: `getRecruitTrackerSummary().accounts[]` kèm `dailyPity` của từng tài khoản (cho ô chọn tài khoản).
- Token: thêm `--gold` (đầu dải thanh bảo hiểm), `--type-pity-value` (84px); `--type-pity-unit` lên 600; bỏ `--type-pity-value-mobile`; chip hạn dùng `--warn`/`--warn-bg` có sẵn. Danh mục `menu-tai-khoan`, `thanh-tien-do`, `the-cong-cu`, `toast-hoan-tac`, `nhat-ky-chieu-mo` cập nhật cấu tạo/probe; thêm `the-goi-han-gio`, `hop-thoai-5-sao`.
- Bản dịch: đổi chữ của 2 obligation `authored-vi` (`ui:recruit/pity-meta-lead`, `ui:recruit/form-title`) theo chữ mới, không đổi obligation `translate` (baseline giữ nguyên). Policy `site-vi-261005-chieu-mo-goi-y-kho-redesign` re-pin hash `js/recruit-tracker.js`, `js/recruit-tracker-store.js` cùng `js/roster-recommend-ui.js`, `js/roster-scan-state.js`, `js/team-filter-section.js` (Gợi ý kho); publish generation `2919664e…` (thay `54b1dae5…`, đã prune), re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` MCP không đổi.

### Tests

- `tests-js/recruit-tracker-ui.test.mjs`: dòng phụ nút nhanh, "hôm nay còn/đã đủ", `optionText` tài khoản, ngày nhật ký tương đối, nhãn "Lượt a–b/4", dòng phụ thống kê, `tone` chip hạn.
- `tests-e2e/beta-tools.spec.mjs`: hộp thoại 5★ (thanh chọn lượt, ô −/+ đổi trần theo lượt trúng, khung xem trước), "+ Lượt" qua hộp thoại, ngày "Hôm nay", "x / y", Xuất/Nhập JSON trên hàng tài khoản.

## 2026-10-04 (Soi đội: giao diện theo thiết kế mới)

### Changed

- **Soi đội** (`js/analyze.js`, `css/styles.css`) theo artboard `Analyze`/`AnalyzeReview`/`AnalyzeResult` (sửa tay 2026-10-03/04): đầu trang có dải 3 bước Chọn ảnh · Kiểm tra đội · Đối chiếu (`.ana-flow`, `aria-current="step"`). Bước 1: thẻ chọn ảnh rộng + cột Lịch sử bên phải; khung thả ngang (vòng icon son nhạt, chữ serif), mục "Ảnh đọc được" (màn đội hình / màn chiến báo), chip tiến độ đọc ảnh, "Cách hoạt động" 3 bước. Từ bước 2 (`.ana-layout[data-stage=work]`) trang thành một cột: hàng ảnh đã chọn + nút, chọn phe, editor, kết quả, lịch sử.
- Editor: tóm tắt lượt đọc ảnh (đếm Khớp/Để trống/Không chắc/Không rõ + nút tới từng ô cần xác nhận), mỗi tướng là thẻ có ấn phe chữ Hán + tên đã chọn + số ô ổn, ô khớp có ✓ trong ô nhập, ô lỗi tô nền với "Gợi ý gần nhất" và nút Để trống cạnh ứng viên; thanh Đối chiếu dính đáy (desktop) có tiến độ x/12 ô, mùa, lời nhắc, nút.
- Kết quả: diff mỗi đội là bảng Tướng | Chiến pháp A | Chiến pháp B | Binh thư (chiến pháp khác đội viền đứt đỏ, "Đội dùng" dưới đúng tướng, dòng Thiếu tướng viền đứt); đội khớp trọn viền lục + chip "Khớp trọn" thay cho viền son của hàng đầu.
- Danh mục component `o-doc-anh`, `o-sua-doi`, `hang-doi-tuong-tu` trong `tokens.json` cập nhật theo cấu tạo mới; không thêm token.
- Bản dịch: chữ obligation cũ giữ nguyên trong nguồn, không thêm/đổi obligation; policy `site-vi-261004-soi-doi-redesign` (re-pin hash `js/analyze.js`), publish generation `54b1dae5…` (thay `5f23f4df…`, đã prune), re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` MCP không đổi.

### Tests

- `tests-e2e/beta-tools.spec.mjs`: hàng khớp trọn viền `--good` + chip "Khớp trọn" (thay viền `--accent`); tóm tắt lượt đọc có đúng 2 ô cần xác nhận, bấm mục đưa focus vào đúng ô; dải bước chuyển Kiểm tra đội → Đối chiếu.

## 2026-09-29 (Soi đội đọc cả hai phe; đếm ẩn danh, gửi ảnh tự nguyện, bộ ảnh chuẩn)

### Changed

- **Worker `analyzeTeamImage`** trả `{screen: battleReport|teamDetail|other, sides: [{side: left|right, heroes}]}`: một lượt AI chép mọi phe (bỏ quy tắc "chỉ chép phe 我方"), mỗi phe 主将 trước (phe phải đọc từ phải sang trái), bản game tiếng Việt chép nguyên chữ Việt. `validateResult` chịu output dạng cũ `{heroes}`, `screen` lạ, `side` thiếu/trùng, bỏ phe rỗng; trần 6 tướng/phe, 12 tổng.
- **Soi đội** (`js/analyze.js`): ảnh hai phe hiện bước "Chọn phe" (xem trước tên tướng mỗi phe) trước editor; editor có nút đổi phe, dùng lại kết quả đã đọc và giữ draft đã sửa của từng phe. Editor, `?doi=v1`, lịch sử, PNG giữ hợp đồng 3 tướng, không mang phe. Chờ Worker quá 15 s thì báo AI đang đọc kỹ. Frontend tạm nhận cả dạng cũ `{heroes}` để Pages deploy trước Worker.
- **Đếm ẩn danh** `POST /api/scan-stats` (community-worker, không đăng nhập, 60/giờ theo IP đã băm): lần Đối chiếu đầu của mỗi (lượt đọc, phe) gửi số ô AI chép/phải sửa/không rõ, cộng dồn theo ngày UTC ở bảng `scan_stats`.
- **Gửi ảnh tự nguyện** `POST /api/scan-samples` (đăng nhập + đồng ý, 10/ngày): ảnh + chữ AI đọc + đội đã xác nhận vào R2/`scan_samples` chờ duyệt. Tab **Soi đội** ở `/quan-tri/`: tỷ lệ ô sửa/không rõ theo màn hình × phe (7/30/90 ngày), duyệt/từ chối mẫu (từ chối xoá ảnh), "Tải fixture" cho bộ ảnh chuẩn.
- **Bộ ảnh chuẩn** `worker/eval/` (5 ảnh đã che tên: 4 chiến báo phồn thể/giản thể/tiếng Việt, 1 màn chi tiết đội) + `npm run eval:vision` chấm theo ID canonical qua `draftFromRead`, in độ chính xác theo màn hình × trường và p50/p95, có `--effort`, `--save/--from`.
- Bản dịch: thêm 17 obligation `authored-vi` cho chữ mới của `js/analyze.js` (`ui:analyze/side-*`, `sample-*`, `slow-read`, `disclaimer`), không đổi obligation `translate`; `PrivacyPage.astro` không nằm trong `sourceFiles`/obligation nên đoạn mới không cần khai thêm; policy `site-vi-260929-soi-doi-hai-phe` (re-pin hash `js/analyze.js`, `js/analyze-map.js`), publish generation `5f23f4df…` (thay `e5a3b519…`, đã prune), re-pin `pipeline/team-route-handles.json`, sinh lại `WORKFLOW_BUILD_ID` MCP (`findSimilarTeams` trong `js/analyze-map.js`).

### Tests

- `worker`: `schema.test.ts` (dạng mới/cũ, screen, side, trần), `model.test.ts`, `index.test.ts` (2 phe), `eval-score.test.ts`. `tests-js`: `normalizeTeamRead`, `readStats`, `validateWorkerResult` hai phe. `community-worker`: `scan.test.ts` (validate, rate, 503 thiếu `IP_HASH_SECRET`, quyền admin, duyệt/từ chối xoá R2, fixture).

### Deploy

- `community-worker`: `npm run db:migrate:remote` (0005) rồi deploy. Pages deploy **trước** `worker/` (frontend mới đọc được cả dạng cũ); sau khi Worker mới chạy, gỡ nhánh dạng cũ `{heroes}` trong `normalizeTeamRead` (`js/analyze-map.js`). Nhánh `{heroes}` của `validateResult` (`worker/src/schema.ts`) ở lại: nó chịu output model, không phải tương thích deploy.

## 2026-09-29 (Cấu hình AI theo tính năng: model, effort, timeout riêng; nhà cung cấp dùng chung)

### Changed

- **Bản ghi `ai:config` thay `ai:providers`** (`shared/ai-config.ts`, mã hoá như cũ): `providers` giữ endpoint + API key dùng chung, không còn `modelId`; mỗi nhà cung cấp có `preset` (catalog tĩnh `shared/ai-models.ts`: DeepSeek `deepseek-flash`, `deepseek-v4-pro`; OpenCode Zen `deepseek-v4.1-flash`, `deepseek-v4-flash-vision-exp`, `deepseek-v4-flash`, `deepseek-v4-pro`) và `extraModels` admin tự thêm (`vision`, `effortStyle`, `efforts`). `groups` có bốn nhóm — Soi đội (`teamScan`), Gợi ý đội (`rosterRecommend`: ba mode scan), Giải thích món bù (`explainSubstitute`), Chiến báo (`battleReport`) — mỗi nhóm một chuỗi failover `{providerId, modelId, effort}`, timeout mỗi lượt (5–120 s) và trần tổng (≤ 180 s). Nhóm rỗng trả chưa cấu hình, không kế thừa.
- **Effort theo mắt xích:** bỏ `thinking: {type: "disabled"}` cứng ở `worker/src/model.ts` và `community-worker/src/analyze.ts`; `callWithFailover` thêm trường suy luận theo `effortStyle` của model (`deepseek`: `thinking` + `reasoning_effort` low/high/max; `openai`: `reasoning_effort`; `none`: không gửi). Mỗi lượt chờ `min(timeout, phần còn lại của trần tổng)`, còn dưới 3 s thì dừng failover. Log `ai_provider_failed` thêm `group`, `effort`.
- **API:** `GET/PUT /api/admin/ai/config` thay `/api/admin/ai/providers`; GET kèm catalog mẫu, mức effort theo kiểu và nhóm cần ảnh. PUT validate mẫu/endpoint, model tự thêm (`duplicate_model`, `invalid_effort_style`, `invalid_efforts`), chuỗi (`unknown_provider`, `unknown_model`, `invalid_effort`, `model_not_vision`) và thời gian nguyên giây (`invalid_timeout`, `invalid_budget`). Key để trống chỉ được giữ khi cùng `id` và cùng `endpoint` (trước đây giữ theo `id` kể cả khi đổi endpoint).
- **Tab AI** (`js/community-admin.js`): phần Nhà cung cấp (mẫu, model sẵn có, model tự thêm kèm kiểu tham số và mức effort) và phần Tính năng (mỗi nhóm: mắt xích chọn nhà cung cấp → model → effort, ↑↓/Bỏ, timeout, trần tổng, "Áp cho mọi nhóm", nhãn Chạy được/Chưa cấu hình). Nhóm đọc ảnh chỉ liệt kê model nhận ảnh; xoá nhà cung cấp/model thì bỏ mắt xích trỏ tới nó; Lưu chặn timeout/trần tổng sai.
- **Chuyển dữ liệu:** khi chưa có `ai:config`, cả hai Worker đọc `ai:providers` và chuyển trong bộ nhớ (cả bốn nhóm cùng chuỗi theo thứ tự cũ, effort tắt, 45 s/lượt, trần tổng 45 s × số mục bật) nên hành vi gọi không đổi cho tới khi admin bấm Lưu. `scripts/scan-ai-models.mjs` so `/models` của mẫu với catalog.

### Tests

- `community-worker`: `ai-config.test.ts` (round-trip, chuyển v1 giữ nguyên thứ tự/key/body, phân giải chuỗi, effort → body, failover, trần tổng), `ai-admin.test.ts` (quyền, không lộ key, giữ key cũ, validate nhà cung cấp và nhóm, chuỗi chiến báo dùng đúng effort), `reports.test.ts` (chuỗi chiến báo rỗng → 503). `worker`: `index.test.ts` (mode → nhóm, nhóm rỗng → 503, effort từng mắt xích), `model.test.ts`. E2E `community.spec.mjs`: cấu hình tab AI end-to-end.

### Deploy

- Deploy `community-worker/` và `worker/` (giữa hai Worker thứ tự tuỳ ý) **trước** Pages vì tab AI mới gọi `/api/admin/ai/config` → tab **AI** → **Lưu** → xác nhận `ai:config` trong KV → gỡ đường đọc `ai:providers` (`LEGACY_PROVIDERS_KEY`, `migrateLegacy`), deploy lại, xoá khoá cũ (`docs/community-worker.md`).

## 2026-09-29 (Gợi ý đội từ kho theo mùa, mục Thiếu món, "Vì sao?")

### Changed

- `/goi-y-doi-tu-kho/` gợi ý từ **Đội chuẩn của mùa đang chọn** thay cho đội cũ: ô "Mùa bạn đang chơi" (một ô, không có Phiên bản luật), mặc định `defaultSourceSeasonId`, ghi `?season=` (thêm vào `SECTION_QUERY_KEYS` của trang) và nhớ trong kho đã lưu. `js/roster-season-candidates.js` dựng ứng viên từ `index.json` của generation đang pin: tên gốc chữ Hán → tên Việt của từ điển Tra cứu (98,6% cấu hình Giao chiến ánh xạ được; cấu hình có tướng không nhận diện bị loại), chỉ cấu hình Giao chiến, ô chiến pháp trống/`bond`/không nhận diện không tính là thiếu.
- Mùa thiếu đội thì **đội cũ `teams.json` lấp chỗ trống**, gắn nhãn "Tham khảo – đội cũ", luôn xếp sau đội của mùa, không dùng lại tướng/chiến pháp đã chọn và bỏ đội cũ trùng bộ tướng đội mùa. Engine nhận thêm `seedEntries` (đội đã chọn ở lượt trước) và trả `missingTacticSlots` (tướng giữ ô, vị trí ô) cho đội thiếu chiến pháp.
- Mục **"Thiếu món"** thay "Đội mạnh nhưng chưa thể xây dựng", đội thiếu ít món nhất đứng trước: thiếu tướng → "Tôi có tướng này"; thiếu chiến pháp → "Tôi có chiến pháp này" + món bù (chiến pháp tướng đó mang ở cấu hình khác cùng mùa, có trong kho, chưa bị đội khác hay ô khác của cùng đội dùng) kèm số cấu hình; "Dùng món này" lưu vào kho (`tacticOverrides`, tối đa 20, quá trần bỏ lựa chọn cũ nhất) và đội vào danh sách với dòng "Đã thay: A → B", "Bỏ món thay" để gỡ (kể cả khi đội vẫn chưa vào danh sách). Các thao tác này giữ trạng thái đã xác nhận, gợi ý lại ngay và đưa focus về đầu mục; "Xóa toàn bộ kho" giữ mùa đang chọn.
- Nút **"Vì sao?"** (chỉ gọi khi bấm, cache theo cặp món + tướng + ngôn ngữ): Worker mode mới `explainSubstitute` chỉ văn bản (không ảnh; vẫn qua rate-limit + Turnstile), prompt chỉ giải thích, cấm nêu chiến pháp/tướng khác; frontend `callWorkerExplain` và bỏ lời giải thích nhắc tới chiến pháp ngoài hai món được hỏi. Bốn mode đọc ảnh không đổi.
- `seasonOptionText`/`seasonOptionTitle` tách khỏi closure của `createRecommendedSection` để ô mùa của Đội chuẩn và công cụ dùng chung nhãn.
- Bản dịch: bỏ 2 obligation `translate` không còn nguồn (`ui:roster/blocked-team`, `ui:roster/local-engine-note`, cùng ledger entry và receipt), bỏ `result-missing-heroes`/`-tactics`, sửa `ui:roster/lead`/`result-variants`, thêm 28 obligation `authored-vi` cho chữ mới; policy `site-vi-260929-goi-y-doi-theo-mua`, publish generation `aff82729…`, re-pin `pipeline/team-route-handles.json`, sinh lại `WORKFLOW_BUILD_ID` MCP.

### Tests

- Node: adapter mùa (tên gốc/alias, lọc mùa + Giao chiến, ô có điều kiện, thống kê chiến pháp theo tướng, ≥98% cấu hình của generation đang pin ánh xạ được), `recommendRoster` (đội cũ chỉ lấp chỗ trống và xếp sau, bỏ đội cũ trùng bộ tướng, món bù đã chọn thành biến thể, ghi đè không còn ô bị bỏ qua), `suggestTacticSubstitutes`, engine `seedEntries` + `missingTacticSlots`, state `tacticOverrides`/`seasonId`, `safeReturnUrl` giữ `season` ở Gợi ý đội. Worker: schema/model/index cho `explainSubstitute`. E2E: `beta-tools`, `season-lookup` theo hành vi mới.

## 2026-09-29 (Theo dõi chiêu mộ: thiết kế lại, store v2, đồng bộ tuỳ chọn)

### Changed

- **Store schema v2** (`js/recruit-tracker-store.js`): một luồng bản ghi (tài khoản, gói, lượt) làm nguồn sự thật; mỗi bản ghi có `id`, `updatedAt`, `deletedAt`. Bảo hiểm, "Hôm nay x/4", số lượt tới 5★ và thống kê tính lại từ lượt sắp theo `occurredAt` (trước đây cộng theo thứ tự mảng, lưu song song `dailyStates`). Dữ liệu v1 tự chuyển khi đọc: giữ nguyên bảo hiểm và số lượt tới 5★ đã lưu, bỏ `dailyStates`. Thay đổi tại chỗ được đóng dấu lớn hơn mọi `updatedAt` kho đã thấy (Lamport) để gộp đúng khi đồng hồ máy lệch.
- **Trang `/theo-doi-chieu-mo/` làm lại** (`js/recruit-tracker.js`, CSS `.rt-*`, artboard `Recruit`/`RecruitMobile`): ghi lượt ngày một chạm "2 miễn phí" / "Đủ 4" (kẹp theo lượt rẻ còn lại) và "Có 5★" (lượt trúng trong ngày, lượt quay tiếp, tướng, phân loại); toast Hoàn tác cho mọi thao tác ghi/xóa; nhật ký sửa/xóa từng dòng; màn khởi đầu "Trong game bạn đang ở lượt mấy?" và "Chỉnh số" bất cứ lúc nào (dòng "Đồng bộ N lượt"); gói hạn giờ đổi tên, ngày hết hạn + đếm ngược, lưu trữ, xóa; thống kê TB lượt/5★, tổng 5★, chuỗi ngày. Mọi `prompt()`/`confirm()` thay bằng `<dialog>`. Nhập JSON gộp vào dữ liệu hiện có thay vì ghi đè.
- **Đồng bộ cloud tuỳ chọn:** khách vẫn chỉ dùng `localStorage` (không gọi `/api/*` khi chưa từng đăng nhập); đăng nhập Google thì `js/recruit-sync.js` kéo theo con trỏ `rev` rồi đẩy bản ghi mới (debounce 1,5 s), gộp "bản sửa sau cùng thắng" theo bản ghi; sau Nhập JSON đẩy lại toàn bộ. Chip ☁ cạnh ô tài khoản; lời mời đăng nhập một lần sau lượt 5★ đầu tiên. `community-worker`: bảng D1 `recruit_records` (migration `0004_recruit.sql`), `GET/POST /api/recruit`, rate limit `recruit_push` 600 lô/giờ, trần 20000 bản ghi/user (413 `recruit_quota_exceeded`).
- Trang Quyền riêng tư (vi/zh) nêu nhật ký chiêu mộ được đồng bộ lên D1 khi người dùng đăng nhập.
- Bản dịch: re-pin hash `js/recruit-tracker.js`, `js/recruit-tracker-store.js` (không đổi obligation); policy `site-vi-260929-theo-doi-chieu-mo-v2`, publish generation `f85b83dd…`, re-pin `pipeline/team-route-handles.json`. `js/recruit-sync.js` thêm vào manifest artifact công khai.

### Tests

- Node: store v2 (nút nhanh kẹp lượt, 5★ trong ngày, đồng bộ số lượt, sửa/xóa/khôi phục, hoàn tác, gói hạn giờ, thống kê, chuyển v1→v2 theo fixture sinh từ store v1, gộp hai máy offline, LWW, máy mới không đè tên đã đổi, đồng hồ lệch), sync client (khách không gọi API, lần đầu kéo rồi đẩy, debounce, phân trang, offline/online, đổi user, 401, đẩy toàn bộ sau nhập, đăng nhập lỗi giữ trạng thái khách), view model UI. `community-worker`: `recruit.test.ts` (auth, LWW, rev, phân trang, cô lập user, validate, trần, CSRF, rate limit). E2E: `beta-tools` (Đủ 4 một chạm + Hoàn tác, không mở hộp thoại native), `spa-parity` (dữ liệu v1 cũ qua cầu chuyển domain).

### Deploy

- Áp migration trước khi deploy Worker: `cd community-worker && npm run db:migrate:remote && npm run deploy`, rồi deploy Pages.

## 2026-09-29 (Đọc ảnh: nhà cung cấp AI quản lý ở /quan-tri/, làm lại Soi đội từ ảnh)

### Changed

- **Nhà cung cấp AI thay Qwen DashScope.** Cả `worker/` (Soi đội, Gợi ý đội — bốn `mode`) và `community-worker/` (đọc ảnh chiến báo) đọc một danh sách ưu tiên chung `ai:providers` (mỗi mục: nhãn, endpoint Chat Completions OpenAI-compatible, model id, key, bật/tắt) lưu mã hoá AES-GCM trong KV `RL` (id `6fff7d73…`, `community-worker` bind thành `AI_KV`), khoá dẫn xuất HKDF từ secret mới `AI_CONFIG_SECRET` (cùng giá trị cho cả hai Worker). Code dùng chung một bản ở `shared/ai-config.ts`.
- **Failover:** thử mục đang bật theo thứ tự; 401/402/403/429/5xx/lỗi mạng/timeout 45s → mục kế tiếp; 2xx dừng (nội dung không đọc được → 422, không thử tiếp). Danh sách rỗng/giải mã lỗi → 503 "chưa cấu hình".
- Request tới model tắt thinking (`thinking: {type: "disabled"}`): DeepSeek V4.1 bật thinking mặc định nên lượt đọc ảnh quá timeout 45s. Mỗi lần một nhà cung cấp lỗi, Worker ghi log `ai_provider_failed` (nhãn, host, model, mã HTTP, 300 ký tự đầu thông báo lỗi; không ghi key); model trả rỗng ghi `ai_empty_content`. Xem bằng `npx wrangler tail`.
- **Soi ảnh chiến báo:** prompt chép MỌI dòng chiến pháp dưới mỗi tướng theo thứ tự (≤3, kể cả dòng tự mang; dòng `兵` là chiến pháp), `booksCn = []` khi ảnh không in binh thư, bỏ qua ô tướng trống, chỉ chép phe 我方. Site bỏ dòng tự mang bằng `selfTacticCn` của từ điển tướng (tướng chưa rõ mà đủ 3 dòng thì bỏ dòng đầu); chữ AI xếp vào binh thư mà là tên chiến pháp được trả về hàng chiến pháp. Trước đây chiến pháp tự mang chiếm ô A và chiến pháp thứ ba bị hiện thành binh thư.
- **Tab AI trong `/quan-tri/`** (`js/community-admin.js`, `GET/PUT /api/admin/ai/providers` qua `requireAdmin`): thêm/sửa/xoá/bật tắt/↑↓, mẫu endpoint DeepSeek (`deepseek-flash`) và OpenCode Zen (`deepseek-v4.1-flash`) hoặc Tùy chỉnh; key chỉ ghi, GET chỉ trả `keyLast4`; để trống key khi sửa = giữ key cũ. Worker đọc với `cacheTtl` 60s.
- Bỏ hẳn `QWEN_API_KEY`/`DEEPSEEK_API_KEY`, `REGION`, `MODEL_ID`, `MODEL_ENDPOINT` và endpoint DashScope. Thứ tự deploy: đặt `AI_CONFIG_SECRET` cho cả hai Worker → deploy `community-worker` → nhập provider ở tab AI → deploy `worker/` → xoá secret cũ (`docs/community-worker.md`).
- **Soi đội từ ảnh làm lại:** prompt chỉ chép chữ in trong ảnh (bỏ nhận diện chân dung, bỏ `HERO_NAMES_CN`/`nameFromPortrait`, chiến pháp theo ô A/B, không đọc được → `未知`); mỗi ô khớp từ điển ra 3 trạng thái (khớp chắc/Không chắc kèm ≤3 ứng viên/Không rõ); editor xác nhận 3 tướng × (2 chiến pháp + binh thư) bằng `input` + `datalist`, nút **Nhập tay** không gọi Worker; Đối chiếu khoá tới khi hết ô chưa chắc.
- Đối chiếu với **Đội chuẩn** theo ô chọn mùa (`?season=`, mặc định mùa mới nhất) và **Đội khác · tham khảo**, diff từng ô (tướng thiếu/thừa, chiến pháp đúng/sai/thiếu tính cả `alternatives`, binh thư lệch). Trang không còn tải `data/teams.json`.
- Link chia sẻ `?doi=v1.…` (chỉ ID canonical, mở không gọi Worker), lịch sử trên máy `tqccl.analyze.history.v1` (≤10 mục, không ảnh), xuất PNG vẽ bằng canvas (chỉ chữ). Code mới `js/analyze-state.js`.
- Disclaimer Soi đội và trang Quyền riêng tư (vi/zh) nêu ảnh gửi tới nhà cung cấp AI của site (DeepSeek hoặc OpenCode Zen).
- Bản dịch: re-pin hash `js/analyze.js`, `js/analyze-map.js`, `js/app.js`, `js/team-detail-navigation.js`, `worker/src/schema.ts`; đổi chữ các obligation `ui:analyze/*` (`authored-vi`); tiêu đề thẻ 3 giữ "3 · Đội có sẵn tương tự" (khớp bản dịch đã duyệt `ui:analyze/similar-team`); baseline digest mới; publish generation `3f6b33cf…`, re-pin `pipeline/team-route-handles.json`.

### Tests

- `community-worker`: `ai-config` (mã hoá round-trip, sai secret, failover thứ tự/bỏ mục tắt/không chuyển ở 2xx), `ai-admin` (403 non-admin, GET không lộ key, PUT giữ key cũ, mục mới thiếu key → 400), chiến báo thiếu cấu hình → 503. `worker/`: prompt không còn chân dung/danh sách tên, schema ô A/B, thiếu cấu hình → 503.
- Node: `analyze-map` (3 trạng thái, diff), `analyze-state` (codec `?doi=`, lịch sử ≤10). E2E: `beta-tools` (ảnh → editor → đối chiếu, Nhập tay không gọi Worker, `?doi=` không gọi Worker, bản zh), `community` (tab AI).

## 2026-09-29 (Khai hoang: Chạm Sứ và quân thủ mỏ về trang danh sách)

### Changed

- **Đội Chạm Sứ / Ăn vạ** và **Quân thủ các mỏ** là dữ liệu chung của cả mục (`chamSuTeams`, `mines` top-level trong `data/khaihoang.json`) nên chuyển từ 17 trang chi tiết `/khai-hoang/<handle>/` về `/khai-hoang/`, nằm sau lưới đội. Bộ lọc loại binh chỉ lọc thẻ đội, không ảnh hưởng hai khối này.
- `/khai-hoang/` có nút nhảy trong trang dưới đầu mục: `Đội đề xuất 17 · Chạm Sứ / Ăn vạ 8 · Quân thủ mỏ 5` (`#de-xuat`, `#cham-su`, `#mo`); khối rỗng thì bỏ luôn nút nhảy. Mở thẳng `/khai-hoang/#mo` cuộn tới khối sau khi danh sách dựng xong (`js/app.js`).
- Trang chi tiết chỉ còn đội hình + ghi chú, Điểm đánh giá, Hướng dẫn khai hoang; `khaihoangReference` không còn export, `js/khaihoang-detail.js` bỏ phần tham khảo chung. Câu dẫn danh sách (vi/zh) bỏ "đội chạm sứ và quân thủ các mỏ" khỏi phần phải mở Chi tiết.
- `tokens.json`: probe `luoi-cham-su` đo trên `/khai-hoang/`, ghi chú `the-khai-hoang` theo bố cục mới.
- Bản dịch: thêm `ui:khaihoang/jump-aria`, `jump-teams`, `jump-chamsu`, `jump-mines`, đổi chữ `ui:khaihoang/lead` (`authored-vi`); policy `site-vi-260929-khai-hoang-tham-khao`, baseline 56593 location, publish generation `f71e22b6…` (xoá generation `afc632de…`), re-pin `pipeline/team-route-handles.json`.

### Tests

- E2E `khaihoang-options.spec.mjs`: danh sách có hai khối sau lưới đội, nút nhảy đúng thứ tự/href/số đếm và cuộn tới khối, bộ lọc loại binh không ẩn Chạm Sứ/mỏ, deep link `#mo`; ca Chạm Sứ (1280/375px, thiếu/rỗng) và bảng/thẻ mỏ chuyển sang trang danh sách; trang chi tiết không còn `.cham-su-card`/`.kh-mines`. Bỏ helper `routeDetailSource` không còn dùng.

## 2026-09-29 (Tra cứu: lưới Tướng theo artboard Lookup)

### Changed

- Trang `/tra-cuu/tuong/` (và `/zh/`): lưới 5 cột cách 20px (≤1023px 4 cột, ≤820px 3 cột, ≤680px 2 cột cách 12px), thẻ bo 14px; chân dung vuông phủ kín bề ngang thay ô cao 132px, vạch màu phe 3px dưới ảnh (ô dự phòng chữ Hán mang màu phe trên nền giấy đậm); tên serif 18px (mobile 16px); dòng phụ "■ Phe · N sao · Thống ngự N" (mobile bỏ số sao), vai trò dòng riêng. Thẻ không còn nhãn biến thể nổi trên ảnh (SP/CO/40Y đã có trong tên và ảnh). Nhóm catalog giữ lưới thẻ chung.
- Dòng trạng thái Tướng thêm "· ảnh chân dung từ nguồn game"; mọi trang nhóm có ghi chú "Thứ tự theo nguồn" bên phải (ẩn trên mobile và khi bản zh xếp lại kết quả tìm theo tên chữ Hán) — `lookupOrderNote` trong `js/unified-lookup.js`.
- Token chữ mới `--type-lookup-card-name`/`--type-lookup-card-name-mobile` (`tokens.json` → `type`).
- Bản dịch: re-pin hash 4 nguồn Tra cứu trong policy, publish generation `afc632de…`, re-pin `pipeline/team-route-handles.json`.

## 2026-09-29 (Tra cứu: hồ sơ chiến pháp theo artboard LookupTacticProfile)

### Added

- Hồ sơ chiến pháp dựng lại (`js/lookup-tactic-profile.js`, view thuần `js/lookup-tactic-view.js`): huy hiệu phẩm/loại/binh chủng/dạng hiệu ứng; 4 ô Tỷ lệ kích hoạt · Mục tiêu · Người mang tối đa · Xung đột; khung Hiệu ứng có nút chọn phiên bản (`aria-pressed`, bản hiện hành chọn sẵn) và số cấp 1 → cấp tối đa in đậm; cột Cách nhận gồm thẻ tướng truyền thừa/tự mang, cách nhận khác (sự kiện…) và bảng Nguồn/Dạng hiệu ứng/Hợp binh chủng/Hồi chiêu/Điểm/Điều kiện đổi.
- Khối "Trong cẩm nang" cho chiến pháp: artifact build `tactic-summaries.json` trong generation Recommended (`pipeline/tactic_summaries.py`; nối chữ Hán `tacticSlotsRaw` ↔ `chinese|aliases` cho Đội chuẩn, tên Việt ↔ `viet|hanViet` cho Đội khác; 133 ô Đội chuẩn không khớp, 0 mơ hồ). Hiện số đội chuẩn/khác, vị trí, tướng hay mang, chiến pháp hay đi cùng trong đội, 3 đội tiêu biểu và link tìm trong Đội chuẩn. Loader `js/tactic-summaries.js` kiểm provenance theo hash `data/tactics.json` + `data/heroes-dict.json`.

### Changed

- `build_generation`/`build_recommended_reference` bắt buộc `tactic_catalog_bytes`/`--tactic-catalog`; descriptor thêm `tacticSummaryCatalogHash`; kho artifact (`team_route_handles.py`, `recommended-reference-artifacts.ts`) bắt buộc `tactic-summaries.json`.
- Bản dịch: policy `site-vi-260929-lookup-tactic-profile` (thêm 3 module mới vào nguồn Tra cứu, baseline không đổi), publish generation `5d60cb1e…` (xoá generation trung gian `033859e5…`), re-pin `pipeline/team-route-handles.json`.

### Tests

- Python `tests/test_tactic_summaries.py` (đếm, quy tắc nối, cổng cấu trúc, generation đang pin khớp phép dựng lại); node `tests-js/lookup-tactic-view.test.mjs`; fixture generation trong test thêm `tactic-summaries.json`. E2E: hồ sơ chiến pháp dùng lớp mới, thêm ca chọn phiên bản + khớp số liệu build; ca Cách nhận ghim chiến pháp tự mang vẫn hiện tên sự kiện.

## 2026-09-29 (Tra cứu: hộp thoại hồ sơ gọn lại)

### Changed

- Hồ sơ Chiến pháp, Trang bị, Quân sư, Cải tạo binh chủng, Công trình, Binh thư: bỏ bảng nhãn/giá trị một cột (chữ dài đậm dồn trong cột hẹp, bên phải trống). Nay là một cột đọc từ trên xuống: đoạn đầu (thường là Hiệu ứng) nằm trong khung nổi, các đoạn Cách dùng/Mô tả/Gợi ý/Tóm tắt chữ thường; bảng thông số hai cột hàng nhãn mờ/giá trị ngăn vạch mảnh (giá trị dài chiếm cả hai cột, giá trị trống chữ mờ; ≤ 820px một cột, mobile nhãn 120px cùng hàng giá trị); quan hệ/mục con dạng nút.
- Hiệu ứng nhiều phiên bản (`effectVersions` trong `js/lookup-detail.js`, đọc cả dạng " / ", " / / ", dòng trống và nhãn chữ Hán `更新`/`原始版本` của bản zh): phiên bản hiện hành mở sẵn kèm nhãn ngày, bản cũ gập trong `<details>`; khối "Lịch sử cập nhật" không lặp lại khi đã tách được phiên bản. Thẻ chiến pháp trong hồ sơ tướng chỉ hiện phiên bản hiện hành.
- Cấp công trình thành danh sách (nhãn cấp, hiệu ứng, dòng phụ chi phí · thời gian); lựa chọn cải tạo binh chủng gom theo bậc (Đặc biệt, Cơ bản, Trung cấp, Cao cấp), mỗi dòng tên + mô tả. Eyebrow hồ sơ không còn chuỗi "Áp dụng" dài (đã có ở bảng thông số).

### Removed

- Khối "Nội chính" của hồ sơ tướng (section `civil`, 4 nhãn, CSS `.lookup-civil*`): 201/202 tướng chỉ hiện "Đang cập nhật". Trường `lookup.civil` vẫn nằm trong payload; `Điểm nội chính` ở đầu hồ sơ giữ nguyên.
- Bản dịch: bỏ 4 obligation `ui:lookup/civil-*`, thêm `ui:lookup/option-converts` (`authored-vi`); policy `site-vi-260929-lookup-profile-layout`, baseline 56589 location, publish generation `a4501b27…` (xoá generation trung gian `a135afa3…`), re-pin `pipeline/team-route-handles.json`.

### Tests

- Node: `effectVersions` tách đúng các dạng nguồn và giữ nguyên " / " nghĩa "hoặc" ở chữ thường; bỏ test ghim khối Nội chính. E2E: dòng cấp công trình dùng `.lookup-level`.

## 2026-09-28 (Tra cứu: mỗi nhóm một trang)

### Changed

- Tra cứu tách thành 7 trang nhóm `/tra-cuu/tuong/`, `/chien-phap/`, `/trang-bi/`, `/quan-su/`, `/cai-tao-binh-chung/`, `/cong-trinh/`, `/binh-thu/` (và `/zh/…`), mỗi trang có title, mô tả, canonical, H1 và mục menu/footer `aria-current` riêng; search chạy trong nhóm. Hồ sơ là `/tra-cuu/<slug>/?id=<id>`; mã của nhóm khác được chuyển sang đúng trang.
- Thanh chuyển nhóm vẽ lại: luôn một hàng ở mọi bề rộng (trước đây xuống 2 dòng ở 768–1024px và 4 dòng ở mobile). Desktop/tablet là thanh phân đoạn, mục đang xem nổi lên như thẻ, số đếm thành viên nhỏ (son ở mục đang xem); mobile là hàng viên cuộn ngang tràn mép màn hình. Nhóm đang xem được cuộn vào giữa trước lần vẽ đầu, mép còn mục khuất mờ dần.
- Hiệu năng: lúc vào trang chỉ tải `lookup-manifest` + payload của nhóm (Tướng `heroes-dict`, Chiến pháp `tactics`, 4 nhóm catalog `lookup-catalog`, Binh thư chỉ `books-dict`), cả bản zh (bộ tra tên Hán tải khi mở hồ sơ tướng). Payload hồ sơ cần thêm tải lười ở lần mở hồ sơ đầu tiên và được tải trước khi rê/focus vào thẻ. `js/lookup-data.js` thêm `validateLookupPayload`/`createLookupPayloadLoader` (digest theo manifest đã pin + `generationId`); tham chiếu chéo được kiểm trọn bộ lúc build (`src/lib/lookup-pages.ts`) và trong `scripts/verify-astro-dist.mjs`.
- Trang đầu 60 mục dựng lúc build từ cùng cây markup với trình duyệt (`js/view-tree.js`; thẻ/hàng bảng/chân dung trong `js/unified-lookup.js`, `js/hero-portrait.js`); thẻ và tên chiến pháp là link hồ sơ thật nên bấm trước khi app chạy (hoặc không có JS) vẫn tới đúng hồ sơ. Hàm hiển thị nhận `locale` tường minh; hàng bảng chiến pháp tính thẳng từ bản ghi.
- Mã UI tách: `js/lookup-page.js` (khung trang, tìm, Xem thêm, hồ sơ, lịch sử), `js/lookup-profile.js` (hộp thoại theo nhóm); `initUnifiedLookup`, `formatLookupQuery` và chế độ "tất cả nhóm" bị bỏ.
- `/tra-cuu/` thành mục lục tĩnh 7 thẻ (nhãn, mô tả, số đếm lúc build), không nạp app; script inline chuyển tiếp link cũ `?group=&id=`/`?id=`. Hash cũ ở Landing vẫn tới `/tra-cuu/?…` rồi được mục lục chuyển tiếp. Link hồ sơ từ trang chi tiết đội, `safeReturnUrl` và sitemap (thêm 14 URL) theo route mới; trang Tra cứu không còn khối noscript "cần JavaScript".
- Bản dịch: rebind obligation `ui:lookup/*`, `ui:layout/lookup-desc-*`, `ui:section-page/tra-cuu` theo file mới, thêm `ui:lookup-page/*` và `ui:lookup/profile-loading`, bỏ `ui:lookup/unit-result` (`authored-vi`); policy `site-vi-260928-lookup-group-pages`, baseline 56592 location, publish generation `b840489e…`, re-pin `pipeline/team-route-handles.json`. MCP: `lookup-data.js` đổi nên `WORKFLOW_BUILD_ID` sinh lại.

### Tests

- Node: payload đơn (`lookup-data`), hàng bảng khớp hồ sơ cho mọi chiến pháp đã công bố ở cả hai ngôn ngữ, cây markup dựng lúc build khớp bản dựng trên trang, `view-tree` HTML/DOM cùng cấu trúc và luôn escape, `lookup-ids` (`groupForId`, `lookupProfilePath`, `lookupHubTarget`), fixture dist có mục lục + 14 trang nhóm và bundle hợp lệ.
- E2E: request `/data/` đúng theo từng trang nhóm (vi + zh), mục lục không tải dữ liệu, tải lười khi mở hồ sơ, 60 mục dựng sẵn, chuyển tiếp link cũ, link hồ sơ dùng được khi app chưa chạy; spec cũ chuyển sang route mới, bỏ test ghim chế độ tất cả nhóm và chip `aria-pressed`.

## 2026-09-28 (Thư báo góp ý)

### Fixed

- Thư báo góp ý không tới Gmail: Email Routing chưa bật cho `tqccl.com` nên `FEEDBACK_MAIL.send` lỗi (góp ý vẫn lưu D1). Bật Email Routing cho subdomain `mail.tqccl.com` (MX/SPF riêng, MX apex vẫn là forwarding Porkbun) và đổi `FEEDBACK_FROM` thành `gopy@mail.tqccl.com`; [community-worker.md](./community-worker.md) mô tả cách bật subdomain thay cho bật apex.

### Changed

- CI: `actions/checkout`, `setup-node`, `setup-python`, `upload-artifact` lên `@v7` (chạy Node 24; bản `@v4`/`@v5` chạy Node 20 đã deprecated) trong cả ba workflow. Runner ghim `ubuntu-24.04` thay `ubuntu-latest`, để đợt chuyển `ubuntu-latest` sang Ubuntu 26 (từ 2026-10-19) không đổi môi trường build/E2E; nâng Ubuntu là thay đổi chủ động sau này.

## 2026-09-28 (Theme tối rõ lớp, nút đổi giao diện theo chế độ)

### Changed

- Nút đổi giao diện (header + menu mobile, `src/components/ThemeToggle.astro`): theme sáng hiện mặt trăng, theme tối hiện mặt trời (CSS chọn theo `html[data-theme]`, đúng ngay lần vẽ đầu). Tên truy cập + tooltip nói hành động: "Chuyển sang giao diện tối/sáng" (zh "切换到深色模式/切换到浅色模式"); bỏ tên cố định "Giao diện tối" và `aria-pressed`.
- Theme tối giữ tông mực/son ấm nhưng tách lớp: nền `#16140F` → `#0F0E0C`, thẻ `#201D18` → `#28251F` (1,10 → 1,26:1), viền `#3A352D` → `#524B41` (1,51 → 2,24:1), thẻ đậm/hover `#34302A`, chữ phụ/mờ sáng hơn, son `#F07A80` + son nhạt `#512328` + chữ pill `#FFA3A8` (pill nổi hơn, chữ son trên son nhạt 4,81:1 — trước 4,46:1), vòng focus `#F2868B`. Header và footer tối dùng tông dải `#1A1814` cộng vạch mép `--line` (token `--shadow-header-edge`/`--shadow-footer-edge`, inset nên không đổi bố cục); footer trước đây `#141210` dùng chung hai theme chỉ 1,02:1 với nền tối. `--f-honhop` tối `#A884E0` → `#AE8BE3` để chữ phe trên thẻ đậm giữ 4,74:1. Theme sáng không đổi.
- `tokens.json` có `meta.contrast` (22 cặp ngưỡng theme tối); `node scripts/design-tokens.mjs --check` báo cặp dưới ngưỡng hoặc không giải được.
- Bản dịch: thay `ui:layout/theme-toggle` bằng `ui:layout/theme-toggle-to-dark`/`-to-light` (`authored-vi`); policy `site-vi-260928-theme-toggle`, baseline 56589 location, publish generation `6ded1637…`, re-pin `pipeline/team-route-handles.json`.

### Tests

- `tests-js/design-tokens.test.mjs`: bộ kiểm tương phản báo cặp dưới ngưỡng/tên token sai, và token đang commit đạt mọi ngưỡng.
- E2E: nút đổi giao diện (vi/zh) đổi icon + tên theo theme và giữ sau tải lại; icon đúng khi JS trang bị chặn; theme tối đo thẻ/sidebar/viền/mép header/footer trên DOM thật, theme sáng không có mép. Bỏ test ghim tên "Giao diện tối".

## 2026-09-28 (Sửa lỗi responsive)

### Fixed

- Footer 821–1280px: khối thương hiệu (ấn 44px + logo chữ 238px) tràn đè cột "Đội hình" tới 153px. Cột giới thiệu giờ là `minmax(min-content, 2fr)`; 821–1279px giới thiệu chiếm cả hàng, năm cột link xuống dưới.
- Tra cứu › Chiến pháp 681–1023px: năm cột cố định (~816px) vượt khung panel nên cột tên co về 0 và bảng bị cắt. Bảng xếp dọc có nhãn cột (như mobile) tới 1023px; từ 1024px giữ đủ cột theo artboard. Mô tả trong cột tên hẹp xuống dòng (`overflow-wrap: anywhere`) thay vì bị cắt ngang.
- Đội chuẩn/Đội khác 821–900px: lề ngang 16px để cột chuyển nhanh cố định đè nút Bảng, ô mùa và điểm thẻ; nay giữ lề 48px.
- Cột chuyển nhanh cao ~450px bị cắt đầu/cuối ở màn thấp (điện thoại xoay ngang 844×390, cửa sổ thấp): dưới 580px chiều cao dùng nút tròn như mobile; danh sách mở lên không vượt header dính và cuộn khi dài (kể cả 320×568).
- Khai hoang bản zh: ấn "主" của chủ tướng rộng 30px tràn ô 24px; ấn giờ gọn trong ô.
- Landing › Tải game ≤820px: cụm tải chỉ rộng theo nội dung (lưới vẫn `justify-self: start`) nên nút cửa hàng hụt mép phải và QR lệch giữa; cụm giờ trải hết cột, QR canh trái, thẻ bản máy tính thành hàng như nút cửa hàng (mũi tên ở mép phải). ≤680px ẩn QR vì không quét được trên chính điện thoại; tablet vẫn giữ.
- Footer gọn lại: ≤820px năm nhóm link chảy theo hai cột báo (Đội hình + Tra cứu | Công cụ + Cộng đồng + Về cẩm nang) thay vì lưới theo hàng để lại khoảng trống lớn và nhóm "Về cẩm nang" đứng một mình (390px: cao 1674 → 1490px). Dải Game mobile: link nhà phát hành là lưới hai cột điền theo cột (nhãn ngắn một cột, nhãn dài một cột — không nhãn nào gãy dòng ở 320px), vạch ngang tách link cộng đồng cùng kiểu chữ (bỏ viên bo tròn). 821–1279px dải Game: tiêu đề một hàng, link game, link cộng đồng xuống hàng riêng — vạch ngăn không còn rớt đầu hàng.
- Footer mobile (≤820px): dải "Game chính thức" thu gọn mặc định — chỉ còn tiêu đề + phụ đề và nút mũi tên 44px (cả đầu dải là vùng bấm, tên truy cập là tiêu đề dải qua `aria-labelledby`, `aria-expanded`); bấm mở lưới link game + link cộng đồng. `initFooterGameDisclosure` trong `js/site-chrome.js` chỉ bật nút khi JS chạy (không JS: link luôn hiện) và đưa về thu gọn khi qua lại mốc 820px; desktop CSS bỏ qua `hidden` và ẩn nút nên dải vẫn một hàng. Không thêm chữ UI mới: ghim lại hash `src/layouts/SiteLayout.astro`, `js/site-chrome.js` trong policy, publish generation `35657d5d…`, re-pin `pipeline/team-route-handles.json`.

## 2026-09-28 (Cùng Tồn bản zh không còn chữ Việt)

### Fixed

- `/zh/cung-ton/` mở mặc định nhóm của bảng Cùng Tồn gốc (ghi bằng tiếng Việt) nên hiện nguyên tên tướng, chiến pháp, binh thư, ghi chú và gợi ý khai hoang tiếng Việt. `coexistModel` (`js/render.js`) giờ áp cùng quy tắc zh của nhánh legacy cho nhánh bảng gốc: tên tướng/chiến pháp/binh thư tra về chữ Hán (tướng không tra được hiện "—", chiến pháp/binh thư không tra được bị bỏ; tiền tố "Tinh·" thành "精 ·", hậu tố "40th" thành `40Y`), tên đội dựng lại từ tên tướng, nhãn "Cùng tồn N" thành "共存 N"; tóm tắt, ghi chú, gợi ý khai hoang, cải tạo, thuộc tính và ghi chú tướng bị bỏ. Bản vi giữ nguyên.
- Ghim lại hash `js/render.js` trong policy, publish generation `85425612…`, re-pin `pipeline/team-route-handles.json`.

### Tests

- E2E cập nhật theo giao diện mới: header bản vi dùng logo chữ có dòng phụ (không tagline), tagline và phép đo 320px chỉ còn ở bản zh; menu Tra cứu 7 dòng và trang Tra cứu nạp `books-dict.json` (nhóm Binh thư); Landing kiểm thẻ đội ở hero và bảng mẫu khối tier đầu; chi tiết Đội chuẩn kiểm khối Phạm vi (mùa, danh mục) và không lộ mã cấu hình nguồn.

## 2026-09-28 (Gỡ nguồn dữ liệu khỏi dữ liệu công khai)

### Changed

- Builder Recommended chỉ dùng `sourceUrl`, `listUrl`, `orderedDetailUrls`, `missingUrls` để kiểm nội bộ; `index.json`, `details-*.json`, `seasons.json` phát ra không còn các trường này.
- `pipeline.build_season_data` ghi bản chiếu công khai: provenance chỉ còn vùng/ngày; bỏ `provider`, `sourceUrl`, `note` của bằng chứng, `provider` của điểm, `url`/`sheetId`/`gid` của nguồn Cùng Tồn. `js/season-context.js` kiểm theo hình dạng mới (không còn đòi `provider === 'sgsdeck'`).
- `data/team-tier.json` bỏ `source` của từng xếp hạng (map pipeline vẫn giữ); ledger Team khác dựng lại theo tier và `teams.json` mới.
- `data/khaihoang.json` bỏ mọi `sources[]` và tên nguồn trong ghi chú/nhãn; ghi chú 6 đội PK-S26 (`pipeline/team-intro-supplement.json`) bỏ tên site và URL nguồn; `data/tactics-generic.json` bỏ URL đối chiếu.
- Tra cứu: 8 chiến pháp bỏ hậu tố trích dẫn ` (Bahamut bsn=36815)` ngay trong `pipeline/lookup-translations.json`; promote transaction `site-vi-260928-source-strip` (`lookup:356b4a3c…`). Bỏ `acquisitionDisplayText` (ẩn hậu tố lúc hiển thị) khỏi `js/lookup-detail.js`.
- Bản dịch: batch review `site-review-public-source-strip-20260928` thay `site-review-v5-054`, `-061`, `-096`; batch `lookup-public-source-strip-20260928` thay `lookup-final-current-066`, `-071`, `-074`, `-078`, `-080`, `-082`, `-087`; baseline 56588 location, publish generation `83f3a955…`, re-pin `pipeline/team-route-handles.json`.

## 2026-09-28 (Khai hoang gọn: danh sách chỉ đội + phiên bản)

### Changed

- `/khai-hoang/` chỉ còn đầu mục, lọc loại binh (kèm đếm `N / 17 đội`) và lưới thẻ dùng khung thẻ Đội chuẩn: tên đội (link), loại binh, ấn điểm tổng (đội chưa chấm: ấn viền đứt "—"), hàng phiên bản chip gọn 32px (đội không biến thể vẫn có "Mặc định"), dòng tướng `tên | Trước · … → Sau · …` với chip chiến pháp gọn và ấn "C" ở chủ tướng, chân "Chi tiết". Lưới tối đa 2 cột, thẻ cùng hàng cao bằng nhau.
- Trang chi tiết `/khai-hoang/<handle>/` nhận mọi phần còn lại: thẻ tướng như chi tiết Đội chuẩn (vai trò chủ/phó tướng theo chủ tướng trước/sau cấp 20, "Chiến pháp trước"/"Chiến pháp sau" đánh số, đổi loại binh), khối Ghi chú, Điểm đánh giá (thanh 6 mốc), Hướng dẫn khai hoang mở sẵn (không còn mục gập), Đội Chạm Sứ / Ăn vạ và Quân thủ các mỏ.
- `variantNameNodes` (nhãn SP/CO/40Y) chuyển sang `js/render.js`, `js/recommended-reference-render.js` dùng lại.
- Quy ước chủ tướng mọi phiên bản (kể cả Mặc định): tướng đứng đầu là chủ tướng trước cấp 20 (`commanderBefore`, thiếu thì tướng đầu của dữ liệu); chủ tướng sau cấp 20 là `commanderAfter`, thiếu thì vẫn là tướng đầu. Ấn "C" của chủ tướng trước cấp 20 luôn đứng sau tên; đổi chủ tướng thì chủ tướng sau cấp 20 có thêm ấn trước nhãn "Sau" (các dòng giữ chỗ ấn để nhãn "Sau" thẳng cột), ở trang chi tiết là nhãn "Chiến pháp sau". `data/khaihoang.json` bổ sung chủ tướng cho 3 cấu hình mặc định theo đúng ghi chú đã curate (Pháp Chính sau cấp 20; Gia Cát Khác sau cấp 20 ở đội Khương Duy · Hạ Hầu Uyên · Gia Cát Khác; Gia Cát Khác trước và sau cấp 20 ở đội Gia Cát Khác · Thái Sử Từ · Tả Từ).
- Policy `site-vi-260928-khai-hoang-gon` (thay tuple UI Khai hoang, ghim lại file nguồn, baseline 56664 location), publish generation `a6e3b605…`, re-pin `pipeline/team-route-handles.json`.

### Removed

- Mọi nội dung nguồn ở Khai hoang: khối "Lưu ý nguồn", link nguồn của Chạm Sứ, link nguồn trong panel chi tiết; cùng nút nhảy khối, tiêu đề "Đội khai hoang đề xuất", thanh điểm và ghi chú trên thẻ danh sách.

## 2026-09-28 (Góp ý, sửa lỗi ở footer)

### Added

- Nút **Góp ý, sửa lỗi** ở footer mọi trang (vi/zh) mở hộp thoại gồm Loại (Đề xuất tính năng, Báo cáo lỗi, Thông tin sai, Khác), Tiêu đề, Nội dung và Email tuỳ chọn; tự gửi kèm đường dẫn trang đang xem và ngôn ngữ (`js/feedback.js`). Không cần đăng nhập: khách ẩn danh qua Cloudflare Turnstile (chỉ nạp khi mở hộp thoại), người đã đăng nhập được điền sẵn email tài khoản.
- `community-worker`: `POST /api/feedback` lưu bảng D1 `feedback` (migration `0003_feedback.sql`) rồi gửi thư báo tới `nguyennlt.ncc@gmail.com` qua binding `send_email` `FEEDBACK_MAIL` (Email Routing của `tqccl.com`), `Reply-To` là email người gửi; thư lỗi không làm mất góp ý. Giới hạn 5 lần/giờ theo IP đã băm (ẩn danh) và 10 lần/giờ theo tài khoản. Secret mới `TURNSTILE_SECRET`, `IP_HASH_SECRET`; cách bật Email Routing ở [community-worker.md](./community-worker.md).
- Trang quản trị có tab **Góp ý**: lọc theo trạng thái/loại, chuyển Chưa xử lý ⇄ Đã xử lý (`GET /api/admin/feedback`, `POST /api/admin/feedback/:id/status`).

### Changed

- `GET /api/me` trả thêm `email` của chính người dùng.
- Turnstile nạp lười chuyển sang `js/turnstile.js` dùng chung cho công cụ đọc ảnh và hộp thoại góp ý; hành vi mở/đóng hộp thoại footer chuyển sang `js/modal-dialog.js` (Ủng hộ tác giả dùng chung).
- Chính sách bảo mật và Điều khoản sử dụng mô tả dữ liệu góp ý, thư báo qua Cloudflare Email Service và phạm vi nạp Turnstile.

## 2026-09-28 (Cùng Tồn: ô chọn Mùa, hàng phiên bản, thẻ Đội chuẩn)

### Changed

- Cùng Tồn dùng ô chọn Mùa của Đội chuẩn thay hàng nút kịch bản: mùa mới nhất (`binh-dien-xuan-thu`, OG · Binh Diễn Xuân Thu) đứng đầu, là mặc định khi URL thiếu `scenario` (replaceState, `COEXIST_LATEST_SCENARIO_ID` trong `js/app.js`) và mang nhãn "Mới nhất"; đổi mùa ghi `?scenario=` bằng pushState. Link cũ chỉ có `?group=` vẫn mở đúng mùa của nhóm đó.
- Hàng phiên bản "Cùng tồn 1–5" là chip viên (mobile: 5 nút số chia đều), ghi `?group=` bằng replaceState; chip không còn dòng tóm tắt đội.
- Phiên bản đang xem: một dòng tóm tắt (chuỗi đội của nguồn, "5 đội · 15 tướng · không trùng", link Nguồn) và ghi chú/gợi ý khai hoang/lưu ý nguồn gập trong `details` mặc định đóng; đội hiện bằng thẻ Đội chuẩn (`coexistTeamCard`: cấp độ, Cải tạo, CHỦ/PHÓ 1/PHÓ 2, chiến pháp, binh thư, nhãn phụ tướng).

### Removed

- Hàng nút kịch bản, ô tổng quan ba cột, thẻ đội riêng của Cùng Tồn và dòng tóm tắt đội dưới chip nhóm; hai vai trò chữ số liệu Cùng Tồn (30px serif desktop, 13px mobile) cùng biến CSS của chúng vì không còn dùng.

## 2026-09-28 (Trang chi tiết Đội chuẩn: một ngôn ngữ, Tier, link Tra cứu; Tra cứu thêm Binh thư)

### Added

- Tra cứu có nhóm thứ bảy **Binh thư** (`books`, mã `book:<slug tên Việt>` từ `js/lookup-ids.js`, nguồn `data/books-dict.json` được pin sha256 lúc build qua `#lookup-books-hash`). Hồ sơ binh thư chỉ có tên; hiệu ứng hiện "Đang cập nhật" vì dữ liệu nguồn chưa có mô tả.
- Nhóm Binh thư đọc thêm tên Hán nguồn từ `pipeline/recommended-identity-map.json` (tính lúc build, nhúng `#lookup-book-aliases`, `bookSourceAliases` trong `js/lookup-ids.js`): tìm được bằng chữ phồn thể và tên cũ (`以退為進` → `以直报怨`); hồ sơ bản zh có dòng `旧名` cho 4 binh thư đổi tên (`以治擊亂`, `以退為進`, `出奇制勝`, `開闔`).
- Trang chi tiết Đội chuẩn: dấu **Tier** nguồn ở đầu trang (render lúc build); chiến pháp và binh thư trong thẻ tướng là link tới hồ sơ Tra cứu. Mã hồ sơ tính lúc build (`recordLookupLinks` trong `src/lib/team-detail-pages.ts`, nhúng `#team-lookup-links`); tên không có hồ sơ (vd. `異族弓`) giữ dạng chữ.

### Changed

- Trang chi tiết Đội chuẩn chỉ một ngôn ngữ: bản Việt bỏ tên Hán của đội, tướng, chiến pháp và binh thư; bản `/zh/` giữ nguyên chữ Hán.
- Ghi chú từng tướng rời khỏi thẻ tướng, gom vào khối "Ghi chú" dưới đội hình kèm nhãn tên tướng (cả cấu hình thay thế và nội dung đội gốc).
- Giao diện trang chi tiết: thẻ tướng cao bằng nhau, gáy son cho chủ tướng, ô chiến pháp/binh thư dạng hàng có mũi tên khi là link, khối "Ghi chú" viền son, "Nguồn & phạm vi" thành chú thích nhỏ cuối trang.

### Removed

- Link nguồn ngoài của trang Đội chuẩn ("Xem nguồn" ở panel điểm và "Mở nguồn tham khảo") cùng `validateReferenceSourceUrl`; Đội khác/Khai hoang vẫn dẫn link nguồn qua `validateHttpSourceUrl`.

## 2026-09-27 (Hợp nhất `origin/main`: domain chính + danh sách theo trang vào bản song ngữ)

### Changed

- Nút `Xem thêm` và ghi chú số đội mỗi lượt của danh sách Đội chuẩn/Đội khác đi qua `L()` (có bản tiếng Trung); lượt mới của Đội chuẩn nối vào nhóm Tier đã có (hoặc thêm nhóm mới ở cuối) thay vì dựng lại cả lưới, nên thẻ đã hiện giữ nguyên node; tuple `ui:recommended/more-note` bind biểu thức `` `Mỗi lượt hiện ${PAGE_SIZE} đội` ``. Policy `site-vi-260927-primary-domain`: ghim lại hash 4 file nguồn, baseline inventory 56650 vị trí; không fingerprint `translate` nào đổi nên không có receipt mới. Publish generation `07869493…` (xoá generation `d96e5c79…`), re-pin `pipeline/team-route-handles.json`.
- Origin site của blog (`SITE_ORIGIN` trong `src/lib/blog-posts.ts`, phân biệt link nội bộ/ngoài), origin mặc định của community-worker (`DEFAULT_SITE_ORIGIN`) và test hreflang/sitemap bản `/zh/` chuyển sang `https://tqccl.com`.

## 2026-09-27 (Logo sách mở thay ấn quạt mưu)

### Changed

- Logo site (header, menu mobile, footer, thẻ Landing, dải CTA, hình mờ hero, hộp thoại ủng hộ) là `public/logo.png` 256px nền trong suốt, dựng từ `docs/design/brand/logo-concept-v2.png`; `public/favicon.png` (128px) và `public/og-image.png` dùng cùng logo. `public/logo.png` vào danh sách static public của verifier và có rule `_headers`.

### Removed

- Ấn quạt mưu ba lá: `src/lib/seal.ts`, CSS `.seal-blade-*`, icon quạt ở `docs/design/brand/` (`icon*.svg`, `app-icon*`) và `scripts/build-brand-logo.py` (sinh icon từ `seal.ts`). `public/brand-concept-v2.png` (606 KB) được thay bằng `public/logo.png` (44 KB).

## 2026-09-27 (Domain chính `https://tqccl.com`)

### Changed

- Site: `https://tqccl.com` là domain chính. `site` của Astro, canonical/`og:url`/`og:image`, `sitemap.xml` và `Sitemap:` trong `robots.txt` đổi từ `https://tqccl.pages.dev` sang `https://tqccl.com`.
- Cầu chuyển domain `src/lib/host-bridge.ts`: script inline đầu tiên trong `<head>` của mọi trang. Trên `tqccl.pages.dev`/`www.tqccl.com` chuyển về `https://tqccl.com` cùng path/query/hash, mang bốn khóa localStorage bền (`tqcclRecruitTracker`, `tqccl.rosterRecommend.scanState.v1`, `theme`, `tqccl.teamView.v1`) trong fragment `#tqccl-migrate=` (fragment không gửi lên server); trên `tqccl.com` chỉ ghi khóa chưa có, payload sai thì chỉ bỏ fragment. Preview `*.tqccl.pages.dev` và local không bị chuyển. Không có chữ UI mới; policy `site-vi-260927-primary-domain` (hash `SiteLayout.astro`), generation Recommended `3b08070d…` (thay `26f3dbd7…`, đã prune), `pipeline/team-route-handles.json` pin lại.
- Vision Worker: `ALLOWED_ORIGIN` (một origin) thay bằng `ALLOWED_ORIGINS` (danh sách exact, phân cách dấu phẩy) = `https://tqccl.com,https://www.tqccl.com,https://tqccl.pages.dev`, nên cả ba host đều soi ảnh được trong và sau khi chuyển domain (trước đó `tqccl.com`/`www` nhận 403). CORS echo đúng origin gửi lên kèm `Vary: Origin`, origin lạ không nhận `Access-Control-Allow-Origin`; `hostname` siteverify phải là host của một origin trong danh sách. Thiếu/rỗng biến → `503` (trước đây mở thành `*`). Cần deploy lại Worker (trước Pages) và khai đủ ba hostname trong widget Turnstile (xem `docs/deployment-guide.md` § Chuyển domain chính sang tqccl.com).

## 2026-09-27 (Đội chuẩn / Đội khác: dựng danh sách theo lượt; CI thử lại e2e một lần)

### Fixed

- `/doi-chuan/?season=all` dựng cả 1366 thẻ một lần: 3,6 s tới lúc ô `Mùa nguồn` hiện trên máy dev, 23 s khi CPU chậm 6 lần, nên CI (chậm ~5 lần) đỏ `?season=all keeps every Đội chuẩn season…`. Danh sách Đội chuẩn và Đội khác (Thẻ, Thẻ gọn, Bảng) nay hiện 60 đội đầu và nút `Xem thêm` nối 60 đội kế (cùng mẫu Tra cứu: chỉ nối lượt mới, focus đội đầu của lượt mới, số đếm `n / m đội` vẫn là cả danh sách); đổi mùa/lọc/từ khóa/kiểu hiển thị về lượt đầu. Sau sửa ô `Mùa nguồn` hiện sau ~0,15 s (CPU x1) / ~0,7 s (x6).
- Quay lại từ trang chi tiết: snapshot trở về ghi thêm khóa thẻ đã mở (`disclosures.target`), danh sách dựng đủ lượt tới thẻ đó rồi trả focus về link của nó (mốc cuộn khôi phục như trước).

### Changed

- `playwright.config.mjs`: `retries` = 1 khi `CI` được đặt (0 ở máy dev); reporter `line` liệt kê test "flaky" ở phần tổng kết.
- Test e2e P06-B1 (51 lần tải trang chi tiết trong một test) đánh dấu `test.slow()`: ở CPU chậm 6 lần vượt ngân sách 30 s mặc định (4/5 lần đỏ), sau đánh dấu 5/5 xanh.
- Chữ UI mới `Xem thêm`, `Mỗi lượt hiện 60 đội` khai `authored-vi` (`ui:recommended/more`, `ui:recommended/more-note`); policy `site-vi-260927-progressive-list`, generation Recommended `26f3dbd7…` (thay `0cb3ba92…`, đã prune), `pipeline/team-route-handles.json` pin lại.

## 2026-09-27 (Soi đội từ ảnh: căn giữa thẻ chọn ảnh)

### Fixed

- Trang Soi đội từ ảnh, từ 981px trở lên: trước lượt soi đầu (thẻ 2 và 3 còn ẩn), `.ana-layout` chỉ còn một cột 440px căn giữa. Trước đây thẻ 1 dạt trái, để trống khoảng 67% bên phải ở 1440px. Khi có kết quả thì quay lại hai cột 440px + 1fr; dưới 981px giữ nguyên một cột full-width.

## 2026-09-27 (Bản tiếng Trung toàn site `/zh/`)

### Added

- Bản tiếng Trung giản thể cho mọi route: `/zh/`, 8 trang mục, 3 họ trang chi tiết đội (1366 + 166 + 17 trang), `/zh/chien-bao/`, `/zh/quan-tri/`. Tiêu đề chi tiết bản zh dùng tên chữ Hán gốc (đội chuẩn) hoặc ghép tên tướng chữ Hán (đội khác, Khai hoang); dòng phạm vi dùng mã mùa + tên mùa chữ Hán gốc.
- `SiteLayout`: `<html lang>`, `og:locale`, hreflang vi/zh-Hans/x-default, nút chuyển ngôn ngữ ở header và menu mobile (giữ query/hash), toàn bộ chữ header/menu/footer theo ngôn ngữ trang; link game/cộng đồng có nhãn tiếng Trung.
- 404 chọn khối tiếng Trung cho đường dẫn dưới `/zh/`; sitemap thêm bản zh và `xhtml:link` hreflang; `llms.txt` liệt kê các mục bản Trung; `_headers` thêm `/zh/*`.

### Changed

- Trang mục và trang chi tiết chuyển nội dung vào `src/components/pages/*.astro` (route chỉ là vỏ mỏng); blog khai hreflang qua `SiteLayout`.
- Token font `--font-sans`/`--font-serif` dùng `--font-han`/`--font-han-serif`: bản Việt giữ nguyên, bản Trung thêm font CJK hệ thống; bản Trung không preload subset tiếng Việt.
- Bản dịch: 15 obligation `translate` đổi fingerprint (13 do dời nguồn sang `src/components/landing/Landing.astro`, `src/components/pages/RecommendedDetail.astro`, `LegacyDetail.astro`; `ui:recommended/introduction` và `ui:route-recommended/description` đổi chữ, bỏ tên SGSDeck) được duyệt lại độc lập ở batch receipt mới `site-review-zh-cutover-20260927` (gỡ item tương ứng khỏi batch `site-review-v5-056`, `-070`, `-094`). Policy ghim lại hash 36 file nguồn, thêm `Landing.astro` vào `sourceFiles`, baseline inventory 56648 vị trí (bỏ `src/lib/seal.ts` khỏi `sourceFiles` khi đổi logo); publish generation `d96e5c79…` (xoá các generation `0cb3ba92…`, `5a717307…`), re-pin `pipeline/team-route-handles.json`. `WORKFLOW_BUILD_ID` đổi vì bao đóng MCP thêm `js/i18n.js` (output MCP không đổi).

## 2026-09-27 (Bộ logo thương hiệu)

### Added

- Bộ logo `docs/design/brand/`: chữ "Cẩm Nang" (Noto Serif Display 700) + dòng phụ "GAME TAM QUỐC CHÍ – CHIẾN LƯỢC" (Be Vietnam Pro 600), tên đầy đủ "Cẩm Nang Game Tam Quốc Chí - Chiến Lược" ở `<title>`/`aria-label`; ở chữ "ẩ", dấu mũ thay bằng ba chấm Ngụy · Thục · Ngô xếp thế chân vạc (màu phe `--f-nguy`/`--f-thuc`/`--f-ngo`), dấu hỏi giữ nguyên. Tệp: `logo.svg`/`logo-dark.svg` (+ PNG), mark "ẩ" `logo-mark.svg`/`logo-mark-dark.svg` nền trong suốt, `app-icon.svg` nền giấy (+ PNG 512/180) cho favicon/app icon. Chữ outline từ `public/fonts` nên không phụ thuộc phông máy xem. Sinh lại bằng `scripts/build-brand-logo.py`.

## 2026-09-27 (Blog tĩnh song ngữ + SEO/AEO/GEO)

### Added

- Blog `/bai-viet/` và `/zh/bai-viet/` (danh sách + trang bài `/bai-viet/<slug>/`, `/zh/bai-viet/<slug>/`) sinh tĩnh lúc build từ `GET ${COMMUNITY_API_ORIGIN}/api/posts`; không khai biến → blog rỗng (trang trạng thái rỗng song ngữ), khai mà API/payload lỗi → build dừng. Markdown qua Sätteri, bỏ HTML thô, lọc scheme link/ảnh.
- Trang bài: breadcrumb, tác giả + ngày đăng/cập nhật + phút đọc, hộp tóm tắt, mục lục h2/h3, FAQ dạng `<details>`, bài liên quan theo thẻ, link bản dịch + hreflang; JSON-LD `BlogPosting`, `BreadcrumbList`, `FAQPage`; meta `article:*`, Twitter card, `og:image` = ảnh bìa. Trang danh sách: JSON-LD `CollectionPage` + `Blog` + `ItemList`.
- `rss.xml`, `zh/rss.xml`, `llms.txt` (tổng quan site và danh sách bài cho trình thu thập AI); sitemap thêm trang blog kèm `<lastmod>`; `_headers` revalidate các output mới; verifier kiểm blog tự nhất quán.

### Changed

- `robots.txt` khai tường minh `GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`; chặn `/quan-tri/`, `/zh/quan-tri/`, `/api/`.

## 2026-09-27 (Pipeline: rebuild teams.json tái tạo được)

### Fixed

- `python3 -m pipeline.build_json` nay tái tạo trùng byte `data/teams.json` và `data/facets.json` (trước dừng với 8 ID mất). Nguyên nhân và sửa: 6 Team PK `team-intro-50…55` (thêm tay 2026-07-03/07-08, không có trong HTML) chuyển sang input curate `pipeline/team-intro-supplement.json`, nối sau các nguồn HTML; `normalize.clean_text` bỏ dấu thanh kết hợp thừa (`Giả Hụ̉`, `Lục Tốṇ`, `Lỗ Túc̣` trong HTML, khác dạng Unicode với khoá alias) và chuẩn NFC; `aliases.json` thêm `heroNames` (sửa cả tên hiển thị: `Hoàng Phổ Tung`, `Đổng Trách`) và 4 alias chiến pháp/binh thư đã sửa tay trong artifact; ô CP1/CP2 gộp `A+B/C+D` tách theo ô; nickname dạng chuỗi chỉ áp cho Team PK, dạng `{nickname, sources}` ghi rõ nguồn (`Hổ Thần Cung` cả hai nguồn); sao nguyên ghi `4` thay vì `4.0`. Không đổi byte `data/`.

### Changed

- `pipeline.build_json` mặc định chỉ ghi `teams.json`, `facets.json`; `--overwrite-curated` mới ghi đè `coexist.json`/`khaihoang.json` từ HTML; `--check` so với `data/` không ghi (exit 1 nếu lệch). Docs `README.md`, `deployment-guide.md`, `system-architecture.md`, `codebase-summary.md`, `project-overview-pdr.md`.

## 2026-09-27 (Pipeline: nghỉ build_dict, prune generation, dọn repo, CI, docs)

### Removed

- Chuỗi `pipeline.build_dict` (đã bị chặn vĩnh viễn từ khi Tra cứu thống nhất sở hữu `heroes-dict.json`/`tactics.json`): `build_dict.py`, `crawl_tactics.py`, `link_tactics.py`, test và fixture `tests/fixtures/lingxi/`, hai bảng chỉ chúng đọc `pipeline/tactic-name-overrides.json`, `pipeline/role-tag-map.json`; rào `promote_unified_lookup` dò tiến trình `build_dict` đang chạy. `data/tactics-generic.json` giữ nguyên (artifact công khai `legacy-public/build-input`).
- Script npm `test:contracts`, `test:dev-contract` (hai file đã chạy trong `test:node`) và `test:e2e:astro` (project Playwright duy nhất là `astro`).

### Added

- `python3 -m pipeline.site_localization prune --root .` xoá mọi thư mục generation dưới `src/data/recommended-reference/` khác `generationId` mà `current.json` pin; từ chối và không xoá gì nếu thư mục được pin không tồn tại. Thêm vào quy trình publish (`docs/season-team-data.md`) sau `check --stage public`.
- `pipeline/common.py`: `canonical_json` (luôn `allow_nan=False`) và `sha256_hex`; thay 4 hàm `sha256` hex, 3 hàm và 5 chỗ inline `canonical_json` trùng lặp. Bốn file builder Tra cứu (`build_unified_lookup.py`, `lookup_translations.py`, `sgsdeck_identity.py`, `unified_lookup_identity.py`) giữ bản riêng vì byte của chúng nằm trong `executionHashes` của generation Tra cứu (sửa là phải publish lại); slug handle của `team_route_handles.py` giữ riêng (mirror `S(x)` của `src/lib/team-detail-routes.ts`). Không đổi byte output (`check --stage public`, `team_route_handles --check`, `build_season_data` trùng byte).

### Changed

- **Dọn repo theo Q5 = A: chỉ untrack + `.gitignore`, không viết lại lịch sử, không force-push** (blob cũ vẫn trong `.git`). Repo chỉ còn track generation Recommended đang pin (`0cb3ba92…`; xoá 36 generation cũ, 3284 file, ~211 MiB khỏi cây làm việc); ngừng track `pipeline/lookup-output/site-vi-candidate/`, `site-vi-activation/` (ignore `pipeline/lookup-output/*candidate*/`, `*activation*/`), `pipeline/recommended-missing-translations.json` (worksheet nay ghi ra `.cache/`), và 53 file media `assets/videos/team-info-from-download-260701/` (ignore `*.mp4`, `*.jpg`; `team-list.md` giữ lại, bỏ đường dẫn máy). Bản trên đĩa của media, `_site/`, `.wrangler/` gốc chuyển vào `~/.Trash/CamNangTQCCL-cleanup-260927/`.
- CI `mcp-worker.yml` chạy cả khi đổi `css/**`, `public/**`, `tsconfig.json`.
- Docs: `README.md`, `docs/deployment-guide.md` bỏ `build_dict` khỏi lệnh thường; `docs/system-architecture.md` ghi từ điển do Tra cứu thống nhất sở hữu, lỗi JSON hiện ở mount trang mục; `docs/project-overview-pdr.md` 8 trang mục theo đường dẫn (hash chỉ chuyển tiếp), 202 tướng/406 chiến pháp, 17 đội khai hoang; `docs/codebase-summary.md` số liệu tương ứng; `docs/unified-lookup.md` evidence hiện tại là transaction `site-vi-260926-1928` (`committed`, `lookup:064fd2d5…`), `--activation <activation-manifest>`; `docs/season-team-data.md` `parse_coexist_csv` là thư viện không CLI (cách gọi `build_content_links` bằng Python), bước `prune`; plan `260907-2333` đánh dấu `completed`.

## 2026-09-27 (Pipeline: ID ổn định, binh thư, crawler, khoá mùa, alias)

### Fixed

- `pipeline.build_json` không còn đánh số lại ID đội theo chỉ số toàn cục (rebuild từng đổi 110 ID `moi-phe`): `build_teams` giữ ID của `data/teams.json` đang commit theo (nguồn, tập tên tướng đã sắp; trùng thì theo thứ tự), đội mới nhận số kế tiếp của đúng nguồn, đội đã commit biến mất khỏi nguồn làm lệnh dừng và liệt kê ID. Hiện lệnh dừng với 8 ID (`team-intro-50…55`, `moi-phe-73`, `moi-phe-86`), nên không ghi đè artifact.
- `pipeline.build_books_dict` không còn ném `ValueError` với `归心` (Quy Thuận) và `兵行诡道` (Binh Hành Quỷ Đạo): hai dòng map mang cờ `outsideTeams: true` (sách không đội nào dùng), validator từ chối cờ khi sách đã có trong facet. `data/books-dict.json` giữ nguyên byte.
- `pipeline.crawl_sgsdeck_recommended`: bỏ cờ `--resume` không dùng (cache manifest là điểm tiếp tục), thêm `--freeze-inventory <picker.html>` ghi `scope-inventory.json` (trước không lệnh nào ghi file này); thiếu inventory thì báo đúng bước cần chạy.
- `pipeline.build_season_data` giữ khoá `pipeline/lookup-output/promotion.lock` của repo thay vì của cha `--output-dir` (ghi ra `/tmp/…` từng tạo khoá ở `/tmp/pipeline/…`, không loại trừ promotion Tra cứu), và từ chối khi còn transaction Tra cứu `activation-prepared`/`writing`.
- `pipeline.suggest_aliases` quét đúng `_TEAM_FILES` của `build_json` (bỏ `Team Đô Úy.html`), gom tướng theo `baseName` (không đề xuất `SP Tuân Úc` ~ `SP Tuân Úc(S)`) và bỏ tên đã là khoá trong `aliases.json`.
- `pipeline.hanviet.transliterate` chọn cụm đọc đặc biệt dài nhất (trước lấy cụm khớp đầu tiên theo thứ tự khai báo); bảng hiện tại không có cụm lồng nhau nên output không đổi.

### Changed

- Test `data/facets.json` = `build_facets(data/teams.json)` và tổng `sources` = tổng `statuses` = số đội; docs bỏ câu "facets lệch 1 đội". Docs lệnh builder Recommended thêm `--catalog data/heroes-dict.json` (bắt buộc), quy trình crawler thêm bước freeze.

## 2026-09-27 (Vision Worker và Research MCP)

### Fixed

- Vision Worker: lỗi KV (vd `KV PUT failed: 429`) không còn làm request rơi ra 500 thô của Cloudflare không có CORS: đọc KV lỗi coi như 0, ghi KV lỗi bị bỏ qua; mọi lỗi bất ngờ trả JSON 500 `Lỗi xử lý, thử lại sau` có CORS.
- Vision Worker: không còn trả `Model upstream lỗi <mã>`; upstream 429 → 503 `Dịch vụ AI đang quá tải, thử lại sau`, lỗi khác (401/403/5xx) → 502 `Dịch vụ AI tạm lỗi, thử lại sau`. Soi đội và Gợi ý đội hiển thị câu tiếng Việt riêng cho 502, quá tải và Worker chưa cấu hình.
- Vision Worker: `Content-Length` vượt `ceil(MAX_IMAGE_BYTES·4/3) + 4096` bị trả 413 trước khi đọc body, ghi KV hay gọi siteverify.
- Vision Worker: siteverify phải trả `hostname` đúng host của `ALLOWED_ORIGIN`; bỏ lớp replay KV (siteverify đã bảo đảm token dùng một lần), mỗi lượt bớt một đọc và một ghi KV. Bỏ ánh xạ "Token xác thực đã dùng" ở site.
- Vision Worker: IP băm bằng HMAC-SHA256 với secret `IP_HASH_SECRET`, IPv6 gom theo /64; thiếu hoặc rỗng secret → 503 `Dịch vụ soi ảnh chưa được cấu hình` có CORS, không đụng KV, siteverify hay model. **Deploy cần `wrangler secret put IP_HASH_SECRET` trước `wrangler deploy`** (`docs/deployment-guide.md`); bộ đếm per-IP cũ tự hết hạn sau 2 giờ.
- Vision Worker: danh sách tướng cho nhận diện chân dung đủ 202 tướng Giản thể (trước 112, lệnh sinh cũ in tên Phồn thể có khoảng trắng); `worker/test/hero-names.test.ts` báo lệch khi `data/heroes-dict.json` đổi.
- Gợi ý đội từ kho: ba nút đọc ảnh khoá cùng lúc khi một thẻ đang đọc và lấy token Turnstile một lần, nên không còn gửi cùng một token hai lần; nén ảnh lỗi không còn reset widget và bỏ token.
- Research MCP: sau `TQCCL_MCP_NEXT_TOKEN_NOT_AFTER` token NEXT hết hiệu lực (401) còn CURRENT vẫn 200, thay vì cả dịch vụ trả 503 `SERVICE_MISCONFIGURED`. Origin không được phép trả 403 (trước 400), kết quả vượt `TQCCL_MCP_MAX_RESULT_BYTES` trả 413 (trước 500); bảng mã lỗi trong `docs/mcp-research-server.md`.
- Test e2e `gameplay config keeps precedence over old reference selectors` so URL Cùng Tồn kèm `scenario` mà boot tự ghi (trước đỏ ngẫu nhiên tuỳ thời điểm so).

### Changed

- Guard ảnh của Vision Worker không giải mã rồi mã hoá lại toàn ảnh: kiểm ký tự bằng regex, tính kích thước từ độ dài và padding, chỉ giải mã 12 byte đầu cho magic bytes (ảnh 1,4 MB: ~12,4 ms → ~1,7 ms). Base64 không chuẩn (thiếu padding, có khoảng trắng bên trong) nay bị 400; trình duyệt luôn gửi base64 chuẩn.
- `worker/README.md`: contract `{image, turnstileToken, mode}`, 4 chế độ và shape response, mã lỗi, Cloudflare Pages thay GitHub Pages, ba secret bắt buộc.
- Policy `site-vi-260927-worker` (hash `js/analyze.js`, `js/roster-recommend-ui.js`; thêm 3 tuple `authored-vi`), publish generation `0cb3ba92…` (xoá generation `eeaa9c42…` của Phase 5), re-pin `pipeline/team-route-handles.json`. `WORKFLOW_BUILD_ID` không đổi.

## 2026-09-27 (Hiệu năng runtime)

### Changed

- Mỗi trang chỉ tải và xác minh nguồn dữ liệu chính nó dùng (bảng nguồn theo trang ở `docs/code-standards.md`): `/khai-hoang/` còn 2 request `/data/` (trước 11), Tra cứu và Theo dõi chiêu mộ 5 (trước 11), Soi đội và Gợi ý đội 7 (trước 11), Đội chuẩn/Đội khác/Cùng Tồn 11 (trước 15); trang chi tiết Đội chuẩn/Đội khác tải `teams.json` một lần (trước hai lần) và không còn tải kho Tra cứu, Cùng Tồn, Khai hoang; chi tiết Khai hoang chỉ tải publication và `khaihoang.json`.
- `loadWebsiteDisplay` nhận `{paths}` và băm các nguồn song song; `localizeData` từ chối nguồn chưa được publication xác minh. Bộ nạp byte dùng chung `createByteLoader()` (một request mỗi đường dẫn, lần lỗi được tải lại khi "Thử lại") thay cho ba bộ nạp riêng của `app.js`, `team-detail.js`, `khaihoang-detail.js`.
- `app.js` tải kho Tra cứu, `team-tier.json` và mô hình mùa song song; lỗi kho Tra cứu chỉ báo ở trang dùng nó. Boot chỉ render phạm vi một lần và chi tiết cấu hình chỉ dựng đúng hàng được mở.
- Theo dõi chiêu mộ: tóm tắt normalize state một lần (pity và lịch sử 5★ tính trên state đã normalize); 5 banner × 2000 sự kiện từ ~33 ms xuống ~5 ms mỗi lần render.
- Policy `site-vi-260927-hieu-nang` (hash 5 file JS; inventory không đổi), publish generation `eeaa9c42…` (xoá generation `75a88d67…` của phần 4b), re-pin `pipeline/team-route-handles.json`.

### Fixed

- Test e2e N5-3 (`recommended-browser.spec.mjs`) không còn đọc URL trong trang ngay sau Back khi hai mục lịch sử cùng URL (đỏ ngẫu nhiên cả trước phase này).

## 2026-09-27 (Xoá code chết phần 4b: MCP, Vision Worker, pipeline)

### Removed

- MCP `LegacyDomainAdapter` chỉ còn `findSimilarTeams` và `recommendTeams` (hai method production gọi); bỏ 15 method còn lại cùng import `js/roster-scan-map.js`, `js/roster-scan-state.js` khỏi bao đóng workflow. Test ghim danh sách method thay bằng test hành vi: đội tương tự trả đúng đội đã đọc, gợi ý đội chỉ dùng tướng/chiến pháp có trong kho.
- MCP export chết hoặc chỉ test dùng: `LOOKUP_SIDECAR_FILES`, `ReleasePointer`, `requiresConfirmation`, `applyConfirmedCorrections`, `fromScrubSafeDigest`; trong `contracts.ts`: `createHeroSlot`, `parseBrowserScanConfirmation`, `parseConfirmationBinding`, `parseRosterSnapshot`, các kiểu `UnresolvedObservation`, `ConfirmationDecision`, `RecommendationResult`, `RecommendationRequest`, `ResultPage`, `DomainError` và kiểu/helper chỉ chúng dùng; trường `AuthenticatedBearer.slot`.
- Vision Worker: `parseAndValidate`, `AnalyzeResult.raw`, `GuardOk.bytes`.
- Pipeline: CLI `build_recommended_evidence`/`main()` của `pipeline/sgsdeck_recommended.py` và `pipeline/sgsdeck-recommended-evidence.json` (không ai đọc; các `parse_*`, `join_recommended_evidence` giữ nguyên); `build_registry`, `allocate_child_ids` của `pipeline/unified_lookup_identity.py`; `compile_data_candidate`, `check_data_candidate`, `LEDGER_PATH` của `pipeline/site_localization.py` (`ui_source_locations` đọc ledger theo `policy["artifacts"]["ledger"]`); `EXPECTED_COUNTS` của `pipeline/parse_team_intro.py`; `STAT_MAP`, `stat_focus_vn` của `pipeline/hanviet.py`.
- 15 file output reviewer mồ côi trong `pipeline/localization-reviews/` (không batch receipt nào trỏ tới).

### Changed

- Policy `site-vi-260927-xoa-code-chet-b` (hash `worker/src/schema.ts`, `js/analyze-map.js`; inventory không đổi), publish generation `75a88d67…` (xoá generation `8e1f0231…` của phần 4a), re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` đổi vì bao đóng MCP bớt hai file (output MCP không đổi).

## 2026-09-27 (Xoá code chết phần 4a: JavaScript, Astro, CSS)

### Removed

- Module không trang nào nạp: `js/team-pk.js`, `js/meta-cu.js`, `js/tactics.js`, `js/hero-list.js`, `js/hero-detail.js` và `js/derive-team-faction.js` (chỉ còn phục vụ khối dựng hàng chết của `app.js`), cùng entry trong `src/lib/public-artifact-manifest.mjs` (không còn phát ra `dist/js/`) và test chỉ phủ chúng.
- Chuỗi bộ lọc cũ: `createTeamFilterSection`, `createSeasonTeamSection`, `facetCount`; `teamCard`, `seasonTeamCard`, `coexistGroup`, `bestTier`, `tierClass`, `STATUS_LABEL` của `js/render.js`; `applyFilters`, `emptyState` của `js/filters.js` (còn `normalizeText`, `teamSearchBlob` dùng chung với MCP); `validateTeamFilters`, `filterSeasonRows`, `rowFacet` của `js/season-ui-state.js`. CSS không còn ai dùng: `.card-head`, `.head-right`, `.tag.t-book`, `.fchip.recommend`, `.tac-card`, `.tac-search`, `.combo-input`, `.team-filter-bar select`, `.flabel-inline`, `.cam-nang-status` và khối `.detail-score` đầu bị ghi đè.
- `app.js`: lời gọi `update` của hai mục `team-pk`/`meta-cu` không tồn tại, `queryForSection`, các trường hàng chỉ phục vụ chúng và `lookupUI`; lỗi khởi động nay được `console.error`.
- Export không có caller production: `clearReturnSnapshot`, `resolveTeamDestination`, `loadVerifiedLegacyTeam`, `lockedConstraints`, `heroIdentityKey`, `LOOKUP_PAYLOAD_NAMES`, 5 hằng chữ của `js/detail-actions.js` (bỏ `export`), `findAdmittedVariant`, `teamDetailHtmlPaths`, `src/lib/recommended-reference-data.mjs`.
- Engine gợi ý đội: trường `presetId`, `presetReason`, `coexistSetBonus`, `score` và hai phần tử luôn 0 của `rankingTuple`; thứ tự gợi ý không đổi.
- Nhánh không tới được: chặn paste theo tab cũ ở Soi đội, nhãn `food` và cảnh báo khoá chi phí lạ ở Tra cứu, `if (!value) continue` ở bảng Đội chuẩn.

### Changed

- Bản dịch: bỏ 2 tuple `translate` `ui:season/tier-sort`, `ui:season/tier-label` (mục ledger và item receipt); owner inventory của `data/coexist.json` là `js/render.js::seasonCoexistGroup`. Policy `site-vi-260927-xoa-code-chet-a`, publish generation `8e1f0231…` (xoá generation `b3636bad…` của phần 3c), re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` đổi vì file thuộc bao đóng MCP bị sửa (output MCP không đổi).
- `docs/codebase-summary.md`, `docs/system-architecture.md`: bảng module mô tả Landing + 8 trang mục, `team-filter-section.js`, `render.js`, `filters.js` và bộ Tra cứu hiện có.

## 2026-09-27 (UI/UX phần 3c: trang chi tiết, shell)

### Fixed

- Trang chi tiết Đội chuẩn/Đội khác: byte dữ liệu lệch pin (ví dụ `data/teams.json` đổi sau deploy) báo "Không thể xác minh dữ liệu đội hình…", không còn "Hãy kiểm tra kết nối"; chỉ lỗi fetch/HTTP mới là lỗi mạng (hàm dùng chung `isNetworkError` trong `js/detail-actions.js`, Khai hoang dùng cùng hàm).
- "Sao chép liên kết đội" chép URL của trang chi tiết không kèm `from` (trạng thái danh sách của người gửi); Khai hoang giữ `variant` đang chọn. Ô dự phòng khi clipboard lỗi cũng hiện URL này.
- Trang chi tiết: đầu trang canh trên (`align-items: start`), panel nguồn cao của Khai hoang không còn đẩy tiêu đề xuống cách link "Quay lại" ~200px.
- Panel đầu trang chỉ còn nút sao chép (Đội khác, cấu hình Khai hoang không có nguồn) không còn khung viền trông như ô trống.
- Tagline dưới logo của 8 trang mục là mô tả một dòng của chính mục trong menu (ví dụ Tra cứu "Xem tướng, chiến pháp, trang bị, quân sư"), không còn "Tra cứu đội hình theo kịch bản" chép ở 5 trang; Landing không còn tagline "Tất cả — tham khảo".
- Mục đang xem nổi bật: dòng menu mobile có `aria-current` có vạch và nhãn son; nút "Công cụ" trên header được đánh dấu khi đang ở một trong ba công cụ.
- Theme tối: link "website chính thức" ở mục Tải game khi hover dùng `--accent-ink` (không còn 1,77:1).
- Nút đổi giao diện giữ tên "Giao diện tối", chỉ `aria-pressed` đổi theo trạng thái.
- 8 trang mục có `<noscript>` với `h1` tên mục và lời nhắn cần JavaScript; khối phạm vi mùa có `role="group"` để nhãn "Phạm vi đội hình" có hiệu lực.

### Changed

- Mô tả `/cung-ton/` bỏ "và phiên bản luật" (trang không còn bộ chọn luật).
- Preload thêm subset vietnamese của Be Vietnam Pro 400 và Noto Serif Display 700.
- Mọi trang khai `og:site_name`, `og:locale=vi_VN` và `og:image` tuyệt đối trỏ `public/og-image.png` (1200×630, ấn 兵 + tên logo; lệnh sinh ở `docs/design/so-binh-phap/README.md`); `_headers` thêm luật `/og-image.png` (17 luật), verifier khoá byte ảnh.
- Bản dịch: đổi chữ `ui:section-page/cung-ton` metaDescription; thêm `ui:layout/theme-toggle`, `ui:layout/section-noscript` (đều `authored-vi`); policy `site-vi-260927-ui-ux-c`, publish generation `b3636bad…` (xoá generation trung gian `f1fcb066…` của phần 3b).

## 2026-09-27 (UI/UX phần 3b: công cụ, Chiêu mộ)

### Fixed

- Gợi ý đội: kho rỗng thì nút "Xác nhận dữ liệu đã đọc" và "Gợi ý 5 đội" khoá, bước Kiểm tra/Gợi ý ở trạng thái chờ (không còn ✓ khi chưa đọc gì). Mục "Nên thêm" trống báo "Đã đủ 5 đội." khi danh sách đã đủ 5 đội, "Chưa có đội phù hợp để thêm từ kho hiện tại." khi không đội nào thêm được.
- Soi đội, Gợi ý đội: widget Turnstile lỗi (ví dụ 110200) không còn ném `TurnstileError` ra trang; token bị bỏ và trang báo "Xác thực chống bot không thành công. Tải lại trang rồi thử lại." (hàm dùng chung `renderTurnstileWidget` trong `js/analyze.js`).
- Gợi ý đội: ô chọn tệp hệ thống ("Choose File") ẩn như Soi đội; mỗi thẻ đọc ảnh có nút "Chọn ảnh" mở hộp chọn tệp và hiện tên tệp đã chọn.
- Gợi ý đội: tên đọc từ ảnh có độ tin thấp (không khớp từ điển, chỉ phiên âm) gắn dấu "kiểm tra" và đứng đầu danh sách ở bước Kiểm tra.
- Soi đội: tướng đoán từ chân dung (`sure: false`) không còn được tính là tướng khớp khi tìm đội tương tự nhưng vẫn vào mẫu số (đọc 3 tướng, 1 không chắc → `2/3`, không còn `2/2` với dấu đủ). MCP `tqccl_match_team` nhận tướng canonical đã xác nhận nên kết quả không đổi.
- Soi đội: bước cuối ghi "Đã đọc xong — kiểm tra lại kết quả đã đọc" (kết quả nằm dưới form ở bề rộng hẹp, không phải "bên phải").
- Chiêu mộ: tiêu đề form và lịch sử 5★ ghi tên lượt tiếng Việt (`Miễn phí 1`, không còn `free_1`); số lượt trong lịch sử so với mốc bảo hiểm của chính gói (không còn cố định `/30`).
- Chiêu mộ: form 5★ của lượt ngày không còn ô Ngày, ghi vào đúng ô của lưới đã mở; lượt ngày đã ghi (Không ra/Ra 5★) không nhận thêm 5★, nên không còn sự kiện trùng.
- Chiêu mộ: trang để mở qua nửa đêm tự vẽ lại lưới ngày mới (hẹn giờ tới nửa đêm địa phương, kiểm lại khi quay về tab), bốn ô về "Chưa quay" và bấm được.

### Changed

- Gợi ý đội: chế độ "Nhiều hột" xếp số hột đỏ trước bậc (cả lượt chọn tham lam lẫn tìm kiếm full-box, full-box so tổng hột của danh sách khi cùng số đội); "Meta T0 → T1" giữ thứ tự cũ. Engine dùng chung với MCP nên output gợi ý đội MCP ở chế độ `redStars` đổi theo; `WORKFLOW_BUILD_ID` đổi.
- Bản dịch: đổi chữ `ui:analyze/step-done`, `ui:roster/add-empty`; thêm `ui:roster/add-full`, `ui:roster/scan-pick-action`, `ui:roster/flag-check`, `ui:analyze/turnstile-error` (đều `authored-vi`); policy `site-vi-260927-ui-ux-b`, publish generation `f1fcb066…` (xoá generation `17a9c663…` của phần 3a) và re-pin `pipeline/team-route-handles.json`.

## 2026-09-27 (UI/UX phần 3a: danh sách đội, Cùng Tồn, Tra cứu)

### Fixed

- Đội chuẩn/Đội khác: mũi tên ô `Mùa nguồn` và các nút mở nhóm lọc (Nhóm, Nguồn) không còn mất nét ở `/doi-khac/` (mỗi icon dựng node SVG riêng).
- Đội chuẩn nhận `?season=all` (link từ Tra cứu): ô `Mùa nguồn` có lựa chọn `Tất cả` và hiện đúng lựa chọn đó thay cho mùa mặc định.
- Đội hai tướng ở nguồn (ô thứ ba để trống, ví dụ `yxms-005`) hiện ô `—` có tên truy cập "Nguồn để trống" trên thẻ, bảng và trang chi tiết thay cho "Nội dung tiếng Việt chưa sẵn sàng".
- Tên đội chuẩn đã dịch hết dùng ngoặc thường: `Gian Hùng Kỵ（Lữ Bố）` → `Gian Hùng Kỵ (Lữ Bố)` (chuẩn hoá ở `resolve_team_display_name`; tên còn chữ Hán giữ nguyên).
- Không còn hai trang chi tiết cùng `<title>` hoặc cùng mô tả: Đội chuẩn thêm mã mùa (`Hoàng Cân Thuẫn (PK-S26)`), Đội khác trùng tên thêm nhãn nguồn; còn trùng thì thêm số thứ tự (` · 2`). `scripts/verify-astro-dist.mjs` chặn tiêu đề/mô tả trùng.
- Cùng Tồn chỉ còn một điều khiển kịch bản: bỏ select `Mùa` trong đầu mục, hàng nút kịch bản (thứ tự registry) ghi `?scenario=` bằng pushState, reload giữ và Back về kịch bản trước; URL chưa có `scenario` chọn kịch bản của `group` trong link cũ, không thì kịch bản đầu (replaceState). Đóng chi tiết cấu hình (nút hoặc Escape) trả focus về tiêu đề Cùng Tồn.
- Link quay lại từ trang chi tiết chỉ giữ khoá thật của trang: Cùng Tồn `group`, `config`, `scenario`, `ruleset`; Soi đội, Gợi ý đội không giữ khoá nào.
- Tra cứu: mở thẻ từ chế độ tất cả không còn chuyển lưới sang một nhóm (`group` là bộ lọc người dùng chọn, không suy từ `id`); bấm lại chip đang nhấn để về tất cả. Đóng hồ sơ đã mở trong phiên lùi lịch sử (một lần Back sau đó về trạng thái trước khi mở); Back giữ số lượt "Xem thêm" đã mở và trả focus về thẻ vừa mở; "Xem thêm" chỉ nối lượt mới và đưa focus tới mục đầu của lượt đó.
- Tra cứu: con số "đội chuẩn" trong "Trong cẩm nang" là chữ thường (link "Tìm tướng này trong Đội chuẩn" giữ nguyên); hồ sơ tướng hiện `Điểm nội chính`, `Thưởng sưu tầm`, `Quy tắc điểm đỏ` khi dữ liệu có; nút đóng hồ sơ trên mobile (≤ 680px) ghim ở góc trên khi cuộn.

### Changed

- Nút chế độ xem của hai trang danh sách đội đổi nhãn `2 cột` / `4 cột` / `Bảng` → `Thẻ` / `Thẻ gọn` / `Bảng` (aria "Xem dạng thẻ", "Xem dạng thẻ gọn"); `?view=luoi|bang` và khoá nhớ `tqccl.teamView.v1` giữ nguyên.
- Bản dịch: đổi chữ 4 obligation `authored-vi` của nút chế độ xem, thêm 4 (`ui:recommended/source-empty-seat`, `ui:lookup/hero-civil-points`, `hero-collectible-bonus`, `hero-red-rules`); policy `site-vi-260927-ui-ux-a`, publish generation `17a9c663…` (xoá generation trung gian `07792857…`) và re-pin `pipeline/team-route-handles.json`.

## 2026-09-27 (7 lỗi nặng)

### Fixed

- Trang dùng `js/season-context.js` không còn hỏng trên Safari 16: regex cờ `v` thay bằng `/(?![\n\r\t])\p{C}/u` (cùng hành vi); test mới `tests-js/browser-baseline.test.mjs` kiểm mọi module JS phát hành chạy được trên cú pháp ES2022.
- Tra cứu: tìm không dấu coi `đ`/`Đ` là `d`/`D` ("dieu thuyen" ra Điêu Thuyền); khoá tìm tính một lần mỗi mục thay vì mỗi lần gõ.
- Gợi ý đội: dòng "Thiếu tướng:" của "Đội mạnh nhưng chưa thể xây dựng" hiện tên tướng theo từng vị trí (lựa chọn trong vị trí nối bằng " / ") thay cho mã `hero:…`.
- Soi đội: chọn ảnh khác trong lúc đang soi không còn làm nút "Soi đội" kẹt; widget Turnstile luôn reset sau lượt soi, kết quả của ảnh cũ bị bỏ.
- Chiêu mộ: nhập JSON kiểm từng tài khoản, gói, lượt quay, lượt ngày (khoá lượt, số lượt hữu hạn ≥ 1, tham chiếu tài khoản/gói có thật) và chạy thử trước khi ghi đè; file hỏng báo "Dữ liệu không hợp lệ.", dữ liệu cũ giữ nguyên.
- Gợi ý đội: đọc lại cùng ảnh đội đã xây không nhân đôi đội khóa; hai đội khóa dùng chung tướng/chiến pháp thì giữ đội đầu, đội sau vào xung đột (trước đây bỏ cả hai và tướng của chúng bị gợi ý lại). Mỗi đội khóa có nút "Bỏ đội", thêm nút "Xóa toàn bộ kho" (có hỏi xác nhận).
- `pipeline.recommended_team_dedup` nhận `--pack pipeline/localization-inputs/recommended.json` thay cho `--cache` khi máy không có cache crawler; pack phải khớp `baseline.sourcePins` (ledger sinh ra trùng byte với ledger hiện có).
- Sửa tên hỏng trong `data/teams.json` (script một lần, dữ liệu dựng sẵn NFC): bỏ dấu chấm dưới rời ở `Lục Tốn`, `Giả Hủ`, `Lỗ Túc` (cả tên tướng `(S)` và 7 tên đội moi-phe-72, 86, 113–116, 133), `SP Hoàng Phổ Tung` → `SP Hoàng Phủ Tung`, `SP Đổng Trách` → `SP Đổng Trác`, tên đội `Trách Thuyền Bố` → `Trác Thuyền Bố`, chiến pháp `Thịnh Khí` → `Thịnh Khí Linh Địch`; các đội này nay sở hữu được trong Gợi ý đội. Giữ nguyên `Bái Sư …` và `Tinh·Phong Thi Trận` (chiến pháp bản tinh). Alias tương ứng thêm vào `pipeline/aliases.json`, khoá nickname `Hoàng Phủ Tung|…` đổi theo; sinh lại `data/facets.json` và `pipeline/recommended-other-teams.json` (bằng `--pack`; counts không đổi, 40 đội Đội khác). Handle URL giữ nguyên. Test mới `tests-js/teams-data-integrity.test.mjs` (NFC + mọi đội sở hữu được, trừ danh sách chờ nguồn có lý do). Publish generation `07792857…` (bỏ generation trung gian `5c666843…`), re-pin `legacyTeamsSha256`.
- Bản dịch: thêm 4 obligation `authored-vi` (`ui:roster/locked-remove`, `locked-remove-aria`, `clear-all`, `clear-all-confirm`), policy `site-vi-260927-loi-nang`, publish lại cùng đợt sửa tên (generation cuối `07792857…`) và re-pin `pipeline/team-route-handles.json`; `WORKFLOW_BUILD_ID` MCP sinh lại (engine gợi ý đội dùng chung).

## 2026-09-27 (đường dẫn công cụ)

### Changed

- Ba trang Công cụ dùng đường dẫn ghi rõ tên: `/chieu-mo/` → `/theo-doi-chieu-mo/`, `/soi-doi/` → `/soi-doi-tu-anh/`, `/goi-y-doi/` → `/goi-y-doi-tu-kho/` (menu, Landing, sitemap, canonical, `_headers`, allowlist `safeReturnUrl`, hash cũ `#recruit-tracker`/`#analyze`/`#roster-recommend`). Đường dẫn cũ không redirect, trả trang 404 tĩnh như URL ngoài inventory. Bản dịch: đổi id obligation `ui:section-page/<đường dẫn>` + entrypoint, ghim lại hash nguồn và digest inventory trong policy; cần publish generation mới + re-pin `pipeline/team-route-handles.json`.

## 2026-09-26 (thẻ đội + lưới 4 cột)

### Changed

- Thẻ đội của `/doi-chuan/` và `/doi-khac/` dựng lại chung một bố cục: gáy thẻ tô màu phe, điểm nguồn nằm trong ô ấn son viền kép (nhãn "ĐIỂM"), đội chưa có điểm dùng cùng ô ấn viền đứt nét "—" (trình đọc màn hình đọc "Chưa có điểm nguồn") nên đầu thẻ hai trang cùng hình dạng; vai trò Chủ tướng chữ son; chân thẻ nền giấy nhạt với CTA "Chi tiết" dạng nút chữ son 44px thay cho nút mực đặc lặp lại.
- Dòng tướng co giãn theo bề rộng thẻ bằng container query: thẻ ≥ 480px giữ ba cột `vai trò | tên | chiến pháp + binh thư`, thẻ hẹp hơn (lưới gọn, tablet, mobile) xếp tên → chiến pháp → binh thư.
- Chuyển kiểu hiển thị thành ba nút `2 cột` / `4 cột` / `Bảng`: `4 cột` (`?view=luoi`) là lưới thẻ gọn, số cột theo bề rộng vùng kết quả (4 ở 1440px, 3 ở 1280px, 2 ở 1024px, 1 ở mobile); lựa chọn nhớ chung cho hai trang qua `tqccl.teamView.v1`, URL chỉ mang `view=luoi|bang`. Dưới 1280px nút chỉ còn icon.
- Bản dịch: 5 obligation `authored-vi` của nút chuyển kiểu hiển thị (`2 cột`, `4 cột`, `Bảng` + aria), policy `site-vi-260926-the-doi-luoi`, publish generation `1a4fd71a…` và re-pin `pipeline/team-route-handles.json`; probe `tokens.json` (`the-doi`, `dong-tuong`, `chuyen-the-bang`, `nut-chinh`) cập nhật theo thẻ mới.
- Dòng tướng: nhãn biến thể `40Y`/`SP`/`CO` đổi thành con dấu viền mảnh cùng màu chữ (nền trong suốt; CO dùng token mới `--khien-ink` để đạt ≥ 5,4:1) và luôn cùng hàng với tên tướng; ở thẻ rộng ô tên phủ mọi hàng nên tên nhiều dòng không còn đẩy dòng binh thư xuống. Chiến pháp thành chip son nhạt (mobile: vùng bấm 44px, chip nhìn thấy 30px), tên binh thư chuyển sang mực đậm `type.tag` để nổi hơn nhãn "Binh thư ·".
- Sidebar lọc `/doi-chuan/`, `/doi-khac/` gọn lại: hàng 36px thay cho 44px, nhóm ngăn bằng vạch mảnh, số đếm thành viên nhỏ canh phải, mục đang bật dùng dải nền nhạt + ô tích đặc thay cho cả hàng đen, `Xóa lọc` ẩn khi không có gì để xóa. Panel cao 572px → 438px ở `/doi-chuan/`. Mobile giữ chip 44px.
- Bỏ bộ chọn `Danh mục` ở `/doi-chuan/`, `/doi-khac/`: danh sách luôn gộp mọi danh mục nguồn; `?category=` cũ bị bỏ khỏi URL lúc tải trang và không lọc gì, link quay lại từ trang chi tiết chỉ còn `season`. Ô `Mùa nguồn` thành một khung gọn (nhãn nhỏ trên giá trị, mũi tên phải, cả khung là vùng bấm). Bản dịch: bỏ obligation `ui:recommended/category-label`, policy `site-vi-260926-bo-danh-muc`, publish generation `0ddbd034…` và re-pin `pipeline/team-route-handles.json`.
- Lưới `4 cột`: dòng binh thư xuống dòng hiện đủ tên thay cho cắt một dòng "…" (tên binh thư thứ ba trở đi trước đây không đọc được).
- Bỏ bộ chọn `Mùa` / `Phiên bản luật` và dòng "Tất cả — tham khảo" khỏi hai công cụ `/soi-doi/`, `/goi-y-doi/`: công cụ luôn đối chiếu/gợi ý trên dữ liệu đội cũ, bỏ ô "Xem đội ngoài phạm vi để tham khảo", thông báo phạm vi và ô "Thử nghiệm cấu hình chưa xếp hạng"; `?scenario=`, `?ruleset=`, `?config=` cũ bị bỏ khỏi URL lúc tải, link "Mở scan / nhập kho" trong chi tiết cấu hình trỏ `/goi-y-doi/`. Hai trang không còn nhận `#season-controls`/`#season-artifact-hashes`. Bản dịch: bỏ obligation `ui:analyze/outside-heading`, `ui:analyze/outside-note`, policy `site-vi-260926-bo-mua-cong-cu`, publish generation `f93a51ea…` và re-pin `pipeline/team-route-handles.json`.

## 2026-09-26 (Sổ binh pháp)

### Changed

- Redesign toàn site theo giao diện "Sổ binh pháp": Landing ở `/` và 8 trang mục tĩnh (`/doi-chuan/`, `/doi-khac/`, `/cung-ton/`, `/khai-hoang/`, `/tra-cuu/`, `/chieu-mo/`, `/soi-doi/`, `/goi-y-doi/`) thay cho SPA một trang dùng hash; mọi hash/URL cũ được Landing chuyển tiếp qua `js/legacy-routes.js`, `?detail=`/`?legacyTeam=` vẫn mở đúng trang chi tiết.
- Shell dùng chung một lần (`SiteLayout`): header, menu thả, menu mobile toàn màn hình, footer; theme sáng/tối theo lựa chọn đã lưu hoặc hệ điều hành, chặn nháy bằng script inline trong `<head>`.
- Token hoá toàn bộ giao diện: `docs/design/so-binh-phap/tokens.json` là nguồn duy nhất cho màu/giá trị vi mô và danh mục component; khối CSS cũ ("legacy") đã xoá hết, `node scripts/design-tokens.mjs --check` báo 0 giá trị thô.
- Font self-host (Be Vietnam Pro + Noto Serif Display, subset latin/latin-ext/vietnamese) ở `public/fonts/`, phục vụ cùng `/css/styles.css` và `public/_headers`.
- Giao diện tối được rà trên DOM thật: sửa các cặp chữ/nền không đạt 4,5:1 của nút CTA header, nút CTA Landing, nhãn biến thể SP/CO và pill phe bằng token mới `--on-fill`/`--f-nguy-strong`; thêm token vai trò chữ cho nhãn biến thể, badge loại binh nhỏ và dòng phân loại phạm vi.
- Shell: nav ngang chỉ hiện từ 1280px (dưới mốc đó header dùng ☰), panel menu thả neo trong khung nhìn, footer dùng chung nằm ở đáy trang ngắn, trang 404 có lề trang như các trang khác.
- A11y/responsive: control ≥ 44px trên mobile, không cuộn ngang ở 320/390/768/1440, focus-visible rõ, menu thả/hộp thoại có `aria-expanded`/Escape/focus trả về, ô chọn ảnh native của Gợi ý đội có tên truy cập được (`aria-labelledby`), Turnstile 300px nằm trong khung cuộn ở bề rộng hẹp.
- Tài liệu mô tả đúng mô hình mới: `design-guidelines`, `code-standards`, `system-architecture`, `deployment-guide`, `unified-lookup`, `README`.
- Vòng sửa nit của redesign: trạng thái "đang chọn" và nút chính ở theme tối dùng họ token mới `--select*`/`--f-*-select` (nền chọn `#EDE6D8` + chữ `#16140F`) thay vì mượn màu dải header — nền chọn đạt 14,82:1 với nền trang và 13,53:1 với chip chưa chọn (WCAG 1.4.11 ≥ 3:1); theme sáng giữ nguyên giá trị cũ nên không đổi pixel.
- Đổi Mùa ở Soi đội / Gợi ý đội nay gọi `turnstile.reset` khi bỏ token nên widget cấp token mới thay vì khoá nút tới lúc hết hạn; `?view=the` (mặc định) bị bỏ khỏi URL bằng `replaceState`; Escape đóng panel lọc mobile và trả focus về nút; hộp thoại hồ sơ chừa lề hai bên ở 821–1279px.
- Sửa `activationRate` sai đơn vị của `tactic:thien-uy-khieu-tran` (50 → 0,5) ngay tại bước nhận giá trị trong pipeline, kèm bảng hiệu chỉnh có lý do, ledger disposition `corrected-public` và kiểm khoảng 0–1 cho mọi tỷ lệ kích hoạt; mã trích dẫn `(Bahamut bsn=…)` chỉ bị ẩn ở lớp hiển thị, dữ liệu và ledger giữ nguyên.
- Sửa lỗi bố cục mobile: `--space-38` chưa từng được khai làm hàng tướng trên thẻ mất cột nhãn (nay là token `size.col-hero-role` 38px); bảng xem trước của Landing ở bề rộng hẹp xếp dọc nên cột điểm không còn phải cuộn ngang; dấu `·` của dòng phụ thẻ Tra cứu không còn mồ côi ở đầu dòng khi xuống hàng; nguồn gốc mã QR (lệnh sinh + phiên bản `qrcode@1.5.4`) nay nằm trong comment của chính `<svg>` nên có trong `dist/index.html`.
- Sửa theo audit ảnh ghép với artboard "Sổ binh pháp": header trang trong đặt nav sát thương hiệu, panel/footer "Tra cứu" bỏ dòng lặp (tiêu đề là link), footer mobile có pill cộng đồng + phụ đề nhà phát hành, Landing đổi bố cục "Hai kho đội" + thanh bảng dải tối + thẻ xem trước gọn theo artboard; chip lọc Đội chuẩn/Khai hoang xếp theo số đội giảm dần, nút "Chi tiết" luôn ở mép phải, bảng Đội chuẩn đúng bề rộng cột và cột Điểm căn phải; Tra cứu tách dòng vai trò, sửa khoảng cách ô tìm, ô chân dung mobile 96px, thang chỉ số /120, hồ sơ không che nav; Khai hoang mỗi tướng một hàng `tên | Trước → Sau` (mobile 3 dòng) và trang chi tiết chọn cấu hình bằng chip; Cùng Tồn tách pill cấp đội/tag tướng, mobile chọn nhóm bằng hàng số và gập ô tổng quan; Chiêu mộ/Soi đội/Gợi ý đội bỏ chữ lặp và thẻ rỗng, ô lượt 1 cột trên mobile; `color-scheme` theo theme. Lệch giữ có lý do ghi ở mục "Audit 260926" của từng báo cáo `visual-phase-0N.md`.

## 2026-08-25

### Changed

- Retire 48 team Đô Úy khỏi artifact công khai, tab/hash/module website và toàn bộ kết quả Research MCP; website còn 9 section và dữ liệu public còn 166 team (56 Team PK, 110 Meta phe cũ) cùng 31 tier row.
- Giữ `pipeline/do-uy-ss18-source.json` làm archive nguồn thô, loại `Team Đô Úy.html` khỏi pipeline build và thêm lớp lọc MCP để snapshot cũ không tái công khai source `do-uy`.

## 2026-08-01

### Changed

- Research MCP đóng code, canonical manifest và sáu data artifact trong cùng một private Worker Static Assets version; CLI/stdio vẫn đọc filesystem và tám tool không đổi.
- Release production chuyển sang manual exact-SHA Worker Versions: candidate `0%` được xác minh bằng Version Override trước khi promote duy nhất `100%`, với reconciliation response mơ hồ và ownership-safe rollback.
- Bỏ runtime/release/control-plane R2, AWS SDK và npm release path; giữ edge rate control, managed bearer và denylist credential cũ.

## 2026-07-11

### Fixed

- Sửa mapping chính thức `Nhanh Trí Động Não`: `灵机一动`, Chủ động 30%→55%, chỉ Kỵ/Khí giới, tăng Trí–Thống–Mị theo ảnh client Việt; trả `才辩机捷` về tên fallback `Tài Biện Cơ Tiệp`.
- Bỏ alias OCR `灵机 → 临机` để ảnh không còn bị map nhầm sang `Thời Cơ Chiến Thắng`; bổ sung test hồi quy pipeline, artifact và OCR.

## 2026-07-03

### Added

- Team PK thêm 3 đội SP Quan Vũ theo meta PK-S26: Pháp Quan Lưu Bị, Pháp Quan Mã Đại, Quan Quân Thương; gắn tier T0 cho 3 đội mới và Quan Tinh Khiên hiện có.
- Team PK thêm 2 đội SP Lô Trực mùa `Anh Hùng Mệnh Thế`: Thái Sư Cung (T0) và Cự Mã Cung (T0.5).
- Team PK bổ sung nickname/tên gọi meta cho 33 đội, ví dụ Hoàng Mã Thương, Vinh Quang Thương, Hoàng Quan Thương, Kỳ Lân Cung, Thái Úy Khiên.
- Team PK bổ sung và verify tier PK-S26 `Anh Hùng Mệnh Thế` từ Zeabur; sau rà lại có 30/55 đội có badge tier và 19 đội T0 chắc hơn, bỏ T0 của Vinh Quang Thương và hạ Đô Đốc Cung bản Lỗ Túc về T0.5.

## 2026-06-26

### Added

- Tab `Đô Úy (ss18)`: tách team `do-uy` (37 team) khỏi Team PK, filter bar inline (loại binh / phe / tier / khuyến nghị), badge khuyến nghị, gán quốc gia, sắp xếp tier T0→T1.
- Section `Tra cứu tướng`: 112 tướng, chip lọc (thích tính binh chủng / vai trò / phe / sao) + search fuzzy (Việt bỏ dấu / Hán-Việt / Hán), modal chi tiết tướng (`js/hero-list.js`, `js/hero-detail.js`).
- Engine tier theo team: `pipeline/team-tier-map.json` → `data/team-tier.json` (`build_team_tier`), badge hiện bậc tốt nhất + tooltip multi-source; `suggest_team_tier` parse offline gợi ý curate đầu mùa.
- Từ điển binh thư Hán→Việt (`data/books-dict.json` qua `build_books_dict`).

### Changed

- Team PK render team-intro; Meta phe cũ render moi-phe; team `do-uy` ẩn khỏi Team PK.
- Mobile: hamburger menu section (`js/mobile-section-menu.js`) + drawer bộ lọc Team PK (`js/mobile-filter-drawer.js`).

## 2026-06-23

### Changed

- Giữ mô tả/mục tiêu tiếng Trung trong `effect`/`target`, bổ sung `effectViet`/`targetViet` cho 6 chiến pháp đã dịch.
- Thẻ tra cứu chiến pháp hiển thị tiếng Việt trước và nguyên văn tiếng Trung sau; record chưa dịch vẫn hiển thị tiếng Trung.
- Pipeline áp bản dịch thủ công từ `tactic-name-overrides.json`, tránh mất dữ liệu song ngữ khi rebuild.

### Fixed

- Đưa menu trang mobile vào nút hamburger góc trái header, bỏ logo kiếm, và tách `Bộ lọc` Team PK thành action riêng; drawer lọc có nút đóng, nút `Tìm / Xem kết quả`, overlay/Escape để thoát, và focus/accessibility state rõ hơn.
- Đồng bộ tên và mô tả tiếng Việt theo ảnh game cho `Đánh Đâu Thắng Đó`, `Khắc Địch Chế Thắng`, `Hợp Quân Tụ Chúng`, `Thịnh Khí Linh Địch`, `Phá Trận Thôi Kiên`, `Đánh Bại Quân Địch`.
- Tách đúng `Khắc Địch Chế Thắng` (`克敌制胜`) và `Đánh Bại Quân Địch` (`折冲御侮`) thành hai chiến pháp riêng.
- Thêm test hồi quy cho nội dung 6 chiến pháp và tham chiếu `Đánh Bại Quân Địch` trong artifact JSON.
