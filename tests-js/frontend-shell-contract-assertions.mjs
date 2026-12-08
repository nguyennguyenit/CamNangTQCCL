import assert from "node:assert/strict";

export const FRONTEND_SECTIONS = [
  "team-chuan",
  "team-khac",
  "coexist",
  "khaihoang",
  "lookup",
  "recruit-tracker",
  "analyze",
  "roster-recommend",
];

function attributeValues(html, attribute) {
  return [...html.matchAll(new RegExp(`${attribute}=["']([^"']+)["']`, "g"))]
    .map((match) => match[1]);
}

export function assertFrontendShellContract(html, {
  stylesheetPattern,
  scriptPattern,
  section = null,
} = {}) {
  assert.match(html, /<html[^>]+lang=["']vi["']/);
  // Landing mang đúng tên thương hiệu; trang mục thêm tên mục ở trước.
  assert.match(html, /<title>[^<]*Cẩm Nang Game Tam Quốc Chí - Chiến Lược<\/title>/);
  assert.match(html, /<link[^>]+rel=["']icon["'][^>]+href=["']\/favicon\.png["']/);
  assert.match(html, /<meta[^>]+name=["']description["'][^>]+content=["'][^"']+["']/);
  assert.match(html, stylesheetPattern);
  assert.match(html, scriptPattern);

  const tabSections = attributeValues(html, "data-section");
  const ids = new Set(attributeValues(html, "id"));
  assert.deepEqual(tabSections, FRONTEND_SECTIONS);
  assert.equal(new Set(tabSections).size, FRONTEND_SECTIONS.length);
  // Trang mục chỉ có đúng mount của mình; nav liệt kê đủ 8 đường dẫn.
  if (section) {
    assert.ok(FRONTEND_SECTIONS.includes(section), `unknown section ${section}`);
    assert.match(html, new RegExp(`<body[^>]+data-page-section=["']${section}["']`));
    assert.ok(ids.has(`section-${section}`), `missing mount for ${section}`);
    for (const other of FRONTEND_SECTIONS) {
      if (other !== section) assert.ok(!ids.has(`section-${other}`), `${section} must not mount ${other}`);
    }
    assert.match(html, new RegExp(`id=["']section-${section}["'][^>]+class=["']section active["']`));
    // Mục đang xem: link phẳng hoặc mục trong menu thả — luôn kèm data-section + aria-current.
    assert.match(html, new RegExp(`class=["'][^"']*\\bactive\\b[^"']*["'][^>]*data-section=["']${section}["'][^>]*aria-current=["']page["']`));
  }

  assert.match(html, /id=["']section-menu-toggle["']/);
  assert.match(html, /aria-controls=["']section-menu-items["']/);
  assert.match(html, /aria-expanded=["']false["']/);
  assert.match(html, /id=["']section-menu-items["']/);
  // Một bộ điều khiển theme, hai nút: nút header và nút trong đầu menu mobile.
  assert.match(html, /id=["']theme-toggle["'][^>]*data-theme-toggle/);
  assert.match(html, /id=["']theme-toggle-menu["'][^>]*data-theme-toggle/);
  assert.equal((html.match(/data-theme-toggle/g) ?? []).length, 2);

  // Menu thả: mỗi nút có aria-controls trỏ tới panel đang ẩn (không có JS thì mọi mục vẫn vào được từ footer).
  const menuButtons = [...html.matchAll(/<button[^>]*data-dropdown-button[^>]*>/g)].map(([tag]) => tag);
  assert.ok(menuButtons.length >= 2, "desktop phải có ít nhất 2 menu thả (Công cụ, Game)");
  for (const tag of menuButtons) {
    const controls = tag.match(/aria-controls=["']([^"']+)["']/)?.[1];
    assert.ok(controls, `nút menu thả phải có aria-controls: ${tag}`);
    assert.match(html, new RegExp(`id=["']${controls}["'][^>]*hidden`));
    // Panel là danh sách link (disclosure), không phải `role=menu` ⇒ không khai aria-haspopup.
    assert.doesNotMatch(tag, /aria-haspopup/, `nút menu thả không được có aria-haspopup: ${tag}`);
  }

  // Footer dùng chung mọi pageKind: chip ngày build, cột link, dải Game chính thức, chữ credit đã duyệt.
  assert.match(html, /class=["'][^"']*site-footer/);
  assert.match(html, /class=["']footer-chip["'][^>]*>\s*<span[^>]*footer-dot[^>]*><\/span>Dữ liệu cập nhật \d{2}\/\d{2}\/\d{4}/);
  assert.match(html, /id=["']tai-game["']|href=["']\/#tai-game["']/);
  assert.match(html, /href=["']\/#so-lieu["']/);
  assert.match(html, /Được xây dựng bởi/);
  // Góp ý là kênh thật (hộp thoại gửi tới /api/feedback), không phải chữ giữ chỗ trỏ tới kênh chưa có.
  assert.match(html, /<button[^>]*data-feedback-open[^>]*aria-controls=["']feedback-dialog["'][^>]*hidden/);
  assert.match(html, /<dialog id=["']feedback-dialog["'][^>]*>\s*<form[^>]*data-feedback-form/);
  assert.doesNotMatch(html, /\[KÊNH LIÊN HỆ\]/);

  // Link ra ngoài mở tab mới luôn kèm cả hai giá trị rel; không dùng ảnh/logo nhà phát hành.
  const targetBlank = [...html.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/g)].map(([tag]) => tag);
  assert.ok(targetBlank.length >= 17, `shell phải mở tab mới cho mọi link HTTP(S): ${targetBlank.length}`);
  for (const tag of targetBlank) {
    assert.match(tag, /href=["']https?:/i, `chỉ link HTTP(S) mới mở tab mới: ${tag}`);
    assert.match(tag, /rel=["'][^"']*noopener[^"']*["']/, `thiếu noopener: ${tag}`);
    assert.match(tag, /rel=["'][^"']*noreferrer[^"']*["']/, `thiếu noreferrer: ${tag}`);
  }
  // CSKH (#192): Cloudflare viết lại mọi `mailto:`/email trong HTML thành /cdn-cgi/l/email-protection (404), nên link
  // CSKH ở menu thả, menu mobile và footer trỏ tới trang Liên hệ trong site, không mở tab mới, không chỉ báo ↗.
  assertNoCloudflareEmailTargets(html, 'shell');
  const cskh = cskhAnchors(html, 'Chăm sóc khách hàng');
  assert.equal(cskh.length, 3, `link CSKH phải có ở menu thả, menu mobile và footer: ${cskh.length}`);
  for (const tag of cskh) {
    assert.match(tag, /^<a\b[^>]*href=["']\/lien-he\/["']/, `CSKH phải trỏ /lien-he/: ${tag}`);
    assert.doesNotMatch(tag, /target=["']_blank["']/, `CSKH không mở tab mới: ${tag}`);
    assert.doesNotMatch(tag, /mở tab mới/, `CSKH không có chữ ẩn mở tab mới: ${tag}`);
  }
}

/** Mọi thẻ `<a>…</a>` có đúng nhãn `label` làm một nút chữ (link CSKH ở ba bề mặt của shell; mô tả chứa chữ đó không tính). */
export function cskhAnchors(html, label) {
  return [...html.matchAll(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<\/a>/g)].map(([tag]) => tag).filter((tag) => tag.includes(`>${label}<`));
}

/** HTML không còn gì để Cloudflare Email Address Obfuscation viết lại thành /cdn-cgi/l/email-protection. */
export function assertNoCloudflareEmailTargets(html, where) {
  assert.doesNotMatch(html, /mailto:/i, `${where}: còn href mailto:`);
  assert.doesNotMatch(html, /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, `${where}: còn địa chỉ email thô`);
  assert.doesNotMatch(html, /\/cdn-cgi\/l\/email-protection/, `${where}: còn link /cdn-cgi/l/email-protection`);
}
