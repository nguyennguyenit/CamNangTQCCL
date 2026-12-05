// Trang Liên hệ (src/components/pages/ContactPage.astro): HTML chỉ có email dạng "ten [at] mien" vì Cloudflare
// Email Address Obfuscation viết lại email/`mailto:` trong HTML thành /cdn-cgi/l/email-protection (404, #192).
// Ở trình duyệt mới ghép lại thành link `mailto:` thật; Cloudflare không đụng tới DOM dựng bằng JavaScript.

export function upgradeContactEmails(doc = document) {
  for (const node of doc.querySelectorAll('[data-contact-email]')) {
    const { user, domain } = node.dataset;
    if (!user || !domain) continue;
    const address = `${user}@${domain}`;
    const link = doc.createElement('a');
    link.href = `mailto:${address}`;
    link.textContent = address;
    node.replaceChildren(link);
  }
  // Đã có link thật thì bỏ hướng dẫn "thay [at] bằng @".
  for (const hint of doc.querySelectorAll('[data-contact-email-hint]')) hint.hidden = true;
}

upgradeContactEmails();
