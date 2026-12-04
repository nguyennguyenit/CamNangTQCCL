import { test } from "node:test";
import assert from "node:assert/strict";
import { DONATE_LINKS, activeDonateLinks, donateLinkMethods } from "../src/lib/donate-links.ts";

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
