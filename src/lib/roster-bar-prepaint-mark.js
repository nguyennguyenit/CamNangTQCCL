// Đoán trạng thái kho của máy TRƯỚC khi trang vẽ, cho thanh kho dựng sẵn của Đội chuẩn (#181). Hàm chạy trong script bảo vệ inline
// của mount (`ssrStaleGuardScript` chèn mã nguồn của nó bằng `Function.prototype.toString`), nên phải tự đủ: không đóng qua biến
// ngoài, không import, chỉ dùng cú pháp mà trình duyệt nào chạy được app.js cũng chạy được.
//
// Cùng luật chọn nguồn kho với `readOwnedRoster` (`js/roster-list-coverage.js`), rút gọn vì chưa biết người dùng nào đang đăng nhập:
// - máy có dấu phiên: kho là hộp `main` trong cache cloud; còn một món tướng/chiến pháp sống là "có kho" (không so `userId`);
// - không có dấu phiên: kho local, còn một tướng hoặc chiến pháp có tên là "có kho".
// Đoán sai (cache cloud của người khác, phiên đã hết hạn) chỉ làm thanh kho đổi chỗ một lần khi kho thật tới, như trước khi có bản vẽ trước.

/**
 * Dấu `data-ssr-roster` của mount: chuỗi rỗng (khách chưa đăng nhập, chưa có kho: bản dựng sẵn mặc định), `signed` (đã đăng nhập,
 * chưa có kho: đổi câu dẫn), hoặc `ready` kèm `cloud` (kho tài khoản) và `sorted` (URL đang sắp theo kho, thanh có thêm ghi chú).
 *
 * @param {Pick<Storage, "getItem">} storage
 * @param {string} search `location.search`
 * @param {{session: string, cloud: string, scan: string, mainBox: string, sortKey: string, sortValue: string}} keys
 * @returns {string}
 */
export function rosterPrepaintMark(storage, search, keys) {
  var signed = false, own = false, raw, id, record, box, query;
  var named = function (item) { return !!item && typeof item.name === "string" && item.name.trim() !== ""; };
  var hasNamed = function (list) { return Array.isArray(list) && list.some(named); };
  try {
    signed = !!storage.getItem(keys.session);
    raw = JSON.parse(storage.getItem(signed ? keys.cloud : keys.scan) || "null");
    if (signed) {
      if (raw && typeof raw.userId === "string" && raw.records && typeof raw.records === "object") {
        for (id in raw.records) {
          record = raw.records[id];
          if (!record || record.kind !== "owned" || record.deleted === true || record.deleted === 1 || !record.data || typeof record.data !== "object") continue;
          box = typeof record.boxId === "string" ? record.boxId : record.data.boxId;
          if (box === keys.mainBox && (record.data.type === "hero" || record.data.type === "tactic") && named(record.data)) { own = true; break; }
        }
      }
    } else {
      own = !!raw && (hasNamed(raw.ownedHeroes) || hasNamed(raw.ownedTactics));
    }
  } catch (error) {
    own = false;
  }
  if (!own) return signed ? "signed" : "";
  query = new URLSearchParams(search);
  return ["ready"].concat(signed ? ["cloud"] : [], query.get(keys.sortKey) === keys.sortValue ? ["sorted"] : []).join(" ");
}
