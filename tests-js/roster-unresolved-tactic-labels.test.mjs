// Thẻ kết quả Gợi ý đội: ô chiến pháp nguồn chưa đọc được ("?", ví dụ đội YouTube) có chữ riêng, không dùng nhầm
// "chưa đối chiếu" (chữ đó dành cho tên có trong nguồn nhưng không có trong từ điển).
import { test } from "node:test";
import assert from "node:assert/strict";
import { withLocale } from "../js/i18n.js";
import { unresolvedTacticLabel, unresolvedTacticsNote } from "../js/roster-recommend-ui.js";
import { UNREAD_TACTIC_NAME } from "../js/team-recommend-engine.js";

test("ô chưa đọc được từ nguồn và tên chưa đối chiếu có nhãn khác nhau ở cả ba ngôn ngữ", () => {
  const labels = (locale) => withLocale(locale, () => [unresolvedTacticLabel(UNREAD_TACTIC_NAME), unresolvedTacticLabel("Tên lạ")]);
  assert.deepEqual(labels("vi"), ["chưa đọc được từ nguồn", "chưa đối chiếu"]);
  assert.deepEqual(labels("zh"), ["来源未能识别", "未核对"]);
  assert.deepEqual(labels("ja"), ["出典から読み取れず", "未照合"]);
});

test("ghi chú dưới thẻ: ô chưa đọc được chỉ đếm số ô, tên chưa đối chiếu vẫn liệt kê theo tên", () => {
  withLocale("vi", () => {
    const unread = unresolvedTacticsNote(Array(6).fill(UNREAD_TACTIC_NAME));
    assert.equal(unread, "Còn 6 ô chiến pháp chưa đọc được từ nguồn. Cần kiểm lại trước khi xây.");
    assert.ok(!unread.includes("chưa đối chiếu"));
    assert.equal(
      unresolvedTacticsNote(["Tên lạ", UNREAD_TACTIC_NAME]),
      "Chưa đối chiếu được chiến pháp: Tên lạ. Còn 1 ô chiến pháp chưa đọc được từ nguồn. Cần kiểm lại trước khi xây.",
    );
  });
  assert.equal(withLocale("zh", () => unresolvedTacticsNote([UNREAD_TACTIC_NAME, UNREAD_TACTIC_NAME])), "还有 2 个战法格来源未能识别。组建前请先核对。");
});
