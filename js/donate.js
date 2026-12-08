// Hộp thoại "Ủng hộ tác giả" ở footer (src/layouts/SiteLayout.astro); hành vi mở/đóng ở js/modal-dialog.js.
// Link trang ủng hộ ngoài site (src/components/DonateLinks.astro) ghi `feedback.donate_link` kèm `method` là nền tảng
// (`kofi`, `zypage`), dùng lại khóa `method` có sẵn trong hợp đồng tham số GA thay vì thêm khóa mới.

import { track } from './event-relay.js';
import { initModalDialog } from './modal-dialog.js';

const dialog = initModalDialog('donate-dialog', 'donate', { onOpen: () => track('feedback', { action: 'donate_open' }) });

dialog?.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[data-donate-link]');
  if (link) track('feedback', { action: 'donate_link', method: link.dataset.donateLink });
});
