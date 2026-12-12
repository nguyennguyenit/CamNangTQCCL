# Cẩm Nang Team — Tam Quốc Chí Chiến Lược

## Tổng quan

Website tĩnh tra cứu đội hình, tướng, chiến pháp và hỗ trợ quản lý đội cho Tam Quốc Chí Chiến Lược. Astro tạo document shell và artifact `dist/`; behavior vẫn dùng CSS/vanilla ES modules, còn dữ liệu JSON được build trước bằng Python. Tính năng đọc ảnh gọi Cloudflare Worker triển khai riêng.

## Tính năng

- Landing ở `/` và **8 trang mục tĩnh** có đường dẫn riêng: `/doi-chuan/`, `/doi-khac/`, `/cung-ton/`, `/khai-hoang/`, `/tra-cuu/`, `/theo-doi-chieu-mo/`, `/soi-doi-tu-anh/`, `/goi-y-doi-tu-kho/`; Tra cứu có thêm 7 trang nhóm `/tra-cuu/<nhóm>/`. Trạng thái nằm trên query của đúng trang (`?season=`, `?q=`, `?id=`, `?view=luoi|bang`, `?config=`…).
- Hash cũ của SPA (`#team-pk`, `#meta-cu`, `#khaihoang`, `#lookup?group=…`, `#heroes`, `#tactics`…) và URL `/` không hash có khóa cũ được Landing chuyển tiếp sang đường dẫn mới, giữ query; bảng chuyển tiếp ở `js/legacy-routes.js`.
- Hai trang danh sách đội dùng chung một browser và một kiểu thẻ: search toàn văn, chip facet (loại binh, phe, nhóm, nguồn) đếm theo phạm vi đang xem, chuyển **Thẻ / Thẻ gọn / Bảng** (`?view=luoi`, `?view=bang`), mobile thu gọn vùng lọc sau nút `Bộ lọc`. Đội chuẩn có ô chọn mùa nguồn; Đội khác chỉ có một mùa nên hiện nhãn mùa tĩnh thay cho ô chọn và bỏ qua `?season=`.
- Đội khác (`/doi-khac/`) là đội đánh được của mùa Hán Diễm Trường Minh (PK-S27) không trùng tuyệt đối (tướng + chiến pháp) với Đội chuẩn PK-S27, liệt kê theo **team** = bộ 3 tướng + binh chủng. Mỗi cấu hình khác chiến pháp hoặc binh thư của cùng team là một **phương án** có trang riêng; website chỉ hiện phương án **đủ dữ liệu** (cả 3 tướng có ≥2 chiến pháp và ≥1 binh thư). Dữ liệu hiện tại: 180 team, 255 phương án đủ dữ liệu (trong 392 phương án đã nhận); mỗi thẻ dựng từ phương án đại diện và ghi số phương án, trang chi tiết có khối "Các phương án khác của team". Nguồn: sheet cộng đồng (Team giới thiệu, Meta phe cũ) và research YouTube (`pipeline/team-youtube-pk-s27.json`); phương án YouTube mang nhãn "Đề cử" (bản zh 推荐) trên thẻ, thẻ gọn, bảng, trang chi tiết và đứng đầu danh sách. Team/phương án do builder tính một lần ([`pipeline/other_team_groups.py`](pipeline/other_team_groups.py)), web và MCP đọc lại.
- Danh sách Đội chuẩn (`/doi-chuan/` và các trang mùa cũ) gắn badge kho cho người đã có kho trên máy: "Ráp được" hoặc "Thiếu N món" (tên món thiếu trong `title`), kèm dòng tóm tắt "ráp được X / Y đội của mùa". Trên `/doi-chuan/` có thêm lọc `?kho=rap-duoc|thieu-2` và sắp `?xep=de-rap` (trong từng bậc, đội thiếu ít món đứng trước). Kho đọc từ máy, không gọi mạng: khách dùng kho local của Gợi ý đội, người đã đăng nhập dùng cache kho tài khoản (hộp `main`) của chính mình. Máy chưa có kho thì không có badge, chỉ một dòng dẫn sang Gợi ý đội; con số khớp khối "Độ phủ kho" của Gợi ý đội cho cùng mùa và cùng kho.
- Mỗi đội có trang chi tiết tĩnh riêng dưới `/doi-chuan/<mùa>-<handle>/`, `/doi-khac/<handle>/` hoặc `/khai-hoang/<handle>/`; handle tiếng Việt đóng băng trong `pipeline/team-route-handles.json` nên sửa `displayNameVi` không đổi URL. Đội khác chỉ dựng trang cho phương án đủ dữ liệu; phương án thiếu dữ liệu hoặc chưa nhận trả 404 nhưng giữ handle để quay lại đúng URL khi đủ dữ liệu. URL cũ `/teams/…` và URL ngoài danh sách sinh sẵn trả trang 404 tĩnh, không redirect.
- Mỗi mùa cũ của Đội chuẩn có trang tĩnh riêng `/doi-chuan/<mã mùa>/` (`/doi-chuan/pk-s24/`, `/doi-chuan/s1/`; bản zh, ja dưới `/zh/`, `/ja/`): đủ mọi đội của mùa nhóm theo tier, có trong sitemap và JSON-LD, đọc được khi không chạy JavaScript, không có khung comment. `/doi-chuan/` (mùa hiện tại) liệt kê các mùa còn lại ở khối "Các mùa khác" bằng link thật; trang đội và trang mùa có số mùa nhỏ hơn mùa hiện tại có nhãn "mùa cũ" (mùa mới hơn như PK-S28 khi mặc định là PK-S27, OG và mùa không đọc được số không có nhãn). Chỉ Đội chuẩn có trang mùa (Đội khác chỉ có một mùa); `?season=` vẫn là bộ lọc của trang danh sách Đội chuẩn.
- Nội dung đội và Tra cứu có sẵn trong HTML (đọc được không cần JavaScript, kể cả với crawler/AI): trang chi tiết đội render đủ tướng, chiến pháp, binh thư, ghi chú; bốn trang danh sách đội render trạng thái mặc định; JavaScript chỉ thêm lọc, đổi mùa, "Xem thêm", hộp thoại. Trang đội, trang nhóm và trang riêng Tra cứu có JSON-LD; `/llms.txt` dẫn tới bộ chữ thuần theo mục `/llms/…` và bản gộp `/llms-full.txt`.
- Phạm vi kịch bản/phiên bản luật nằm trên URL (`scenario`, `ruleset`) cho Đội chuẩn, Đội khác và Cùng Tồn; Cùng Tồn chọn kịch bản bằng một ô chọn mùa (mặc định mùa mới nhất `COEXIST_LATEST_SCENARIO_ID` trong `js/season-ui-state.js`, hiện là PK-S27 · Hán Diễm Trường Minh, cũng đứng đầu registry; `?scenario=` cũ vẫn mở đúng kịch bản). URL giữ phạm vi, bộ lọc và cấu hình đang mở. Gợi ý đội có một ô "Mùa bạn đang chơi" (`?season=`, mặc định `defaultSourceSeasonId`) và gợi ý từ Đội chuẩn của mùa đó, đội cũ chỉ lấp chỗ trống; Soi đội đối chiếu với Đội chuẩn theo mùa (`?season=`) và Đội khác. Khai hoang dùng bản bảo trì mới nhất.
- Tra cứu local 252 tướng, 412 chiến pháp và bốn nhóm catalog bổ sung, mỗi nhóm một trang (`/tra-cuu/tuong/`, `/chien-phap/`, `/trang-bi/`, `/quan-su/`, `/cai-tao-binh-chung/`, `/cong-trinh/`, `/binh-thu/`) chỉ tải dữ liệu của nhóm; HTML có đủ mọi mục, tìm tên Việt/Hán-Việt/Hán, paging, hộp thoại hồ sơ (dữ liệu nhóm liên quan tải khi mở) và khối "Trong cẩm nang" tính lúc build. Mỗi mục có trang riêng `/tra-cuu/<nhóm>/<slug>/` với slug đóng băng trong `pipeline/lookup-route-handles.json`; link Tra cứu từ trang đội trỏ tới trang riêng. `/tra-cuu/` là mục lục. Trang Công trình có thêm khối máy tính nâng cấp nhiều công trình (cấp hiện tại → cấp đích, tổng gỗ/đá/sắt và thời gian, các dòng trên query `?nang=`).
- Theo dõi chiêu mộ (store schema v2, `js/recruit-tracker-store.js`): nhiều tài khoản, ghi lượt ngày một chạm ("2 miễn phí", "Đủ 4", "Có 5★"), Hoàn tác, nhật ký sửa/xóa từng dòng, đồng bộ số lượt từ game, gói hạn giờ (đổi tên, ngày hết hạn, lưu trữ, xóa), thống kê; dữ liệu nằm trong `localStorage`, xuất/nhập JSON (nhập = gộp). Đăng nhập Google là tuỳ chọn: bật đồng bộ cloud qua `community-worker` (`/api/recruit`, gộp theo từng bản ghi).
- Soi screenshot qua Worker + nhà cung cấp AI OpenAI-compatible (tab AI của `/quan-tri/`: nhà cung cấp và API key dùng chung, mỗi tính năng AI có chuỗi failover riêng gồm nhà cung cấp, model, mức effort cùng timeout/trần tổng; mẫu DeepSeek, OpenCode Zen). AI chỉ chép chữ in trong ảnh (không đoán tướng qua chân dung, không chọn team); người dùng xác nhận từng ô trong editor (hoặc nhập tay), rồi frontend diff từng ô với Đội chuẩn theo mùa và Đội khác. Đội đã xác nhận chia sẻ qua link `?doi=v1.…` (chỉ ID canonical), lưu lịch sử 10 mục trên máy và xuất thẻ PNG.
- Gợi ý portfolio tối đa 5 đội bằng engine local từ Đội chuẩn của mùa đang chọn (đội cũ `teams.json` chỉ lấp khi mùa thiếu, gắn nhãn tham khảo). Mục "Thiếu món" cho bấm "Tôi có…" để bổ sung kho hoặc chọn món bù (chiến pháp tướng đó mang ở cấu hình khác cùng mùa, có trong kho); nút "Vì sao?" gọi Worker mode chỉ văn bản `explainSubstitute` để AI giải thích món bù — AI không chọn đội hay món. Mục "Đội dựng được nhưng tranh món với đội đã chọn" (sau danh sách đội, trước "Thiếu món") hiện tối đa 5 đội đủ kho nhưng dùng chung tướng/chiến pháp với đội đã chọn, kèm tên đội đang giữ món; không có xung đột thì không hiện. Khối "Độ phủ kho" (đầu màn kết quả) tính cho mùa đang chọn, từng đội xét độc lập (không ràng buộc dùng chung): theo bậc, số đội ráp đủ / thiếu đúng 1 món / tổng, bấm ô mở danh sách đội (đội thiếu 1 ghi món thiếu kèm nút "Tôi có…"), cùng tiến độ sưu tầm tướng/chiến pháp so với Đội chuẩn của mùa; mùa không có đội hiện trạng thái rỗng.
- Gợi ý đội (`/goi-y-doi-tu-kho/`) đồng bộ kho là **tùy chọn**: khách vẫn dùng kho `localStorage` như cũ; đăng nhập Google thì lần đầu hỏi gộp kho local vào hộp `main`, rồi đồng bộ qua `community-worker` (`/api/roster`, `js/roster-sync.js`, gộp theo từng bản ghi, hợp đồng ở [docs/roster-sync.md](docs/roster-sync.md)). Bảng chọn nhanh (`js/roster-picker.js`) cho lọc rồi "Chọn tất cả N mục" để nhập kho hàng loạt; công cụ chạy cả khi Worker AI chưa cấu hình (chỉ ẩn đọc ảnh và giải thích AI).
- Đội của tôi (`/doi-cua-toi/`, `/zh/doi-cua-toi/`, `/ja/doi-cua-toi/`, `noindex`, **bắt buộc đăng nhập Google**, không chế độ offline cho đội): hộp kho tự đặt tên, nhóm (mặc định Khai Hoang, Ghép Team), đội là bản sao độc lập lưu từ Đội chuẩn/Đội khác, Khai hoang, Gợi ý đội và Soi đội (nút "Lưu vào đội của tôi"); trình soạn có cấu trúc kèm cột chữ tự do, dấu "chưa có trong kho", cảnh báo trùng tướng, báo "Bản gốc đã cập nhật" nhưng không ghi đè bản của người chơi. Menu tài khoản có "Đội của tôi"; mục cũ tới `/doi-cong-dong/?mine=1` đổi tên "Đội đã đăng". Không chia sẻ đội.
- Giao diện Sổ binh pháp dùng chung một shell (header, menu thả, menu mobile, footer), một stylesheet và bộ token ở `docs/design/so-binh-phap/tokens.json`; theme sáng/tối theo lựa chọn đã lưu hoặc hệ điều hành, không nháy khi chuyển trang.
- Ba ngôn ngữ: bản Việt ở gốc, bản tiếng Trung giản thể dưới `/zh/` và bản tiếng Nhật dưới `/ja/`, cùng đường dẫn và cùng component (danh sách locale ở `SITE_LOCALES` của `js/i18n.js`). Bản ja dùng tên Nhật cho tướng/chiến pháp/binh thư/trang bị (tên `verified` từ nguồn Nhật hoặc `derived` bằng đổi tự dạng, luôn kèm tên gốc chữ Hán trên trang Tra cứu), mô tả Tra cứu dịch máy từ chữ Trung có nhãn 機械翻訳 và dòng 「数値は中国大陸版に基づく」, ghi chú đội chỉ có chữ Trung bị ẩn kèm dòng báo thiếu. Đội chuẩn PK-S26 có thêm tier nguồn Nhật (Kazten) cho 7 đội đã khớp, lọc bằng chip "Tier JP" (`?source=jp`) ở cả ba bản. Ghi cộng đồng ở `/ja/` cần `community-worker` đã áp migration `0015_lang_ja.sql` ([thứ tự deploy](docs/community-worker.md#thứ-tự-deploy)).
- Research MCP chỉ đọc có JSON CLI, stdio và authenticated Streamable HTTP dùng chung bảy tool (bề mặt P*; chưa deploy).

Dữ liệu theo kịch bản hiện có ba kịch bản Cùng Tồn ở mức tham khảo (PK-S27 · Hán Diễm
Trường Minh, PK-S26 · Anh Hùng Mệnh Thế, OG · Binh Diễn Xuân Thu); chưa có luật,
cấu hình hoặc điểm VN được xác minh để gợi ý theo mùa. Xem
[phạm vi dữ liệu và điều kiện promote](docs/season-team-data.md).

Snapshot dữ liệu công khai được chứng nhận local ngày 2026-09-13:

| Dữ liệu | Quy mô |
|---|---:|
| Đội legacy | 166 = 56 Team PK + 110 Meta phe cũ |
| Tier | 31 team, 39 bản xếp hạng nguồn |
| Cùng Tồn | 3 kịch bản × 5 nhóm × 5 team (PK-S27 Hán Diễm Trường Minh thêm 2026-11-17, có Trang bị và Thẻ Kỳ Lược) |
| Khai hoang | 11 team, 5 mỏ |
| Tra cứu | 252 tướng / 412 chiến pháp / 114 trang bị / 39 quân sư / 16 cải tạo / 41 công trình |
| Binh thư map | 66 |

Build local ngày 2026-11-20 (dữ liệu hiện tại): 9112 trang HTML (mỗi bản `/zh/`, `/ja/` 3037 trang; gồm 3084 trang riêng Tra cứu = 1028 mục × vi/zh/ja, kể cả 45 mục Kỳ lược, và 255 trang Đội khác mỗi bản = phương án đủ dữ liệu), sitemap 9099 URL, `/llms.txt` + 38 file `/llms/…` + `/llms-full.txt` (bộ llms chỉ có bản Việt).

## Chạy local

Yêu cầu Node `24.20.0` (xem `.node-version`), pnpm `12.15.0` (trường `packageManager` trong `package.json`; root và từng Worker có `pnpm-lock.yaml` riêng, mọi worktree dùng chung store toàn cục của pnpm) và trình duyệt hiện đại:

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

Mở URL Astro in ra terminal. Để kiểm tra đúng artifact sẽ publish:

```bash
pnpm run build
pnpm run preview
```

## Kiểm thử

```bash
pnpm run check
pnpm run build
pnpm run test:dist
pnpm run verify
pnpm run test:e2e
pnpm run test:node
python3 -m unittest discover -s tests
(cd worker && pnpm install --frozen-lockfile && pnpm test && pnpm run typecheck)
(cd mcp-worker && pnpm install --frozen-lockfile && pnpm run test:coverage && pnpm run check:repository)
```

Soát thiết kế (token là nguồn duy nhất, ảnh artboard chỉ để người duyệt so bố cục):

```bash
node scripts/design-tokens.mjs --check
node scripts/design-compare.mjs --tokens --phase 05 --theme dark
node scripts/design-compare.mjs --phase 05 --theme dark   # cần pnpm run preview trước
```

Playwright cần Chromium cài một lần bằng `pnpm exec playwright install chromium`.

### Pre-push hook

CI (`.github/workflows/mcp-gate.yml`) chạy `check:repository` đầy đủ trên mọi pull request, không chạy khi push thẳng `main`, và quét `main` mỗi thứ Hai 03:23 UTC. Push lên `main` deploy production ngay: `pages-deploy.yml` deploy site khi push chạm đầu vào site, `mcp-release.yml` release Research MCP khi push chạm đầu vào Worker (xem [Research MCP server](docs/mcp-research-server.md#production-release)). Hook local thay chốt chặn đầy đủ cho các lần push thẳng. Bật một lần cho mỗi clone:

```bash
git config core.hooksPath .githooks
```

Khi `git push`, hook `.githooks/pre-push` từ chối working tree bẩn (các kiểm đọc file trên đĩa; dùng `git stash -u`), rồi dừng ở lỗi đầu tiên của: `check:local-secrets`, `check:workflow-build`, `check:knowledge-bundle`, `typecheck` trong `mcp-worker`; `pnpm test` và `typecheck` trong `community-worker`; `python3 -m unittest discover -s tests`. Cần `pnpm install --frozen-lockfile` trong `mcp-worker/` và `community-worker/` trước. Push xóa nhánh hoặc tag bỏ qua hook.

Push tới `main` chạy thêm `pnpm run build && pnpm run verify` (cùng cổng với `pages-deploy.yml`). Hook không chạy `pnpm run test:node` và e2e vì cần `dist/` mới và rất lâu; PR CI chạy đủ. `git push --no-verify` bỏ qua hook.

## Rebuild dữ liệu

Đội theo kịch bản dùng builder riêng; xem [bảo trì dữ liệu đội theo kịch bản](docs/season-team-data.md)
để tạo candidate, kiểm bằng chứng và cập nhật sidecar mà không rebuild dữ liệu legacy.

Các lệnh bảo trì dữ liệu legacy:

```bash
python3 -m pipeline.build_json
python3 -m pipeline.suggest_aliases
python3 -m pipeline.build_books_dict
python3 -m pipeline.build_team_tier
```

Nguồn SGSDeck có private snapshot tại `data/sgsdeck/`, với đường rebuild offline
từ cache đã checksum. Cache hiện gồm sáu list, 176 detail tướng, 41 detail công
trình và equipment specials; lệnh build không tự gọi mạng:

```bash
python3 -m pipeline.build_sgsdeck_catalog --cache pipeline/sgsdeck-cache
python3 -m pipeline.query_sgsdeck_catalog validate
python3 -m pipeline.query_sgsdeck_catalog query --group generals --name "趙雲"
```

Snapshot nguồn validate đủ 202 generals, 393 tactics, 114 equipment + 90
specials, 39 advisors, 16 troop-mods + 192 options và 41 buildings + 426 levels.
Nguồn, provenance và review evidence vẫn private; website chỉ publish projection
tiếng Việt đã review: 252 tướng (202 từ SGSDeck/baseline + 50 chụp từ client Global), 412 chiến pháp và catalog bổ sung. Xem
[quy trình Tra cứu thống nhất](docs/unified-lookup.md) và
[contract SGSDeck private/public](docs/sgsdeck-catalog.md). Chủ project xác nhận
quyền import trong phạm vi sáu catalog ngày 2026-09-12; đây không phải open license.

Sau khi promote generation Tra cứu mới (hoặc đổi `data/books-dict.json`), build sẽ dừng cho tới khi ledger slug trang riêng được làm mới; slug đã cấp không bao giờ đổi. Id binh thư (`book:<slug>`) viết tay trong `pipeline/books-han-viet-map.json` và đi cùng mục (đổi tên Việt thì đưa tên cũ vào `aliases`, xem `docs/unified-lookup.md`):

```bash
python3 -m pipeline.lookup_route_handles --write
python3 -m pipeline.lookup_route_handles --check
node scripts/report-zh-gaps.mjs   # sinh lại docs/zh-gaps.md; pnpm run verify chạy --check
python3 -m pipeline.build_lookup_ja --prune-orphans --write   # dựng lại data/lookup-ja.json, bỏ bản dịch Nhật mồ côi; build dừng khi file lệch generation Tra cứu
python3 -m pipeline.build_lookup_ja --check
node scripts/report-ja-gaps.mjs   # sinh lại docs/ja-gaps.md; pnpm run verify chạy --check
```

Chữ nguồn vi/zh đổi thì bản dịch Nhật cũ thành mồ côi; `--prune-orphans` bỏ chúng để promote không bị chặn, chữ mới hiện là "chưa dịch" trong `docs/ja-gaps.md`. Dịch bù qua `--export-todo`/`--ingest` của `build_lookup_ja`; xem [dữ liệu tiếng Nhật cho Tra cứu](docs/ja-lookup-data.md), mục "Khi promote generation Tra cứu mới".

Chi tiết ở [deployment guide](docs/deployment-guide.md#static-pages).

`python3 -m pipeline.build_json` tái tạo trùng byte `data/teams.json` (56 Team PK + 110 meta cũ) và `data/facets.json` từ HTML trong `Meta Team PK/` cộng input curate: `pipeline/aliases.json`, `pipeline/team-nicknames.json` và `pipeline/team-intro-supplement.json` (6 Team PK nghiên cứu thêm, không có trong HTML). Mặc định lệnh chỉ ghi hai file đó; `--check` so với `data/` mà không ghi (exit 1 nếu lệch); `--overwrite-curated` mới ghi đè `coexist.json`/`khaihoang.json` từ HTML và làm mất phần curate (hiện `khaihoang.json` lệch HTML). Builder cố ý loại nguồn Đô Úy; `pipeline/do-uy-ss18-source.json` giữ 40 mục làm archive nguồn thô và không tham gia publication. Builder giữ ID đội đã commit và dừng (liệt kê ID) khi đội đã commit không còn trong nguồn. Clone sạch thường thiếu HTML nguồn và cache crawl bị ignore. Trước khi ghi: chạy `--check`, review toàn bộ diff và test ([cảnh báo](docs/deployment-guide.md#cảnh-báo-bắt-buộc)).

## Deploy

- Site production: domain chính `https://tqccl.com` (canonical, sitemap, robots). `https://www.tqccl.com` và `https://tqccl.pages.dev` phục vụ cùng bản build nhưng chuyển ngay về `https://tqccl.com`, mang theo dữ liệu localStorage (tracker, kho scan, theme, kiểu xem, lịch sử Soi đội) qua fragment URL — xem [deployment guide](docs/deployment-guide.md#chuyển-domain-chính-sang-tqcclcom). Contract cho lần release được ủy quyền tiếp theo: repository root, `pnpm run build`, output `dist/`; settings thật phải được kiểm tra trước promotion.
- `public/_headers` được Astro đưa vào `dist/_headers`; shared verifier yêu cầu byte parity và cache revalidation cho shell, trang chi tiết đội, `404.html`, JS/CSS/JSON.
- Vision proxy: Worker tại `https://tqccl-vision-proxy.nguyennlt-ncc.workers.dev`, deploy riêng từ `worker/`.
- Research MCP nằm trong `mcp-worker/`; code và data theo [manifest v1/v2/v3](docs/mcp-research-server.md) được đóng trong cùng Worker Static Assets version. Production release chưa được ghi nhận cho đến khi exact-version smoke, edge control và rollback rehearsal đạt với ủy quyền riêng.
- `js/config.js` chứa Worker URL và Turnstile site key công khai đang hoạt động. Secret chỉ nằm trong môi trường Worker.
- Preview/promotion/rollback là quy trình có ủy quyền riêng; build local không tạo deployment.

Xem [Deployment Guide](docs/deployment-guide.md) và bản ghi triển khai có ngày tại [Deployment Record](docs/deployment.md).

## Cấu trúc

```text
src/pages/index.astro      # Landing (vỏ mỏng → src/components/landing/Landing.astro)
src/pages/<mục>/index.astro # 8 trang mục tĩnh (doi-chuan, doi-khac, cung-ton, khai-hoang, tra-cuu, theo-doi-chieu-mo, soi-doi-tu-anh, goi-y-doi-tu-kho)
src/pages/tra-cuu/[group].astro # 7 trang nhóm Tra cứu (nội dung ở src/components/pages/LookupGroupPage.astro)
src/pages/tra-cuu/[group]/[slug].astro # trang riêng từng mục Tra cứu (src/lib/lookup-item-pages.ts, slug từ pipeline/lookup-route-handles.json)
src/pages/llms.txt.ts, src/pages/llms/, src/pages/llms-full.txt.ts # bộ llms sinh từ src/lib/llms-documents.ts
src/pages/404.astro        # trang 404 top-level (khối Việt + khối Trung cho /zh/ + khối Nhật cho /ja/)
src/pages/doi-chuan|doi-khac|khai-hoang/  # ba họ trang chi tiết sinh từ catalog
src/pages/zh/              # bản tiếng Trung: cùng đường dẫn, cùng component với bản Việt
src/pages/ja/              # bản tiếng Nhật: cùng tập route với src/pages/zh/ (test locale-route-mirror)
src/components/pages/      # nội dung trang mục/chi tiết/cộng đồng nhận `locale` (route chỉ là vỏ mỏng)
src/layouts/SiteLayout.astro # shell dùng chung (head, header, menu, footer, payload)
src/lib/, src/pages/       # manifest, static endpoints byte-exact, dựng sẵn trang đội/Tra cứu (cây view), JSON-LD
css/, js/, data/           # source runtime canonical
js/legacy-routes.js        # bảng chuyển tiếp hash/URL cũ (một nguồn)
public/_headers, public/fonts/, public/heroes/  # Pages deployment-control + font self-host + chân dung tướng client Global tự lưu
docs/design/so-binh-phap/tokens.json # token + danh mục component (nguồn duy nhất)
scripts/design-tokens.mjs, scripts/design-compare.mjs # soát token và so ảnh
pipeline/                  # build/normalize dữ liệu bằng Python stdlib
worker/                    # Cloudflare Worker TypeScript, deploy riêng
mcp-worker/                # Research MCP CLI/stdio/HTTP và release tooling
tests/, tests-js/, tests-e2e/
docs/                      # tài liệu evergreen
plans/                     # kế hoạch/báo cáo lịch sử, không phải runtime truth
```

## Tài liệu

- [Tổng quan và PDR](docs/project-overview-pdr.md)
- [Tóm tắt codebase](docs/codebase-summary.md)
- [Chuẩn code](docs/code-standards.md)
- [Kiến trúc](docs/system-architecture.md)
- [Roadmap](docs/project-roadmap.md)
- [Deployment Guide](docs/deployment-guide.md)
- [Research MCP server](docs/mcp-research-server.md)
- [Bảo trì dữ liệu đội theo kịch bản](docs/season-team-data.md)
- [Dữ liệu tiếng Nhật cho Tra cứu](docs/ja-lookup-data.md) và [mục bản ja còn thiếu](docs/ja-gaps.md)
- [SGSDeck catalog kỹ thuật (private)](docs/sgsdeck-catalog.md)
- [Phân loại nguồn research đội hình](docs/research-sources.md)
- [Design Guidelines](docs/design-guidelines.md)

## Ghi chú vận hành

- `data/facets.json` không được frontend load; hai trang danh sách đội tự tính facet runtime. File là `build_facets(data/teams.json)` của 166 team; `tests/test_build.py` chặn lệch.
- Sửa giao diện thì sửa token/component trong `docs/design/so-binh-phap/tokens.json` trước, rồi chạy `node scripts/design-tokens.mjs --check`; CSS không giữ mã màu hay giá trị vi mô ngoài khối token.
- Theme lưu ở `localStorage.theme`; không có giá trị thì theo `prefers-color-scheme` của hệ điều hành.
- `data/tactics-generic.json` có 29 nguồn bổ sung; 27 record đang mang trạng thái `pending` sau merge vào `tactics.json`.
- Tracker lưu local; chỉ khi người dùng đăng nhập mới đồng bộ bản ghi chiêu mộ lên D1 của `community-worker`. Kho Gợi ý đội cũng chỉ lên D1 (`roster_records`) sau khi đăng nhập và đồng ý gộp; đội của `/doi-cua-toi/` luôn nằm trên D1 theo tài khoản (không ghi `localStorage`). Scan state lưu local, loại bỏ ảnh, base64, blob và Turnstile token; ảnh chỉ giữ trong bộ nhớ của phiên UI.
- Ảnh soi đội và ảnh chiến báo được gửi tới nhà cung cấp AI trong chuỗi của tính năng đó ở tab AI của `/quan-tri/` (mặc định DeepSeek); nên crop thông tin tài khoản trước khi dùng. Soi đội chỉ lưu đếm ẩn danh số ô phải sửa theo ngày (không ảnh, không tên, không IP); ảnh chỉ được lưu khi người dùng đăng nhập, tick đồng ý và tự bấm "Gửi ảnh này" (admin duyệt, từ chối thì xoá ảnh).
- Google Analytics 4 (id và danh sách host ở `ANALYTICS_CONFIG` của `js/config.js`) chạy ở Consent Mode v2 chế độ advanced: script inline thứ hai của `<head>` (`src/lib/analytics-loader.ts`, do `SiteLayout` phát) nạp gtag ngay với mọi quyền mặc định từ chối (chỉ ping không cookie) và gửi `page_view` đầu tường minh (`send_page_view: false`) với URL chụp ở `<head>`, trước khi `js/app.js` gỡ `utm_*`; thanh đồng ý ở đáy trang (`js/consent-banner.js`; nút "Cài đặt cookie" ở footer mở lại) lưu lựa chọn ở `localStorage.analyticsConsent` 12 tháng rồi hỏi lại; chỉ `analytics_storage` được cấp, quảng cáo luôn từ chối, từ chối sau khi đồng ý xoá cookie `_ga*`. Chỉ `tqccl.com` gửi số liệu (localhost, `*.pages.dev`, `www.tqccl.com`, bản build test thì không) và HTML của `/quan-tri/` (mọi locale) không có gtag, thanh đồng ý hay nút cookie (`analytics={false}` của `SiteLayout`). Sự kiện tuỳ chỉnh (`scan_team`, `suggest_teams`, `search`, `select_content`, `save_my_team`, `login`, `feedback`, `filter_change`) gửi qua `track()` của `js/analytics.js`: no-op khi GA tắt, không bao giờ ném lỗi, tham số chỉ mang id công khai/enum (không email, tên, tài khoản, nội dung kho, ảnh). Ngoại lệ duy nhất là từ khoá Tra cứu của sự kiện `search` (đã debounce, tối đa 50 ký tự), mà `track()` chỉ gửi khi người dùng đã đồng ý; từ khoá `?q=` nằm trên URL trang danh sách đội được che bằng cài đặt "Redact data" của GA4. Cài đặt phía GA4 (tắt "Page changes based on browser history events" và Site search, che `q`, loại `accounts.google.com`, Google signals tắt, retention 14 tháng) ở [Deployment Guide](docs/deployment-guide.md#google-analytics-4-analytics_config). Đổi dữ liệu thu thập thì cập nhật `PrivacyPage.astro` cùng lúc; e2e `tests-e2e/analytics-consent.spec.mjs` route `tqccl.com` về server preview và chặn mạng GA (helper `tests-e2e/helpers/production-host.mjs`).

## Tham chiếu

Nguồn truth kỹ thuật: code và JSON commit hiện tại. Tài liệu trong `plans/` chỉ dùng làm lịch sử quyết định.
