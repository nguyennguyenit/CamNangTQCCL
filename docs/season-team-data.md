# Dữ liệu đội theo kịch bản

Năm sidecar `data/season-*.json` bổ sung phạm vi kịch bản, phiên bản luật,
cấu hình và bằng chứng cho dữ liệu đội hiện có. Các file gốc `teams.json`,
`team-tier.json`, `coexist.json` và `khaihoang.json` vẫn giữ vai trò riêng.
Không chạy `pipeline.build_json` để cập nhật sidecar mùa.

## Bảo trì và kiểm chứng

Nguồn curate nằm trong năm file cùng tên dưới `pipeline/`. Builder độc lập
kiểm cả bộ trước khi ghi, không suy mùa VN từ số mùa, nhãn nguồn hoặc ngày:

```bash
python3 -m pipeline.build_season_data --output-dir /tmp/tqccl-season-candidate
python3 -m unittest tests.test_build_season_data tests.test_parse_coexist_csv
node --test tests-js/season-context.test.mjs
```

Bản ghi ra `data/` là bản chiếu công khai: provenance chỉ còn `region`,
`fetchedAt`, `sourceUpdatedAt`; bỏ `provider`, `sourceUrl`, `note` của bằng
chứng, `provider` của điểm và `url`/`sheetId`/`gid` của nguồn Cùng Tồn. Đầu vào
dưới `pipeline/` giữ đủ provenance và được kiểm chéo trước khi chiếu.

Review candidate và các bằng chứng liên quan trước khi chạy builder không có
`--output-dir` để ghi năm file vào `data/`. Mọi lần ghi (kể cả ra `/tmp`) giữ
khoá `pipeline/lookup-output/promotion.lock` của repo, cùng khoá với promotion
Tra cứu thống nhất, và từ chối khi khoá đang có hoặc còn transaction Tra cứu ở
trạng thái `activation-prepared`/`writing` (recover trước). Publisher có rollback khi một lần
thay file phát sinh lỗi được xử lý; đây không phải transaction chống mất điện
giữa các lần thay file. Triển khai và rollback website phải dùng nguyên bộ
shell/JS/JSON tương thích, theo [deployment guide](deployment-guide.md).

Schema và cross-reference do [builder](../pipeline/build_season_data.py),
[validator](../pipeline/season_validation.py) và
[resolver dùng chung](../js/season-context.js) sở hữu. Hash dùng JSON canonical
UTF-8, khóa sắp theo code point, giữ thứ tự mảng và ký tự Unicode nguyên bản.
Các [golden vectors](../tests/fixtures/season-fingerprint-vectors.json) kiểm
parity Python/JavaScript; không tự viết một quy tắc hash khác trong consumer.

## Phạm vi, cấu hình và điểm

Xác nhận một nguồn thuộc kịch bản chỉ cho phép phân loại tham khảo. Để dùng
cấu hình trong gợi ý, cần bằng chứng đã review cho đúng cặp kịch bản/luật và
fingerprint cấu hình. `teamId` là đội; `configId` là cấu hình cụ thể. Hai cấu
hình của cùng đội không được chọn thành hai đội trong một portfolio.

Tier mặc định phải được review đúng cấu hình. Xung đột chưa giải quyết hoặc
thiếu tier giữ `null`; không lấy tier tốt nhất từ lịch sử. Điều kiện quân sư,
độ thuần thục, thứ tự hoặc cải tạo chưa được kho hỗ trợ vẫn chặn cấu hình dùng
ngay, kể cả khi bật gợi ý đội chưa có tier.

“Điểm SGSDeck” giữ giá trị gốc, kể cả lớn hơn 100. Điểm chỉ hợp lệ khi cấu hình,
cặp kịch bản/luật, nguồn/snapshot và lựa chọn thực tế khớp bằng chứng. Đổi tướng,
holder, chiến pháp, binh thư hoặc lựa chọn khác làm điểm trở về `null`; không
quy đổi sao đánh giá cũ thành điểm.

Projector dùng chung lọc phạm vi, review, điều kiện và tier trước giới hạn
500 cấu hình có thể xét. Vượt giới hạn trả `CANDIDATE_LIMIT_EXCEEDED` với số
lượng thực, không lấy im lặng 500 cấu hình đầu. Engine theo mùa đối chiếu kho trên toàn
bộ tập đã được projector chấp nhận, trước giới hạn tìm kiếm. Greedy xét toàn
bộ cấu hình khả thi; full-box giữ ngân sách tìm kiếm hiện có và dùng kết quả
greedy làm phương án ban đầu, không bảo đảm tối ưu toàn cục. Tra cứu một đội
có nhiều cấu hình mà thiếu `configId` trả `CONFIG_AMBIGUOUS`, tối đa 20 ID cùng tổng số và
số bị lược. Contract và các giới hạn này được kiểm tại
[resolver tests](../tests-js/season-context.test.mjs).
Consumer MCP dùng search đúng context và cursor để duyệt các `configId` còn lại;
xem [hợp đồng consumer](mcp-research-server.md).

## Cùng Tồn và nguồn Recommended

[Parser CSV](../pipeline/parse_coexist_csv.py) giữ nhóm, ba vị trí tướng, các
slot có thứ tự, dòng ghi chú và điều kiện nguồn. Parser nhận hai dạng bảng theo
header, mọi record trong một file cùng số cột:

- 10 cột (Binh Diễn Xuân Thu): cột J thuộc “Cải tạo chiến pháp binh chủng”
  (`unitTacticEffectsRaw` của đội); không tự chuyển thành quân sư.
- 11 cột (Hán Diễm Trường Minh): thêm cột Trang Bị theo từng tướng
  (`equipmentRaw`) và cột cuối Thẻ Kỳ Lược của đội (`strategyCardsRaw`, chỉ ở
  dòng đầu đội). Dạng này không có `unitTacticEffectsRaw`; payload 10 cột không
  mang hai trường mới. Validator Python/JS từ chối đội trộn trường hai dạng.

Dòng “Ghi chú”/“Ghi Chú” mở phần ghi chú không phân biệt hoa thường. Payload
nguồn nằm trong `season-content-links.json`. Mỗi nguồn có một bản đồ record
([Binh Diễn](../pipeline/coexist-source-record-map.json),
[Hán Diễm](../pipeline/coexist-han-diem-source-record-map.json)) tách ID ổn
định khỏi fingerprint nội dung và tọa độ dòng; thay nội dung cần review mapping,
không đổi ID theo vị trí CSV.

`parse_coexist_csv.py` là thư viện, không có CLI. `parse_coexist_csv(csv_text,
expected_hash=...)` parse snapshot; `build_content_links(...)` là bộ sinh các link
`source-owned-coexist` của `pipeline/season-content-links.json` từ CSV, bản đồ
record đã review và metadata nguồn. Gọi bằng Python; đọc CSV bằng
`read_bytes().decode("utf-8")` để giữ nguyên xuống dòng mà hash snapshot đã ghi:

```bash
python3 - <<'EOF'
import json
from pathlib import Path
from pipeline.parse_coexist_csv import build_content_links
links = json.loads(Path("pipeline/season-content-links.json").read_text(encoding="utf-8"))
current = [link for link in links if link["scenarioId"] == "binh-dien-xuan-thu"]
rebuilt = build_content_links(
    Path("plans/260907-0233-season-team-lookup/research/coexist-binh-dien-xuan-thu.csv").read_bytes().decode("utf-8"),
    json.loads(Path("pipeline/coexist-source-record-map.json").read_text(encoding="utf-8")),
    current[0]["target"]["source"],
    scenario_id=current[0]["scenarioId"],
    evidence_refs=current[0]["evidenceRefs"],
)
print(len(rebuilt), rebuilt == current)  # 5 True với snapshot đang commit
EOF
```

Hán Diễm Trường Minh dùng cùng lệnh với snapshot
`plans/261117-0206-cung-ton-han-diem-truong-minh/research/coexist-han-diem-truong-minh.csv`,
bản đồ `pipeline/coexist-han-diem-source-record-map.json` và
`scenarioId == "han-diem-truong-minh"`.

Bảng 11 cột còn nối Thẻ Kỳ Lược với catalog Kỳ lược
([`pipeline/coexist_qilue.py`](../pipeline/coexist_qilue.py)): mỗi tên trong
`strategyCardsRaw` (theo thứ tự hiệp, tách bằng `→`) phải khớp `nameVi` của một
`qilueCards` trong `data/lookup-catalog.json` hoặc một alias đã duyệt trong
[`pipeline/coexist-qilue-aliases.json`](../pipeline/coexist-qilue-aliases.json)
(alias ghi mã thẻ, chữ Hán và nguồn; thêm alias cần chủ repo duyệt). Kết quả là
`strategyCardIds` của đội. Tên lạ hay chuỗi sai luật game (3–5 thẻ không trùng,
tối đa 1 thẻ hiếm, loại thẻ thuộc một phương lược) làm `build_content_links` và
`build_season_data` dừng; sheet không ghi phương lược nên không suy ra. Mã thẻ là
projection: content fingerprint bỏ qua nên bản đồ record không đổi, còn
`build_season_data` nối lại từ chữ nguồn với catalog đang pin và từ chối mã lệch
(catalog Kỳ lược đổi tên/mã thì chạy lại `build_content_links` cho kịch bản đó).
`build_content_links` mặc định đọc catalog/alias đang commit; truyền
`qilue_catalog=`/`qilue_aliases=` để dựng với bản khác.

Với snapshot mới: cập nhật `snapshotHash` trong metadata nguồn và review bản đồ
record trước, thay các link `source-owned-coexist` của đúng kịch bản đó trong
`pipeline/season-content-links.json` bằng kết quả (link kịch bản khác giữ nguyên byte), rồi publish bằng
`python3 -m pipeline.build_season_data` như mục Bảo trì.

Khai hoang dùng hướng dẫn được bảo trì mới nhất và không thuộc sidecar mùa; mùa mục tiêu
hiện là Hán Diễm Trường Minh (PK-S27), ghi ở `season`/`seasonNote` của `data/khaihoang.json`.
Text gợi ý khai hoang trong nguồn Cùng Tồn không tự thêm đội hoặc liên kết
chuyển hình vào dữ liệu Khai hoang.

Recommended có adapter/parser offline trong
[`pipeline/sgsdeck_recommended.py`](../pipeline/sgsdeck_recommended.py) và crawler
có cache/checkpoint trong
[`pipeline/crawl_sgsdeck_recommended.py`](../pipeline/crawl_sgsdeck_recommended.py).
Crawler chỉ nhận URL `https://sgsdeck.com/recommended`, kiểm tra redirect trước
khi theo, đóng băng danh sách mùa/danh mục và lưu checksum từng trang. Bước đầu
là lưu trang chọn mùa đã render (trình duyệt) rồi đóng băng inventory bằng
`--freeze-inventory`; lệnh ghi `<cache>/scope-inventory.json`. Chạy lại
`--all-source-scopes` là tiếp tục: trang đã có trong `manifest.json` của cache
được đọc lại, không tải lại (không còn cờ `--resume`). Scope chỉ được xuất bản
khi có trạng thái `complete`, `empty-category` hoặc `uncollected-season`.

Markup SGSDeck đổi tháng 11/2026 (parser đã theo): thẻ danh sách liệt kê tướng
trong `<ul aria-label="陣容"><li>`, không còn điểm và không còn tiền tố `陣營：`;
điểm (`來源評分 <span class="tabular">`) và phe (`陣營：`) lấy từ trang chi tiết,
phe hai trang phải khớp khi cả hai có. Thứ tự tướng danh sách/chi tiết luôn được
đối chiếu. Nhãn hàng trong thẻ tướng là danh sách đóng: `戰法 1/2`, `兵書`, `加點`,
layout 開荒 `20 級前 / 20 級後 / (không nhãn)`; `特技` (đặc kỹ trang bị) và `替代`
(chiến pháp thay thế từng tướng) được biết nhưng chưa đọc. Nhãn lạ làm trang nguồn bị chặn
(`Recommended holder row label is unsupported`) thay vì rơi im lặng.

Layout 開荒 theo cấp: mỗi tướng có đúng ba hàng một chiến pháp. `tacticSlotsRaw` là
hai chiến pháp sau cấp 20 đúng như nguồn (hàng `20 級後` và hàng không nhãn), trường
tuỳ chọn `tacticBeforeLevel20Raw` là chiến pháp trước cấp 20. Trường chỉ có khi nguồn
có hàng giai đoạn; dữ liệu cũ không được gán nghĩa "sau cấp 20". Builder thêm
`tacticBeforeLevel20Vi`/`tacticBeforeLevel20Kind`, trang chi tiết hiện dòng
"Trước cấp 20" (zh `20级前`); thẻ, bảng, dedup và đối chiếu kho chỉ dùng hai ô.

```bash
python3 -m pipeline.crawl_sgsdeck_recommended \
  --cache .cache/sgsdeck-recommended --freeze-inventory <picker.html>
python3 -m pipeline.crawl_sgsdeck_recommended \
  --cache .cache/sgsdeck-recommended --all-source-scopes
python3 -m pipeline.recommended_team_dedup \
  --teams data/teams.json --team-tier data/team-tier.json \
  --cache .cache/sgsdeck-recommended \
  --identity-map pipeline/recommended-identity-map.json \
  --output pipeline/recommended-other-teams.json
python3 -m pipeline.build_recommended_reference \
  --cache .cache/sgsdeck-recommended \
  --identity-map pipeline/recommended-identity-map.json \
  --other-ledger pipeline/recommended-other-teams.json \
  --teams data/teams.json \
  --content-links pipeline/recommended-content-links.json \
  --catalog data/heroes-dict.json \
  --tactic-catalog data/tactics.json \
  --jp-tiers pipeline/recommended-jp-tiers.json \
  --output src/data/recommended-reference
```

`--tactic-catalog` bắt buộc: `tactics.json` là khoá nối của `tactic-summaries.json` (hồ sơ chiến pháp).
`--catalog` bắt buộc: là `heroes-dict.json` mà khoá nối "Trong cẩm nang" dựa
vào (quy trình publish dùng bản của kho Tra cứu vừa dựng trong candidate).

Khi máy không có cache crawler (chỉ sửa `data/teams.json` hoặc identity map),
sinh lại ledger Đội khác từ source pack đã capture thay cho `--cache`. Pack phải
khớp `baseline.sourcePins` của `pipeline/site-localization-policy.json`, lệch thì
lệnh từ chối và không ghi ledger:

```bash
python3 -m pipeline.recommended_team_dedup \
  --teams data/teams.json --team-tier data/team-tier.json \
  --pack pipeline/localization-inputs/recommended.json \
  --identity-map pipeline/recommended-identity-map.json \
  --output pipeline/recommended-other-teams.json
```

`recommended-identity-map.json` là ledger alias đã review. Identity nguồn chưa
giải quyết được luôn là wildcard khi đối chiếu, không phải bằng chứng rằng một
đội khác Team chuẩn. Team có alternatives chưa tách thành cấu hình cụ thể cũng
ở trạng thái pending. Chỉ các row `admitted` trong
`recommended-other-teams.json` được ghi vào `other-teams.json`; duplicate và
pending không đi vào public artifact.

Đội khác chỉ có một mùa: corpus đối chiếu của `recommended_team_dedup` là Đội
chuẩn của đúng mùa mặc định (`--default-season`, mặc định
`pipeline/recommended-default-season.json`, hiện `pk-s27`; ledger ghi
`recommendedCorpusSeasonId`), không phải mọi mùa, và mọi hàng admitted mang
`sourceSeasonIds: [<mùa đó>]`. Đội gốc gồm sheet cộng đồng và đội đề cử curate tay
từ YouTube trong `pipeline/team-youtube-pk-s27.json` (bản ghi đã chuẩn hóa, không
có `id`, `source: "youtube"`); `pipeline.build_json` nối chúng vào `data/teams.json`
sau supplement với ID `youtube-<n>`, giữ `nameZh`, `confidence`, `evidence`. Hàng
nguồn YouTube có `recommended: true` (nguồn khác `false`), `sourceLabel` "YouTube"
và đứng trước; giao diện hiện nhãn "Đề cử". Sau khi loại hàng trùng Đội chuẩn, các
hàng admitted trùng tuyệt đối nhau (cùng dedup key tướng + chiến pháp) chỉ giữ hàng
đầu theo thứ tự đã xếp (đề cử trước, rồi thứ tự xuất hiện); hàng còn lại thành
`duplicate` với `matchingLocal` trỏ về hàng được giữ.

`src/data/recommended-reference/current.json` chọn đúng một generation bất biến.
Manifest khai báo hash và kích thước của `seasons.json`, `index.json`,
`other-teams.json` và từng `details-<safeScopeKey>.json`. Astro chỉ xuất
`/data/recommended/current.json` cùng các byte đã khai báo dưới
`/data/recommended/<generationId>/`; HTML pin generation đó nên một trang đang
mở không trộn hai lần cập nhật.

Mùa mặc định (`defaultSourceSeasonId` trong `seasons.json`) do biên tập chọn trong
[`pipeline/recommended-default-season.json`](../pipeline/recommended-default-season.json),
không theo thứ tự mùa của SGSDeck. Builder dừng nếu mùa đó không có ở nguồn hoặc chưa
`available`. Đổi mùa mặc định: sửa file, chạy lại chuỗi `site_localization build → check →
publish` bên dưới, rồi `team_route_handles --rebind` và `lookup_route_handles --write` (redirect
301 cho trang mùa của mùa mới hiện tại). File không thuộc glossary nên không làm stale receipt dịch.
Đội khác không tự đi theo: corpus dedup và `sourceSeasonIds` của ledger Đội khác lấy mùa mặc định
tại lúc chạy `recommended_team_dedup`, còn nhãn mùa của `/doi-khac/` đọc `sourceSeasonIds` của các hàng.
Vì vậy đổi mùa mặc định thì phải quyết định biên tập về mùa của Đội khác (giữ mùa cũ hay chuyển sang
mùa mới cùng bộ đội gốc tương ứng); nếu chuyển, chạy lại `recommended_team_dedup` (dedup với Đội chuẩn
của mùa mới) trước chuỗi publish và review lại phân loại ledger. Hiện chưa giữ được Đội khác ở mùa cũ:
builder bắt chạy lại dedup mỗi khi inventory Recommended đổi, và lần chạy đó gắn mọi hàng Đội khác sang
mùa mặc định mới (kể cả đội YouTube của mùa cũ). Muốn giữ mùa cũ thì phải neo mùa trong pipeline trước
(issue #134).

Builder bắt buộc `--teams` và `--content-links`. `data/teams.json` là bản đội gốc
duy nhất được đối chiếu; [`pipeline/recommended-content-links.json`](../pipeline/recommended-content-links.json)
là ledger liên kết nội dung đã review và hiện có `entries` rỗng. Mỗi entry phải đủ
`sourceConfigId`, `legacyTeamId`, `sourceContentSha256`, `legacyContentSha256` và
`evidenceRef`; builder tính lại hai fingerprint từ record nguồn và từ đội gốc, một
fingerprint cũ làm builder dừng thay vì xuất bản. Hàng `admitted` của Team khác phải
trỏ đúng một cặp `legacyTeamId`/`legacyVariantId` đã được phân loại `distinct` và
mang `legacyContent` khớp hash của chính nó.

Generation descriptor pin thêm `legacyTeamsHash` và `contentLinksHash`, nên đổi
`data/teams.json` hoặc ledger liên kết sẽ sinh generation mới. Trước khi ghi, builder
đối chiếu index với detail của cùng `sourceConfigId`: `displayNameVi`,
`legacyReferences` và `displayNotes` phải trùng nhau.

`displayNotes` là projection `schemaVersion: 1` gồm các block có `id` duy nhất,
`owner` thuộc `team`, `primary` hoặc `alternative`, `holderIndex` nằm trong số holder
tương ứng, `textRaw` không rỗng và `textVi` đã review không rỗng/không chứa chữ Hán.
Capture chỉ nhận ownership cùng `textRaw`; strict publication mới yêu cầu `textVi`.
Renderer không suy ownership hoặc fallback raw khi bản dịch thiếu.

### Tier nguồn Nhật (`tierSources`)

`--jp-tiers` (tuỳ chọn ở CLI, luôn có trong chuỗi `site_localization`: `pipeline/recommended-jp-tiers.json`
nằm trong `inputHashes` của candidate) nhận bảng khớp tier JP đã review, schema 1. Bảng có một `source`
(bài tier, `url` https, `publishedAt`, `vnSourceSeasonId`) và `entries`, mỗi entry giữ đội theo chữ Nhật,
`tierJa`, `match.kind` (`exact`, `heroes-only`, `none`), `match.recommendedTeamId` và `reviewStatus`.
Kiểm hình dạng và chiếu nằm ở [`pipeline/recommended_jp_tiers.py`](../pipeline/recommended_jp_tiers.py).

- Chỉ entry `reviewed` có `match.kind` là `exact` hoặc `heroes-only` được chiếu, thành
  `tierSources: [{source: "jp", tierRaw, matchKind, url, publishedAt}]` trên hàng index và detail cùng
  `sourceConfigId`. `tierRaw` của SGSDeck giữ nguyên; tier JP chỉ là trường hiển thị, không vào raw lineage,
  `recommendedCorpusHash`, content links hay identity map.
- Đối chiếu mùa theo tên kịch bản, không theo số mùa: số mùa JP lệch VN (JP S25「時代の英雄」= VN PK-S26,
  JP「漢焔不滅」= VN PK-S27). Builder dừng khi hàng đích không có, lệch mùa với `source.vnSourceSeasonId`,
  vắng ở detail hoặc bị hai entry trỏ tới; index và detail phải có cùng `tierSources`.
- Mã tướng nội bộ của bảng (`do-uy:<tên>`) không ra bản phát. Descriptor ghi `jpTiersHash`, nên đổi bảng là
  sinh generation mới (chạy lại chuỗi publish bên dưới).
- Giao diện: facet nguồn sẵn có (`?source=jp`, chip "Tier JP" / 日服等级 / 日本版ティア) đếm theo mùa, huy hiệu
  `JP <tier>` trên thẻ/bảng, khối "Tier JP" trên trang chi tiết kèm link bài nguồn. Đội `heroes-only` có nhãn
  phụ "khác chiến pháp".

Hiện bảng chỉ có PK-S26 (Kazten, 7 đội gán được tier: 2 `exact`, 5 `heroes-only`); tier PK-S27 theo issue #115.

### Kỳ lược của đội (`qilue`)

`qilue` là projection hiển thị của record Đội chuẩn. Nó được tính ở ranh giới publish (`prepare_publication_inputs`, gọi từ `site_localization.compile_candidate`) từ chữ Hán ghi chú đội, đối chiếu với `lookup-catalog.json` của **cùng** candidate. Trường này không vào source pack (`display_fields`, `ROW_DERIVED`), nên `recommendedCorpusHash` và `pipeline/recommended-other-teams.json` không đổi. Manifest ghim `qilueCatalogHash` và `qilueOverridesHash`.

- **Các dạng nguồn** (`pipeline/recommended_qilue.py`):
  - `official`: `作戰方略：…。奇略卡（第 2→6 回合）：a→…`
  - `qimou`: `奇謀（X）：a→…`
  - `bare`: `X：a→[極]b→…`
  - `list`: `奇略：a、b…`, không có thứ tự.
- **`pipeline/recommended-qilue-overrides.json`** gồm: `seasons` (allowlist mùa), `noteVariantsZh` (biến thể chữ Hán sai, chỉ áp trong chuỗi kỳ lược), `copyFrom` (đội ghi 復刻), `fix` (nguồn ghi sai) và `skip` (có lý do).
- **Fail-closed:** publish dừng nếu gặp một trong các trường hợp:
  - tên thẻ lạ;
  - sai luật game (3–5 thẻ, tối đa 1 thẻ hiếm, loại thẻ phải thuộc 2 loại của phương lược);
  - đội có chữ kỳ lược nhưng không đọc ra được và không nằm trong `skip`.
- **Trang chi tiết:** section "Kỳ lược" nằm giữa Đội hình và Ghi chú. Block ghi chú chỉ chứa dòng kỳ lược của 台服 (`hideNoteBlockId`) bị ẩn, nhưng chỉ trên trang này.
- **MCP:** `tqccl_get_team` có section `qilue` đã kèm tên.

### Tên Việt và dữ liệu Trung nguyên bản

Tên tướng, chiến pháp và binh thư trong Team chuẩn chỉ dùng bản Việt đã có
trong `pipeline/recommended-identity-map.json`, đối chiếu từ từ điển của dự án;
không tự dịch tên mới. Alias phồn thể/giản thể được ghi cùng bằng chứng nguồn
để tái sử dụng đúng tên Việt hiện có.

Builder bổ sung `displayNameVi`, `tacticSlotsVi`, `bookSlotsVi` và
`statFocusVi` cho tướng chính lẫn các cấu hình thay thế, sau khi kiểm tra hash
corpus gốc với ledger Team khác. Hai mảng tên Việt giữ đúng vị trí slot nguồn;
tên chưa đối chiếu được là `null`. Tìm kiếm hỗ trợ cả tên Việt có dấu/không dấu
và tên Trung gốc.

Chỉ dẫn cộng điểm được dịch bằng bảng `statFocus` đã duyệt trong
`pipeline/recommended-display-map.json`. Builder giữ nguyên `statFocusRaw`, xuất
`statFocusVi`, và dừng publication nếu gặp mẫu chữ Hán chưa có mapping.
`statFocusKind: "note"` chuyển các giá trị thực chất là ghi chú trang bị hoặc
binh thư sang nhãn **Lưu ý** thay vì **Cộng điểm**.

Các trường `nameRaw`, `tacticSlotsRaw`, `bookSlotsRaw`, `statFocusRaw`,
`nameZh` và ghi chú nguồn không bị ghi đè, giữ dữ liệu để truy nguyên và tìm
bằng alias gốc. Chưa có bộ chọn ngôn ngữ; website mặc định chỉ render projection
Việt đã review, còn trường website-owned thiếu bản dịch làm strict gate dừng.

Khi nguồn Recommended thay đổi, capture lại từ cache đã xác minh vào file private;
không recrawl trong builder và không tái dựng snapshot từ DTO public:

```bash
python3 -m pipeline.site_localization capture \
  --cache "$RECOMMENDED_CACHE" \
  --output pipeline/localization-inputs/recommended.json
python3 -m pipeline.site_localization inventory \
  --root . \
  --report .cache/site-localization-inventory.json
```

Review inventory; cập nhật identity/display map, `pipeline/site-translations.json`
và receipt độc lập trong `pipeline/site-translation-reviews.json`. Output reviewer
đã lưu là bằng chứng lịch sử bất biến; khi source location nghỉ, receipt của batch
cũ chỉ claim phần giao với ledger đang hoạt động, còn output giữ nguyên tất cả
verdict. Validator buộc receipt claim **mọi** location của output còn active;
ledger phải khớp obligation suy từ nguồn và mỗi entry cần đúng một accepted
review. Location mới phải có output/reviewer độc lập, không lấy review cũ sang
đường dẫn mới hay tự refresh fingerprint để né review. Chuỗi tiếng Việt tự soạn
trong UI không có nguồn để dịch (ví dụ heading hướng dẫn Khai hoang) khai location
trong `pipeline/site-localization-policy.json` với owner file::symbol và
classification `authored-vi` kèm text-check evidence từ review độc lập; loại này
cố ý không nằm trong ledger/receipt dịch. Không sửa generation đã xuất.
Dựng và kiểm candidate mới ở đường dẫn rỗng, rồi mới publish:

```bash
python3 -m pipeline.site_localization build --root . --stage all --output .cache/site-localization-candidate
python3 -m pipeline.site_localization check --root . --stage all --candidate .cache/site-localization-candidate
python3 -m pipeline.site_localization publish --root . --candidate .cache/site-localization-candidate
python3 -m pipeline.site_localization check --root . --stage public
python3 -m pipeline.team_route_handles --rebind
python3 -m pipeline.team_route_handles --check
python3 -m pipeline.site_localization prune --root .
git add -A src/data/recommended-reference
python3 -m unittest tests.test_build_recommended_reference
node scripts/report-ja-gaps.mjs   # mục "Tên mùa" đọc seasons.json của generation đang pin
pnpm run build
pnpm run verify
pnpm run test:dist
```

Candidate strict cũng dựng và pin Lookup từ cùng review inputs. Publish không thay
Lookup; bốn file Lookup công khai phải đã trùng candidate, nếu không lệnh dừng.
Xóa candidate private sau khi public check đạt. `prune` xóa mọi thư mục
generation dưới `src/data/recommended-reference/` khác `generationId` mà
`current.json` đang pin (từ chối, không xóa gì, nếu thư mục được pin không tồn
tại); repo chỉ track generation đang pin, generation cũ vẫn còn trong lịch sử git.

Publication đã chọn cũng là inventory của route chi tiết đội; phần route tĩnh và
trang 404 nằm ở [deployment guide](deployment-guide.md). Publish generation mới
chạy `python3 -m pipeline.team_route_handles --rebind` trước `pnpm run build`;
rebind chỉ đọc ledger và generation đang chọn, nên chạy trước hay sau `prune`
đều được. Ledger v3 ghi mùa của mỗi hàng đang công bố (`recommendedSeasons`) và
mọi segment `<mùa>-<handle>` đã ngừng công bố (`retiredRecommended`: segment →
`sourceConfigId` từng giữ nó, chỉ để truy vết). Hàng còn trong successor ở cùng
mùa giữ nguyên handle (kể cả khi nguồn đổi tên). Hàng nguồn đã gỡ rời ledger,
trang của nó trả 404 và segment thành tombstone vĩnh viễn. Hàng đổi mùa bỏ
segment cũ y như hàng gỡ (rebind in `moved season`) rồi nhận handle như hàng mới.
Hàng mới, kể cả id từng bị gỡ nay quay lại, nhận handle suy từ tên Việt; segment
đó đang sống hoặc đã là tombstone thì thêm phần ASCII của `sourceConfigId`, vẫn
trùng thì dùng handle suy từ tên kèm `-2`, `-3`… Tombstone không bao giờ được
cấp lại, kể cả cho chính id từng giữ nó (id SGSDeck không bảo đảm danh tính đội),
nên một URL đã công bố không bao giờ trỏ sang đội khác. Legacy/Khai hoang không
đổi; khi `data/teams.json` thêm đội gốc thì dùng `--rebind --append-legacy` (handle
legacy cũ giữ nguyên, đội mới nhận handle chỉ-thêm, xem deployment guide). `--check` sau đó phải đạt (kiểm cả mùa đã ghi và tombstone không trùng
segment đang sống). `--write` chỉ dựng ledger lần đầu (`retiredRecommended`
rỗng) nên từ chối ledger đã có tombstone.

Tên mùa và nhãn bộ lọc dùng chung từ `pipeline/recommended-display-map.json`.
Phe, loại binh và nguồn tái sử dụng thuật ngữ trên main. Toàn bộ 29 mùa nguồn,
kể cả mùa cũ/chưa thu thập, có tên Việt riêng; tên đã có trong dự án được ưu
tiên, tên bổ sung mang trạng thái `reference-translation`. Đây không phải xác
nhận tên chính thức hoặc quy đổi mùa nguồn sang máy chủ Việt Nam.

Builder giữ nguyên tên Trung, mã mùa, ID, giá trị lọc và thứ tự nguồn; chỉ thêm
metadata hiển thị sau khi kiểm tra corpus. Bộ chọn, thẻ và chi tiết dùng cùng
tên mùa. Mùa được chọn trực tiếp bằng bộ chọn; không có ô tìm mùa riêng và lựa
chọn không tự đổi. Chỉnh display map chỉ cần chạy lại builder; mùa
mới hoặc tên nguồn đổi phải được đối chiếu trong map trước khi xuất bản.

### Danh sách tên còn thiếu bản Việt

Sau mỗi publish, xuất worksheet nội bộ từ generation đã công bố, không cần
crawler hoặc mạng. Worksheet là file dẫn xuất, ghi vào `.cache/` (ignored), không
commit:

```sh
python3 -m pipeline.report_recommended_translations \
  --reference-dir src/data/recommended-reference \
  --identity-map pipeline/recommended-identity-map.json \
  --output .cache/recommended-missing-translations.json
```

Report hiện không còn tên thiếu bản Việt sau bản duyệt ngày 2026-09-14:
11 ô nguồn `戮力上心` hiển thị **Đồng Lòng Hợp Sức**. Đây là bản duyệt
hiển thị `translation-reviewed`, không xác nhận danh tính để xét trùng đội.
Khi còn tên thiếu, mỗi mục giữ biến thể chữ Trung, số lần xuất hiện, tối đa
ba ngữ cảnh đội/URL nguồn và `displayNameVi: null`. Nhóm theo khóa alias
chuẩn hóa và loại thực thể; không tự gộp danh tính mơ hồ. Report ghi hash map
và generation để nhận biết dữ liệu cũ; không được xuất ra website.

Worksheet không phải nguồn dịch tự động. Sau khi người dùng xác nhận, chuyển
bản dịch và bằng chứng vào identity map dùng chung, chạy lại dedup → builder
→ report. Việc tạo lại report sẽ ghi đè worksheet; lưu bản dịch được duyệt
vào map trước. Không đổi stable ID chỉ vì sửa cách viết tên Việt.

Nếu người dùng chỉ xác nhận tên Việt, chưa xác minh danh tính để xét trùng,
thêm entry `reviewStatus: "translation-reviewed"` với `kind`, `aliases`,
`displayNameVi`, `evidenceRef` và tiền tố biến thể tương ứng. Không gán stable
ID hoặc chuyển alias của bản SP/CO/40Y vào bản thường. Builder và report dùng
bản dịch này; bộ xét trùng chỉ nhận danh tính có trạng thái `reviewed`.
Ví dụ đã được người dùng duyệt: `40Y 呂布` → `40Y Lữ Bố`, `王異` → `Vương Dị`,
`SP 法正` → `SP Pháp Chính`, `SP 盧植` → `SP Lư Thực`, `SP 貂蟬` → `SP Điêu Thuyền`.

Tên tướng đầy đủ vẫn giữ tiền tố trong dữ liệu; renderer tách SP/CO/40Y thành
tag dùng kiểu cũ trên thẻ đội, chi tiết và tướng thay thế. Ba tên Vô Song đã
duyệt đều có CO: Đại Kiều, Tiểu Kiều, Tinh Thái; không bỏ chữ “Vô Song”.

`桃園結義` là **Kết Nghĩa Vườn Đào**, loại `tactic` (Chiến Pháp Sự Kiện loại Chỉ Huy
theo fanpage chính thức VN, Tra cứu `tactic:dao-vien-ket-nghia`); trước 2026-11-03
map ghi `bond` (duyên phận). Đổi áp dụng trong lần duyệt lại toàn bộ 2026-11-03
cùng lượt refresh SGSDeck, nên 5 đội PK-S27 không còn dòng Duyên phận. Builder vẫn
giữ `tacticSlotKinds` theo vị trí; renderer chỉ tách dòng **Duyên phận** cho mục có
`kind: "bond"`. Phân loại hiển thị không sửa bằng chứng nguồn hay quyết định xét trùng.

Người dùng đã cung cấp ảnh tiếng Việt **Đồng Lòng Hợp Sức** và yêu cầu xử lý
11 ô Recommended ngày 2026-09-14. Alias `戮力上心` được duyệt cho **hiển thị**
bằng entry `translation-reviewed`, không gán stable ID và không nhập vào
identity `勠力同心`. `tacticSlotsRaw` vẫn giữ nguyên `戮力上心`; dedup vẫn coi
danh tính nguồn đó là unresolved. Không đổi chiến pháp Nội chính
`戮力上国` (**Lục Lực Thượng Quốc**) của Tào Phi hoặc từ điển Tra cứu.
Bằng chứng, giới hạn danh tính và kết quả kiểm tra nằm trong
[brainstorm Việt hoá](../plans/reports/brainstorm-260914-0236-viet-hoa-toan-bo.md).

Sau khi đổi generation trong lúc chạy `pnpm run dev`, khởi động lại dev server
để nạp publication mới; server đang chạy có thể vẫn giữ generation cũ.

Quyền lưu và hiển thị cấu hình/điểm Recommended đã được người dùng xác nhận
ngày 2026-09-12. Dữ liệu này là tham khảo nguồn, không tự trở thành điểm,
tier hoặc eligibility gameplay VN. Khai hoang hiện tại vẫn dùng dữ liệu bảo
trì riêng; danh mục Khaihoang của Recommended nằm trong Team chuẩn. Đưa một cấu hình
Khai hoang của Recommended sang mục Khai hoang là bước curate tay (tên chiêu theo `data/tactics.json`, đội mới
thêm cuối mảng `teams` để giữ khóa receipt `teams[N]`, thêm handle vào ledger rồi publish lại), không có
đồng bộ tự động.

## Kiểm tra phạm vi đã có dữ liệu

[Registry](../data/season-registry.json) và
[cấu hình đã curate](../data/season-team-configs.json) là nơi kiểm tra scope
hiện có. Một kịch bản xuất hiện trong registry không bảo đảm đã có luật hoặc
cấu hình đủ bằng chứng. Tập rỗng phải được giữ nguyên cho đến khi đủ bằng
chứng, không điền bằng dữ liệu mùa khác.

Registry hiện có ba kịch bản tham khảo, đều chưa có luật đã review:
**PK-S27 · Hán Diễm Trường Minh** (đứng đầu, mặc định của `/cung-ton/`) cho năm
nhóm từ cùng tab Google Sheet sau khi chủ sheet ghi đè (snapshot 2026-11-17),
**PK-S26 · Anh Hùng Mệnh Thế** cho năm nhóm Cùng Tồn legacy và
**OG · Binh Diễn Xuân Thu** cho năm nhóm nhập 2026-09-07. Configs/evaluations
vẫn rỗng nên chưa có tier hay điểm VN theo luật. Website cho phép đọc nguồn
khi chỉ chọn kịch bản; request gameplay theo mùa của MCP cần cặp
kịch bản/luật đã review, vì vậy dữ liệu hiện tại chưa cung cấp cặp hợp lệ cho
nhánh đó.

[Báo cáo intake Cùng Tồn](../plans/260907-0233-season-team-lookup/reports/phase-02-data-validation.md)
và [inventory Recommended](../plans/260907-0233-season-team-lookup/reports/recommended-score-inventory.md)
ghi phạm vi nguồn đã kiểm ở thời điểm nhập. Chúng là bằng chứng lịch sử,
không phải quy tắc chọn mùa mới nhất hoặc xác nhận các scope khác không tồn tại.
