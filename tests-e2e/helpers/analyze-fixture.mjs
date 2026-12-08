// Fixture dùng chung cho Soi đội (/soi-doi-tu-anh/): beta-tools.spec.mjs (hành vi) và analytics-events.spec.mjs (sự kiện
// GA `scan_team` trên host tqccl.com, #159).
import { expect } from "@playwright/test";

export const transparentPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+4gZ8WQAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * Turnstile giả: `render` cấp token ngay như trước. `reset` KHÔNG tự cấp token (widget thật cũng chờ
 * người dùng giải lại) mà ghi lại container bị reset; `window.__turnstileSolve()` giả lập lần giải lại
 * và chỉ cấp token mới cho widget đã bị reset — không gọi reset thì không có token mới nào.
 */
export const TURNSTILE_STUB = [
  "window.__turnstile={widgets:new Map(),resets:[],issued:0};",
  "window.turnstile={",
  "render:(node,options)=>{window.__turnstile.widgets.set(node,{options,pending:false});options.callback('fixture-token');},",
  "reset:(node)=>{window.__turnstile.resets.push(node);const widget=window.__turnstile.widgets.get(node);if(widget)widget.pending=true;},",
  "};",
  "window.__turnstileSolve=()=>{for(const widget of window.__turnstile.widgets.values()){if(!widget.pending)continue;widget.pending=false;widget.options.callback(`fixture-token-${++window.__turnstile.issued}`);}};",
].join("");

export const WORKER_ROUTE = "https://tqccl-vision-proxy.nguyennlt-ncc.workers.dev/**";

/**
 * Dữ liệu thật cho Soi đội: một Đội chuẩn của mùa mặc định có đủ tướng/chiến pháp/binh thư trong từ điển
 * và có Đội khác trùng ≥2 tướng. Trả phản hồi Worker giả (chữ Hán in trong ảnh: một ô chiến pháp `未知`,
 * một tướng lệch một chữ để thành "không chắc"), link `?doi=` và nhãn Việt/Trung của từng ô.
 */
export async function analyzeFixture(page) {
  const fixture = await page.evaluate(async () => {
    const [{ compareTeams, createEntityIndex, referenceTeam }, { encodeTeamParam }, { createBookNameIndex, createTacticIdResolver }, { websiteOtherRecords }] = await Promise.all([
      import("/js/analyze-map.js"),
      import("/js/analyze-state.js"),
      import("/js/lookup-ids.js"),
      import("/js/other-team-groups.js"),
    ]);
    const json = (path) => fetch(path).then((response) => response.json());
    const pin = JSON.parse(document.querySelector("#recommended-publication").textContent);
    const generation = (name) => json(`/data/recommended/${pin.generationId}/${name}`);
    const [seasons, index, other, heroes, tactics, books] = await Promise.all([
      generation("seasons.json"), generation("index.json"), generation("other-teams.json"),
      json("/data/heroes-dict.json"), json("/data/tactics.json"), json("/data/books-dict.json"),
    ]);
    const indexes = { hero: createEntityIndex(heroes, "hero"), tactic: createEntityIndex(tactics, "tactic"), book: createEntityIndex(books, "book") };
    const bookIdOf = createBookNameIndex(books);
    const tacticIdOf = createTacticIdResolver(tactics);
    const recordOf = (kind, id) => indexes[kind].byId.get(id);
    const compact = (value) => String(value || "").replace(/\s+/gu, "");
    // Chữ Giản thể như in trong game: alias không khoảng trắng khác `chinese`, không có thì `chinese`.
    const printed = (record) => (record.aliases || []).find((alias) => !/\s/u.test(alias) && alias !== record.chinese) ?? compact(record.chinese);
    for (const record of index.records.filter((item) => item.sourceSeasonId === seasons.defaultSourceSeasonId)) {
      const slots = referenceTeam(record, null, bookIdOf).slots;
      if (slots.length !== 3) continue;
      const team = {
        heroes: slots.map((slot) => ({
          hero: slot.alternatives[0]?.canonicalId ?? null,
          tactics: [slot.tactics[0]?.ids[0] ?? null, slot.tactics[1]?.ids[0] ?? null],
          book: slot.book?.ids[0] ?? null,
        })),
      };
      const complete = team.heroes.every((member) =>
        recordOf("hero", member.hero) && member.tactics.every((id) => id && recordOf("tactic", id)) && member.book && recordOf("book", member.book));
      if (!complete) continue;
      const unsureIndex = team.heroes.findIndex((member, position) => position > 0 && compact(recordOf("hero", member.hero).chinese).length >= 4);
      // Đội khác hiện ra đúng như trang xếp (top 5 theo tướng rồi chiến pháp khớp), không phải bản ghi khớp đầu tiên
      // trong `other-teams.json`: đội đề cử đứng đầu file nhưng chưa chắc lọt top 5.
      // Trang chỉ đối chiếu phương án Đội khác mà website hiện (đủ dữ liệu, có trang).
      const otherMatch = compareTeams(team, websiteOtherRecords(other), { minHeroes: 2, limit: 5, tacticIdOf, bookIdOf })[0]?.record;
      if (unsureIndex < 0 || !otherMatch) continue;
      const reads = team.heroes.map((member, position) => ({
        nameCn: position === unsureIndex
          ? `${compact(recordOf("hero", member.hero).chinese).slice(0, -1)}口`
          : printed(recordOf("hero", member.hero)),
        tacticsCn: member.tactics.map((id, slot) => (position === 0 && slot === 1 ? "未知" : printed(recordOf("tactic", id)))),
        booksCn: [printed(recordOf("book", member.book))],
        statFocusCn: "",
      }));
      const labels = (field) => team.heroes.map((member) => [
        recordOf("hero", member.hero)[field], ...member.tactics.map((id) => recordOf("tactic", id)[field]), recordOf("book", member.book)[field],
      ].map((value) => String(value).trim()));
      return {
        reads,
        season: seasons.defaultSourceSeasonId,
        doi: encodeTeamParam(team),
        name: record.displayNameVi,
        nameZh: record.nameZh,
        otherName: otherMatch.name,
        unsureIndex,
        labels: labels("viet"),
        labelsZh: labels("chinese"),
      };
    }
    return null;
  });
  expect(fixture, "cần một Đội chuẩn mùa mặc định trùng ≥2 tướng với Đội khác").not.toBeNull();
  return fixture;
}

/** Ô thứ `field` (0 tướng, 1–2 chiến pháp A/B, 3 binh thư) của tướng `member` trong editor. */
export const editorCell = (section, member, field) => section.locator(".ana-member").nth(member).locator(".ana-cell").nth(field);
