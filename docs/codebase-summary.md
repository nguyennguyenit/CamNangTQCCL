# Tóm tắt codebase

## Tổng quan

Repo có bốn boundary triển khai: Astro static build + SPA vanilla chạy trong trình duyệt, pipeline Python offline, Cloudflare Worker cho Vision và Research MCP read-only. `mcp-worker/` có domain services, snapshot loader, bảy shared handler, JSON CLI, stdio và authenticated Streamable HTTP. Không có framework UI, SSR lúc chạy, backend chung hoặc database ứng dụng; nội dung trang đội và Tra cứu được dựng sẵn lúc build từ cùng builder cây view với trình duyệt.

## Cấu trúc

```text
.
├── src/pages/              # Landing + 8 trang mục + trang chi tiết đội + trang nhóm/trang riêng Tra cứu + llms
├── src/lib/                # manifest, safe raw-artifact reader, dựng sẵn trang đội/Tra cứu, JSON-LD, llms
├── src/pages/{js,css,data} # Astro static endpoints
├── css/, js/, data/        # source runtime canonical
├── public/_headers         # Pages cache + referrer policy source
├── scripts/                # shared dist verifier, soát token/thiết kế, báo cáo zh-gaps/ja-gaps (`docs/zh-gaps.md`, `docs/ja-gaps.md`), so output theo locale
├── pipeline/               # parser/normalizer/builder Python stdlib
├── worker/                 # Vision proxy Cloudflare
├── mcp-worker/             # data/domain + CLI/stdio/HTTP Research MCP read-only
├── tests/                  # Python unittest
├── tests-js/, tests-e2e/   # Node contracts + Playwright parity
├── docs/                   # tài liệu evergreen
└── plans/                  # kế hoạch/báo cáo lịch sử
```

## Điểm vào và module chính

| File | Vai trò |
|---|---|
| `src/pages/index.astro`, `src/pages/<mục>/index.astro` | Landing tĩnh (số liệu tính lúc build) và 8 trang mục; mỗi trang mục có một mount `#section-<id>` và nạp raw `/js/app.js`. |
| `src/lib/public-artifact-manifest.mjs` | Allowlist route/source/class cho mọi JS/CSS/JSON public. |
| `public/favicon.png` | Logo PNG 128×128, góc trong suốt; ảnh gốc từ [Thiên Thượng Hỏa](https://thienthuonghoa.com/assets/uploads/images/tqccl-logo.jpg). `STATIC_PUBLIC_ARTIFACTS` trong dist verifier kiểm byte parity; `/favicon.png` phải revalidate. |
| `src/lib/root-static-artifacts.ts` | Đọc raw artifact an toàn và trả bytes/MIME cho static endpoint. |
| `src/lib/host-bridge.ts` | Script inline đầu `<head>`: host cũ (`tqccl.pages.dev`, `www.tqccl.com`) chuyển về `https://tqccl.com` kèm localStorage bền trong fragment `#tqccl-migrate=`; host chính nhập khóa còn thiếu rồi trả hash gốc. |
| `scripts/verify-astro-dist.mjs` | Kiểm toàn bộ `dist/`, byte parity và deployment-control artifact. |
| `js/app.js`, `js/website-display.js` | Capture byte runtime, xác minh publication/source hash và áp overlay tiếng Việt trước khi khởi tạo mục của trang đang mở. |
| `js/team-filter-section.js` | Mục Đội chuẩn/Đội khác (`createRecommendedSection`: search, chip động, stats, xoá lọc, thu gọn trên mobile, Thẻ/Thẻ gọn/Bảng; nhận lại khung dựng sẵn tại chỗ và chỉ thay con của ô chọn mùa, thanh công cụ, sidebar; `referenceHeadTree`, `referenceMoreTrees`, `referenceListTexts` dùng chung với bản dựng sẵn) và mục Cùng Tồn (`createSeasonCoexistSection`). |
| `js/reference-shell-tree.js` | Khung bộ lọc của Đội chuẩn/Đội khác dạng cây thuần dùng chung cho build và trình duyệt: `referenceShellTree` (thanh công cụ, sidebar lọc có chip đã đếm, thân kết quả), thứ tự chip tất định (`Intl.Collator` theo locale + mã thô) và các luật cờ `hidden` (`referenceEmptyHidden`, `referenceMoreHidden`). |
| `js/render.js` | Builder dùng chung: `el`/icon (DOM) và `t`/`svgTree`/`iconTree` (cây view), nhóm Cùng Tồn, bảng Khai hoang (`khaihoangTableTree`/`khaihoangTable`), thân chi tiết Khai hoang (`khaihoangDetailTrees`) và chi tiết cấu hình mùa. |
| `js/view-tree.js` | Cây view một định nghĩa cho build và trình duyệt: `treeToHtml` (build, luôn escape), `treeToDom` (client), `treeToText` (llms), `disableControls`/`enableControl` (điều khiển dựng sẵn chờ gắn sự kiện). |
| `js/recommended-reference-render.js` | Thẻ, bảng, nhóm Tier và thân chi tiết Đội chuẩn/Đội khác/Cùng Tồn dưới dạng cây view; nhận `locale` tường minh. |
| `js/other-team-groups.js` | Đội khác theo team: `otherTeamListEntries` (mục danh sách, đếm/facet theo team, link tới phương án khớp; dùng chung bản dựng sẵn, trình duyệt và llms) và `otherTeamOptions` (khối "Các phương án khác của team"); đọc `teamGroups` của builder, không tự tính thứ tự. |
| `src/lib/team-ssr.ts`, `src/lib/team-section-ssr.js` | Dựng sẵn thân trang chi tiết đội và trạng thái mặc định của bốn trang danh sách (Đội chuẩn/Đội khác kèm khung bộ lọc ở trạng thái mặc định, điều khiển khoá) từ publication đã pin. |
| `js/filters.js` | Chuẩn hoá chữ bỏ dấu và blob tìm kiếm của một đội, dùng chung với MCP. |
| `js/unified-lookup.js`, `js/lookup-page.js`, `js/lookup-profile.js`, `js/lookup-master.js`, `js/lookup-data.js`, `js/lookup-detail.js`, `src/lib/lookup-pages.ts` | Tra cứu tám nhóm, mỗi nhóm một trang: nạp và xác minh payload theo trang, tìm kiếm, cây markup dùng chung build/DOM (trang nhóm dựng sẵn đủ mọi mục), hồ sơ và quan hệ theo ID; năm nhóm catalog (Trang bị, Quân sư, Cải tạo binh chủng, Công trình, Kỳ lược) dùng bố cục danh sách + chi tiết của `lookup-master.js`. |
| `src/lib/lookup-item-pages.ts`, `src/components/pages/LookupItemPage.astro`, `js/lookup-item-page.js` | Trang riêng `/tra-cuu/<nhóm>/<slug>/` của từng mục: hồ sơ đầy đủ dựng lúc build, client chỉ gắn chân dung và nút phiên bản hiệu ứng. |
| `pipeline/lookup_route_handles.py`, `pipeline/lookup-route-handles.json`, `src/lib/lookup-detail-routes.ts`, `js/lookup-ids.js` | Ledger slug trang riêng đóng băng theo mã (`--write`/`--check`, mã rời corpus vào `retired`), loader kiểm ledger lúc build, `lookupHref`/`lookupItemPath` cho mọi link Tra cứu. |
| `src/lib/structured-data.ts` | JSON-LD trang chi tiết đội, trang nhóm và trang riêng Tra cứu (`ItemPage` + `mainEntity` `Thing`/`DefinedTerm`). |
| `src/lib/llms-documents.ts`, `src/pages/llms.txt.ts`, `src/pages/llms/[...path].txt.ts`, `src/pages/llms-full.txt.ts` | Một hàm sinh bộ llms chữ thuần theo mục và bản gộp `/llms-full.txt`. |
| `scripts/report-zh-gaps.mjs` | Báo cáo mục Tra cứu mà bản zh thiếu chữ (`viOnly`); ghi `docs/zh-gaps.md`; `--check` so với file đó và nằm trong `pnpm run verify` (`test:dist` chỉ kiểm bất biến). |
| `js/i18n.js`, `src/lib/locale-routes.ts` | Danh sách locale duy nhất `SITE_LOCALES` (`vi`, `zh`, `ja`), bảng tiền tố/`lang`/Intl/og theo locale, `pick`/`L` chọn biến thể theo vị trí, `contentMode`, `localePath`; route gương, hreflang và nút chuyển ngôn ngữ cho `SiteLayout`. |
| `pipeline/build_lookup_ja.py`, `pipeline/shinjitai.py`, `pipeline/ja-*.json`, `data/lookup-ja.json`, `data/lookup-ja-names.json`, `data/ja-kanji-variants.json` | Dữ liệu tiếng Nhật cho Tra cứu: tên Nhật có trạng thái `verified`/`derived`, bản dịch máy từ chữ Trung (kiểm số liệu, glossary), bảng đổi tự dạng dùng chung Python/trình duyệt; file chỉ tên `lookup-ja-names.json` chiếu từ cùng lần dựng; `--check` khớp generation Tra cứu ([ja-lookup-data.md](ja-lookup-data.md)). |
| `js/shinjitai.js`, `js/locale-name-aliases.js`, `createJaNameResolver` trong `js/website-display.js` | Phía trình duyệt/build của bản ja: đổi tự dạng, alias tên Nhật cho Soi đội, bộ tra tên Nhật theo mã/chữ Hán nguồn cho trang đội, Khai hoang, cộng đồng và công cụ. |
| `scripts/report-ja-gaps.mjs` | Báo cáo mục Tra cứu bản ja còn khóa chữ Hán chưa có bản dịch máy (`untranslated`) hoặc bỏ phần chỉ có chữ Việt (`viOnly`), kèm số tên `verified`/`derived` theo nhóm; ghi `docs/ja-gaps.md`; `--check` nằm trong `pnpm run verify`. |
| `scripts/compare-locale-output.mjs` | `snapshot`/`compare` output build theo từng file sau khi chuẩn hoá ngày build và pin generation; `--allow-locale ja` bỏ phần của locale mới để chứng minh bản vi/zh không đổi ngoài allowlist. |
| `pipeline/recommended_jp_tiers.py`, `pipeline/recommended-jp-tiers.json` | Bảng khớp tier JP đã review và phép chiếu thành `tierSources` trên hàng Đội chuẩn ([season-team-data.md](season-team-data.md#tier-nguồn-nhật-tiersources)). |
| `js/recruit-tracker-store.js`, `js/recruit-tracker.js`, `js/recruit-sync.js` | Theo dõi chiêu mộ: store schema v2 (bản ghi có `id`/`updatedAt`/dấu xóa, chuyển v1→v2, bảo hiểm tính từ lượt theo `occurredAt`, gộp LWW theo bản ghi), UI (ghi nhanh, Hoàn tác, nhật ký, hộp thoại `<dialog>`), client đồng bộ tuỳ chọn với `/api/recruit`. |
| `js/analyze.js`, `js/analyze-map.js`, `js/analyze-state.js` | Soi đội: nén ảnh, Turnstile, Worker call; ảnh hai phe có bước chọn phe (`normalizeTeamRead`); khớp 3 trạng thái cho editor xác nhận, diff từng ô với Đội chuẩn theo mùa/Đội khác (`findSimilarTeams` giữ cho MCP); link `?doi=v1.…`, lịch sử trên máy, thẻ PNG; đếm ẩn danh số ô phải sửa (`readStats` → `/api/scan-stats`) và gửi ảnh tự nguyện (`/api/scan-samples`). |
| `worker/eval/` | Bộ ảnh chuẩn Soi đội: ảnh đã che tên + fixture ID canonical, `score.ts` chấm qua `draftFromRead`, `run-eval.ts` (`pnpm run eval:vision`) in độ chính xác theo màn hình × trường và p50/p95. |
| `js/hero-identity.js` | Canonical identity tướng: SP/CO/base tách biệt, `familyId` riêng và combined slot là alternatives. |
| `js/roster-scan-state.js` | Serialize scan state, loại dữ liệu ảnh/token. |
| `js/roster-conflict-view.js` | Hàm thuần đổi `conflictedTeams` của engine thành thẻ mục "tranh món" (đổi id đội giữ món thành tên, tối đa 5 thẻ + số đội ẩn); chữ hiển thị do `roster-recommend-ui.js` truyền vào. |
| `js/roster-coverage.js` | Hàm thuần `buildRosterCoverage`: độ phủ kho theo bậc của một mùa (ráp đủ / thiếu đúng 1 món / tổng, từng đội xét độc lập) và tiến độ sưu tầm; so khớp bằng id cùng bộ đối chiếu với engine, không nằm trong `semanticFiles` của MCP. |
| `js/roster-list-coverage.js` | Độ phủ kho cho danh sách Đội chuẩn: `readOwnedRoster` đọc kho trên máy (khách: kho local; đã đăng nhập: cache cloud hộp `main` của đúng `userId`, không gọi mạng) và `buildListCoverage` trả số món thiếu theo `sourceConfigId` bằng cùng `buildSeasonCandidates` + `buildRosterCoverage` với Gợi ý đội. Không có chữ UI. |
| `js/roster-list-badges.js`, `js/season-page-roster-badges.js` | Phần hiển thị badge kho: gắn "Ráp được / Thiếu N món" lên thẻ và hàng bảng đã dựng (`data-reference-key`), dòng tóm tắt, nút lọc/sắp (`kho`, `xep`), dòng dẫn khi chưa có kho. File thứ hai là entry của trang mùa cũ (trang tĩnh không chạy `app.js`), chỉ tải dữ liệu khi máy có kho. |
| `js/roster-sync.js`, `js/roster-cloud-store.js`, `js/roster-id-resolve.js`, `js/roster-picker.js` | Đồng bộ kho qua `/api/roster` (hợp đồng `docs/roster-sync.md`): client kéo theo `rev` và đẩy dirty theo khúc 12 (`ROSTER_MAX_BATCH`) với đóng dấu Lamport, cache `tqccl.roster.cloud.v1` ghi trong `navigator.locks`; store thuần; suy và kiểm ID món kho local; bảng chọn nhanh có lọc và "Chọn tất cả N" (policy `inventory` cho Gợi ý đội, `editor` cho trình soạn). Gợi ý đội chạy khi Worker AI chưa cấu hình. |
| `js/my-teams.js`, `js/my-teams-api.js`, `js/my-teams-model.js`, `js/my-teams-sources.js`, `js/my-teams-links.js`, `js/my-teams-editor.js`, `js/my-teams-ui.js`, `js/my-teams-pending.js`, `js/my-teams-save-button.js`, `src/components/pages/MyTeamsPage.astro`, `src/pages/doi-cua-toi/`, `src/pages/zh/doi-cua-toi/` | Đội của tôi (`/doi-cua-toi/`, vi + `/zh/` + `/ja/`, `noindex`, bắt buộc đăng nhập): mô hình đội thuần (chuẩn hóa, kiểm, trùng tướng, dấu thiếu món), bộ chuyển 4 nguồn → đội nháp, API lưu/hộp/nhóm/đội với cache chỉ trong bộ nhớ, link ngược về nguồn, trình soạn, bản lưu dở qua OAuth (`sessionStorage`, 30 phút) và nút "Lưu vào đội của tôi" dùng chung. |
| `src/lib/my-teams-source-index.ts`, `src/pages/my-teams-source-index.json.ts` | Endpoint `/my-teams-source-index.json`: `{"kind:key": contentHash}` cho mọi đội nguồn (1 601 mục) để báo "Bản gốc đã cập nhật"; hash tính trên dữ liệu đã ghim của lần build. |
| `js/team-recommend-engine.js` | Chấm tier, kiểm tra conflict, greedy/DFS và tạo portfolio local. |
| [`mcp-worker/src/data/artifact-contracts.ts`](../mcp-worker/src/data/artifact-contracts.ts) | Owner của canonical manifest/snapshot gồm đúng sáu artifact và full `releaseId`. |
| [`mcp-worker/src/data/{filesystem-data-source,static-assets-data-source,data-source}.ts`](../mcp-worker/src/data/) | Nguồn filesystem/Static Assets read-only và cache snapshot immutable. |
| `mcp-worker/src/domain/{contracts,canonical-state,normalization-service,digest-encoding}.ts` | Luồng pure normalize → xác nhận binding; `legacy-domain-adapter.ts` và `season-domain-adapter.ts` là adapter vào `js/` (find-similar, cấu hình mùa engine). Recommend không còn service riêng: `tqccl_recommend_teams` gọi `recommendRoster` trực tiếp. |
| [`mcp-worker/src/data/{publication-projection,publication-builder,publication-source-reader}.ts`](../mcp-worker/src/data/) | Snapshot manifest v3: projection xuất bản (Recommended + Tra cứu) thành artifact, builder thuần bytes→bytes, reader cho checkout raw; `public-snapshot-view.ts` loại phần ẩn, `snapshot-index.ts`/`lookup-bundle.ts` dựng index/sidecar. |
| [`mcp-worker/src/knowledge/`](../mcp-worker/src/knowledge/), [`agent-knowledge/`](../agent-knowledge/), `mcp-worker/src/generated/knowledge-bundle.ts` | Dataset luật canonical cho skill/MCP: contract, validate, điều kiện ba trị, `resolve-playbook`, `search-rules`; bundle sinh bởi `scripts/generate-knowledge-bundle.ts` (`knowledgeVersion` riêng, không nằm trong `workflowVersion`). |
| [`mcp-worker/src/research/{research-contracts,research-handlers}.ts`](../mcp-worker/src/research/) | Schema authority và dispatch dùng chung cho bảy research operation; kết quả có workflow identity/provenance/bounds. |
| [`mcp-worker/src/cli.ts`](../mcp-worker/src/cli.ts), [`package.json`](../mcp-worker/package.json) | `pnpm run cli <lệnh>` gọi trực tiếp shared handler qua filesystem snapshot và xuất một JSON document. |
| [`mcp-worker/src/mcp/`](../mcp-worker/src/mcp/) | Registry dùng đúng bảy schema object, annotation read-only, factory server mới và formatter non-echo. |
| [`mcp-worker/src/stdio.ts`](../mcp-worker/src/stdio.ts) | Official stdio transport; stdout chỉ chứa MCP protocol, diagnostic vào stderr. |
| [`mcp-worker/src/worker.ts`](../mcp-worker/src/worker.ts), [`wrangler.jsonc`](../mcp-worker/wrangler.jsonc) | Stateless Streamable HTTP `/mcp`, managed bearer, guards, private Static Assets và version metadata. |
| [`mcp-worker/src/security/`](../mcp-worker/src/security/) | Bearer rotation tối đa 15 phút, digest/fingerprint, request guards và isolate-local limits. |
| [`mcp-worker/workflow-source-manifest.json`](../mcp-worker/workflow-source-manifest.json), [`generate-workflow-build.ts`](../mcp-worker/scripts/generate-workflow-build.ts) | Owner của semantic closure và `workflowBuildId`; `workflowVersion` ghép identity này với full `releaseId`. |
| [`mcp-worker/scripts/`](../mcp-worker/scripts/) | Deterministic asset build/evidence, exact-version deployment controller, live/edge verifier và repository gate credential-free. |
| `pipeline/site_localization.py`, `pipeline/site-localization-policy.json` | Inventory/review gate, candidate private và publication pin chung cho display, Recommended và Lookup. |
| `pipeline/build_json.py` | Build team, facet từ HTML export + `team-intro-supplement.json` + đội đề cử YouTube `team-youtube-pk-s27.json` (trùng byte bản commit, `--check`); Cùng Tồn, khai hoang chỉ với `--overwrite-curated`. |
| `pipeline/recommended_team_dedup.py` | Ledger Đội khác `pipeline/recommended-other-teams.json`: đối chiếu đội gốc với Đội chuẩn của mùa mặc định (khóa v1), gộp hàng trùng nội bộ (khóa v2 có binh thư + binh chủng), đánh dấu `recommended` cho nguồn YouTube ([season-team-data.md](season-team-data.md)). |
| `pipeline/other_team_groups.py` | Team (bộ 3 tướng + binh chủng), cờ đủ dữ liệu, `optionRank`, khóa gộp nội bộ v2 và bảng `teamGroups` của `other-teams.json`, kèm bất biến kiểm chéo (fail loud). |
| `pipeline/build_books_dict.py` | Validate bảng map Hán→Việt với facet binh thư; mang hiệu ứng (`effect`/`effectViet`/`effectVersion`, đủ cả ba) và tên nguồn (`sourceNames`/`excludedSourceNames`). |
| `pipeline/build_team_tier.py` | Join tier curate theo team ID, validate tier fail-loud. |
| `worker/src/index.ts` | `POST /analyze`: origin, limits, Turnstile, image guard, model, response. |
| `worker/src/config.ts`, `schema.ts` | Env config và schema kết quả cho 4 mode. |
| `community-worker/src/routes/teams.ts`, `community-worker/src/teams-validate.ts`, `community-worker/migrations/0008_community_teams.sql` | Đội cộng đồng: mùa, đội + ảnh R2, vote, duyệt, xoá hai bước (`deleting_at` rồi dọn R2), AI nháp qua `callModel` nhóm `teamScan`, export `GET /api/community-teams/export` cho build; điểm/`hot_rank`/`top_rank` là cột sinh STORED, bộ đếm do trigger đếm lại. Rollback evidence: `community-worker/rollback/0009*`, `0010*` (chạy tay). |
| `community-worker/src/routes/roster.ts`, `community-worker/src/roster-schema.ts`, `community-worker/migrations/0011_roster.sql` | `GET/POST /api/roster` trên bảng D1 `roster_records` (kind `box/owned/season/locked/override/group/team`): LWW theo bản ghi, kết quả `applied/already-applied/conflict/rejected` từng bản, quota và cap kiểm trong câu ghi, xóa hộp/nhóm theo kết quả LWW; rate limit `roster_push`/`roster_pull`. Test `community-worker/test/roster.test.ts`. |
| `community-worker/src/tokens.ts`, `community-worker/src/routes/tokens.ts`, `community-worker/migrations/0014_api_tokens.sql`, `POST /api/recruit/pulls` trong `community-worker/src/routes/recruit.ts` | Token API cá nhân (`tqccl_pat_…`, chỉ lưu SHA-256, scope `recruit:write`): quản lý `/api/tokens` bằng cookie; `requireToken` xác thực Bearer; `/api/recruit/pulls` cho tool ngoài trình duyệt ghi lượt quay gói Danh tướng PK thành event schema v2 (chống trùng theo `key`, trần 4 lượt rẻ/ngày, `timeZone` mặc định `Asia/Ho_Chi_Minh`). Miễn kiểm Origin chỉ cho route này khi có Bearer, không cookie. Test `test/tokens.test.ts`, `test/recruit-pulls.test.ts`. |
| `community-worker/src/deploy.ts` | Dispatch `site-publish` tới `pages-deploy.yml` (bài viết, duyệt/xoá đội, khoá/mở khoá/xoá tài khoản) và ghi kết quả vào `meta.deploy` của nhật ký quản trị. |
| `js/community-teams.js`, `js/community-team-state.js`, `js/community-team-form.js`, `js/community-team-data.js`, `src/components/pages/CommunityTeamsPage.astro` | Trang `/doi-cong-dong/` (vi + `/zh/` + `/ja/`): danh sách, chi tiết, form đăng, của tôi; hàm thuần tách khỏi DOM và mạng. Trên trang tĩnh từng đội, cùng entry chỉ gắn phần sống (vote, bình luận, chiến báo). |
| `src/lib/community-teams.ts`, `src/lib/community-team-pages.ts`, `src/components/pages/CommunityTeamPage.astro`, `src/pages/{,zh/,ja/}doi-cong-dong/[id].astro` | Trang tĩnh `/doi-cong-dong/<id>/` (vi + `/zh/` + `/ja/`): loader export fail-closed + ngưỡng index danh sách, nội dung/FAQ/JSON-LD/canonical theo `textLang`, component và hai route. |

## Dữ liệu runtime

| Artifact | Snapshot công khai 2026-09-27 |
|---|---:|
| `data/teams.json` | 443: 66 team-intro, 110 moi-phe, 267 youtube (2026-11-17) |
| `data/team-tier.json` | 31 team, 39 rankings |
| `data/tactics.json` | 412 (Tra cứu thống nhất, [unified-lookup.md](unified-lookup.md)); 407 chiến pháp lấy chữ/số liệu client Global, 2 chiến pháp của SP Tào Tháo theo bản Trung, 3 chiến pháp khôi phục theo fanpage chính thức VN 2026-11-03 (Duy Nội Thiện Quyền, Tuyệt Kế Chiết Mưu, Kết Nghĩa Vườn Đào; chưa có ở client 24.526) (`pipeline/lookup-client-tactics.json`, gồm 29 mục chỉ có ở client: 13 chiến pháp và 16 chiến pháp binh chủng Tinh của mùa Binh Diễn Xuân Thu), 18 mã trùng đã gộp (`lookup.formerIds`) |
| `data/heroes-dict.json` | 252 = 202 baseline/SGSDeck (gồm Hà Thị, khôi phục theo fanpage chính thức VN 2026-11-03: phe Hán, Cung A, chưa có ở client 24.526) + 50 từ client Global (`pipeline/lookup-client-heroes.json`) — Tra cứu thống nhất; chân dung tự lưu ở `public/heroes/` |
| `data/books-dict.json` | 68 (mỗi dòng mang `id` cố định từ `pipeline/books-han-viet-map.json`) |
| `data/coexist.json` | 5 nhóm, 25 team |
| `data/khaihoang.json` | 20 team (7 Tiến cử), 13 đội Chạm Sứ, 5 mỏ; mùa mục tiêu Hán Diễm Trường Minh (PK-S27) |
| `data/tactics-generic.json` | 29 record nguồn |

Ngày 2026-09-06, `data/khaihoang.json` trong repository có **15 team, 5 mỏ**: thêm Gia Cát Khác · Thái Sử Từ · Tả Từ theo [research](../plans/reports/research-260906-1347-gia-cat-khac-thai-su-tu-ta-tu.md), hai bộ ba còn thiếu theo [đối chiếu Google Sheet](../plans/reports/import-260906-1413-khaihoang-google-sheet.md), và Chu Thái · Trương Phi · Trương Xuân Hoa theo [nguồn Nhật Global](../plans/reports/research-260906-1533-chu-thai-truong-phi-truong-xuan-hoa-global.md). Đội mới dùng bản Kazten với Trương Phi chủ tướng và Kích Kỳ Nọa Quy sau thức tỉnh; khác biệt S20 được ghi chú, chưa gán tên Việt cho 疾風豪雨 hoặc tier mùa hiện tại. Bốn đội bổ sung được curate trực tiếp trong JSON canonical; khi chạy lại pipeline HTML phải giữ lại vì nguồn HTML cũ chưa chứa các đội này. Đây là trạng thái local, không xác nhận đã deploy.

Tab Khai hoang hỗ trợ `variants[]` tùy chọn trên từng đội: cấu hình độc lập với `id`, `label`, `region`, `period`, `unitType`, `heroes`, `note` và chủ tướng trước/sau cấp 20 khi đã xác minh. Native select đổi cả bộ chiêu; không kế thừa giai đoạn hoặc chuyển hình chưa được nguồn xác nhận. Không có `variants` thì giữ card cũ. Lựa chọn chỉ có hiệu lực trong phiên trang, không lưu vào kho tướng. Snapshot local có 17 lựa chọn trên 11 đội; Khác–Bình–Tiến dùng Thương ở cả hai giai đoạn. Pipeline HTML là importer nguồn cũ, chưa sở hữu phần curate này: khi rebuild phải bảo toàn `variants`, `context`, `sources` và các sửa tay, không dùng output HTML ghi đè trực tiếp runtime. Contract được kiểm bởi `tests-js/khaihoang-data.test.mjs` và `tests-e2e/khaihoang-options.spec.mjs`.

`season`/`seasonNote` ở root khai hoang ghi mùa mục tiêu **Hán Diễm Trường Minh (PK-S27)** (issue #66, chủ repo chốt 18/11/2026). Đội `recommended` (huy hiệu Tiến cử) theo đội khai hoang nhà phát hành giới thiệu cho mùa này; lựa chọn `cn-pk-s27` (nhãn "CN · PK-S27", vùng Trung Quốc; bốn đội) và hai đội Trương Phi · Quan Ngân Bình · Thái Văn Cơ, Gia Cát Khác · Hà Thị · SP Lô Trực lấy từ nhóm Khai hoang PK-S27 của Đội chuẩn. Đội không có nguồn PK-S27 được giữ nguyên (URL `/khai-hoang/<handle>/` không đổi) và chỉ là cấu hình tham khảo mùa trước; nguồn mùa khác vẫn ghi riêng, không tự nâng thành tier mùa hiện tại. Đội cảm tử dài hạn của Đội chuẩn (mỗi tướng hai chiêu + Kỳ lược) không đưa vào bảng Chạm Sứ. Các cấu hình chưa mô tả nhánh binh chủng tùy chỉnh.

Đồng Lòng Hợp Sức được xác minh bằng ảnh client Việt 06/09/2026 là 勠力同心, chiến pháp sự kiện Chủ động trị liệu/tăng Thống Soái; bản ghi hiện nằm trong từ điển do Tra cứu thống nhất sở hữu ([unified-lookup.md](unified-lookup.md)); `data/tactics-generic.json` chỉ còn là artifact công khai cũ (`legacy-public/build-input`). 戮力上国 giữ nguyên hiệu ứng Nội chính và tên Hán-Việt Lục Lực Thượng Quốc; override cũ gán Đồng Lòng Hợp Sức đã được sửa.

`data/facets.json` có 74 tướng, 106 chiến pháp, 67 binh thư, 4 loại binh, 3 mức sao, 5 phe, 2 trạng thái, 2 nguồn; tổng source là 166 (bằng `teams.json`, `tests/test_build.py` chặn lệch). Frontend không fetch artifact này: tab team tính facet trực tiếp từ tập team runtime.

## Local state và external state

- `theme`: light/dark trong `localStorage`.
- `tqcclRecruitTracker`: tracker schema version 2 (v1 tự chuyển khi đọc); có export/import JSON (nhập = gộp). `tqcclRecruitTracker:sync` (`{userId, cursor, pushedAt}`) và `tqcclRecruitTracker:invite` là khóa phụ, không mang qua cầu chuyển domain.
- `tqccl.rosterRecommend.scanState.v1`: tên tướng/chiến pháp/team khóa, xác nhận và timestamp; không ảnh/base64/blob/token.
- `tqccl.teamView.v1`: kiểu xem Thẻ/Thẻ gọn/Bảng của Đội chuẩn/Đội khác.
- `tqccl.analyze.history.v1`: tối đa 10 đội Soi đội đã đối chiếu (`doi` chỉ ID canonical, mùa, thời điểm); không ảnh/token.
- Năm khóa trên là allowlist `HOST_BRIDGE_KEYS` mà cầu chuyển domain (`src/lib/host-bridge.ts`) mang từ host cũ sang `https://tqccl.com`.
- Ảnh preview giữ trong memory/data URL của phiên UI, gửi tới Worker khi người dùng xác thực.
- Worker dùng KV cho replay/rate/cap; secret và API key chỉ ở Worker environment.

## Kiểm thử

- `tests/`: parser, normalize, build, từ điển, tier, crawl/link, ledger handle đội và slug Tra cứu.
- `tests-js/`: Astro/dist/header contracts, SEO dist (`seo-dist-contract`: link path, JSON-LD, llms, bất biến zh-gaps), cây view của builder đội/hồ sơ Tra cứu, filter, map, Tra cứu, mobile menu, tracker, roster state và recommend engine.
- `tests-e2e/`: Chromium parity, nội dung dựng sẵn khi không JavaScript và việc nhận lại DOM (`team-ssr-*`; `team-ssr-adopt` còn phát HTML thành hai đoạn qua máy chủ proxy cục bộ `helpers/stream.mjs` để đo khung giữa hai đoạn và dùng kho giả `helpers/roster-fixture.mjs`; `team-ssr-layout-shift` đo độ lệch bố cục và so khung dựng sẵn với khung sau boot của Đội chuẩn/Đội khác, thẻ đầu lệch ≤1px cả khi thanh kho hiện ra (#181: khách, máy có kho, URL `?kho=`/`?xep=`); `lookup-item-pages`), storage, JSON failure, exposure local/routed HTTPS và mixed-content. Spec nào thao tác khung lọc ngay sau khi mở trang dùng `gotoBooted` (`tests-e2e/helpers/boot.mjs`) vì khung dựng sẵn còn khoá tới khi `app.js` boot.
- `worker/test/`: config, guard, model, rate-limit, scan modes, schema.
- `mcp-worker/test/`: snapshot/filesystem/Static Assets/cache, bảy tool, CLI/stdio/HTTP parity, bearer/limits/protocol, ownership-safe release/rollback, verifier, import guard và production-shaped Workerd budget.

Gate thống nhất nằm ở `.github/workflows/mcp-gate.yml` (pull request và hằng tuần): `mcp-worker/scripts/check-repository.ts` chạy MCP, root Astro build/dist/`pnpm run verify`/E2E/Node/Python, Vision Worker và Wrangler dry-run trong môi trường không có release credential. Push lên `main` deploy site qua `pages-deploy.yml` và release Research MCP qua `mcp-release.yml` (gate phạm vi Worker rồi canary/promote). Kết quả có thời điểm của migration Worker Static Assets nằm trong [`implementation-verification.md`](../plans/260731-0237-thay-r2-bng-worker-static-assets/reports/implementation-verification.md); đây là bằng chứng local, không phải bằng chứng production.

## Điểm cần chú ý

- `build_json.py` cố ý loại Đô Úy; từ HTML + input curate (`aliases.json`, `team-nicknames.json`, `team-intro-supplement.json`) tái tạo trùng byte `teams.json` (66 team-intro + 110 moi-phe + 267 youtube từ `team-youtube-pk-s27.json`) và `facets.json`. `khaihoang.json` curate vượt HTML, không rebuild.
- 48 team Đô Úy từng công khai đã được retire; chỉ còn nguồn thô/archive 40 record tại `pipeline/do-uy-ss18-source.json`, không tham gia build/publication.
- `plans/` có thể chứa mô tả cũ; kiểm chứng bằng code, config và JSON commit.
- Remote MCP bearer là pre-shared credential cho managed client, không phải OAuth access token. Production release chỉ tiếp tục khi live edge rate control, exact candidate identity và ownership-safe rollback gate đạt.

## Bước tiếp theo

Khi sửa behavior: bắt đầu từ module section/store/engine tương ứng, chạy test hẹp, rồi mở rộng test contract. Khi sửa data: backup artifact và review diff trước khi commit.

## Tham chiếu

- [Chuẩn code](code-standards.md)
- [Kiến trúc hệ thống](system-architecture.md)
- [Roadmap](project-roadmap.md)
