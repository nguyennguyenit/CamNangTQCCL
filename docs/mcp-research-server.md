# Research MCP server

## Phạm vi

`mcp-worker/` cung cấp dịch vụ nghiên cứu TQCCL chỉ đọc qua JSON CLI, MCP stdio và MCP Streamable HTTP. Cả ba dùng chung bảy tool (bề mặt P*; tám tên cũ đã bị xoá, không alias — consumer phải reconnect và refresh `tools/list`):

- `tqccl_get_playbook` — version, capabilities, mùa nguồn, luật bắt buộc và tool kế tiếp. Intent `research` không gửi `stage` trả `requiredRules` bản gọn (`ruleId`, `title`, `action`, `stage`, `conditionStatus`) và `requiredRulesDetail=summary`; bản đầy đủ (`explanation`, `sourceRefs`, `revision`) lấy bằng `stage` hoặc `ruleIds` (kết quả nằm ở `requiredRuleDetails`). Lookup/coexist và research có `stage` vẫn trả required rules đầy đủ.
- `tqccl_search` — tìm tướng, chiến pháp, trang bị, quân sư, cải tạo, công trình, binh thư, đội (có `pagePath` vi/zh: trang riêng `/tra-cuu/<nhóm>/<slug>/`, riêng `equipment-special:*` chưa có trang nên giữ `/tra-cuu/trang-bi/?id=…`; slug đọc từ `pipeline/lookup-route-handles.json` lúc build).
- `tqccl_get_entity` — hồ sơ như trang Tra cứu; specials/options/levels/revisions phân trang bằng `section`/cursor.
- `tqccl_find_teams` — duyệt/đối chiếu đội tham khảo theo `collection` ∈ recommended, other, khaihoang, engine. `other` trả đúng tập phương án Đội khác của website (admitted + đủ dữ liệu), mỗi phương án một mục với ref `other:<legacyTeamId>`, trang riêng và `teamGroupId`/`optionCount` của team (bộ 3 tướng + binh chủng); parity với danh sách web ghim ở `mcp-worker/test/research/doi-khac-web-parity.test.ts`.
- `tqccl_get_team` — chi tiết một đội theo selector `reference`; ghi chú/biến thể phân trang.
- `tqccl_normalize_entities`
- `tqccl_recommend_teams` — ghép đội từ kho bằng đúng `recommendRoster` của trang Gợi ý kho (`basis:"source-reference-fit"`, `rulesetVerified:false`).

Ô chiến pháp của `tqccl_find_teams`/`tqccl_get_team`: khi có `tacticId`, `tactics[].vi` (và `alternatives[].vi`) luôn là tên trong game của catalog (`viet` trong `data/tactics.json`, cùng tên với Tra cứu và `tqccl_recommend_teams`); Hán-Việt nằm ở trường `hanViet` riêng, chỉ có khi khác `vi`. Ô chưa khớp được `tacticId` giữ tên nguồn. Client khớp kho theo `tacticId`/`heroId`, không theo tên.

CLI thêm lệnh `search-rules` (chỉ CLI, không phải MCP tool) gọi lõi knowledge. Với repo local, `search-rules` kèm `ruleIds` là đường lấy bản đầy đủ của required rule research mà không tốn hạn mức MCP.

Catalog/reference/recommend cần snapshot manifest v3; v1/v2 trả `CAPABILITY_UNAVAILABLE` (riêng `collection:"engine"` vẫn đọc được). `locale` (`vi`|`zh`) chỉ đổi tên hiển thị và `pagePath`. `expectedWorkflowVersion` tùy chọn ở tool đọc, bắt buộc khi có `cursor`/`confirmationBinding`; cursor gắn tool, bộ lọc chuẩn hoá, locale và `workflowVersion`. Mỗi kết quả dưới 40.000 ký tự và 42 KiB; `content[0].text` là JSON tương đương `structuredContent` nên phản hồi mang hai bản, vừa trần `TQCCL_MCP_MAX_RESULT_BYTES` 98304. `tools/list` công bố output schema gọn (bỏ mô tả field lồng, error envelope phẳng dùng chung), có test ghim dưới 90 KiB.

`tqccl_normalize_entities` nhận tối đa 300 observation, `observationId` ≤ 64 ký tự, và 60 770 B đo trên JSON đã parse (compact UTF-8). Qua HTTP, body thô (envelope JSON-RPC, khoảng trắng, escape `\uXXXX` của tiếng Việt) phải lọt `TQCCL_MCP_MAX_BODY_BYTES` 65 536, nếu không Worker trả `413 BODY_TOO_LARGE` trước khi tới tool; client nên gửi compact UTF-8 không escape. Kết quả gọn: `canonicalState.heroes[]` chỉ `canonicalId`, `familyId`, `redStars?`, `level?`, `manual?`; `tactics[]` chỉ `canonicalId`, `manual?`; `unresolved[]` chỉ `observationId`, `entityKind`, `reason`, `candidates` (đã khử trùng), `trust`; `resolvedIds` là mảng cùng độ dài và thứ tự với `observations` đầu vào, phần tử i là canonicalId server tra tên cho observation i, `null` khi client gửi sẵn canonicalId hoặc mục chưa rõ/bị thay thế/xung đột. Kết quả không trả lại tên hay `observedText`; chỉ `observationId` của mục chưa rõ được echo. Client hiển thị tên của mình theo vị trí/`observationId`; `tqccl_recommend_teams` lấy tên tướng/chiến pháp từ catalog theo `canonicalId` (`displayName` trong state là tuỳ chọn và bị bỏ qua). Digest không đổi vì phép chiếu không dùng các field đã bỏ. Quá 100 cảnh báo thì giữ cảnh báo chi tiết đầu tiên và thêm dòng `summary:<loại>:<số>`. Kho ≤ 300 mục (id ≤ 32 ký tự) với ≤ 60 mục chưa rõ (tỉ lệ tướng/chiến pháp như kho thật) lọt trần kết quả 40 000 ký tự (đo: 34 931); id dài hơn làm request chạm trần byte sớm hơn; nhiều mục chưa rõ hơn có thể trả `RESULT_TOO_LARGE`: sửa hoặc bỏ mục chưa rõ, hoặc gửi ít mục hơn.

Dịch vụ không nhận ảnh, không crawl, không ghi dữ liệu game và không sở hữu GoClaw/Dewee hay skill của consumer. Tool error dùng mã/message/next-action cố định, không phản chiếu exception, input, path, credential hoặc upstream body.

Corpus công khai loại source `do-uy`. [Public snapshot view](../mcp-worker/src/data/public-snapshot-view.ts)
còn loại các cấu hình, evaluation, liên kết và bằng chứng chỉ thuộc phần bị ẩn
trước khi index/projector chạy, để snapshot cũ không tái công khai dữ liệu đó.
Bằng chứng dùng chung với record còn hiển thị được giữ; identity raw release
không đổi vì bước lọc public.

`releaseId` là SHA-256 đầy đủ của canonical manifest theo version. `dataVersion` rút gọn chỉ dùng hiển thị. `workflowVersion` ghép `releaseId` với `workflowBuildId`; binding hoặc cursor cũ bị từ chối khi một identity đổi.

## Consumer theo mùa

Gọi `tqccl_get_playbook` để đọc `manifestVersion`, capability, `readiness` và registry mùa nguồn (`defaultSourceSeasonId`, `seasonOptions` của Recommended `seasons.json`). `tqccl_recommend_teams` chọn mùa bằng `sourceSeasonId` và từ chối `canonicalState.seasonContext`. Cặp `scenarioId`/`rulesetId` (`seasonContext`, registry `data/season-registry.json`) là trục riêng: chỉ còn nhận ở `tqccl_normalize_entities`, `tqccl_find_teams` và `tqccl_get_team` với `collection:"engine"`; khi có phải là cặp đã review, sai thì `SEASON_CONTEXT_INVALID`. Dữ liệu hiện chưa có cặp luật VN đã review; xem [phạm vi dữ liệu](season-team-data.md).

Bề mặt tool đã đổi (xem trên): client phải reconnect và refresh `tools/list`/output schema. Context tham gia confirmation và cursor cùng data/workflow identity; đổi scope hoặc canonical state cần normalize/review/xác nhận lại. Với `collection:"engine"`, detail thiếu selector chỉ resolve khi có đúng một cấu hình hợp lệ.

- `CONFIG_AMBIGUOUS` trả tối đa 20 ID đã validate cùng tổng số và số bị lược; gửi `configId` để chọn.
- `CANDIDATE_LIMIT_EXCEEDED` báo vượt giới hạn cấu hình đầu vào; không retryable và không có kết quả một phần.

`tqccl_recommend_teams` gọi `recommendRoster` của `js/roster-season-candidates.js` như trang Gợi ý kho, xếp hạng theo độ khớp với đội tham khảo của mùa nguồn (`basis:"source-reference-fit"`, `rulesetVerified:false`), không chấm theo luật mùa. Kết quả có `source` ∈ `season`/`legacy`/`locked` (`legacy` là top-up từ kho engine cũ, kèm `legacyUsed:true`). Món bù chỉ áp dụng khi caller gửi lại `tacticOverrides`; bản đã thay có `variantUnrated:true`, mang bậc của cấu hình gốc và không thừa hưởng điểm nguồn. Mode `meta` (mặc định) tìm danh sách bằng DFS cắt nhánh (`metaSearch` của `js/team-recommend-engine.js`) theo khóa thứ tự: số đội T0+T0.5, số đội T0, số đội, tổng điểm nguồn (đội chưa thay món), tổng hột. Pool tìm kiếm gồm mọi đội T0/T0.5 đã qua kiểm kho, cộng các đội bậc khác tới 60 đội (`DEFAULT_POOL_LIMIT`); đội bậc khác ngoài pool chỉ được lấp chỗ trống theo thứ tự xếp hạng sau khi tìm, kèm cảnh báo `portfolio-search-pool-truncated`. Trần 250000 nút; chạm trần thì trả danh sách tốt nhất đã thấy kèm cảnh báo `portfolio-search-capped` (kho đủ cả mùa PK-S27, 10 đội: chạm trần ở ~0,5–0,6 s CPU local, nghiệm trùng kết quả duyệt hết 1,14 triệu nút). Cả hai cảnh báo tính cả lượt bù đội cũ. Thời gian CPU này cần gói Workers trả phí (gói miễn phí giới hạn 10 ms CPU mỗi request). Trang Gợi ý kho chưa bật `metaSearch` nên mode meta của web vẫn tham lam (hoặc tìm toàn kho theo thứ tự xếp hạng khi `fullBox`). `fullBox` chỉ còn tác dụng với `redStars`. Schema và selector/error bounds thuộc [research contracts](../mcp-worker/src/research/research-contracts.ts).

## Chạy local

Yêu cầu Node đúng `.node-version`:

```bash
cd mcp-worker
pnpm install --frozen-lockfile
pnpm run cli playbook --input '{"intent":"coexist"}'
pnpm run cli search --input '{"query":"Lữ Mông","limit":2}'
pnpm run stdio
pnpm run test:coverage
```

CLI/stdio đọc filesystem qua `TQCCL_DATA_ROOT` tùy chọn. Nó phân biệt raw legacy,
raw project có đúng cặp `lookup-catalog.json` + `lookup-manifest.json`, và
packaged MCP root có `manifest.json` cùng exact inventory. Cặp lookup được kiểm
hash/generation nhưng không trở thành MCP artifact hay kind. Root partial/mixed,
transaction đang active hoặc bytes sai trả `DATA_UNAVAILABLE` đã redact. Stdout
của stdio dành riêng cho protocol; diagnostic cố định đi qua stderr.

Gate package và toàn repository:

```bash
cd mcp-worker
pnpm run check
pnpm run check:repository
```

Workflow `mcp-gate.yml` chạy `check:repository` credential-free trên pull request và theo lịch hằng tuần trên `main`, không chạy khi push; push thẳng `main` được hook `.githooks/pre-push` kiểm local (README "Pre-push hook"). Release production nằm ở `mcp-release.yml` (mục Production release).

`check:repository` từ chối release credential trong environment rồi chạy MCP, Astro, root JS, Python fallback, Vision Worker và Wrangler dry-run. Trong clean checkout, phải chạy `pnpm run build:worker-assets` trước gate vì dry-run cần thư mục asset đã tạo.

## HTTP và trust boundary

Worker chỉ phục vụ `/healthz` và `/mcp`; mọi URL asset public trả `404` dù có bearer. `/healthz` là liveness no-I/O. Readiness phải gọi `/mcp` đã xác thực:

```text
Authorization: Bearer <managed-secret>
MCP-Protocol-Version: 2025-11-25
```

Mỗi request tạo MCP server/transport mới. Module scope chỉ giữ snapshot/index immutable đã validate và limiter isolate-local. Origin, method, bearer, rate/in-flight, body, protocol và result size đều bị giới hạn. Bearer là pre-shared secret cho managed client, không phải OAuth.

Mã lỗi HTTP của Worker (body `{"error":{"code":"<CODE>"}}`, ngoài `/healthz`):

| HTTP | Code | Khi nào |
|---|---|---|
| `400` | `INVALID_CONTENT_LENGTH`, `INVALID_JSON`, `PROTOCOL_VERSION_NOT_SUPPORTED` | Header/body sai dạng hoặc `initialize` không dùng protocol `2025-11-25` |
| `401` | `UNAUTHORIZED` (+ `WWW-Authenticate: Bearer`) | Thiếu bearer hoặc bearer không khớp CURRENT/NEXT còn hiệu lực |
| `403` | `ORIGIN_NOT_ALLOWED` | Có `Origin` nhưng không nằm trong `TQCCL_MCP_ALLOWED_ORIGINS` (cùng quy ước với SDK transport) |
| `404` | `NOT_FOUND` | Route ngoài `/healthz`, `/mcp` |
| `405` | `METHOD_NOT_ALLOWED` | Method ngoài POST/GET/DELETE |
| `406`/`415` | `NOT_ACCEPTABLE`, `CONTENT_TYPE_NOT_ALLOWED`, `CONTENT_ENCODING_NOT_ALLOWED` | Header media sai |
| `413` | `BODY_TOO_LARGE` | Body vượt `TQCCL_MCP_MAX_BODY_BYTES` |
| `413` | `RESULT_TOO_LARGE` | Response vượt `TQCCL_MCP_MAX_RESULT_BYTES` |
| `429` | `RATE_LIMITED`, `TOO_MANY_IN_FLIGHT` | Vượt rate hoặc số request đồng thời theo fingerprint bearer |
| `500` | `INTERNAL_ERROR` | Lỗi bất ngờ khi xử lý MCP |
| `503` | `SERVICE_MISCONFIGURED` | Cấu hình sai: thiếu/yếu CURRENT, NEXT và `NEXT_TOKEN_NOT_AFTER` không đi cùng nhau, ngày không parse được, overlap quá 15 phút, limit/version metadata sai |

Observation và corpus là dữ liệu không tin cậy. Consumer phải normalize, cho người dùng rà soát canonical state, lưu `confirmationBinding`, rồi gửi đúng binding và `expectedWorkflowVersion` vào recommendation. MCP kiểm toàn vẹn binding nhưng không tự tuyên bố người dùng đã xác nhận.

## Worker Static Assets

Worker dùng một private Static Assets collection có binding `ASSETS`,
`run_worker_first: true`. Inventory chính xác thuộc
[artifact contracts](../mcp-worker/src/data/artifact-contracts.ts): manifest v1
có sáu JSON legacy cộng `manifest.json` (bảy file); v2 có thêm đủ năm sidecar
mùa, thành 11 JSON cộng manifest (12 file). Không chấp nhận bộ sidecar một phần.
V1 giữ nguyên thuật toán identity và fixture lịch sử. `build-worker-assets`
cho phép đúng hai lookup sidecar ở source root để xác minh dictionary generation,
nhưng loại cả hai khỏi output package. `StaticAssetsDataSource` chọn allowlist
từ manifest rồi validate bytes/hash/cross-reference trước khi cache snapshot
immutable; filesystem dùng cùng artifact validator.

Mỗi Worker version chứa cả code và data nên promotion/rollback là nguyên tử. Không cần storage release rời. Nhịp vận hành mặc định là một release theo mùa, khoảng ba tháng: curate data diff, review, build deterministic bundle, chạy full gate rồi phát hành exact Worker version. GoClaw URL, bearer và bảy tool không đổi khi chỉ cập nhật dữ liệu mùa.

Build từ clean exact SHA:

```bash
cd mcp-worker
pnpm run --silent build:worker-assets > /secure/artifact/worker-release-evidence.json
pnpm run verify:worker-assets /secure/artifact/worker-release-evidence.json
pnpm run check:repository
```

Bundle chỉ hợp lệ khi evidence khớp commit, Git tree, `releaseId`, manifest digest, asset inventory digest và `workflowBuildId`. Builder từ chối source dirty, symlink, file thừa, bytes/schema sai và source identity thay đổi giữa hai lần đọc.

[Builder](../mcp-worker/scripts/build-worker-assets.ts) nhận diện riêng thư mục
private tùy chọn `data/sgsdeck/`: phải là thư mục thật, không phải symlink và
nằm trực tiếp trong data root. Builder loại nó khỏi inventory, không duyệt,
đọc hoặc copy nội dung con. Ngoại lệ này không nới kiểm sạch Git, không đưa
catalog private vào Worker assets/public routes và không cho phép thư mục lạ.
`SOURCE_NOT_CLEAN` yêu cầu xử lý checkout/release scope trước khi build; không
tạo asset giả hoặc bỏ guard để chạy dry-run.

## Production release

Workflow `.github/workflows/mcp-release.yml` release production theo hai đường, đều chỉ từ `main`:

- **Push** chạm đầu vào Worker: `data/**` (trừ `data/sgsdeck/**` mà builder loại bỏ), `mcp-worker/**` (trừ `test/` và `*.md`), `agent-knowledge/**`, publication root (`src/data/recommended-reference/**`, `pipeline/team-route-handles.json`, `pipeline/lookup-route-handles.json`), `.node-version` và đúng các file `js/` trong closure của `workflow-source-manifest.json`. Test `test/release/workflow-release-contract.test.ts` (chạy trong `pnpm run check`) fail khi manifest thêm đầu vào mà `paths` chưa có. Bước "Select release target" bỏ qua run (notice, không fail) khi một push mới hơn đã có run đang chờ trong concurrency group, vì run đó release tip; đọc API lỗi thì vẫn release.
- **Manual dispatch** cho bootstrap, rehearsal rollback hoặc release lại: checkbox production bật và `production_sha` là full SHA 40 ký tự khớp `HEAD`, `GITHUB_SHA` lẫn current `origin/main`.

Không có người duyệt: production được bảo vệ bằng gate trước upload (`build:worker-assets` + `verify:worker-assets`, `pnpm run check`, `test:worker`, `deploy:dry-run`, verify edge control live, preflight) và canary/promote/rollback của controller. Gate đầy đủ của repository (Astro e2e, Python, Vision Worker) không chạy khi push mà chạy trên pull request và hằng tuần ở `mcp-gate.yml`. Release dùng một concurrency group với `cancel-in-progress: false` và `timeout-minutes: 20`; không bao giờ huỷ tay giữa canary/promote vì deployment hai version còn lại làm preflight của mọi release sau dừng (`DeploymentOwnershipError`). Credential không được đặt ở job level: gate không có secret, token chỉ-read chỉ ở edge-control step và deploy token chỉ được cấp cho preflight, upload, Custom Domain trigger và deployment controller. MCP bearer ở release step; riêng bootstrap đầu tiên còn cấp bearer cho upload step để đóng gói secret vào version chưa có secret kế thừa.

Cloudflare Create Deployment không có conditional/ETag precondition. Vì vậy deploy token phải dành riêng cho workflow và không được mutation từ dashboard, Wrangler hay token khác trong cửa sổ release. Controller re-read ngay trước mỗi POST, gắn run ID trong deployment message, reconcile response bị mất rồi read-back; observed drift luôn mở incident. Đây là serialization + ownership protocol vận hành, không phải CAS nguyên tử do Cloudflare cung cấp.

API deployment có thể commit mà trả response lỗi, và lần đọc ngay sau đó còn trả deployment trước mutation (run `38762022539`: smoke đã tạo nhưng controller kết luận "prior không đổi" rồi để lại candidate `0%`). Sau mỗi POST, controller đọc lại theo `MUTATION_READ_BACK_DELAYS_MS` (0, 1, 2, 4, 8, 15 giây) cho tới khi thấy deployment khác bản trước mutation; hết cửa sổ mà vẫn y nguyên mới coi là mutation chưa xảy ra. Mã lý do của POST lỗi (`network`, `http-<status>`, `envelope`, `shape`, `input`) nằm trong `mutationErrors` của deployment evidence; không chứa body upstream hay token.

Zone `tqccl.com` dùng Cloudflare Free nên edge rule giới hạn `10` request mỗi `10` giây trên path `/mcp`, là chu kỳ được gói này hỗ trợ và đã được owner chấp thuận. Worker vẫn giữ limiter `60` request mỗi `60` giây; hai lớp có cùng tốc độ trung bình nhưng edge chặn burst sớm hơn. Release driver dùng một scheduler chung cho candidate, production và rollback verification, cách tối thiểu `1.100 ms` giữa mọi request `/mcp`; health probe ngoài path này không bị trì hoãn.

Thứ tự bắt buộc:

1. Checkout và assert exact `GITHUB_SHA` trên `main`.
2. Build/verify bundle, chạy full repository gate và Wrangler dry-run không credential.
3. Xác minh live edge rate control bằng token chỉ-read.
4. Preflight read-only yêu cầu bootstrap chưa có deployment hoặc normal có đúng một prior `100%`; controller vẫn read-back exact deployment trước khi xác minh hoặc mutation tiếp theo.
5. Bootstrap tạo Worker/version đầu bằng `wrangler deploy`; normal release upload immutable version bằng `wrangler versions upload`. Cả hai đọc candidate UUID từ Wrangler NDJSON evidence, bảo đảm Custom Domain bằng `wrangler triggers deploy` và chờ `/healthz` sẵn sàng tối đa 120 giây trước controller.
6. Tạo temporary deployment prior `100%` + candidate `0%`.
7. Gọi production `/mcp` bằng Cloudflare Version Override và bearer; header runtime `TQCCL-MCP-Worker-Version` phải đúng candidate, đồng thời `releaseId`, `workflowBuildId`, catalog và bảy tool đều phải đạt.
8. Re-read đúng deployment do run sở hữu, promote candidate thành version duy nhất `100%`, rồi verify production không override.
9. Khi `rehearse_rollback: true`, capture prior code/data identity trước mutation, rollback exact prior, xác minh lại version/release/workflow/data digest, re-promote candidate và chạy lại full production verifier. Mọi bước đều dùng expected-current ownership guard.

Trước mỗi lần verify (smoke có override ở bước 7; production sau promote, rollback, re-promote, bootstrap), driver chờ edge phục vụ ổn định đúng version đó: GET `/mcp` có bearer, cùng kiểu request với lần verify sắp tới (có hoặc không override), qua cùng scheduler `1.100 ms`. Chỉ response `405` mang header `TQCCL-MCP-Worker-Version` đúng version mới tính (Worker gắn header cả vào `429 RATE_LIMITED`); cần ít nhất 5 response như vậy liên tiếp và chuỗi kéo dài ≥ 20 giây, tối đa 120 giây (`scripts/await-served-version.ts`). Ngay sau khi đổi deployment, edge còn trả xen kẽ version cũ, kể cả cho request có Version Override; không chờ thì verifier fail giữa chừng (2026-10-15: run `38743557129` rollback sau promote ở `release:stateless-get`, run `38754775623` restore prior ở smoke `release:invalid-protocol`; run `38784835089` qua smoke rồi vẫn fail `release:invalid-protocol` sau 5 response đúng liên tiếp, ~5,5 giây). Một lần verify gửi 17 request `/mcp` có bearer; scheduler `1.100 ms` giữ tối đa ~54 request/60 giây nên không chạm limiter `60/60 s` của Worker.

Deployment evidence (`worker-deployment-evidence.json`) ghi `settles` (mỗi lần chờ: đích, version, số lần thăm dò, số response mang version khác, đếm theo status) và, khi fail, `lastObservation` (status cùng loại header `expected`/`missing`/`other` của response cuối verifier nhận). Không có body hay header khác.

### Bootstrap deployment đầu tiên

Normal release bắt buộc có một prior version duy nhất ở `100%`. Khi live inventory chứng minh Worker chưa có deployment, người vận hành phải chọn manual input `bootstrap_first_release: true` trong exact-SHA dispatch đã xác nhận. Nhánh này fail closed nếu API quan sát thấy bất kỳ deployment hiện tại nào; không được dùng nó để thay normal promotion.

Workflow tạo file dotenv tạm với mode theo `umask 077`, truyền file đó cho `wrangler deploy --secrets-file`, rồi xóa bằng `trap` và không đưa file vào artifact. `wrangler.jsonc` khai báo bearer current là secret bắt buộc nên bootstrap dừng trước mutation khi secret không đáp ứng; normal upload kế thừa secret của Worker đang hoạt động. `wrangler deploy` tạo version/deployment đầu ở `100%`; controller chỉ read-back đúng candidate duy nhất rồi xác minh endpoint bằng bearer, không tạo deployment lần hai. Đây là ngoại lệ one-time: chưa có prior nên verification fail sẽ mở incident và phải tắt route/khắc phục trực tiếp, không thể tự rollback.

Sau bootstrap xanh, chạy lại workflow với `bootstrap_first_release: false` và `rehearse_rollback: true` để tạo version thứ hai, thực hiện normal prior `100%` + candidate `0%` Version Override, promotion, rollback rehearsal và re-promotion. Hai input không được cùng `true`. Chỉ khi vòng thứ hai đạt mới xem first-release gate hoàn tất.

Driver dùng trong workflow:

```bash
cd mcp-worker
pnpm run release:worker \
  <candidate-worker-version-uuid> \
  /secure/artifact/worker-release-evidence.json \
  test/fixtures/release-verification.json
```

Driver lấy `CLOUDFLARE_ACCOUNT_ID`, `TQCCL_WORKER_NAME`, `TQCCL_MCP_ENDPOINT` từ repository variables; deploy token và bearer từ repository secrets. Workflow cấp thêm `TQCCL_RELEASE_RUN_ID`, `TQCCL_FIRST_RELEASE_BOOTSTRAP`, `TQCCL_REHEARSE_ROLLBACK` và `TQCCL_DEPLOYMENT_EVIDENCE_PATH` không bí mật. Không đặt secret trong argv, query, repo hoặc artifact.

## Verification và control plane

Verifier độc lập có thể chạy với exact identities:

```bash
TQCCL_MCP_BEARER_CURRENT='<managed value>' \
pnpm run verify:release \
  --endpoint https://mcp.tqccl.com/mcp \
  --release-id sha256:<64-hex> \
  --workflow-build-id build:sha256b64:<43-base64url> \
  --worker-version-id <worker-version-uuid> \
  --fixture test/fixtures/release-verification.json
```

Verifier kiểm liveness, auth thiếu/sai, protocol, exact version header, catalog/schema/annotation, pagination, injection non-echo, provenance, binding và đủ bảy tool. Control-plane artifact chỉ còn edge rate rule:

```bash
pnpm run verify:control-plane
CLOUDFLARE_ZONE_ID='<zone>' CLOUDFLARE_API_TOKEN='<read-token>' \
  node --import tsx scripts/verify-control-plane.ts --live
```

Workflow `MCP edge security monitor` chạy lịch và manual. Drift chặn release; bearer vẫn giữ nguyên.

## Rotation, incident và rollback

Bearer rotation vẫn theo current → overlap có hạn → promote/retire. Rollback code/data không phục hồi bearer cũ. Sau `TQCCL_MCP_NEXT_TOKEN_NOT_AFTER`, token NEXT tự hết hiệu lực (trả `401` như token lạ) và dịch vụ vẫn chạy bằng CURRENT; vận hành vẫn phải promote hoặc xoá biến NEXT/NOT_AFTER khỏi môi trường. Cấu hình sai khác vẫn `503 SERVICE_MISCONFIGURED`.

Deployment controller dùng exact-current ownership guard:

- candidate smoke fail: chỉ phục hồi prior exclusive nếu current vẫn đúng temporary deployment của run;
- pre-promote drift: dừng và mở incident, không mutation;
- production verify fail: chỉ rollback prior nếu current vẫn đúng candidate deployment vừa promote;
- rollback rehearsal: xác minh exact prior code/data identity, rồi re-promote và verify candidate; nếu re-promote fail thì prior đã xác minh được phục hồi;
- stale rollback hoặc concurrent release: dừng và mở incident, không overwrite release khác.

Rollback known-good Worker version phục hồi đồng thời code và data. Auth/rate/control-plane drift có thể yêu cầu tắt route MCP; `DATA_UNAVAILABLE` vẫn để `/healthz` sống nhưng authenticated readiness fail closed. Mọi production mutation, bearer rotation và external-resource retirement cần authorization riêng. Không ghi version/ngày production vào [Deployment Record](deployment.md) nếu chưa có live evidence.

## Tài liệu liên quan

- [Kiến trúc hệ thống](system-architecture.md)
- [Deployment Guide](deployment-guide.md)
- [GoClaw consumer handoff](goclaw-mcp-skill-handoff.md)
- [Chuẩn code](code-standards.md)
