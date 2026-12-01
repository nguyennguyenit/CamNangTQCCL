// Phần hiển thị của badge kho trên danh sách Đội chuẩn (#62): badge "Ráp được / Thiếu N món" kèm dòng "Thiếu: …" gắn
// lên thẻ và hàng bảng ĐÃ dựng (theo `data-reference-key`), thanh kho (tóm tắt, thanh đo, chú giải, nút lọc/sắp theo kho),
// và khối dẫn khi máy chưa có kho — theo artboard MainKho / MainKhoMobile.
// Gắn lên DOM có sẵn thay vì đổi cây view, nên danh sách dựng sẵn lúc build và danh sách khi chưa có kho giữ nguyên.
// Số liệu do `js/roster-list-coverage.js` tính; module này chỉ vẽ.
import { L, localePath } from "./i18n.js";
import { iconTree, svgTree, t } from "./render.js";
import { treeToDom } from "./view-tree.js";
import {
  ROSTER_FILTER_NEAR,
  ROSTER_FILTER_READY,
  ROSTER_SORT_EASIEST,
  sourceName,
  tacticDisplayName,
} from "./recommended-reference-state.js";

const BADGE_CLASS = "roster-stock-badge";
/** Khối badge + dòng món thiếu gắn vào thẻ/hàng; gỡ cả khối khi vẽ lại. */
const COVERAGE_CLASS = "roster-stock-cov";
const SVG_NS = "http://www.w3.org/2000/svg";

function node(tag, attrs = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") element.className = value;
    else if (key === "dataset") Object.assign(element.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") element.addEventListener(key.slice(2).toLowerCase(), value);
    else element.setAttribute(key, value === true ? "" : String(value));
  }
  element.append(...[].concat(children).filter((child) => child !== null && child !== undefined));
  return element;
}

/** Biểu tượng nét (trang trí, `aria-hidden`): `paths` là các thuộc tính `d`. */
function strokeIcon(paths, size) {
  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [key, value] of Object.entries({
    "aria-hidden": "true", width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round",
  })) svg.setAttribute(key, String(value));
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const ICON_READY = ["M5 12l5 5L20 7"];
const ICON_MISSING = ["M12 3.5l9 15.5H3z", "M12 10v4", "M12 16.8v.2"];
const ICON_SORT = ["M7 4v16", "M3 16l4 4 4-4", "M14 6h7", "M14 12h5", "M14 18h3"];
const ICON_STOCK = ["M4 4h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M5 9v10h14V9", "M10 13h4"];
const ICON_ARROW = ["M5 12h14", "M13 6l6 6-6 6"];
/** Các nét của một icon dạng cây (`iconTree` mang cùng thuộc tính nét với `strokeIcon`). */
const strokePaths = (paths) => paths.map((d) => svgTree("path", { d }));

/**
 * Tên một món thiếu theo ngôn ngữ trang: bản vi dùng tên game VN hiện hành; bản zh dùng tên Hán của từ điển
 * (`nameZh`), rồi mới tới bộ tra tên của trang; chỉ ô chưa đối chiếu được mới còn tên gốc của nguồn.
 */
function missingItemText(item) {
  const vi = item.kind === "tactic" ? tacticDisplayName(item.name) : item.name;
  // `sourceName` của chữ Hán: bản zh giữ nguyên, bản ja đổi sang tên Nhật.
  const sourceLabel = (item.nameZh && sourceName(item.nameZh)) || sourceName(item.name) || item.name;
  const name = L(vi, sourceLabel, sourceLabel);
  if (item.kind === "hero") return L(`tướng ${name}`, `武将${name}`, `武将${name}`);
  return item.unresolved
    ? L(`chiến pháp ${name} (chưa đối chiếu)`, `战法${name}（尚未核对）`, `戦法${name}（未照合）`)
    : L(`chiến pháp ${name}`, `战法${name}`, `戦法${name}`);
}

/** Badge "Ráp được" / "Thiếu N món" có icon; badge đủ kho giữ `title` gợi ý, badge thiếu không lặp danh sách vào `title`. */
function badgeNode(entry) {
  const ready = entry.missingCount === 0;
  return node("span", {
    class: `badge ${BADGE_CLASS} ${ready ? "is-ready" : "is-missing"}`,
    dataset: { missingCount: String(entry.missingCount) },
    title: ready ? L("Kho của bạn có đủ tướng và chiến pháp của đội này", "你的库存已有该阵容的全部武将和战法", "所持武将と戦法でこの編成を組めます") : null,
  }, [
    strokeIcon(ready ? ICON_READY : ICON_MISSING, 13),
    ready ? L("Ráp được", "可组建", "編成可能") : L(`Thiếu ${entry.missingCount} món`, `缺 ${entry.missingCount} 件`, `${entry.missingCount} 点不足`),
  ]);
}

/** Dòng "Thiếu: tướng …, chiến pháp …" (bản zh "缺少：武将…、战法…", không dấu cách sau dấu hai chấm toàn khổ). */
function missingListNode(entry, attrs = {}) {
  const list = entry.missing.map(missingItemText).join(L(", ", "、", "、"));
  return node("p", { class: "roster-stock-missing", ...attrs }, [node("b", {}, L("Thiếu:", "缺少：", "不足：")), L(` ${list}`, list, list)]);
}

/**
 * Badge của một đội kèm danh sách món thiếu hiện ngay trên thẻ (artboard MainKho `.kb-cov`): `entry` là
 * `{missingCount, missing}` của `buildListCoverage`. Danh sách là chữ thường trên thẻ — xem được trên màn hình cảm ứng
 * và trình đọc màn hình đọc theo thứ tự (badge rồi "Thiếu: …").
 */
export function coverageBadgeNode(entry) {
  return node("div", { class: COVERAGE_CLASS }, [badgeNode(entry), entry.missingCount === 0 ? null : missingListNode(entry)]);
}

/** Hàng phụ dưới hàng đội ở kiểu Bảng chứa danh sách món thiếu (ngoài ô tiêu đề hàng `th scope=row`). */
const MISSING_ROW_CLASS = "roster-stock-missing-row";
let missingIdSeq = 0;

/**
 * Kiểu Bảng: badge ở lại trong ô đội (`th scope=row`), danh sách món thiếu nằm ở hàng phụ trải hết bề rộng ngay dưới,
 * badge trỏ tới nó bằng `aria-describedby` — tiêu đề hàng của các ô tướng chỉ còn tên đội + badge, không kéo cả danh sách.
 */
function decorateTableRow(row, entry) {
  const host = row.querySelector(".reference-table-team");
  if (!host) return;
  const badge = badgeNode(entry);
  host.append(node("div", { class: COVERAGE_CLASS }, badge));
  if (entry.missingCount === 0) return;
  const id = `roster-missing-${++missingIdSeq}`;
  badge.setAttribute("aria-describedby", id);
  row.after(node("tr", { class: MISSING_ROW_CLASS }, node("td", { colspan: String(row.children.length) }, missingListNode(entry, { id }))));
}

/**
 * Gắn (hoặc gỡ) badge cho mọi thẻ/hàng trong `root`. Gọi lại bao nhiêu lần cũng được: badge cũ bị thay.
 * `byConfigId` rỗng hoặc `null` thì chỉ gỡ badge.
 */
export function decorateCoverageBadges(root, byConfigId) {
  if (!root) return;
  for (const old of root.querySelectorAll(`.${MISSING_ROW_CLASS}`)) old.remove();
  for (const item of root.querySelectorAll("[data-reference-key]")) {
    for (const old of item.querySelectorAll(`.${COVERAGE_CLASS}`)) old.remove();
    const entry = byConfigId?.get(item.dataset.sourceConfigId || item.dataset.referenceKey);
    if (!entry) continue;
    if (item.tagName === "TR") decorateTableRow(item, entry);
    else item.querySelector(".reference-card-title")?.append(coverageBadgeNode(entry));
  }
}

/** Câu "Kho của bạn ráp được X / Y đội của mùa" (`allSeasons`: phạm vi "Tất cả", đếm đội của mọi mùa). */
function summaryLineTree(summary, allSeasons) {
  return t("p", { class: "reference-roster-summary" }, [
    L("Kho của bạn ráp được ", "你的库存可组建 ", "所持武将で組める編成は "),
    t("strong", {}, `${summary.complete} / ${summary.total}`),
    allSeasons ? L(" đội của mọi mùa.", " 支全部赛季阵容。", " 編成（全シーズン）です。") : L(" đội của mùa này.", " 支本赛季阵容。", " 編成（今シーズン）です。"),
  ]);
}

const percent = (part, total) => `${total ? Math.round((part / total) * 1000) / 10 : 0}%`;

/** Dòng nguồn kho + link "Sửa kho"; `attrs` thêm thuộc tính cho dòng (bản vẽ trước của thanh kho đánh dấu từng nguồn). */
function rosterSourceTree(roster, attrs = {}) {
  return t("p", { class: "roster-source", ...attrs }, [
    roster.source === "cloud"
      ? L(`Theo kho tài khoản (bản lưu trên máy này): ${roster.heroes} tướng · ${roster.tactics} chiến pháp. `, `依据账号库存（本机缓存）：${roster.heroes} 名武将 · ${roster.tactics} 个战法。`, `アカウントの所持データ（この端末のキャッシュ）：武将 ${roster.heroes} 名・戦法 ${roster.tactics} 個。`)
      : L(`Theo kho đã lưu trên máy này: ${roster.heroes} tướng · ${roster.tactics} chiến pháp. `, `依据本机保存的库存：${roster.heroes} 名武将 · ${roster.tactics} 个战法。`, `この端末に保存した所持データ：武将 ${roster.heroes} 名・戦法 ${roster.tactics} 個。`),
    t("a", { href: localePath("/goi-y-doi-tu-kho/") }, L("Sửa kho", "编辑库存", "所持を編集")),
  ]);
}

/**
 * Khối tóm tắt của artboard MainKho dạng cây: câu ráp được, thanh đo hai đoạn (`role=meter`: ráp được, thiếu 1–2 món), chú giải
 * ba mức và các dòng nguồn kho (`sources`). Bề rộng hai đoạn của thanh đo không nằm trong cây: `rosterSummaryNode` gán bằng CSSOM.
 */
function summaryBlockTree(summary, allSeasons, sources) {
  const { complete, near, far, total } = summary;
  const swatch = (band) => t("i", { class: `roster-swatch is-${band}`, "aria-hidden": "true" });
  return t("div", { class: "roster-summary-block" }, [
    summaryLineTree(summary, allSeasons),
    t("div", {
      class: "roster-meter",
      role: "meter",
      "aria-label": L("Độ phủ kho", "库存覆盖", "所持カバー率"),
      "aria-valuemin": "0",
      "aria-valuemax": String(total),
      "aria-valuenow": String(complete),
      "aria-valuetext": L(`${complete} trên ${total} đội ráp được`, `${total} 支中可组建 ${complete} 支`, `${total} 件中 ${complete} 件が編成可能`),
    }, [t("span", { class: "roster-meter-ready" }), t("span", { class: "roster-meter-near" })]),
    t("p", { class: "roster-legend" }, [
      t("span", {}, [swatch("ready"), L(`${complete} ráp được`, `${complete} 支可组建`, `${complete} 件が編成可能`)]),
      t("span", {}, [swatch("near"), L(`${near} thiếu 1–2 món`, `${near} 支缺 1–2 件`, `${near} 件が 1〜2 点不足`)]),
      t("span", {}, [swatch("far"), L(`${far} thiếu từ 3 món`, `${far} 支缺 3 件以上`, `${far} 件が 3 点以上不足`)]),
    ]),
    ...sources,
  ]);
}

/**
 * Tóm tắt kho. `summary` của `buildListCoverage` có đủ ba mức và cỡ kho thì vẽ khối của artboard MainKho: câu ráp được,
 * thanh đo hai đoạn, chú giải ba mức và nguồn kho + link "Sửa kho"; `line: true` (trang mùa cũ) hoặc `summary` chỉ có
 * `complete/total` thì chỉ một câu. Không có tác dụng phụ: số đội trên nút lọc do `rosterControlNodes` nhận qua `summary`.
 */
export function rosterSummaryNode(summary, { allSeasons = false, line = false } = {}) {
  const detailed = !line && Number.isFinite(summary.near) && Number.isFinite(summary.far);
  if (!detailed) return treeToDom(summaryLineTree(summary, allSeasons));
  const block = treeToDom(summaryBlockTree(summary, allSeasons, summary.roster ? [rosterSourceTree(summary.roster)] : []));
  const [ready, near] = block.querySelector(".roster-meter").children;
  ready.style.width = percent(summary.complete, summary.total);
  near.style.width = percent(summary.near, summary.total);
  return block;
}

/**
 * Máy đang có phiên đăng nhập (dấu hiệu phiên của `js/community-api.js`, khoá `tqccl:community-session`). Chỉ dùng để chọn
 * câu dẫn; đọc đồng bộ vì `rosterHintNode` được gọi đồng bộ trong lượt vẽ thanh kho.
 */
function signedInHint() {
  try {
    return Boolean(globalThis.localStorage?.getItem("tqccl:community-session"));
  } catch {
    return false;
  }
}

const HINT_GUEST = () => L(" để xem đội nào ráp được. Kho chỉ đọc trên máy này, không cần đăng nhập.", "中录入库存，即可查看哪些阵容可组建。库存只在本机读取，无需登录。", "でどの編成が組めるか確認できます。所持データはこの端末内でのみ読み取るため、ログインは不要です。");
const HINT_SIGNED = () => L(" để xem đội nào ráp được. Kho của tài khoản bạn chưa có trên máy này.", "中录入库存，即可查看哪些阵容可组建。本机暂无你的账号库存。", "でどの編成が組めるか確認できます。この端末にはアカウントの所持データがまだありません。");

/**
 * Khối dẫn khi máy chưa có kho (artboard MainKho "Chưa có kho") dạng cây: biểu tượng kho, một dòng dẫn sang Gợi ý đội và nút
 * "Nhập kho"; ba phần tử để thanh kho xếp thành ba cột. Câu dẫn theo nguồn kho: khách đọc kho lưu trên máy (không cần đăng nhập);
 * người đã đăng nhập (`signedIn`) đọc kho tài khoản, nên câu nói kho tài khoản chưa có. `signedIn: null` (bản dựng sẵn, chưa biết
 * phiên) giữ cả hai câu trong hai `span` `data-roster-hint`; CSS chọn câu theo dấu của script bảo vệ.
 */
function rosterHintTrees(signedIn) {
  const href = localePath("/goi-y-doi-tu-kho/");
  const tail = signedIn === null
    ? [t("span", { dataset: { rosterHint: "guest" } }, HINT_GUEST()), t("span", { dataset: { rosterHint: "signed" } }, HINT_SIGNED())]
    : [signedIn ? HINT_SIGNED() : HINT_GUEST()];
  return [
    t("span", { class: "roster-empty-icon", "aria-hidden": "true" }, iconTree(strokePaths(ICON_STOCK), { size: 20 })),
    t("p", { class: "reference-roster-hint" }, [
      L("Nhập kho ở ", "在", ""),
      t("a", { href }, L("Gợi ý đội", "武将库配队", "所持武将から編成提案")),
      ...tail,
    ]),
    t("a", { class: "roster-empty-cta", href }, [L("Nhập kho", "录入库存", "所持を入力"), iconTree(strokePaths(ICON_ARROW), { size: 16 })]),
  ];
}

/** Khối dẫn khi máy chưa có kho (DOM của `rosterHintTrees`, câu dẫn theo phiên đang có trên máy). */
export function rosterHintNode() {
  const fragment = document.createDocumentFragment();
  fragment.append(...rosterHintTrees(signedInHint()).map((tree) => treeToDom(tree)));
  return fragment;
}

/** Khóa `data-focus-key` của ba nút kho → phần thay đổi query khi bấm (bấm lại nút đang bật thì tắt). */
const rosterChange = (focusKey, filter, sort) => ({
  "kho:rap-duoc": { kho: filter === ROSTER_FILTER_READY ? null : ROSTER_FILTER_READY },
  "kho:thieu-2": { kho: filter === ROSTER_FILTER_NEAR ? null : ROSTER_FILTER_NEAR },
  "xep:de-rap": { xep: sort === ROSTER_SORT_EASIEST ? null : ROSTER_SORT_EASIEST },
})[focusKey];

/** Cây của cụm nút lọc/sắp theo kho (xem `rosterControlNodes`). */
function rosterControlsTree({ filter, sort, summary }) {
  const chip = (label, active, focusKey, icon = null, count = null) => t("button", {
    type: "button",
    class: `fchip roster-chip${active ? " on" : ""}`,
    "aria-pressed": String(active),
    dataset: { focusKey },
  }, [
    t("span", { class: "fchip-check", "aria-hidden": "true" }),
    icon ? iconTree(strokePaths(icon), { size: 15 }) : null,
    t("span", { class: "fchip-label" }, label),
    // Dấu cách đầu số: tên truy cập của nút đọc "Ráp được 4", không dính "Ráp được4" (flex item bỏ khoảng trắng đầu dòng).
    count === null ? null : t("span", { class: "fchip-count" }, ` ${count}`),
  ]);
  const sorted = sort === ROSTER_SORT_EASIEST;
  return t("div", { class: "reference-roster-controls", role: "group", "aria-label": L("Lọc và sắp theo kho", "按库存筛选和排序", "所持で絞り込み・並べ替え") }, [
    t("span", { class: "roster-controls-label", "aria-hidden": "true" }, L("Lọc và sắp theo kho", "按库存筛选和排序", "所持で絞り込み・並べ替え")),
    chip(L("Ráp được", "可组建", "編成可能"), filter === ROSTER_FILTER_READY, "kho:rap-duoc", null, summary && summary.complete),
    chip(L("Thiếu tối đa 2", "最多缺 2 件", "不足 2 点まで"), filter === ROSTER_FILTER_NEAR, "kho:thieu-2", null, summary && summary.complete + summary.near),
    t("span", { class: "roster-controls-sep", "aria-hidden": "true" }),
    chip(L("Dễ ráp nhất", "最易组建", "編成しやすい順"), sorted, "xep:de-rap", ICON_SORT),
    sorted ? t("p", { class: "roster-sorted-note" }, L("Sắp theo số món thiếu, giữ khối theo bậc.", "按缺少件数排序，保留分级区块。", "不足数の少ない順に並べ、ランク別のブロックは維持します。")) : null,
  ]);
}

/**
 * Nút lọc và sắp theo kho, kèm nhãn "Lọc và sắp theo kho", vạch ngăn và ghi chú khi đang sắp. `filter` là giá trị `kho`
 * đang bật (`null` = không lọc), `sort` là giá trị `xep`. `onChange({kho, xep})` nhận phần thay đổi để ghi lên query;
 * bấm lại nút đang bật thì tắt. `summary` (độ phủ của mùa, từ `buildListCoverage`) cho số đội trên hai nút lọc ("Ráp được 4",
 * "Thiếu tối đa 2 10"); `null` thì nút không có số — người gọi truyền `null` khi danh sách đang bị lọc/tìm thu hẹp,
 * vì số của cả mùa sẽ lệch với danh sách đang hiện.
 */
export function rosterControlNodes({ filter = null, sort = null, summary = null, onChange }) {
  const group = treeToDom(rosterControlsTree({ filter, sort, summary }));
  for (const button of group.querySelectorAll("button[data-focus-key]")) {
    const change = rosterChange(button.dataset.focusKey, filter, sort);
    button.addEventListener("click", () => onChange(change));
  }
  return group;
}

/** Số giữ chỗ của bản vẽ trước (ẩn): ba chữ số rộng nhất, để thanh thật (số thường ngắn hơn) không cao hơn chỗ đã giữ. Mọi số của
 *  khung (kể cả số trên nút "Thiếu tối đa 2", vốn là ráp được + thiếu 1–2) đều là số này, không số nào dài hơn ba chữ số. */
const PREPAINT_COUNT = 888;

/**
 * Con của thanh kho trong bản dựng sẵn của Đội chuẩn, để thanh có đúng chỗ của nó trước khi `js/app.js` đọc được kho (#181):
 * hai nhóm `display: contents` (`.roster-prepaint`), nhóm `empty` là khối dẫn khi máy chưa có kho (hiện mặc định, cả hai câu dẫn),
 * nhóm `ready` là khung của thanh có kho với số giữ chỗ, ẩn chữ (`visibility: hidden`, `aria-hidden`: số giả không lọt vào trình đọc
 * màn hình), có cả hai dòng nguồn kho và ghi chú sắp.
 * Script bảo vệ của mount (`rosterPrepaintMark`) đoán trạng thái kho từ storage và gắn `data-ssr-roster`; CSS chọn nhóm, câu dẫn,
 * dòng nguồn và ghi chú theo dấu đó. Trình duyệt thay cả thanh bằng bản thật khi kho được trao lần đầu.
 */
export function rosterBarPrepaintTrees() {
  const count = PREPAINT_COUNT;
  const summary = { complete: count, near: count, far: count, total: count };
  // Nút "Thiếu tối đa 2" đếm ráp được + thiếu 1–2: cho `near` bằng 0 để nút mang đúng số giữ chỗ (không phải 1776).
  const chipSummary = { complete: count, near: 0 };
  const source = (kind) => rosterSourceTree({ source: kind, heroes: count, tactics: count }, { dataset: { rosterSource: kind } });
  return [
    t("div", { class: "roster-prepaint", dataset: { prepaint: "empty" } }, rosterHintTrees(null)),
    t("div", { class: "roster-prepaint", dataset: { prepaint: "ready" }, "aria-hidden": "true" }, [
      summaryBlockTree(summary, false, [source("local"), source("cloud")]),
      rosterControlsTree({ filter: null, sort: ROSTER_SORT_EASIEST, summary: chipSummary }),
    ]),
  ];
}
