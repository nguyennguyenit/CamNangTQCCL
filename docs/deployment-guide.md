# Hướng dẫn triển khai

## Tổng quan

Deploy tách hai surface: static site trên Cloudflare Pages và Vision proxy trên Cloudflare Workers. Pipeline dữ liệu chạy local trước deploy, không chạy trên Pages. Bản này là hướng dẫn evergreen; phiên bản/commit/URL preview theo thời điểm nằm ở [Deployment Record](deployment.md).

## Prerequisite

- Node `24.20.0` theo `.node-version`, pnpm `12.15.0` (theo `packageManager`) và Chromium cho Astro build/E2E.
- Python 3 cho pipeline và test dữ liệu.
- Cloudflare account, Wrangler login, Pages project, Worker và Turnstile widget.
- API key của ít nhất một nhà cung cấp AI OpenAI-compatible đọc được ảnh (vd DeepSeek platform.deepseek.com, số dư trả trước; hoặc OpenCode Zen), nhập ở tab **AI** của `/quan-tri/` rồi gán vào chuỗi của từng tính năng — không đặt trong env.
- Khi rebuild: HTML export đúng tên trong `Meta Team PK/`; raw crawl cache hoặc quyền/network để recrawl.
- Windows: `.gitattributes` ép mọi file văn bản checkout bằng LF (`* text=auto eol=lf`) dù `core.autocrlf=true`, vì pipeline/MCP băm byte working tree nên CRLF làm lệch digest đã ghim (từng ghim nhầm hash CRLF của `data/khaihoang.json`). `*.csv` giữ `-text` (snapshot có CRLF thật). Clone Windows cũ vẫn còn file CRLF trên đĩa sau khi kéo rule này (`git add --renormalize .` chỉ sửa index, không viết lại file): commit hoặc `git stash` thay đổi local, rồi `git rm --cached -r -q . && git reset --hard` để checkout lại toàn bộ bằng LF; hoặc clone mới.

## Preview và test local

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

Mở URL Astro in ra terminal, không dùng `file://`. Kiểm tra artifact deploy:

```bash
pnpm run build
pnpm run preview
```

Full verification tại repository root:

```bash
pnpm run check
pnpm run build
pnpm run test:dist
pnpm run verify
pnpm run test:e2e
pnpm run test:node
python3 -m unittest discover -s tests
(cd worker && pnpm install --frozen-lockfile && pnpm test && pnpm run typecheck)
```

Cài Chromium một lần bằng `pnpm exec playwright install chromium`. Test Node/E2E cũng kiểm tra local HTTP preview, routed HTTPS, private-path exclusion và mixed-content mà không gọi live third-party.

Contract route chi tiết, `404.html`, `robots.txt`, `sitemap.xml`, `_headers` và `_redirects` thuộc `pnpm run test:dist` (`tests-js/astro-dist-contract.test.mjs`, `tests-js/seo-dist-contract.test.mjs` cho link path/JSON-LD/llms/bất biến zh-gaps và `tests-js/pages-headers-contract.test.mjs`) cùng `pnpm run verify` (gồm `node scripts/report-zh-gaps.mjs --check`: `docs/zh-gaps.md` phải khớp dữ liệu Tra cứu). Hành vi trình duyệt của route và 404 kiểm bằng:

```bash
pnpm exec playwright test tests-e2e/team-detail-pages.spec.mjs
```

Các lệnh này chạy trên preview local; chúng không chứng minh response của Pages.

## Rebuild dữ liệu có kiểm soát

Các lệnh dự án:

```bash
python3 -m pipeline.build_json
python3 -m pipeline.suggest_aliases
python3 -m pipeline.build_books_dict
python3 -m pipeline.build_team_tier
```

Curate tier từ HTML xếp hạng tải tay:

```bash
python3 -m pipeline.suggest_team_tier path/to/saved-tier-list.html
```

`suggest_team_tier` chỉ in gợi ý; maintainer review rồi cập nhật `pipeline/team-tier-map.json` trước khi chạy builder tier.

### Cảnh báo bắt buộc

`pipeline.build_json` mặc định chỉ **ghi đè** `data/teams.json` và `data/facets.json`; từ HTML hiện có cộng `pipeline/aliases.json`, `pipeline/team-nicknames.json` và `pipeline/team-intro-supplement.json` (6 Team PK `team-intro-50…55` curate ngoài HTML) và `pipeline/team-youtube-pk-s27.json` (đội đề cử YouTube, ID `youtube-<n>`) kết quả trùng byte bản commit. `--check` chỉ so với `data/` và exit 1 nếu lệch, không ghi. `coexist.json`/`khaihoang.json` đã curate vượt HTML (variants, options, đội bổ sung): chỉ `--overwrite-curated` mới ghi đè chúng, và hiện `khaihoang.json` sẽ mất phần curate. Builder cố ý loại `Team Đô Úy.html`; `pipeline/do-uy-ss18-source.json` giữ 40 record nguồn thô làm archive và không được publish. Một clone sạch thường thiếu HTML nguồn và raw crawl cache vì chúng bị ignore.

**ID đội là ID công khai** (handle trong `pipeline/team-route-handles.json`, tier, ledger Đội khác đều neo vào đó). `build_teams` đọc `data/teams.json` đang commit và giữ ID theo (nguồn, tập tên tướng đã sắp): trong một khóa, đội có nội dung y hệt bản đã commit giữ đúng ID đó trước (đội mới cùng bộ tướng chen lên trên trong sheet không lấy ID cũ), phần còn lại theo thứ tự xuất hiện; đội mới nhận số kế tiếp của đúng nguồn. Đội gốc mới cần handle qua `team_route_handles --rebind --append-legacy` (xem phần route chi tiết bên dưới). Đội đã commit không còn trong nguồn (kể cả khi tên tướng trong HTML khác tên đã sửa trong `data/teams.json`) làm lệnh dừng và liệt kê ID, không ghi file nào. Sửa tên trong `data/teams.json` thì phải sửa cả input: `normalize.clean_text` bỏ dấu thanh kết hợp thừa (`Giả Hụ̉`, `Lục Tốṇ`, `Lỗ Túc̣` trong HTML) và chuẩn NFC; `aliases.json` `heroes` chỉ gộp `baseName`, `heroNames` sửa cả tên hiển thị; nickname dạng chuỗi chỉ áp cho Team PK, dạng `{"nickname", "sources"}` ghi rõ nguồn. Xem trước bằng `python3 -m pipeline.build_json --check` (chỉ đọc).

Quy trình an toàn:

1. Copy/backup `data/` ngoài worktree hoặc tạo branch/worktree riêng; chạy `python3 -m pipeline.build_json --check`, phải không còn ID bị mất.
2. Xác nhận HTML/cache/map nguồn đủ và expected count đã phản ánh đường build thực.
3. Chạy từng builder; không dùng `--recrawl` nếu chưa chấp nhận network/source drift.
4. So sánh schema, count, ID, source distribution và nội dung diff; không chỉ nhìn test pass.
5. Chạy full gate; chỉ commit artifact sau review.

## Static Pages

Production origin: `https://tqccl.com` (domain chính). `https://www.tqccl.com` và `https://tqccl.pages.dev` gắn cùng Pages project, phục vụ cùng bản build và chuyển về domain chính (xem [Chuyển domain chính sang tqccl.com](#chuyển-domain-chính-sang-tqcclcom)).

Build contract:

```text
Root directory: repository root
Build command: pnpm run build
Build output: dist
Node: 24.20.0
```

Astro dùng static output, không adapter. Pages Function duy nhất là [`functions/api/[[path]].ts`](../functions/api/[[path]].ts): proxy same-origin `/api/*` sang `community-worker` (service binding `COMMUNITY`, không có thì `COMMUNITY_API_ORIGIN`) để cookie phiên là first-party; `.github/workflows/pages-deploy.yml` chạy `wrangler pages deploy dist` ở repository root nên đóng gói kèm `functions/`. Mọi trang HTML (kể cả trang chi tiết đội) vẫn là file tĩnh trong `dist/`; `functions/` không nằm trong `dist/`. `dist/` phải chỉ chứa `index.html` (Landing), `404.html`, `sitemap.xml`, `robots.txt`, đúng bộ tám trang mục (`<mục>/index.html`), 7 trang nhóm Tra cứu, đúng bộ trang chi tiết đội sinh từ catalog, đúng bộ trang riêng Tra cứu sinh từ ledger slug, bộ llms của `llmsDocuments()` (chỉ bản Việt), output blog, trang đội cộng đồng, bản `/zh/` và `/ja/` của các trang HTML (trừ `404.html`), manifest-approved `js/`, `css/`, `fonts/`, `data/`, `_headers` và `_redirects`. Shared verifier dẫn xuất allowlist từ chính các inventory đó, đối chiếu raw bytes với source và từ chối `pipeline/`, `worker/`, tests, plans, symlink, secret-like hoặc file lạ. Với dữ liệu ngày 2026-11-18, build ra 8698 trang HTML (gồm 2949 trang riêng Tra cứu = 983 mục × vi/zh/ja), sitemap 8685 URL và 37 file `/llms/…`; con số đổi theo dữ liệu, không phải hằng số để kiểm tay. Sau mỗi lần promote Tra cứu phải dựng lại `data/lookup-ja.json` (`python3 -m pipeline.build_lookup_ja --write`, rồi `--check`), nếu không build dừng vì lệch `lookupGenerationId` ([ja-lookup-data.md](ja-lookup-data.md)).

Publication hiển thị là một snapshot fail-closed: `data/website-display.json` pin source JSON, generation Recommended và generation/hash Lookup đã review. `pnpm run build` kiểm publication hiện hành trước Astro; `pnpm run verify` kiểm lại publication và exact `dist/`. Không publish candidate site nếu Lookup công khai chưa được promote đúng candidate.

Blog là HTML tĩnh sinh lúc build từ community API: `src/lib/blog-posts.ts` gọi `GET ${COMMUNITY_API_ORIGIN}/api/posts` một lần cho cả lần build. Biến môi trường build `COMMUNITY_API_ORIGIN` (origin http(s) của `community-worker`, khai ở Pages → Settings → Environment variables cho Production và Preview) **không khai** → blog rỗng (trang danh sách trạng thái rỗng, feed rỗng); **đã khai** mà API lỗi, trả không phải JSON hoặc payload sai hợp đồng (slug/lang/status/ngày ISO, trùng `(lang, slug)`/`(lang, translationKey)`) → build dừng, không deploy nửa vời. Output blog: `bai-viet/index.html`, `zh/bai-viet/index.html`, `bai-viet/<slug>/index.html` (bài vi), `zh/bai-viet/<slug>/index.html` (bài zh), `rss.xml`, `zh/rss.xml`, `llms.txt`; sitemap thêm hai trang danh sách và mọi bài kèm `<lastmod>`. Tập bài do API quyết định nên `scripts/verify-astro-dist.mjs` đọc lại bài từ chính `dist/` và bắt buộc blog tự nhất quán: mỗi bài có JSON-LD `BlogPosting` đúng URL/ngôn ngữ/ngày và canonical đúng, trang danh sách (JSON-LD `CollectionPage`) và RSS liệt kê đúng tập bài cùng ngôn ngữ, `llms.txt` nhắc đủ URL, sitemap khớp byte kể cả `lastmod`.

Trang đội cộng đồng cũng sinh lúc build từ cùng origin: [`src/lib/community-teams.ts`](../src/lib/community-teams.ts) gọi `GET ${COMMUNITY_API_ORIGIN}/api/community-teams/export` một lần (dùng chung cho hai route trang đội, trang danh sách và sitemap), với cùng chính sách: **không khai** → 0 đội (danh sách `noindex`, không trang đội); **đã khai** mà API lỗi (kể cả Worker cũ chưa có export → 404), trả không phải JSON hoặc payload sai schema v1 (vd. `schemaVersion` khác 1, id, tướng/chiến pháp, binh chủng, ngôn ngữ, ngày không đọc được, id trùng) → build dừng. Output: `doi-cong-dong/<id>/index.html` và `zh/doi-cong-dong/<id>/index.html` cho mỗi đội; sitemap chỉ thêm bản gốc theo ngôn ngữ văn bản, và thêm hai trang danh sách khi đủ ngưỡng index. Verifier đọc lại tập đội từ `dist/` như blog; hợp đồng trang và SEO ở [Kiến trúc hệ thống](system-architecture.md#cộng-đồng-phía-trình-duyệt).

Xuất bản/gỡ bài, duyệt/xoá đội, khoá/mở khoá/xoá tài khoản gửi dispatch `site-publish` để build lại; workflow còn chạy theo lịch hằng ngày. Điểm gửi, kết quả và thứ tự triển khai Worker trước `main`: [Community Worker](community-worker.md#build-lại-site-khi-nội-dung-công-khai-đổi).

Trang mùa Đội chuẩn `/doi-chuan/<mã mùa>/` (và `/zh/…`) sinh từ [`src/lib/season-pages.ts`](../src/lib/season-pages.ts) cùng registry mùa (`seasons.json`) của generation đã pin: mỗi mùa cũ có đội một trang, mùa hiện tại (`defaultSourceSeasonId`) và mùa 0 đội không có trang. Khi mùa mặc định đổi, trang cũ của mùa mới hiện tại biến mất nên `public/_redirects` có 301 `/doi-chuan/<slug>/ → /doi-chuan/` (vi + zh) do `python3 -m pipeline.lookup_route_handles --write` sinh và `--check` giữ khớp; `pnpm run verify` kiểm lại luật này trong `dist/_redirects`. Sau khi publish generation Recommended mới hoặc đổi mùa mặc định, chạy `--write` rồi commit `public/_redirects`.

Trang chi tiết đội là route tĩnh sinh sẵn: `/doi-chuan/<mùa>-<handle>/` cho mỗi bản ghi Recommended, `/doi-khac/<handle>/` cho mỗi đội gốc trong `data/teams.json` có phương án admitted + đủ dữ liệu (đội gốc còn lại ở `hiddenLegacy`: không dựng trang, trả 404, handle vẫn giữ trong ledger để quay lại đúng URL khi đủ dữ liệu), và `/khai-hoang/<handle>/` cho mỗi đội Khai hoang trong publication đã xác minh. [`src/lib/team-detail-routes.ts`](../src/lib/team-detail-routes.ts) là inventory dùng chung cho build và verifier, đọc handle đóng băng trong `pipeline/team-route-handles.json` (ledger v3, publication Recommended v1) và **fail** nếu ledger lệch generation/hash/key-set, handle không routable hoặc route trùng; `dist/` không được thừa/thiếu trang. Hai khoá top-level `recommendedSeasons` (mùa của mỗi hàng đang công bố) và `retiredRecommended` (segment đã ngừng công bố → `sourceConfigId` từng giữ nó) chỉ dành cho pipeline, inventory bỏ qua. Handle gán một lần; khi publication sinh successor chạy `python3 -m pipeline.team_route_handles --rebind` (chỉ đọc ledger và generation đang chọn, không cần generation cũ): hàng còn lại cùng mùa giữ handle; hàng nguồn đã gỡ rời ledger, URL của nó trả 404 và segment thành tombstone vĩnh viễn; hàng đổi mùa bỏ segment cũ như hàng gỡ rồi nhận handle như hàng mới; hàng mới (kể cả id quay lại) nhận handle suy từ tên, trùng segment đang sống hoặc tombstone thì thêm hậu tố từ `sourceConfigId`, vẫn trùng thì `-2`, `-3`…; tombstone không bao giờ được cấp lại, kể cả cho id từng giữ nó. Rebind không sinh lại handle. `data/teams.json` đổi thì `--rebind` dừng; sau khi review, `--rebind --append-legacy` giữ nguyên mọi handle legacy đã công bố (id legacy biến mất làm lệnh dừng) và cấp handle cho đội gốc mới theo thứ tự trong file: slug tên/biệt danh, trùng handle đang sống thì thêm slug ASCII của id đội, vẫn trùng thì `-2`, `-3`…; sau đó `python3 -m pipeline.team_route_handles --check` trước `pnpm run build`. Không có SPA fallback/redirect: `404.html` top-level giữ `not-found-title`, không boot `app.js` hoặc detail entry; URL cũ `/teams/...` hay bất kỳ handle ngoài catalog phải trả 404 tĩnh thay vì root shell.

Trang riêng Tra cứu `/tra-cuu/<nhóm>/<slug>/` (và `/zh/…`) sinh từ [`src/lib/lookup-detail-routes.ts`](../src/lib/lookup-detail-routes.ts), đọc slug đóng băng trong `pipeline/lookup-route-handles.json`. Ledger pin `generationId` của `data/lookup-manifest.json` và hash `data/books-dict.json`; build **fail** nếu pin lệch, tập mã khác corpus hoặc ledger bị sửa tay. Vì vậy mỗi khi generation Tra cứu đổi (sau `promote_unified_lookup`) hoặc `books-dict.json` đổi, chạy trước `pnpm run build`:

```bash
python3 -m pipeline.build_books_dict                # chỉ khi sửa pipeline/books-han-viet-map.json (id binh thư viết tay, đổi tên Việt thì tên cũ vào `aliases`)
python3 -m pipeline.lookup_route_handles --write   # giữ mọi slug đã cấp, cấp slug cho mã mới, chuyển mã đã rời corpus sang retired, làm mới pin, sinh lại public/_redirects
python3 -m pipeline.lookup_route_handles --check
node scripts/report-zh-gaps.mjs                     # sinh lại docs/zh-gaps.md (báo cáo zh thiếu chữ); `pnpm run verify` chạy `--check` và đỏ khi file lệch dữ liệu
```

`--write` từ chối ledger đã bị sửa tay; không sửa slug bằng tay để "đẹp" URL vì URL đã công bố. Mã không còn trong corpus không có trang, slug của nó vẫn bị giữ để không bao giờ trỏ sang mục khác. Chiến pháp đã gộp (mã cũ nằm trong `lookup.formerIds` của mã giữ, `data/tactics.json`) có redirect `301` từ URL cũ sang trang mã giữ, cùng locale (`/tra-cuu/…` và `/zh/tra-cuu/…`, URL có `/` cuối); `public/_redirects` do `--write` sinh từ ledger và `--check` báo lỗi khi file lệch, không sửa tay. Mã bỏ hẳn (không mã giữ nào liệt kê) vẫn trả 404 tĩnh. Nếu mã đã gỡ quay lại corpus, `--write` bỏ rule của nó; trình duyệt đã cache 301 vẫn chuyển hướng cho tới khi cache hết. Bộ llms (`/llms.txt`, `/llms/*.txt`, `/llms-full.txt`) sinh lại theo dữ liệu ở mỗi build, không có bước riêng.

`public/_headers` đặt `Cache-Control: public, max-age=0, must-revalidate` cho mọi shell, trang mục, trang chi tiết, bản `/zh/`, blog/RSS, bộ llms, JS/CSS/font/data và ảnh tĩnh; danh sách luật chỉ nằm trong chính file đó và được `tests-js/pages-headers-contract.test.mjs` kiểm phủ đủ output đã publish. Riêng rule `/*` đặt `Referrer-Policy: strict-origin-when-cross-origin` cho mọi route: trang chi tiết đội đọc `document.referrer` cùng origin để dựng nút Quay lại (Cmd/Ctrl/middle-click, tab mới, link `?detail=` cũ), nên chính sách phải nằm trong repo chứ không chỉ ở zone Cloudflare (production đã trả cùng giá trị; sau promotion kiểm `Referrer-Policy` cùng lúc với `Cache-Control`).

Rule `/*` cũng đặt `Strict-Transport-Security: max-age=86400` (HSTS bước 1, #193): một ngày, **chưa** `includeSubDomains`, **chưa** `preload`, redirect 301 http → https giữ nguyên. Pages Function `/api/*` không nhận `_headers`, nhưng trình duyệt nhớ HSTS theo host từ bất kỳ response HTTPS nào nên không cần thêm ở đó. Không bật HSTS ở dashboard zone cùng lúc (hai nguồn sẽ lệch nhau). Sau promotion kiểm `curl -sSI https://tqccl.com/ | grep -i strict-transport-security` cùng lúc với `Cache-Control`, quan sát một tuần (không có than phiền truy cập HTTP hợp lệ, chứng chỉ ổn) rồi mới nâng `max-age` bằng một PR riêng; `includeSubDomains` và đăng ký preload chỉ làm khi chủ dự án gật riêng. Gỡ HSTS: xoá dòng trong `_headers`, trình duyệt quên sau tối đa `max-age` đã gửi. Cách "xoá dòng rồi chờ" này khoá người dùng đã nhớ HSTS vào HTTPS tới hết `max-age` đã gửi: nếu HTTPS hỏng thì họ không vào được site bằng HTTP trong suốt thời gian đó, và càng lâu khi đã nâng `max-age`.

Rollback chủ động bằng `max-age=0`:

1. **Pha `max-age=0`:** trong cùng một PR, thay giá trị header thành `Strict-Transport-Security: max-age=0` trong `public/_headers`, và đồng bộ assertion HSTS trong `tests-js/pages-headers-contract.test.mjs`. Test này ghim `const strictTransportSecurity = "max-age=86400"` (hoặc `max-age` đang chạy nếu đã nâng) và đòi rule `/*` cùng mọi route phải có đúng giá trị đó; đổi hằng này thành `max-age=0`. Không sửa test thì PR rollback chạm `public/**` kích hoạt workflow **MCP gate** (`.github/workflows/mcp-gate.yml`), trong đó `check:repository` chạy `test:dist` và `test:node`, và gate đỏ.
2. **Chạy lại gate trước khi merge/deploy:** `node --experimental-strip-types --test tests-js/pages-headers-contract.test.mjs` phải pass hết; chạy đủ thì `pnpm run check:repository` trong `mcp-worker`. Chỉ deploy khi gate xanh.
3. **Sau deploy, kiểm header thật:** header `max-age=0` phải được phục vụ qua HTTPS, vì trình duyệt đã nhớ HSTS chỉ xoá HSTS khi truy cập lại qua HTTPS và nhận `max-age=0`. `curl -sSI https://tqccl.com/ | grep -i strict-transport-security` phải in `max-age=0`; `https://www.tqccl.com/` trả `301` sang `https://tqccl.com/` nên kiểm bằng `curl -sSIL https://www.tqccl.com/ | grep -iE '^(HTTP|location|strict-transport-security)'`.
4. **Giữ header `max-age=0`** ít nhất bằng `max-age` cũ dài nhất đã từng gửi, để trình duyệt từng ghé site trong khoảng đó có cơ hội quay lại và nhận lệnh xoá. Lệnh xoá chỉ có tác dụng khi trình duyệt quay lại qua HTTPS với chứng chỉ hợp lệ; giữ đủ lâu không bảo đảm mọi trình duyệt đều quay lại, trình duyệt không quay lại chỉ tự hết hạn chính sách HSTS cũ sau tối đa `max-age` đã gửi.
5. **Pha xoá header:** trong cùng một PR, xoá dòng `Strict-Transport-Security` trong `public/_headers`, và đổi assertion HSTS trong `tests-js/pages-headers-contract.test.mjs` sang đòi rule `/*` không còn header `strict-transport-security` (bỏ giá trị HSTS khỏi object mong đợi của `/*`, đổi các `assert.equal` HSTS và điều kiện "một nguồn duy nhất"). Chạy lại gate như bước 2 trước khi merge/deploy, rồi kiểm `curl -sSI https://tqccl.com/ | grep -i strict-transport-security` không còn in dòng nào.

Không có `includeSubDomains` không có nghĩa HSTS chỉ nằm trên domain chính: các host Cloudflare Pages phục vụ cùng artifact (`*.pages.dev`, URL preview) cũng gửi header HSTS, và trình duyệt nhớ HSTS riêng cho từng host đó; kiểm bằng `curl -sSI https://tqccl.pages.dev/ | grep -i strict-transport-security`.

Local test chỉ xác nhận syntax, coverage của mọi shell/trang mục/trang chi tiết/raw asset (gồm `fonts/`) đã publish và exact copy vào `dist/_headers`; phải quan sát header response thật trên Pages preview trước promotion. Pages parse `_headers` như deployment control, không phục vụ file này như static asset.

Header trên `*.pages.dev` chưa chứng minh được header trên custom domain. Zone `tqccl.com` có Browser Cache TTL riêng: để mặc định (4 giờ) thì Cloudflare đè `max-age=0` của JS/CSS/font/ảnh (các đuôi file Cloudflare cache mặc định) thành `max-age=14400`, còn HTML và JSON vẫn `max-age=0`. Hậu quả sau mỗi deploy: trình duyệt đã vào site trong 4 giờ trước đó nhận HTML mới nhưng chạy module JS cũ. Sự cố 18/11/2026: `/ja/…` render lại toàn bộ nội dung bằng tiếng Việt vì `js/i18n.js` cũ chưa có `ja`, header vẫn tiếng Nhật. Zone phải đặt Browser Cache TTL là **Respect Existing Headers**, và sau mỗi lần promote phải kiểm header thật trên `tqccl.com` (bước 10 ở mục dưới).

Trước deploy:

- có ủy quyền release riêng; review diff source/artifact/docs;
- ghi base commit, scoped-source digest và `dist/` digest;
- xác nhận `js/config.js` trỏ đúng Worker URL và Turnstile public site key;
- chạy local HTTP/routed-HTTPS exposure probe và full gate;
- xác nhận `.github/workflows/mcp-gate.yml` là workflow CI duy nhất và full `pnpm run check:repository` credential-free đã đạt (workflow chạy trên pull request và hằng tuần trên `main`, không chạy khi push; với commit đẩy thẳng `main`, tự chạy `pnpm run check:repository` local); workflow này không deploy. Push lên `main` chạm đầu vào site thì `pages-deploy.yml` tự deploy production, nên release cần ủy quyền riêng phải đi qua nhánh/PR chứ không push thẳng `main` trước khi được duyệt;
- xác nhận `worker/wrangler.toml` `ALLOWED_ORIGINS` chứa đủ ba origin exact của site (`https://tqccl.com`, `https://www.tqccl.com`, `https://tqccl.pages.dev`).

### Preview, promotion và canary

Không thực hiện các bước sau trong build/local verification. Khi release được ủy quyền:

1. Tạo release commit tập trung; không deploy từ worktree dirty.
2. Ghi deployment ID/version production known-good hiện tại trước khi tạo preview.
3. Kiểm tra Pages settings khớp root/build/output/Node ở trên.
4. Trên preview, xác nhận `/`, `/404.html`, vài route thuộc cả ba họ `/doi-chuan/…`, `/doi-khac/…` (kèm một handle Đội khác tạm ẩn trả 404), `/khai-hoang/…`, vài trang riêng `/tra-cuu/<nhóm>/<slug>/`, JS/CSS và JSON public trả đúng artifact. Kiểm `/robots.txt` khớp byte source, trỏ đúng `Sitemap` production origin; `/sitemap.xml` trả MIME XML với đúng tập URL, không `/teams/…` hay trùng; `/llms.txt`, một file `/llms/…` và `/llms-full.txt` trả `text/plain`. ID/handle ngoài catalog, `/teams/…` cũ và private path phải trả 404 tĩnh, không shell root; status/body thật chỉ chứng minh trên preview.
5. Quan sát `Cache-Control` thật cho shell, trang chi tiết đội, `404.html`, JS/CSS/JSON và xác nhận `_headers` không được phục vụ như asset.
6. Preview origin khác production nên Vision POST bị Worker từ chối theo danh sách exact `ALLOWED_ORIGINS`; không nới origin để làm preview canary.
7. Sau phê duyệt promotion, kiểm tra production-origin `POST /analyze` được phép, origin lạ bị từ chối, và `OPTIONS` trả CORS headers đã cấu hình. Preflight chỉ là CORS transport, không xác thực caller.
8. Production origin là `https://tqccl.com`; dữ liệu localStorage của người dùng trên hai host cũ được cầu chuyển domain mang sang (không đè khóa đã có trên tqccl.com). Preview `*.tqccl.pages.dev` có storage origin riêng và không bị cầu chuyển đụng tới.
9. Kiểm tra client mới và client đã cache đều nhận cùng deployment sau revalidation. Chỉ ghi facts vào Deployment Record sau khi có bằng chứng thực.
10. Sau promotion, kiểm `Cache-Control` trên chính domain production cho JS, CSS, một JSON và một trang HTML. Mỗi dòng phải in `max-age=0`; thấy `max-age=14400` (hay số khác 0) nghĩa là Browser Cache TTL của zone đang đè `_headers` (xem đoạn về custom domain ở trên), sửa trên dashboard rồi kiểm lại:

   ```bash
   for asset in /js/i18n.js /js/app.js /css/styles.css /data/facets.json /ja/doi-chuan/; do printf '%s ' "$asset"; curl -sI "https://tqccl.com$asset" | grep -i '^cache-control'; done
   ```

## Chuyển domain chính sang tqccl.com

`https://tqccl.com` là domain chính từ 2026-09-27: `site` trong `astro.config.mjs` quyết định canonical, `og:url`, `og:image` và `sitemap.xml`; `public/robots.txt` trỏ `Sitemap: https://tqccl.com/sitemap.xml`. Pages project `tqccl` vẫn gắn `tqccl.com`, `www.tqccl.com` và `tqccl.pages.dev` cho cùng một bản build.

Điều kiện trên Cloudflare dashboard (không nằm trong repo, phải làm tay trước release):

- **Turnstile widget hostnames phải gồm `tqccl.com`, `www.tqccl.com`, `tqccl.pages.dev`.** Thiếu hostname nào thì widget trên host đó không cấp token, hoặc siteverify trả hostname mà Worker không nhận.
- Custom domain `tqccl.com` và `www.tqccl.com` của Pages project ở trạng thái Active (SSL đã cấp).
- **Zone `tqccl.com` → Caching → Configuration → Browser Cache TTL = Respect Existing Headers.** Giá trị mặc định 4 giờ đè `max-age=0` của `_headers` cho JS/CSS/font/ảnh, làm trình duyệt chạy JS cũ trên HTML mới sau mỗi deploy.

Thứ tự release:

1. Deploy Vision Worker trước (`worker/wrangler.toml` `ALLOWED_ORIGINS` = ba origin), để cả ba host đều soi ảnh được ngay khi Pages mới lên. Kiểm preflight cả ba origin theo [Verification sau deploy](#verification-sau-deploy).
2. Deploy Pages. Từ lúc này mọi trang trên `tqccl.pages.dev`/`www.tqccl.com` chuyển ngay về `https://tqccl.com` cùng path, query và hash.

Cầu chuyển dữ liệu (`src/lib/host-bridge.ts`, script inline đầu tiên trong `<head>`): trên host cũ, năm khóa localStorage bền (`tqcclRecruitTracker`, `tqccl.rosterRecommend.scanState.v1`, `theme`, `tqccl.teamView.v1`, `tqccl.analyze.history.v1`) được đóng gói vào fragment `#tqccl-migrate=`; trên `tqccl.com`, khóa nào chưa có mới được ghi (không đè dữ liệu mới hơn), rồi URL được trả về hash gốc trước mọi script khác. Fragment không được trình duyệt gửi đi trong request nên dữ liệu tracker/kho không đi qua server hay log nào. Preview `*.tqccl.pages.dev` và local không bị chuyển.

Kiểm sau release: mở `https://tqccl.pages.dev/theo-doi-chieu-mo/` trên trình duyệt đã có tracker cũ → URL cuối là `https://tqccl.com/theo-doi-chieu-mo/` (không còn `#tqccl-migrate=`) và tracker hiển thị đủ; `https://www.tqccl.com/#khaihoang` → `https://tqccl.com/khai-hoang/`; `https://tqccl.com/robots.txt` và `/sitemap.xml` trỏ `https://tqccl.com`. Rollback Pages về bản trước chỉ tắt việc chuyển; dữ liệu đã sang `tqccl.com` vẫn nằm ở đó, dữ liệu gốc trên host cũ không bị xoá.

`www.tqccl.com` còn được chuyển ở edge từ 2026-09-28 bằng Redirect Rule trên zone `tqccl.com` (dashboard → Rules → Redirect Rules): Hostname equals `www.tqccl.com` → Dynamic `concat("https://tqccl.com", http.request.uri.path)`, status `301`, Preserve query string. Rule chạy trước Pages nên mọi path (kể cả JS/JSON và 404) trả `301` về đúng path + query; trình duyệt giữ fragment qua redirect nên link cũ `/#analyze` vẫn tới `/soi-doi-tu-anh/`. Hệ quả: cầu chuyển dữ liệu không còn chạy trên `www` (dữ liệu localStorage cũ trên `www` không được mang sang); nhánh `www` trong `src/lib/host-bridge.ts` giữ lại làm dự phòng nếu tắt rule. `tqccl.pages.dev` không thuộc zone nên vẫn dùng cầu chuyển bằng JavaScript. Kiểm: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' 'https://www.tqccl.com/doi-chuan/?season=all'` → `301 https://tqccl.com/doi-chuan/?season=all`.

Test: `tests-js/host-bridge.test.mjs` (logic thuần + script inline trong cửa sổ giả), `tests-js/astro-dist-contract.test.mjs` (mọi trang build có bridge là script đầu `<head>` và chạy đúng), `tests-e2e/host-bridge.spec.mjs` (Playwright route `https://tqccl.com`, `https://tqccl.pages.dev`, `https://www.tqccl.com` về bản build local, nên trình duyệt chạy với hostname và localStorage thật của từng origin mà không cần hook tiêm hostname).

## Research MCP Worker

Research MCP có release boundary riêng với Vision Worker. Local verification không upload hoặc tạo deployment. Gate credential-free trong clean checkout:

```bash
cd mcp-worker
pnpm install --frozen-lockfile
pnpm run --silent build:worker-assets > /secure/artifact/worker-release-evidence.json
pnpm run verify:worker-assets /secure/artifact/worker-release-evidence.json
pnpm run check
pnpm run check:repository
```

Production dùng `ASSETS` private binding với `run_worker_first: true`; bundle gồm manifest và sáu JSON, đi cùng code trong một Worker version. Workflow `mcp-release.yml` release tự động mỗi khi push lên `main` chạm đầu vào Worker (không có người duyệt; gate phạm vi Worker rồi canary/promote), còn manual dispatch từ `main` với checkbox production và full SHA 40 ký tự khớp `HEAD`, `GITHUB_SHA` lẫn current `origin/main` dùng cho bootstrap, rehearsal rollback hay release lại. Chi tiết paths và gate ở [Research MCP server](mcp-research-server.md#production-release). Candidate được thêm ở `0%`, kiểm qua Version Override và exact runtime version header trước khi trở thành version duy nhất ở `100%`.

Nếu live inventory xác nhận Worker chưa có deployment, lần chạy đầu phải bật manual input `bootstrap_first_release` và giữ `rehearse_rollback: false`. Read-only preflight dừng trước mutation nếu Worker đã có deployment. Nhánh one-time tạo Worker/version đầu bằng `wrangler deploy`, truyền bearer qua secret file tạm mode `0600`, áp dụng Custom Domain, rồi controller read-back đúng candidate duy nhất ở `100%` và xác minh production; nếu verify fail thì mở incident vì chưa có prior để rollback. Sau đó bắt buộc chạy lần hai với `bootstrap_first_release: false` và `rehearse_rollback: true`; nhánh normal dùng `wrangler versions upload` để chứng minh `100/0`, promotion, exact prior rollback, code/data identity và re-promotion. Không dùng bootstrap để ghi đè Worker đã hoạt động.

Live verifier lấy bearer từ `TQCCL_MCP_BEARER_CURRENT`; Cloudflare control-plane verifier lấy token chỉ đọc từ environment. Không đặt secret trong argv/query/artifact. Sau Custom Domain trigger, workflow poll public `/healthz` tối đa 120 giây để hấp thụ DNS/TLS propagation trước khi đọc prior identity. Một scheduler dùng chung giãn tối thiểu `1.100 ms` giữa mọi request `/mcp` trong candidate/production/rollback verification để không tự va edge `10/10`. Controller re-read exact deployment trước promote và rollback: nếu current drift khỏi deployment do run sở hữu thì mở incident, không overwrite release khác. Mỗi push chạm dữ liệu hoặc code của Worker tạo một Worker version mới (tag = SHA của commit); GoClaw URL/bearer/tool contract không đổi.

Edge rate rule trên Cloudflare Free dùng `10 request/10 giây` cho `/mcp`; limiter trong Worker vẫn là `60 request/60 giây`. Không đổi edge threshold sang chu kỳ 60 giây nếu zone chưa nâng gói vì cấu hình đó không được Free hỗ trợ.

Thứ tự, command, rotation và incident runbook đầy đủ ở [Research MCP server](mcp-research-server.md). Chỉ cập nhật [Deployment Record](deployment.md) sau khi có release ID, Worker version, workflow identity, approval và canary evidence thực tế.

## Cloudflare Worker

### Setup lần đầu

```bash
cd worker
pnpm install
pnpm exec wrangler login
pnpm exec wrangler kv namespace create RL
```

Gắn namespace ID vào `[[kv_namespaces]]` trong `wrangler.toml`. Dev local:

```bash
cp .dev.vars.example .dev.vars
pnpm run dev
```

`.dev.vars` không được commit.

### Public vars và bindings

Commit trong `worker/wrangler.toml`:

- `ALLOWED_ORIGINS`: danh sách origin exact phân cách dấu phẩy (`https://tqccl.com,https://www.tqccl.com,https://tqccl.pages.dev`). CORS echo origin khớp kèm `Vary: Origin`; `hostname` siteverify trả về phải là host của một origin trong danh sách (widget Turnstile phải khai đủ các hostname đó). Thiếu/rỗng → mọi `POST /analyze` trả `503`; để `*` (chỉ dev) thì Worker bỏ kiểm origin và hostname.
- `FEATURE_ENABLED` kill-switch.
- `RL_PER_HOUR`, `DAILY_CAP`, `MONTHLY_CAP`, `MAX_IMAGE_BYTES`.
- KV binding `RL` và namespace ID. Cùng namespace chứa bản ghi mã hoá `ai:config` (nhà cung cấp AI + chuỗi failover của từng nhóm tính năng) do `community-worker/` ghi qua binding `AI_KV`; Worker này chỉ đọc (cache 60 giây).

Frontend public config trong `js/config.js`:

- `workerUrl`.
- `turnstileSiteKey`.
- client image compression settings.

Các giá trị này công khai, không phải secret.

### Google Analytics 4 (`ANALYTICS_CONFIG`)

`js/config.js` có thêm `ANALYTICS_CONFIG` (công khai, không phải secret): `measurementId` (id đo `G-…`, một nguồn cho script `<head>` ở `src/lib/analytics-loader.ts` và cho `js/analytics.js`) và `hosts` (host được gửi số liệu, hiện chỉ `tqccl.com`: localhost, `*.pages.dev`, `www.tqccl.com` và bản build test không nạp gì; `/quan-tri/` không bao giờ có GA). Chuyển sang property khác thì sửa `measurementId` rồi chạy gate; không có secret hay biến môi trường.

Cài đặt phía GA4 nằm ở Admin của property: không có trong repo và test không kiểm được. Làm trước khi bật trên production, vì code và [chính sách bảo mật](../src/components/pages/PrivacyPage.astro) dựa vào chúng:

1. Data streams → web stream → Enhanced measurement: tắt "Page changes based on browser history events" (site gọi `history.pushState/replaceState` khi lọc, đổi kiểu xem, mở hồ sơ và gõ tìm, nên mỗi thao tác sẽ thành một lượt xem trang; lượt xem trang đầu do loader gửi tường minh) và tắt "Site search" (hoặc đổi tham số tìm kiếm sang một tham số site không dùng): ô tìm của Đội chuẩn/Đội khác ghi `?q=` theo từng phím, không debounce.
2. Cùng web stream → mục Events → Redact data → Query parameters: thêm `q`, để từ khoá tìm kiếm nằm trên URL trang danh sách đội bị che trong báo cáo (chính sách bảo mật nói như vậy). Sự kiện `search` của Tra cứu thì chỉ được gửi khi người dùng đã đồng ý.
3. Configure tag settings → List unwanted referrals: thêm `accounts.google.com` (lần quay về sau đăng nhập Google không thành nguồn truy cập).
4. Admin → Data collection and modification → Data collection: Google signals data collection tắt (code cũng đặt `allow_google_signals: false`). Admin → Product links: không liên kết Google Ads hay dịch vụ quảng cáo nào.
5. Admin → Data collection and modification → Data retention: Event data retention 14 tháng.

Kiểm sau deploy bằng Realtime/DebugView: `page_view` đầu mang `page_location` có `utm_*` (nếu URL vào trang có), không có `page_view` hay `view_search_results` thừa khi lọc hoặc gõ ở `/doi-chuan/`, và không có sự kiện `search` khi người dùng chưa đồng ý.

### Secrets

```bash
cd worker
pnpm exec wrangler secret put TURNSTILE_SECRET
openssl rand -base64 48 | pnpm exec wrangler secret put IP_HASH_SECRET
pnpm exec wrangler secret put AI_CONFIG_SECRET   # CÙNG giá trị với community-worker
```

Cả ba secret phải có trước `pnpm run deploy`. `IP_HASH_SECRET` là khoá HMAC băm IP cho bộ đếm per-IP (giá trị ngẫu nhiên ≥ 32 byte); thiếu hoặc rỗng thì mọi `POST /analyze` trả `503` `Dịch vụ soi ảnh chưa được cấu hình` và công cụ đọc ảnh báo "Dịch vụ soi ảnh chưa sẵn sàng". Đổi secret chỉ làm bộ đếm per-IP bắt đầu lại (TTL 2 giờ), không cần migrate.

`AI_CONFIG_SECRET` là khoá (HKDF → AES-GCM) giải mã `ai:config`; phải trùng giá trị đặt cho `community-worker/`. Thiếu, sai giá trị, chưa có cấu hình hoặc nhóm của mode không có mắt xích chạy được → cũng `503` `Dịch vụ soi ảnh chưa được cấu hình`.

Không commit API key, Turnstile secret, token, `.dev.vars` hoặc credential Cloudflare.

### Deploy

```bash
cd worker
pnpm test
pnpm run typecheck
pnpm run deploy
```

Endpoint/model/key/effort không nằm trong config: admin cấu hình ở tab **AI** của `/quan-tri/` — nhà cung cấp dùng chung (mẫu DeepSeek, OpenCode Zen hoặc tuỳ chỉnh, catalog model ở `shared/ai-models.ts` cộng model tự thêm) và chuỗi (nhà cung cấp, model, effort) + timeout/trần tổng riêng cho Soi đội, Gợi ý đội, Giải thích món bù, Chiến báo. Mỗi lượt thử mắt xích theo thứ tự, lỗi 401/402/403/429/5xx/mạng/timeout thì chuyển mắt xích kế; xem [worker/README.md](../worker/README.md#nhà-cung-cấp-ai).

## Đồng bộ kho và Đội của tôi (`roster_records`)

Đợt này thêm bảng D1 `roster_records`, route `/api/roster` (hợp đồng ở [roster-sync.md](roster-sync.md), vận hành ở [community-worker.md](community-worker.md#đồng-bộ-kho-và-đội-của-tôi)), client `js/roster-sync.js` cho `/goi-y-doi-tu-kho/` và trang `/doi-cua-toi/` (+ `/zh/doi-cua-toi/`, `noindex`). Theo mẫu các đợt trước (migration `0004` chiêu mộ, `0006` quản trị người dùng, `0008` Đội cộng đồng): **migration → Worker → Pages**, vì client mới gọi `/api/roster` ngay khi người dùng đăng nhập.

Rollout do chủ dự án thực hiện (cần quyền Cloudflare); tài liệu và test không deploy gì.

### Thứ tự release

1. `cd community-worker && pnpm run db:migrate:remote`. `0011_roster.sql` chỉ thêm bảng `roster_records` và ba index, không sửa bảng đang chạy; nếu `0008`–`0010` của Đội cộng đồng chưa áp, wrangler áp theo thứ tự tên file. Ghi bookmark trước khi migrate: `pnpm exec wrangler d1 time-travel info tqccl-community`.
2. `cd community-worker && pnpm run deploy`. Kiểm: `GET https://tqccl.com/api/roster` không đăng nhập → `401`; đăng nhập rồi gọi → `200` với `records: []`.
3. Deploy Pages (push `main` tự chạy `pages-deploy.yml`; xem [Community Worker](community-worker.md#triển-khai-và-rollback-1)). Kiểm trên production:
   - `/goi-y-doi-tu-kho/`: khách chạy như cũ, không có request `/api/roster`; công cụ dùng được cả khi Worker AI chưa cấu hình (chỉ ẩn đọc ảnh và giải thích AI).
   - Đăng nhập: hỏi gộp kho local vào hộp `main` lần đầu, rồi đồng bộ; máy thứ hai thấy cùng kho.
   - `/doi-cua-toi/` và `/zh/doi-cua-toi/` có `noindex` và không nằm trong `sitemap.xml`; `/my-teams-source-index.json` trả JSON (1 601 mục ở bản build hiện tại).
   - Menu tài khoản: "Đội của tôi" → `/doi-cua-toi/`; mục cũ trỏ `/doi-cong-dong/?mine=1` đã đổi tên "Đội đã đăng" / 我发布的阵容.

### Giới hạn của bằng chứng local

Test Worker chạy trên D1 giả (`node:sqlite` áp migration thật) và smoke/E2E dùng session Better Auth dựng sẵn, nên **không chứng minh được Google OAuth thật hay D1 production** (xem [community-worker.md](community-worker.md#kiểm-tra)). Việc kiểm bắt buộc sau rollout: **một lượt đăng nhập Google thật và một lượt lưu/đọc trên production** (thêm một món vào kho ở `/goi-y-doi-tu-kho/`, hoặc lưu một đội ở `/doi-cua-toi/`; tải lại và đọc từ thiết bị/trình duyệt thứ hai), rồi xác nhận bằng `pnpm exec wrangler d1 execute tqccl-community --remote --command "select kind, count(*) from roster_records group by kind"`.

### Rollback

- **Pages về bản trước**: client cũ chỉ đọc `tqccl.rosterRecommend.scanState.v1`, nên người dùng thấy kho local như trước lần gộp; dữ liệu cloud nằm yên trong D1. Món thêm trong thời gian rollback chỉ nằm ở kho local và **không tự lên cloud** khi bản mới trở lại (cờ gộp đã đặt). Ghi rõ điều này trong thông báo sự cố. `/doi-cua-toi/` biến mất cùng bản cũ.
- **Worker về version known-good**: `/api/roster` biến mất; client mới báo lỗi đồng bộ và giữ kho cloud cache ở chế độ chỉ đọc; Đội của tôi không lưu được.
- **D1**: không xóa bảng khi rollback. Code cũ không đọc bảng mới; xóa bảng là thao tác phá hủy, chỉ làm khi có quyết định riêng. Time Travel ghi đè mọi ghi sau bookmark, chỉ dùng khi dữ liệu sai nghiêm trọng.

## Bản tiếng Nhật `/ja/` (`lang = ja`, migration `0015`)

Site có `/ja/` ghi nội dung cộng đồng với `lang = ja`, nên phải lên **sau** khi D1 production đã áp `community-worker/migrations/0015_lang_ja.sql` và `community-worker` mới đã deploy. Thứ tự bắt buộc: **sao lưu D1 → migration `0015` → deploy `community-worker` → merge PR site có `/ja/` vào `main`** (push `main` tự deploy Pages). Merge site trước thì mọi lần ghi ở `/ja/` trả 400 `invalid_lang`. Lệnh kiểm trước/sau, sao lưu và rollback nằm ở một chỗ: [community-worker.md, mục Thứ tự deploy](community-worker.md#thứ-tự-deploy). Vision Worker nhận `locale: "ja"` deploy riêng theo [Cloudflare Worker](#cloudflare-worker), nên lên trước hoặc cùng lúc với site: Worker cũ bỏ qua `locale` khi đọc ảnh (bản ja đọc bằng prompt cũ, không có hướng dẫn tự dạng Nhật) và từ chối `explainSubstitute` có `locale: "ja"`, nên nút "Vì sao?" ở `/ja/goi-y-doi-tu-kho/` lỗi cho tới khi Worker mới lên.

## Token API cá nhân (`api_tokens`, `POST /api/recruit/pulls`)

Thêm bảng D1 `api_tokens`, route `/api/tokens` (cookie) và `POST /api/recruit/pulls` (Bearer) để tool ngoài trình duyệt ghi lượt quay vào Theo dõi chiêu mộ (hợp đồng ở [community-worker.md](community-worker.md#token-api-cá-nhân-ghi-theo-dõi-chiêu-mộ-từ-tool)). Không đổi Pages.

### Thứ tự release

1. Ghi bookmark: `cd community-worker && pnpm exec wrangler d1 time-travel info tqccl-community`.
2. Kiểm `pnpm exec wrangler d1 migrations list tqccl-community --remote` chỉ còn `0014_api_tokens.sql` chờ áp (migration phá schema `0012_community_season_catalog.sql` phải áp xong theo runbook riêng: Worker tương thích chạy trước). Rồi `pnpm run db:migrate:remote`. `0014_api_tokens.sql` chỉ thêm bảng `api_tokens` + một index, không sửa bảng đang chạy.
3. `pnpm run deploy`. Kiểm: `curl -i -X POST https://tqccl.com/api/recruit/pulls -H "Authorization: Bearer x" -H "Content-Type: application/json" -d "{}"` → `401 invalid_token` (không phải 403 `forbidden_origin` hay 404).
4. Đăng nhập trên tqccl.com, tạo token bằng lệnh DevTools ở community-worker.md, gửi một lượt thử cho một tài khoản tracker rồi tải lại trang Theo dõi chiêu mộ: dòng mới hiện trong Nhật ký. Xoá dòng thử trên UI nếu không muốn giữ (gửi lại cùng `key` sẽ không ghi lại).

### Rollback

- **Worker về version known-good**: `/api/tokens` và `/api/recruit/pulls` biến mất (404); event đã ghi vẫn là bản ghi `recruit_records` bình thường.
- **D1**: để nguyên bảng `api_tokens` (Worker cũ không đọc). Muốn vô hiệu mọi token ngay mà không rollback: `pnpm exec wrangler d1 execute tqccl-community --remote --command "update api_tokens set revoked_at = unixepoch() * 1000 where revoked_at is null"`.

## Publish lại bản dịch hiển thị

Mọi thay đổi chữ UI hoặc file trong `sourceFiles` của `pipeline/site-localization-policy.json` đều phải đi qua chuỗi
dựng/kiểm/publish (policy nằm trong `localizationInputsHash` nên mỗi lần đổi sinh generation Recommended mới):

```bash
# 1) ghim lại ĐÚNG hash nguồn đã sửa trong policy.sourceFiles (dùng sha256_hex trên bytes của file),
#    rồi cập nhật baseline.notes từ inventory nếu số obligation/digest đổi:
python3 -m pipeline.site_localization inventory --root . --report <file>
python3 -m pipeline.site_localization build --root . --stage all --output .cache/site-localization-candidate
python3 -m pipeline.site_localization check --root . --stage all --candidate .cache/site-localization-candidate
python3 -m pipeline.site_localization publish --root . --candidate .cache/site-localization-candidate
python3 -m pipeline.site_localization check --root . --stage public
# chuyển pipeline/team-route-handles.json sang generation vừa publish rồi kiểm:
python3 -m pipeline.team_route_handles --rebind
python3 -m pipeline.team_route_handles --check
pnpm run build && pnpm run verify && pnpm run test:dist
```

`inventory` chỉ **báo** số mới: policy phải được sửa (hash nguồn + `baseline.notes`) trước khi dựng candidate, nếu không `check` sẽ báo `reviewed source hash is stale` hoặc baseline lệch. Chỉ đổi hash nguồn (không thêm/dời/đổi chữ) thì vẫn phải publish lại và re-pin; đổi fingerprint của obligation lớp
`translate` cần receipt người duyệt độc lập, còn lớp `authored-vi` không cần. Dev server giữ snapshot pin trong bộ nhớ
nên phải khởi động lại sau khi publish.

## Verification sau deploy

Preflight:

```bash
curl -i -X OPTIONS \
  https://tqccl-vision-proxy.nguyennlt-ncc.workers.dev/analyze \
  -H 'Origin: https://tqccl.com'
```

Kỳ vọng `204`, `access-control-allow-origin: https://tqccl.com` và `vary: Origin`; lặp lại với `https://www.tqccl.com` và `https://tqccl.pages.dev` (header echo đúng origin gửi lên), còn origin lạ không nhận `access-control-allow-origin`.

Smoke checklist sau promotion được ủy quyền:

1. Mở production, đi qua Landing và đủ tám đường dẫn mục (`/doi-chuan/`, `/doi-khac/`, `/cung-ton/`, `/khai-hoang/`, `/tra-cuu/`, `/theo-doi-chieu-mo/`, `/soi-doi-tu-anh/`, `/goi-y-doi-tu-kho/`), kiểm tra JSON/network không lỗi; dán một hash cũ (ví dụ `/#khaihoang`, `/#lookup?group=heroes`) và một URL `/` có khóa cũ vào tab đang mở `/` để xác nhận chuyển tiếp đúng.
2. Kiểm tra Đội chuẩn và Đội khác load đúng generation đang pin (Đội khác: số thẻ = số team có phương án đủ dữ liệu, thẻ ghi số phương án), bộ lọc mùa/phe/loại binh và chuyển Thẻ/Thẻ gọn/Bảng hoạt động, không có asset/team Đô Úy, panel lọc mobile mở/đóng đúng; đổi theme sáng/tối và tải lại một trang mục để xác nhận không nháy và giữ lựa chọn.
3. Mở trực tiếp một `/doi-chuan/…`, một `/doi-khac/…` (khối "Các phương án khác của team" link tới trang phương án khác) và một `/khai-hoang/…`, reload, rồi dùng link quay lại; xem nguồn trang (hoặc tắt JavaScript) để xác nhận tướng, chiến pháp, binh thư có sẵn trong HTML và link chiến pháp/binh thư là `/tra-cuu/<nhóm>/<slug>/`; một handle không tồn tại và một URL `/teams/…` cũ phải trả trang 404 tĩnh.
4. Test tra cứu (trang nhóm, hộp thoại `?id=`, một trang riêng), theme, tracker export/import bằng dữ liệu không nhạy cảm.
5. Upload screenshot đã crop; xác nhận Turnstile, analyze và map/team match.
6. Test scan/review/recommend; reload và xác nhận state không chứa ảnh/token.
7. Kiểm tra origin lạ có header bị 403 và lỗi không leak upstream detail.

Lưu ý: request không có `Origin` vẫn qua app guard; CORS không phải auth. KV rate/day/month cap là best-effort do eventual consistency.

## Rollback

### Static Pages

1. Promote deployment ID/version known-good đã ghi trước release; rollback toàn artifact, không mix HTML/JS/data giữa hai build.
2. Purge cache bị ảnh hưởng nếu client còn nhận asset của deployment lỗi.
3. Kiểm tra lại header thật, trang 404 tĩnh, một route chi tiết đội, `js/config.js`, data schema, client mới và client đã cache.
4. Chỉ cập nhật Deployment Record bằng ID/URL/thời gian đã quan sát.

### Worker

Dùng Cloudflare dashboard rollback về version known-good hoặc checkout commit known-good rồi chạy full Worker gate và `pnpm run deploy`. Khi sự cố đang hoạt động, đặt `FEATURE_ENABLED="false"` và deploy để kill-switch trước khi điều tra.

### Data

Khôi phục trọn bộ `data/` từ commit/backup known-good; không mix artifact sinh từ các lần build khác nhau. Re-run static smoke test.

## Bước tiếp theo

Sau mỗi deploy, cập nhật facts có ngày/version trong [Deployment Record](deployment.md), không đóng băng chúng trong guide evergreen.

## Bằng chứng local hiện tại

Evidence migration được tạo trên macOS; không diễn đạt như Linux/Pages runtime proof:

| Evidence | Giá trị |
|---|---|
| Base commit | `d40722789452bc66f5f2a6b91d6fddb67c84f3af` |
| Scoped-source inventory | `.node-version`, `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, cùng mọi file dưới `src/`, `js/`, `css/`, `data/`, `public/` (46 files) |
| Scoped-source SHA-256 | `c55cd6a06477e92d665922c208fcfa98c42931e4577b1b1071976429c3a8c3ca` |
| `dist/` SHA-256 | `0d09cadc24fdb49c1b76a14c38f9936f47b079fe119cb2808c565d047f74bdd8` |

Digest dùng danh sách path đã sort, mỗi path và file bytes được phân cách bằng byte NUL. Recompute cho từng release candidate; các giá trị trên không phải deployment ID và không chứng minh Pages đã phục vụ artifact.

## Tham chiếu

- [Deployment Record](deployment.md)
- [Worker README](../worker/README.md)
- [System Architecture](system-architecture.md)
- [Code Standards](code-standards.md)
- [Cloudflare Pages custom headers](https://developers.cloudflare.com/pages/configuration/headers/)
- [Cloudflare Pages serving và xử lý 404](https://developers.cloudflare.com/pages/configuration/serving-pages/)
- [Cloudflare Pages rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)
