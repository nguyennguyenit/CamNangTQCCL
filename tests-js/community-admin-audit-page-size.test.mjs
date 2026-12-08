// Nhãn "mỗi lần tải" của khu Nhật ký đọc `pageSize` do GET /api/admin/audit trả (PAGE_SIZE của community-worker).
// Thiếu field hoặc không phải số nguyên dương thì không kèm số — không chép tay 20.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

globalThis.document = {
  getElementById() {
    return null;
  },
  documentElement: { lang: "vi" },
};

const { auditPageNote } = await import("../js/community-admin-audit.js");
const { withLocale } = await import("../js/i18n.js");

const NOTE = {
  vi: (n) => (n == null ? " · mới nhất lên trước · mỗi lần tải" : ` · mới nhất lên trước · mỗi lần tải ${n} mục`),
  zh: (n) => (n == null ? " · 最新在前 · 每次加载" : ` · 最新在前 · 每次加载 ${n} 条`),
  ja: (n) => (n == null ? " · 新しい順 · 毎回の読み込み" : ` · 新しい順 · 1回の読み込みで${n}件`),
};

test("pageSize nguyên dương đi vào nhãn đúng locale", () => {
  assert.equal(typeof auditPageNote, "function");
  for (const [locale, note] of Object.entries(NOTE)) {
    assert.equal(withLocale(locale, () => auditPageNote(7)), note(7), locale);
  }
});

test("thiếu pageSize hoặc không phải số nguyên dương: nhãn không có số", () => {
  assert.equal(typeof auditPageNote, "function");
  for (const value of [undefined, null, 0, -3, 1.5, "20", Number.NaN, true]) {
    for (const [locale, note] of Object.entries(NOTE)) {
      const text = withLocale(locale, () => auditPageNote(value));
      assert.equal(text, note(null), `${locale} ${String(value)}`);
      assert.doesNotMatch(text, /\d/u);
    }
  }
});

test("client không còn chép hằng số 20 của PAGE_SIZE", () => {
  const source = readFileSync(new URL("../js/community-admin-audit.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /20\s*mục|20\s*条|で20件/);
});
