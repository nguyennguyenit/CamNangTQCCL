import { test } from "node:test";
import assert from "node:assert/strict";
import { DONATE_LINKS, activeDonateLinks, donateLinkAttributes, donateLinkMethods } from "../src/lib/donate-links.ts";
import { EXTERNAL_REL } from "../src/lib/official-links.ts";

const methods = ["vi", "zh", "ja"];

test("activeDonateLinks: bỏ link trống, không https, sai host hoặc thiếu tên trang; giữ thứ tự", () => {
  const links = [
    { id: "kofi", name: "Ko-fi", href: "", methods },
    { id: "kofi", name: "Ko-fi", href: "http://ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://ko-fi.com/", methods },
    { id: "kofi", name: "Ko-fi", href: "https://ko-fi.evil.com/abc", methods },
    { id: "zypage", name: "Zypage", href: "https://ko-fi.com/abc", methods },
    { id: "zypage", name: "Zypage", href: "https://zypage.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://ko-fi.com/abc", methods },
  ];
  assert.deepEqual(activeDonateLinks(links).map((link) => link.href), ["https://zypage.com/abc", "https://ko-fi.com/abc"]);
});

test("activeDonateLinks bỏ URL trình duyệt mở khác URL đã parse, và trả đúng href đã parse", () => {
  // `new URL` không base chấp nhận `https:/…` và `https:…` (hostname ko-fi.com), nhưng `<a href>` trên trang
  // phân giải theo URL tài liệu: thiếu một dấu `/` thì người ủng hộ ở lại tqccl.com thay vì tới Ko-fi.
  const page = "https://tqccl.com/ja/";
  assert.equal(new URL("https:/ko-fi.com/abc", page).href, "https://tqccl.com/ko-fi.com/abc");
  assert.equal(new URL("https:ko-fi.com/abc", page).href, "https://tqccl.com/ja/ko-fi.com/abc");
  assert.notEqual(new URL("https:/ko-fi.com/abc", page).href, new URL("https:/ko-fi.com/abc").href);
  assert.notEqual(new URL("https:ko-fi.com/abc", page).href, new URL("https:ko-fi.com/abc").href);

  const links = [
    { id: "kofi", name: "Ko-fi", href: "https:/ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https:ko-fi.com/abc", methods },
    { id: "zypage", name: "Zypage", href: "https:/zypage.com/ten", methods },
    { id: "zypage", name: "Zypage", href: "https:zypage.com/ten", methods },
    { id: "kofi", name: "Ko-fi", href: "https:\\\\ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: " https://ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "HTTPS://ko-fi.com/abc", methods },
    { id: "zypage", name: "Zypage", href: "https://zypage.com/abc", methods },
  ];
  const active = activeDonateLinks(links);
  assert.deepEqual(active.map((link) => link.href), ["https://ko-fi.com/abc", "https://zypage.com/abc"]);
  const bases = ["https://tqccl.com/", "https://tqccl.com/zh/", "https://tqccl.com/ja/", "https://tqccl.com/tra-cuu/tuong/"];
  for (const link of active) {
    assert.equal(new URL(link.href).href, link.href);
    for (const base of bases) assert.equal(new URL(link.href, base).href, link.href);
  }
});

test("DONATE_LINKS đang khai báo đều hợp lệ, không trùng nền tảng", () => {
  assert.deepEqual(activeDonateLinks(DONATE_LINKS), [...DONATE_LINKS]);
  assert.equal(new Set(DONATE_LINKS.map((link) => link.id)).size, DONATE_LINKS.length);
});

test("donateLinkMethods chọn chữ theo ngôn ngữ trang", () => {
  const link = { id: "kofi", name: "Ko-fi", href: "https://ko-fi.com/abc", methods: ["thẻ", "信用卡", "カード"] };
  assert.equal(donateLinkMethods(link, "vi"), "thẻ");
  assert.equal(donateLinkMethods(link, "zh"), "信用卡");
  assert.equal(donateLinkMethods(link, "ja"), "カード");
});

test("activeDonateLinks bỏ URL có userinfo hoặc cổng khác mặc định; cổng 443 viết tường minh được chuẩn hoá (#201)", () => {
  const links = [
    { id: "kofi", name: "Ko-fi", href: "https://evil@ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://user:pass@ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://:pass@ko-fi.com/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://ko-fi.com:8443/abc", methods },
    { id: "zypage", name: "Zypage", href: "https://zypage.com:80/abc", methods },
    { id: "kofi", name: "Ko-fi", href: "https://ko-fi.com:443/abc", methods },
  ];
  assert.deepEqual(activeDonateLinks(links).map((link) => link.href), ["https://ko-fi.com/abc"]);
});

test("donateLinkAttributes: href đã chốt, mở tab mới, rel link ngoài, data-donate-link theo nền tảng", () => {
  const [link] = activeDonateLinks([{ id: "zypage", name: "Zypage", href: "https://zypage.com/abc", methods }]);
  assert.deepEqual(donateLinkAttributes(link), { href: "https://zypage.com/abc", target: "_blank", rel: EXTERNAL_REL, "data-donate-link": "zypage" });
  assert.equal(EXTERNAL_REL, "noopener noreferrer");
});
