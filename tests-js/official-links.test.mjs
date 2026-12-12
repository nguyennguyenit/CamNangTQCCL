import assert from "node:assert/strict";
import test from "node:test";
import { COMMUNITY_LINKS, OFFICIAL_LINKS, isSiteLinkHref } from "../src/lib/official-links.ts";

test("isSiteLinkHref: nhận http(s) và đường dẫn trong site; loại protocol-relative (cả /\\host), scheme khác và email (#202)", () => {
  for (const href of ["https://tqccl.vntth.com/", "http://example.com/a", "/lien-he/", "/", "/doi-chuan/?season=pk-s27"]) {
    assert.equal(isSiteLinkHref(href), true, href);
  }
  for (const href of ["//example.com", "/\\example.com", "/\\/example.com", "javascript:alert(1)", "mailto:a@b.com", "lien-he/", "", "/lien-he/?to=a@b.com"]) {
    assert.equal(isSiteLinkHref(href), false, href);
  }
});

test("mọi link chính thức và cộng đồng qua được guard", () => {
  for (const link of [...OFFICIAL_LINKS, ...COMMUNITY_LINKS]) assert.equal(isSiteLinkHref(link.href), true, link.href);
});
