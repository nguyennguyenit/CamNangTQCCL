# Đo nền #180: thời gian tới lúc tương tác của /doi-chuan/ và /doi-khac/

PR 1 của #180 chỉ đo nền và xác định /doi-khac/ đọc file nào. PR này không đổi cách app tải dữ liệu, không đổi pipeline publish,
không đổi bất biến "xác minh bytes theo pin".

## Kết luận

- Dưới Slow 4G và CPU chậm 4×, cả hai trang mất khoảng **19,6 s** (median) từ lúc điều hướng tới lúc ô tìm, bộ lọc và ô chọn mùa
  dùng được. Danh sách dựng sẵn hiện ra ở khoảng 3,1 s, nên người dùng nhìn thấy danh sách nhưng không thao tác được trong khoảng
  **16,5 s**.
- **/doi-khac/ không cần `index.json`** cho danh sách, bộ lọc, ô tìm, badge, link hay nhận diện đội. Trang chỉ đọc `seasons.json`
  (registry mùa) và `other-teams.json`. `index.json` bị tải chỉ vì `loadRecommendedReference` bắt buộc đủ ba file. Bằng chứng ở
  [mục Kiểm mã nguồn](#kiểm-mã-nguồn-doi-khac-có-cần-indexjson-không).
- `index.json` chỉ là đoạn cuối của chuỗi tải. Trên /doi-khac/, nó làm trang chờ thêm khoảng 1,4 s so với `other-teams.json`, và
  hai file này tranh nhau băng thông. Phần lớn 16,5 s còn lại đến từ ba bước chạy nối tiếp trước khi `manifest.json` được gọi: 81
  module JS (xong ở ~11,9 s), `website-display.json`, rồi mô hình mùa gồm 10 file (~12,5–14,8 s).

## Cách đo lại

```bash
pnpm run build
node scripts/perf/reference-interactivity-baseline.mjs --json /tmp/perf-180.json        # Slow 4G + CPU 4×, 15 lượt/trang, mobile
node scripts/perf/reference-interactivity-baseline.mjs --network none --cpu 4           # chỉ CPU, để tách phần mạng
```

Tuỳ chọn: `--runs N`, `--warmup N` (số lượt khởi động bị bỏ đi), `--cpu R`, `--network slow-4g|fast-4g|none`,
`--device mobile|desktop`, `--pages /doi-chuan/,/doi-khac/`, `--dist <dir>`, `--json <file>` (ghi số liệu thô từng lượt).

Phương pháp (`scripts/perf/reference-interactivity-baseline.mjs`):

- **Bản build**: script tự phục vụ `dist/` bằng một static server trong tiến trình, không dùng `astro preview` vì preview không nén.
  File văn bản được nén **brotli quality 1**. Đo ngày 2026-12-17, edge Cloudflare của tqccl.com trả `content-encoding: br` với
  439 151 / 164 344 / 9 124 B cho `index.json` / `other-teams.json` / `seasons.json` (generation `20f022ee…`, cùng generation với
  bản build). Brotli q1 cho 418 738 / 161 324 / 9 768 B, lệch dưới 7%. Gzip -9 trong bảng của issue là 453 632 / 155 087 B.
- **Mạng**: dùng CDP `Network.emulateNetworkConditions` với preset Slow 4G của DevTools: latency 562,5 ms, tải xuống 180 000 B/s,
  tải lên 84 375 B/s. Throttling này áp theo request (cộng latency, chia băng thông), không mô phỏng từng gói tin.
- **CPU**: dùng CDP `Emulation.setCPUThrottlingRate` 4×. Máy đo là Apple Silicon, nên 4× ở đây nhanh hơn một điện thoại tầm thấp
  thật.
- **Lạnh**: mỗi lượt chạy trong một browser context mới, tắt cache (`Network.setCacheDisabled`) và chặn service worker. Mỗi trang có
  1 lượt khởi động bị bỏ đi, rồi 15 lượt đo. Thiết bị là Pixel 7 (viewport mobile).
- **Host ngoài bị chặn**, như `playwright.config.mjs`, nên ảnh tướng từ CDN ngoài không tranh băng thông. Số đo vì vậy có thể thấp
  hơn production.
- **Mốc** tính bằng ms từ lúc bắt đầu điều hướng. Một `MutationObserver` cài trước khi trang chạy sẽ ghi lần đầu mỗi điều kiện
  đúng:
  - Ô tìm: `.reference-search-input` có mặt và không `disabled`, tức thanh công cụ khoá của bản dựng sẵn đã được thay bằng bản có
    gắn sự kiện.
  - Bộ lọc: có `.fchip` không `disabled` trong sidebar. Chip chỉ xuất hiện sau `update()` với dữ liệu thật.
  - Ô chọn mùa (chỉ /doi-chuan/): `select` không `disabled` và có option mùa ngoài "Tất cả".
  - `body[data-boot="ready"]`.
  - **Tương tác đủ** là mốc muộn nhất trong các mốc trên.
- p95 tính theo nearest-rank. Với n = 15, p95 là giá trị lớn nhất, vì ceil(0,95 × 15) = 15.

## Kết quả: Slow 4G + CPU 4×

Commit `54f507f9` (main), generation `20f022ee0e9c…`, Chromium 149.0.7827.55, 15 lượt/trang.

### /doi-chuan/

| Mốc | median | p95 | min | max |
|---|---:|---:|---:|---:|
| FCP | 3,120 | 3,144 | 3,104 | 3,144 |
| Thẻ dựng sẵn có trong DOM | 3,128 | 3,151 | 3,113 | 3,151 |
| HTML responseEnd | 984 | 987 | 975 | 987 |
| manifest.json xong | 15,685 | 15,727 | 15,592 | 15,727 |
| seasons.json xong | 16,408 | 16,458 | 16,326 | 16,458 |
| index.json xong | 19,542 | 19,591 | 19,460 | 19,591 |
| other-teams.json xong | 18,107 | 18,158 | 18,024 | 18,158 |
| Ô tìm dùng được | 19,670 | 19,731 | 19,594 | 19,731 |
| Ô chọn mùa dùng được | 19,670 | 19,731 | 19,594 | 19,731 |
| Bộ lọc (chip) dùng được | 19,670 | 19,731 | 19,594 | 19,731 |
| body[data-boot=ready] | 19,670 | 19,731 | 19,594 | 19,731 |
| **Tương tác đủ** | **19,670** | **19,731** | 19,594 | 19,731 |
| Long task trước tương tác (tổng ms) | 1,211 | 1,302 | 1,104 | 1,302 |
| Khoảng chờ: tương tác − thẻ dựng sẵn | 16,546 | 16,589 | 16,471 | 16,589 |

Byte cùng origin qua mạng tới lúc tương tác đủ: median 1 939 590 B.

### /doi-khac/

| Mốc | median | p95 | min | max |
|---|---:|---:|---:|---:|
| FCP | 3,124 | 3,132 | 3,112 | 3,132 |
| Thẻ dựng sẵn có trong DOM | 3,130 | 3,139 | 3,120 | 3,139 |
| HTML responseEnd | 892 | 895 | 883 | 895 |
| manifest.json xong | 15,577 | 15,693 | 15,509 | 15,693 |
| seasons.json xong | 16,300 | 16,428 | 16,226 | 16,428 |
| index.json xong | 19,434 | 19,558 | 19,357 | 19,558 |
| other-teams.json xong | 17,999 | 18,124 | 17,928 | 18,124 |
| Ô tìm dùng được | 19,564 | 19,689 | 19,484 | 19,689 |
| Bộ lọc (chip) dùng được | 19,564 | 19,689 | 19,484 | 19,689 |
| "Xem thêm" dùng được | 19,564 | 19,689 | 19,484 | 19,689 |
| body[data-boot=ready] | 19,564 | 19,689 | 19,484 | 19,689 |
| **Tương tác đủ** | **19,564** | **19,689** | 19,484 | 19,689 |
| Long task trước tương tác (tổng ms) | 334 | 391 | 275 | 391 |
| Khoảng chờ: tương tác − thẻ dựng sẵn | 16,430 | 16,558 | 16,352 | 16,558 |

Byte cùng origin qua mạng tới lúc tương tác đủ: median 1 923 435 B. /doi-khac/ không có ô chọn mùa (nhãn mùa tĩnh). Trên
/doi-chuan/, "Xem thêm" không xuất hiện trong trạng thái mặc định.

### Kích thước file của generation

| File | decoded (B) | transfer trong trình duyệt, median (B) | encodedBody (B) | br q1 (B) | gzip -9 (B) |
|---|---:|---:|---:|---:|---:|
| manifest.json | 36,184 | 7,128 | 6,828 | 6,828 | 6,654 |
| seasons.json | 43,222 | 10,068 | 9,768 | 9,768 | 9,766 |
| index.json | 4,364,193 | 419,038 | 418,738 | 418,738 | 453,632 |
| other-teams.json | 1,421,956 | 161,624 | 161,324 | 161,324 | 155,087 |

Transfer gồm cả header (~300 B). Decoded đo trong trình duyệt khớp số byte trên đĩa.

### Chuỗi tải trước lúc tương tác (/doi-khac/, một lượt điển hình)

Các bước chạy nối tiếp nhau vì mỗi bước `await` bước trước trong `main()` của `js/app.js`.

| Bước | bắt đầu (ms) | xong (ms) | transfer |
|---|---:|---:|---:|
| HTML + 81 module JS (import tĩnh của `app.js`, kể cả module của Soi đội, Gợi ý đội, Tra cứu, Theo dõi chiêu mộ) + CSS/font/logo | 0 | 11,859 | ~1,3 MB |
| `data/website-display.json` (`loadWebsiteDisplay`, `js/app.js:178`) | 11,873 | 12,457 | 4 KB |
| Mô hình mùa: 10 file `SEASON_ARTIFACTS`, gồm `teams.json` 72 KB, `heroes-dict.json` 60 KB, `tactics.json` 144 KB (`loadSeasonModel` trong `Promise.all` ở `js/app.js:212-219`) | 12,461 | 14,824 | ~318 KB |
| `recommended/<gen>/manifest.json` | 14,904 | 15,508 | 7 KB |
| `seasons.json` ‖ `other-teams.json` ‖ `index.json` | 15,510 | 19,357 | 591 KB |
| SHA-256 + parse + dựng danh sách → tương tác đủ | 19,357 | ~19,560 | – |

Bảng đủ theo median từng path (mọi request ≥ 10 KB) do script in ra ở mục "Request cùng origin xong trước lúc tương tác đủ".

## Đo phụ: chỉ CPU 4×, không throttling mạng

| Trang | Thẻ dựng sẵn | manifest.json xong | index.json xong | Tương tác đủ median | p95 | Long task trước tương tác |
|---|---:|---:|---:|---:|---:|---:|
| /doi-chuan/ | 97 | 589 | 597 | 742 | 771 | 326 |
| /doi-khac/ | 90 | 426 | 444 | 583 | 608 | 178 |

Đơn vị là ms, 15 lượt/trang. Mạng chiếm gần hết khoảng chờ. Phần CPU (băm, parse, dựng) chỉ khoảng 0,15–0,35 s trên máy đo.

## Kiểm mã nguồn: /doi-khac/ có cần index.json không

**Không cần.** Trên /doi-khac/, `index.json` được tải, băm và parse, nhưng không có dòng code nào đọc kết quả của nó. Các nơi dưới
đây là tất cả những nơi trong mã trình duyệt chạm tới mô hình Đội chuẩn hoặc `index`.

1. **Lý do bị tải**: `js/recommended-reference-state.js:339-345`. `loadRecommendedReference` coi
   `['seasons.json','index.json','other-teams.json']` là bắt buộc (dòng 341) và chờ cả ba bằng `Promise.all` (dòng 343). Ở
   `js/app.js:256-258`, cả hai trang thuộc `REFERENCE_SECTIONS` (`js/app.js:46`) đều `await loadRecommended()` trước khi dựng
   phần tương tác.
2. **`index.records` chỉ được đọc ở hai chỗ trong `app.js`, cả hai chỉ thuộc Đội chuẩn:**
   - `js/app.js:514`: `sections['team-chuan']?.update(recommendedModel.index.records, …)`. `sections['team-chuan']` chỉ được tạo
     khi `pageSection === 'team-chuan'` (`js/app.js:589-592`). Trên /doi-khac/ chỉ có `sections['team-khac']` (`js/app.js:593-596`),
     nên optional chaining bỏ qua dòng này.
   - `js/app.js:626`: `buildListCoverage({ records: recommendedModel.index.records, … })` nằm trong `loadRosterSource`.
     `rosterSection` chỉ khác null khi `pageSection === 'team-chuan'` (`js/app.js:609`), còn hàm thoát sớm ở `js/app.js:612`.
3. **Dữ liệu của Đội khác chỉ đến từ `other-teams.json` và `seasons.json`:**
   - `js/app.js:515`: `sections['team-khac']?.update(recommendedModel.other, referenceSectionState('other', …, registry), registry)`,
     với `registry = recommendedModel.seasons` (`js/app.js:512`).
   - `js/team-filter-section.js:332-334`: ở family `other`, danh sách, đếm, facet và phân trang lấy từ
     `otherTeamListEntries(payload, …)`. `js/team-filter-section.js:704-706`: `update()` của family `other` chỉ giữ `payload` và
     `payload.records`.
   - `js/other-team-groups.js:25`: chỉ đọc `payload.records` và `teamGroups` của `other-teams.json`. Module chỉ import
     `projectRecommendedRows` và `referenceFacetValues` (dòng 7), hai hàm thuần chạy trên các hàng được truyền vào.
   - Nhãn mùa tĩnh `referenceSeasonLabelTree(registry, rows)` (`js/team-filter-section.js:248-252`) và
     `referenceSectionState('other', …)` (`js/recommended-reference-state.js:170-173`) chỉ cần registry của `seasons.json`.
4. **Badge**: badge "Đề cử" dùng `isRecommendedOtherRow` (`js/recommended-reference-state.js:186`), đọc `row.recommended` và
   `row.sourceConfigId` của chính bản ghi trong `other-teams.json`. `js/recommended-reference-render.js` không import hay nhận mô
   hình Đội chuẩn: import ở dòng 1-9 không có loader nào, và mọi hàm dựng nhận `row` hoặc `record` qua tham số.
5. **Link và nhận diện đội**: dùng bảng route handle nhúng trong trang, không dùng `index.json`.
   - `js/app.js:149`: `setTeamRouteHandlesFromJSON($('#team-route-handles')…)`, bảng do `src/layouts/SiteLayout.astro:824` phát ra.
   - `js/app.js:429`: `referenceHref = row => referenceDetailHref(row)`. Hàm `referenceDetailHref`
     (`js/team-detail-navigation.js:164-171`) gọi `teamDetailPath` (`js/team-detail-navigation.js:122-135`), hàm này tra
     `teamRouteHandles[family].get(identity)`. Hàng Đội khác dùng family `l` (`legacyTeamId`).
   - Chuyển tiếp URL cũ (`js/app.js:259-265`) cũng dùng `teamDetailPath`. Comment ở đó đã ghi "nhận diện Đội chuẩn không cần nạp
     index".
6. **Nơi khác dùng `index`, không chạy trên /doi-khac/:**
   - `loadRecommended` chỉ được truyền cho Soi đội và Gợi ý đội (`js/app.js:731-732`).
   - `js/season-page-roster-badges.js:32,70` chỉ được nạp ở `src/components/pages/SeasonPage.astro:80`. Trang mục dùng
     `SectionPage.astro`, trang này chỉ nạp `/js/app.js` (`src/components/pages/SectionPage.astro:131`).
   - `qilueTeams` (Map `sourceConfigId → bản ghi index`, `js/recommended-reference-render.js:867-881`, `972-981`) chỉ được gọi lúc
     build, qua `src/lib/team-ssr.ts:128`.
   - `loadWebsiteDisplay` chỉ so sánh pin Đội chuẩn (`js/website-display.js:129-132`), không tải file của generation.
7. **Đã có tiền lệ xác minh từng phần**: trang chi tiết /doi-khac/<team>/ chỉ tải `manifest.json` và `other-teams.json` qua
   `loadVerifiedRecommendedManifest` (`js/team-detail.js:178-179`), vẫn băm từng file theo `manifest.files[name].sha256` và
   `bytes` (`js/recommended-reference-state.js:330-335`). Vì vậy, bỏ `index.json` khỏi /doi-khac/ vẫn giữ được bất biến "xác minh
   bytes theo pin".

**/doi-khac/ thật sự cần**: `manifest.json` (đã khớp pin), `seasons.json` và `other-teams.json`.

## Gợi ý cho PR sau (chưa làm ở PR này)

Các ước lượng dưới đây là [INFERENCE] từ số đo, chưa được đo lại.

- Nếu bỏ `index.json` khỏi /doi-khac/, sẽ bớt 419 KB transfer đang dùng chung băng thông với `other-teams.json`, cùng với việc băm
  và parse 4,36 MB. Hai file còn lại (~172 KB) cần khoảng 0,95 s truyền cộng 0,56 s latency, thay cho ~3,85 s đang thấy. Như vậy có
  thể bớt khoảng 2,3–2,5 s, tức ~12% của 19,6 s. Khoảng chờ 16,5 s vẫn còn phần lớn.
- Phần lớn khoảng chờ nằm ở các bước chạy nối tiếp trước `manifest.json`, trên cả hai trang:
  - import tĩnh của `app.js` kéo 81 module (~11,9 s);
  - mô hình mùa 10 file (~2,4 s), được `await` trước `loadRecommended()`;
  - `website-display.json` chỉ bắt đầu sau khi mọi module đã tải.
  Cần đánh giá các bước này khi làm "mỗi trang chỉ tải file nó đọc" của #180.

## Giới hạn

- Số đo lấy từ một máy (Apple Silicon) với throttling của DevTools. CPU 4× trên máy này nhanh hơn điện thoại tầm thấp thật, nên
  tỉ lệ CPU/mạng ngoài thực tế có thể khác.
- Host ngoài bị chặn (ảnh tướng CDN), nên production có thể chậm hơn vì có thêm tranh chấp băng thông.
- Static server trong script không thêm header bảo mật hay cache của `_headers`. Header không ảnh hưởng thời gian tải lạnh.
