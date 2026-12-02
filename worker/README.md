# TQCCL Vision Proxy (Cloudflare Worker)

Proxy gọi AI + guardrail cho các công cụ đọc ảnh (**Soi đội từ ảnh**,
**Gợi ý đội từ kho**) và lời giải thích "Vì sao?" cho chiến pháp thay thế. Hạ tầng **tách biệt** site tĩnh: site chạy trên Cloudflare
Pages với domain chính `https://tqccl.com` (`wrangler.toml` `ALLOWED_ORIGINS` nhận cả
`https://www.tqccl.com` và `https://tqccl.pages.dev`), Worker deploy
riêng bằng `wrangler`. Site gọi `POST /analyze`.

## Kiến trúc

```
Site (Pages) ──POST /analyze {image | context, turnstileToken, mode}──► Worker
   Worker: OPTIONS → origin → IP_HASH_SECRET → Content-Length → mode → chuỗi AI của nhóm ứng với mode (KV `ai:config`)
           → cap/kill-switch/rate-limit → Turnstile (siteverify: một lần dùng + đúng hostname) → input guard
           (ảnh cho mode đọc ảnh; `context` cho `explainSubstitute`) → chuỗi failover của nhóm → validate → JSON
```

Request JSON:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `image` | string | Mode đọc ảnh (bắt buộc): base64 chuẩn hoặc data URI `data:image/...;base64,...` (PNG/JPEG/WebP, ≤ `MAX_IMAGE_BYTES` sau giải mã). `explainSubstitute` không gửi ảnh |
| `turnstileToken` | string | Token Turnstile, dùng một lần |
| `mode` | string (tuỳ chọn) | Một trong 5 chế độ dưới đây; thiếu/rỗng = `analyzeTeamImage` |
| `context` | object | Chỉ `explainSubstitute` (bắt buộc), xem dưới |
| `locale` | `"vi"`\|`"zh"`\|`"ja"` (tuỳ chọn) | Chỉ mode đọc ảnh. Vắng = prompt cũ (giản thể, byte không đổi); giá trị ngoài danh sách → 400 `Locale không hợp lệ`. `explainSubstitute` không đọc trường này (locale nằm trong `context`) |

Response 200 theo `mode` (các mode đọc ảnh trả chữ Hán Giản thể, trừ `locale: "ja"` trả đúng tự dạng Nhật; site map sang tiếng Việt qua từ điển):

| `mode` | Công cụ | Response |
|---|---|---|
| `analyzeTeamImage` | Soi đội từ ảnh | `{ screen: "battleReport"\|"teamDetail"\|"other", sides: [{ side: "left"\|"right", heroes: [{ nameCn, tacticsCn[≤3], booksCn[], statFocusCn }] }] }` |
| `scanHeroes` | Gợi ý đội: đọc kho tướng | `{ heroes: [{ nameCn, level?, redStars? }] }` |
| `scanTactics` | Gợi ý đội: đọc kho chiến pháp | `{ tactics: [{ nameCn }] }` |
| `scanBuiltTeams` | Gợi ý đội: đọc đội đã build | `{ teams: [{ teamName, heroesCn[], tacticsCn[] }] }` |
| `explainSubstitute` | Gợi ý đội: "Vì sao?" chiến pháp thay thế | `{ explanation }` (1–600 ký tự, đúng `context.locale`) |

`analyzeTeamImage` đọc MỌI phe trong ảnh trong 1 lượt AI: `sides` có 1–2 phần tử (`left` đứng trước
`right`, mỗi phe 1–6 tướng, tổng ≤12; phe không còn tướng bị bỏ, không còn phe nào → 422). Mỗi phe
xếp 主将 trước rồi 副将 (phe phải đọc phải → trái). Output dạng cũ `{ heroes }` được chuẩn hoá thành
`{ screen: "other", sides: [{ side: "left", heroes }] }`; `screen` lạ → `other`.
Chỉ chép chữ in trong ảnh: không nhận diện tướng qua chân dung và không gửi danh sách tên tướng
cho model. Cột không có tên in đọc được trả `nameCn: "未知"`. `tacticsCn` giữ vị trí từng dòng in
(tối đa 3, kể cả chiến pháp tự mang); dòng không đọc được là `"未知"` tại đúng vị trí đó, không dồn
dòng. `booksCn` giữ thứ tự in (màn chiến báo không in binh thư → `[]`).

`locale: "ja"` (ảnh từ client Nhật 三國志 真戦) nối thêm vào prompt một đoạn mô tả nhãn client Nhật (戦報, 味方/敵,
主将/副将) và bỏ câu ép giản thể: model chép **nguyên tự dạng Nhật** đang in (kể cả kana) vào `nameCn`/`tacticsCn`/`booksCn`,
không dịch; dòng 通常攻撃 không phải chiến pháp. Phần còn lại giữ nguyên (chỉ chép chữ in, không đoán tướng qua
chân dung, thứ tự phe). `vi`/`zh` cho ra prompt giống hệt khi vắng `locale`. Với `ja`, các mode đọc ảnh trả chữ Hán đúng
tự dạng in, không phải giản thể; khớp tên Nhật sang ID canonical thuộc phía site/bộ chấm eval.
Danh sách locale của Worker nằm ở `src/locales.ts` (`WORKER_LOCALES`), được `tests-js/worker-locales-parity.test.mjs`
khóa trùng `SITE_LOCALES` của site.

`explainSubstitute` là mode **chỉ văn bản** (không ảnh; bỏ qua input guard ảnh, mọi bước còn lại giữ nguyên
thứ tự: origin, băm IP, cap/rate-limit, Turnstile, đếm quota global). `context` phải đúng các khoá sau, khoá lạ
hoặc sai kiểu/độ dài → 400 `Ngữ cảnh không hợp lệ`:

```ts
context = {
  locale: "vi" | "zh" | "ja",   // ja: trả lời tiếng Nhật; dữ kiện hiệu ứng vẫn là chữ Trung nguồn do site gửi
  hero: string,                                  // 1..40 ký tự (sau trim)
  missing: { name: string, effect: string },     // name 1..40, effect 0..1200
  substitute: { name: string, effect: string },  // name 1..40, effect 0..1200
  configCount: number,                           // số nguyên 0..999: số cấu hình cùng mùa tướng mang `substitute`
}
```

Site đã chọn chiến pháp thay thế bằng dữ liệu; LLM CHỈ giải thích (2–4 câu, so sánh hiệu ứng, nói rõ khi
khác biệt đáng kể), không nêu chiến pháp nào khác ngoài hai món đã cho và không khuyên về đội hình.
Output rỗng hoặc quá 600 ký tự → 422 `Không giải thích được`.

Lỗi luôn là JSON `{ error: "<thông điệp cố định>" }` kèm header CORS: 400 (body/mode/base64/ảnh hỏng/thiếu ảnh ở mode
đọc ảnh/`context` sai/`locale` sai), 403 (origin, Turnstile), 404, 413 (ảnh hoặc `Content-Length` quá lớn), 415, 422 (model không
đọc được / không giải thích được),
429 (hết lượt ngày, quá nhiều lần/giờ), 502 (`Dịch vụ AI tạm lỗi, thử lại sau`),
503 (`Dịch vụ AI đang quá tải, thử lại sau`, kill-switch/cap tháng, `Dịch vụ soi ảnh chưa được cấu hình`),
500 (lỗi bất ngờ, `Lỗi xử lý, thử lại sau`). Không trả mã hay nội dung từ upstream.

KHÔNG lưu ảnh. Log tối thiểu (đếm, không nội dung). IP chỉ lưu dạng HMAC có khoá
(`IP_HASH_SECRET`), IPv6 gom theo /64. Bộ đếm KV là best-effort: KV lỗi đọc coi như
0, lỗi ghi bị bỏ qua.

## Setup deploy

1. **Cloudflare account** + cài wrangler: `pnpm add -g wrangler` rồi `wrangler login`.
2. **KV namespace**: `wrangler kv namespace create RL` → dán `id` vào `wrangler.toml` (`[[kv_namespaces]] id`).
3. **Turnstile** (Cloudflare dashboard → Turnstile): tạo site với đủ hostname của site (`tqccl.com`, `www.tqccl.com`, `tqccl.pages.dev`) → lấy **site-key** (public, để vào `js/config.js`) + **secret**.
4. **Nhà cung cấp AI**: không nằm trong env. Admin cấu hình ở tab **AI** của `/quan-tri/` (community-worker ghi bản ghi
   mã hoá `ai:config` vào cùng KV namespace `RL`; Worker này chỉ đọc). Xem §Nhà cung cấp AI.
5. **Vars**: `wrangler.toml` → `ALLOWED_ORIGINS` = các origin exact của site, phân cách dấu phẩy (`https://tqccl.com,https://www.tqccl.com,https://tqccl.pages.dev`); CORS echo đúng origin gửi lên kèm `Vary: Origin`, và `hostname` siteverify trả về phải là host của một origin trong danh sách. Thiếu/rỗng → `/analyze` trả `503` (fail-closed); `*` chỉ dùng khi dev.
6. **Secrets** (KHÔNG commit), cả ba bắt buộc:
   ```bash
   wrangler secret put TURNSTILE_SECRET
   openssl rand -base64 48 | wrangler secret put IP_HASH_SECRET
   wrangler secret put AI_CONFIG_SECRET   # CÙNG giá trị với community-worker
   ```
   Thiếu hoặc rỗng `IP_HASH_SECRET` → mọi `POST /analyze` trả **503** `Dịch vụ soi ảnh chưa được cấu hình`
   (không đọc/ghi KV, không gọi Turnstile hay model). Đổi secret làm bộ đếm per-IP bắt đầu lại (TTL 2 giờ).
   Thiếu `AI_CONFIG_SECRET`, sai giá trị (giải mã lỗi), chưa có cấu hình hoặc nhóm của mode không có mắt xích chạy
   được → cũng **503** `Dịch vụ soi ảnh chưa được cấu hình` (không ghi KV, không gọi Turnstile hay model).
7. **Deploy**: `pnpm install --frozen-lockfile && pnpm run deploy`. Dev: copy `.dev.vars.example`→`.dev.vars`, `pnpm run dev`.

## Test

```bash
pnpm install --frozen-lockfile
pnpm test          # vitest: handler, schema (M1), guard (H4), rate-limit/cap (H5), Turnstile, danh sách tướng
pnpm run typecheck
```

## Bộ ảnh chuẩn Soi đội (`eval/`)

`eval/images/` chứa ảnh đã nén như client (cạnh dài ≤ 1600 px, JPEG 0.82) và đã che tên tài khoản/liên minh; `eval/fixtures/<tên>.json` là đáp án theo ID canonical (hợp đồng trong `eval/score.ts`: `screen` và `sideCount` tuỳ chọn — thiếu thì không chấm; mỗi phe 1–3 tướng × chiến pháp đã học A/B + binh thư, ô `null` không chấm). Script gọi AI thật cho từng ảnh, cho kết quả qua cùng bộ khớp từ điển của Soi đội (`draftFromRead`) rồi in độ chính xác theo loại màn hình × trường (màn hình, số phe, tướng, chiến pháp, binh thư) và thời gian p50/p95:

```bash
EVAL_ENDPOINT=https://api.deepseek.com/chat/completions EVAL_API_KEY=… EVAL_MODEL=deepseek-flash \
  pnpm run eval:vision --save base                 # lưu output AI vào eval/.cache/base/ (gitignored)
pnpm run eval:vision --from base                   # chấm lại không tốn token (sau khi sửa từ điển/bộ khớp)
pnpm run eval:vision --effort high --runs 3        # so effort; --only <tên> chạy một ảnh
```

Fixture ảnh client Nhật (trường `locale: "ja"` hoặc tên `*-ja-*`) được gọi AI với `locale: "ja"` (prompt chép nguyên tự dạng Nhật) và chấm bằng chỉ mục có alias tên Nhật nạp từ `data/lookup-ja.json` (`withLocaleAliases`); fixture vi/zh không đổi. Ví dụ: `pnpm run eval:vision --only battle-ja-1`.

Model ngoài catalog `shared/ai-models.ts` cần `EVAL_EFFORT_STYLE=deepseek|openai|none`; `EVAL_TIMEOUT_MS` mặc định 45000. Sửa `VISION_PROMPT` hay đổi effort/timeout của nhóm `teamScan` ở tab AI thì chạy trước với cấu hình cũ (`--save`) làm mốc rồi so. Ảnh người dùng gửi qua nút "Gửi ảnh này" được duyệt ở tab **Soi đội** của `/quan-tri/`; nút "Tải fixture" xuất JSON không có `screen`/`sideCount` (nhãn AI tự đoán không phải đáp án) — tải ảnh, che tên tài khoản, lưu vào `eval/images/` với tên trong trường `image`, điền `screen` (và `sideCount` nếu ảnh có hai phe) sau khi tự xem ảnh.

## Cấu hình guardrail (`wrangler.toml [vars]`)

| Var | Mặc định | Ý nghĩa |
|---|---|---|
| `RL_PER_HOUR` | 10 | Lượt/IP/giờ |
| `DAILY_CAP` | 500 | Lượt/ngày (reset UTC) |
| `MONTHLY_CAP` | 8000 | Lượt/tháng → chạm là **auto kill-switch** (H5) |
| `MAX_IMAGE_BYTES` | 1500000 | ≤1.5MB sau giải mã (H4) |
| `FEATURE_ENABLED` | true | Đặt `false` để tắt feature ngay |

> **Số liệu cap là placeholder** — chốt theo số dư/ngân sách thực (L2).

## Nhà cung cấp AI

Cấu hình nằm trong KV `ai:config`, mã hoá AES-GCM (IV ngẫu nhiên 12 byte, khoá HKDF-SHA-256 từ `AI_CONFIG_SECRET`):
nhà cung cấp dùng chung (endpoint + key + model tự thêm) và chuỗi failover riêng của từng nhóm tính năng
(`{providerId, modelId, effort}`, timeout mỗi lượt, trần tổng). Code dùng chung một bản: `shared/ai-config.ts` và
catalog model `shared/ai-models.ts` (cả `worker/` lẫn `community-worker/` import tương đối; wrangler bundle luôn).
Worker đọc với `cacheTtl` 60 giây → đổi ở `/quan-tri/` có hiệu lực trong khoảng 1 phút. Chi tiết schema và validate:
[docs/community-worker.md](../docs/community-worker.md#cấu-hình-ai-tab-ai).

Nhóm theo `mode`: `analyzeTeamImage` → `teamScan`; `scanHeroes`/`scanTactics`/`scanBuiltTeams` → `rosterRecommend`;
`explainSubstitute` → `explainSubstitute`. Nhóm rỗng hoặc không mắt xích nào chạy được → `503`
`Dịch vụ soi ảnh chưa được cấu hình` (không kế thừa nhóm khác).

Mỗi request thử lần lượt mắt xích của nhóm: 401/402/403/429/5xx, lỗi mạng hoặc timeout → mắt xích kế; 4xx khác → dừng
(yêu cầu hỏng). Mỗi lượt chờ tối đa `min(timeout, phần còn lại của trần tổng)`; còn dưới 3 giây thì dừng. Gặp 2xx là
dừng — nội dung không đọc được thành 422, không thử tiếp. Hết mắt xích: 429 cuối → 503 `Dịch vụ AI đang quá tải, thử
lại sau`, còn lại → 502 `Dịch vụ AI tạm lỗi, thử lại sau`.

Effort của mắt xích quyết định trường suy luận trong body (theo `effortStyle` của model): DeepSeek `off` →
`thinking: {type: "disabled"}`, `low`/`high`/`max` → `thinking: {type: "enabled"}` + `reasoning_effort`; kiểu OpenAI
chỉ gửi `reasoning_effort`. Bật suy luận cho nhóm đọc ảnh làm lượt gọi chậm hơn nhiều — nâng timeout/trần tổng
tương ứng.

Mẫu có sẵn trong tab AI: **DeepSeek** `https://api.deepseek.com/chat/completions` (`deepseek-flash` đọc ảnh,
`deepseek-v4-pro`) và **OpenCode Zen** `https://opencode.ai/zen/v1/chat/completions` (`deepseek-v4.1-flash`,
`deepseek-v4-flash-vision-exp` đọc ảnh; `deepseek-v4-flash`, `deepseek-v4-pro`). Ảnh gửi dạng `image_url` base64
data URI; `response_format: json_object` yêu cầu prompt có chữ "json" — mọi prompt đều có.

Trước khi ship lần đầu với model/nhà cung cấp mới: **test 5–10 screenshot thật** cho cả bốn `mode`.
Chính sách lưu giữ và dùng dữ liệu của từng nhà cung cấp: đọc privacy policy và cập nhật disclaimer nếu khác.

## Chi phí / chống bill sốc (H5)
- DeepSeek tính phí trả trước: **không bật tự nạp**; hết số dư thì upstream trả 402 → Worker chuyển sang mục kế
  trong danh sách; hết mục thì trả 502 `Dịch vụ AI tạm lỗi, thử lại sau`. Số dư trả trước là **backstop cứng thật**
  cho từng nhà cung cấp.
- `MONTHLY_CAP` auto-disable khi chạm. Theo dõi KV counter `m:YYYY-MM`.
- ⚠️ **Cap là best-effort, KHÔNG cứng (H1)**: counter KV không atomic (eventual consistency) → burst song song có thể vượt nhẹ. Đặt `MONTHLY_CAP` thấp hơn ngân sách thật (headroom). Cần giới hạn cứng tuyệt đối → dùng Durable Object cho counter tháng.
- **Turnstile là rào chống lạm dụng CHÍNH** cho client không phải browser (CORS chỉ chặn browser). BẮT BUỘC set `ALLOWED_ORIGINS` đúng các origin site (đừng để `*` ở production) + đảm bảo Turnstile secret/sitekey khớp.
- Xoay API key định kỳ.

## Disclaimer (Phase 4, M3)
UI phải nêu đích danh nhà cung cấp AI nhận ảnh và rằng site chỉ đếm ẩn danh số ô phải sửa (không ảnh, không tên); ảnh chỉ được lưu khi người dùng tự bấm "Gửi ảnh này". Tránh ảnh lộ tên tài khoản. Chữ hiện hành: `DISCLAIMER` trong `js/analyze.js`.
