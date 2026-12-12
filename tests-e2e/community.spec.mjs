import { test, expect } from "@playwright/test";
import { DETAIL_PATH, PAGE_KEY, PLAYER, ADMIN, MODERATOR, USER_ROWS, AUDIT_ROWS, PNG_1X1, mockCommunityApi } from "./helpers/community-mock.mjs";

// Khối cộng đồng chạy trên HTML tĩnh đã build; `/api/**` được giả lập bằng page.route (tests-e2e/helpers/community-mock.mjs).

test("logged-out visitors see a sign-in prompt instead of the comment box", async ({ page }) => {
  const calls = await mockCommunityApi(page);
  await page.goto(DETAIL_PATH);

  const comments = page.locator("#community-root .cm-comments");
  await expect(comments.getByRole("heading", { name: "Bình luận" })).toBeVisible();
  await expect(comments.getByText("Đăng nhập để bình luận.")).toBeVisible();
  await expect(comments.locator("textarea")).toHaveCount(0);

  await comments.getByRole("button", { name: "Đăng nhập bằng Google" }).click();
  await expect.poll(() => calls.find((call) => call.path === "/api/auth/sign-in/social")?.body).toEqual({
    provider: "google",
    callbackURL: expect.stringContaining(DETAIL_PATH),
    errorCallbackURL: expect.stringContaining(DETAIL_PATH),
  });
  await expect(page).toHaveURL(/#oauth-mock$/);
});

test("đăng nhập lại sau lỗi cũ: errorCallbackURL bỏ error/error_description, giữ tham số khác", async ({ page }) => {
  const calls = await mockCommunityApi(page);
  await page.goto(`${DETAIL_PATH}?error=other_error&error_description=cu&keep=1`);
  await page.locator("#community-root .cm-comments").getByRole("button", { name: "Đăng nhập bằng Google" }).click();
  await expect.poll(() => calls.find((call) => call.path === "/api/auth/sign-in/social")).toBeTruthy();
  const body = calls.find((call) => call.path === "/api/auth/sign-in/social").body;
  for (const value of [body.callbackURL, body.errorCallbackURL]) {
    expect(value).toContain("keep=1");
    expect(value).not.toContain("error");
  }
});

test("signed-in players post a comment and only same-language comments are listed", async ({ page }) => {
  const calls = await mockCommunityApi(page, {
    user: PLAYER,
    comments: [
      { id: "c1", body: "Đội này mạnh ở mùa đầu.", lang: "vi", createdAt: "2026-09-20T08:00:00.000Z", author: { id: "u2", name: "Tào Tháo", image: null }, canDelete: false },
      { id: "c2", body: "这个阵容很强", lang: "zh", createdAt: "2026-09-21T08:00:00.000Z", author: { id: "u3", name: "孙权", image: null }, canDelete: false },
    ],
  });
  await page.goto(DETAIL_PATH);

  const comments = page.locator("#community-root .cm-comments");
  await expect(comments.locator(".cm-comment")).toHaveCount(1);
  await expect(comments).toContainText("Đội này mạnh ở mùa đầu.");
  await expect(comments).not.toContainText("这个阵容很强");
  // Header nhận phiên từ trang cộng đồng: nút tài khoản thay cho nút đăng nhập.
  await expect(page.locator("#community-auth .cm-auth-toggle")).toHaveAttribute("aria-label", "Tài khoản: Lưu Bị");

  await comments.getByLabel("Viết bình luận").fill("Mình dùng đội này thắng liền 5 trận.");
  await comments.getByRole("button", { name: "Gửi bình luận" }).click();

  await expect(comments.locator(".cm-comment").first()).toContainText("Mình dùng đội này thắng liền 5 trận.");
  await expect(comments.locator(".cm-comment")).toHaveCount(2);
  await expect(comments.getByRole("status")).toHaveText("Đã đăng bình luận.");
  expect(calls.find((call) => call.method === "POST" && call.path === "/api/comments")?.body).toEqual({
    page: PAGE_KEY,
    lang: "vi",
    body: "Mình dùng đội này thắng liền 5 trận.",
  });
});

test("report stats render the trust panel from approved reports", async ({ page }) => {
  await mockCommunityApi(page, {
    stats: { total: 4, wins: 3, losses: 1, draws: 0, winRate: 0.75, topOpponents: [{ heroes: ["曹操", "司马懿"], count: 2, wins: 1 }] },
    reports: [{
      id: "r1", result: "win", allyHeroes: ["刘备"], enemyHeroes: ["曹操"], note: "Thắng sát nút", season: null, lang: "vi",
      imageUrl: "/api/reports/r1/image", createdAt: "2026-09-22T08:00:00.000Z", author: { id: "u2", name: "Tào Tháo", image: null },
    }],
  });
  await page.goto(DETAIL_PATH);

  const reports = page.locator("#community-root .cm-reports");
  await expect(reports.getByRole("heading", { name: "Chiến báo thực chiến" })).toBeVisible();
  const stat = (label) => reports.locator(".cm-stat").filter({ has: page.getByText(label, { exact: true }) });
  await expect(stat("Số trận").locator(".cm-stat-value")).toHaveText("4");
  await expect(stat("Tỉ lệ thắng").locator(".cm-stat-value")).toHaveText(/75\s?%/);
  await expect(stat("Tỉ lệ thắng").locator(".cm-stat-detail")).toHaveText("3 thắng · 1 thua · 0 hoà");
  await expect(reports.locator(".cm-opponent")).toHaveText(/曹操 · 司马懿\s*2 trận · thắng 1/);
  await expect(reports.locator(".cm-report")).toContainText("Thắng sát nút");
});

test("report submission goes from image to AI-prefilled confirmation to pending review", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: PLAYER });
  await page.goto(DETAIL_PATH);

  const reports = page.locator("#community-root .cm-reports");
  await reports.getByRole("button", { name: "Gửi chiến báo" }).click();
  await reports.getByLabel("Chọn ảnh kết quả trận").setInputFiles({ name: "tran.png", mimeType: "image/png", buffer: PNG_1X1 });

  await expect(reports.getByLabel("Kết quả")).toHaveValue("win");
  await expect(reports.getByLabel("Tướng phe ta")).toHaveValue("刘备, 关羽");
  await expect(reports.getByLabel("Tướng đối thủ (nếu thấy)")).toHaveValue("曹操");
  const analyze = calls.find((call) => call.path === "/api/reports/analyze");
  expect(analyze.contentType).toContain("multipart/form-data");

  await reports.getByLabel("Tướng đối thủ (nếu thấy)").fill("曹操, 司马懿");
  await reports.getByLabel("Ghi chú (không bắt buộc)").fill("Trận thành");
  await reports.getByRole("button", { name: "Gửi để duyệt" }).click();

  await expect(reports.getByText("Đã gửi — đang chờ duyệt")).toBeFocused();
  expect(calls.find((call) => call.method === "POST" && call.path === "/api/reports")?.body).toEqual({
    page: PAGE_KEY,
    lang: "vi",
    uploadId: "up-1",
    result: "win",
    allyHeroes: ["刘备", "关羽"],
    enemyHeroes: ["曹操", "司马懿"],
    note: "Trận thành",
  });
});

test("community section degrades to a short notice when the API is unavailable", async ({ page }) => {
  await page.route((url) => url.pathname.startsWith("/api/"), (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "feature_disabled_other", message: "x" } }) }));
  await page.goto(DETAIL_PATH);
  await expect(page.locator("#community-root .cm-notice")).toHaveText("Tính năng cộng đồng tạm thời không khả dụng. Vui lòng thử lại sau.");
  await expect(page.locator("#team-detail-root")).toHaveAttribute("aria-busy", "false");
});

test("admin approves a pending report through the API", async ({ page }) => {
  const calls = await mockCommunityApi(page, {
    user: ADMIN,
    adminReports: [{
      id: "r7", result: "loss", allyHeroes: ["刘备"], enemyHeroes: ["曹操"], note: null, season: null, lang: "vi",
      imageUrl: null, createdAt: "2026-09-25T08:00:00.000Z", author: { id: "u2", name: "Tào Tháo", image: null },
      page: PAGE_KEY, status: "pending", rejectReason: null,
    }],
  });
  await page.goto("/quan-tri/");

  const nav = page.getByRole("navigation", { name: "Khu quản trị" });
  const reportsLink = nav.getByRole("link", { name: "Duyệt chiến báo" });
  await expect(reportsLink).toHaveAttribute("aria-current", "page");
  // Badge số chờ duyệt lấy từ /api/admin/counts; duyệt xong thì đếm lại và badge ẩn khi về 0.
  await expect(reportsLink.locator(".adm-nav-count")).toHaveText("1, 1 chiến báo chờ duyệt");
  const panel = page.getByRole("region", { name: "Duyệt chiến báo" });
  await expect(panel.locator(".adm-report")).toHaveCount(1);
  await panel.getByRole("button", { name: "Duyệt", exact: true }).click();

  await expect.poll(() => calls.some((call) => call.method === "POST" && call.path === "/api/admin/reports/r7/approve")).toBe(true);
  await expect(panel.locator(".adm-report")).toHaveCount(0);
  await expect(panel.getByText("Không còn chiến báo nào chờ duyệt.")).toBeVisible();
  await expect(reportsLink.locator(".adm-nav-count")).toBeHidden();
});

test("admin: Back về URL không hash khôi phục khu chiến báo, Forward mở lại AI", async ({ page }) => {
  await mockCommunityApi(page, { user: ADMIN });
  await page.goto("/quan-tri/");
  const nav = page.getByRole("navigation", { name: "Khu quản trị" });
  const reportsLink = nav.getByRole("link", { name: "Duyệt chiến báo" });
  const aiLink = nav.getByRole("link", { name: "AI", exact: true });
  await expect(reportsLink).toHaveAttribute("aria-current", "page");
  await aiLink.click();
  await expect(page).toHaveURL(/#ai$/);
  await expect(page.getByRole("region", { name: "AI", exact: true })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/quan-tri\/$/);
  await expect(reportsLink).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Duyệt chiến báo" })).toBeVisible();
  await expect(page.getByRole("region", { name: "AI", exact: true })).toBeHidden();

  await page.goForward();
  await expect(page).toHaveURL(/#ai$/);
  await expect(aiLink).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "AI", exact: true })).toBeVisible();
});

test("admin: link bỏ qua tới nội dung không đổi khu đang mở", async ({ page }) => {
  await mockCommunityApi(page, { user: ADMIN });
  await page.goto("/quan-tri/#ai");
  const nav = page.getByRole("navigation", { name: "Khu quản trị" });
  const aiLink = nav.getByRole("link", { name: "AI", exact: true });
  await expect(aiLink).toHaveAttribute("aria-current", "page");

  await page.locator(".skip-link").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  await expect(aiLink).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "AI", exact: true })).toBeVisible();
  await expect(page.locator("#adm-title-reports")).not.toBeFocused();
});

test("admin mobile: tiêu đề bài dài không có dấu cách vẫn nằm trong thẻ và mở được trình soạn", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mockCommunityApi(page, { user: ADMIN });
  const title = "A".repeat(200);
  await page.route("**/api/admin/posts", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ items: [{
      id: "post-long-title", title, slug: "bai-tieu-de-dai", lang: "vi", status: "draft",
      updatedAt: "2026-10-15T10:00:00.000Z",
    }] }),
  }));
  await page.goto("/quan-tri/#bai-viet");
  const open = page.getByRole("button", { name: title, exact: true });
  await expect(open).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await open.click();
  await expect(page.getByRole("region", { name: "Bài viết", exact: true }).getByLabel("Tiêu đề", { exact: true })).toHaveValue(title);
});

test("admin mobile: hàng chip điều hướng tự cuộn, chip đang chọn không bị badge đẩy khuất, trang không tràn ngang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  // Có số chờ để badge hiện sau khi trang đã cuộn hàng chip: badge làm chip rộng ra.
  await mockCommunityApi(page, {
    user: ADMIN,
    adminReports: [{ id: "r1", status: "pending" }, { id: "r2", status: "pending" }],
    adminFeedback: [{ id: "f1", status: "new" }, { id: "f2", status: "new" }],
  });
  let releaseCounts;
  const countsReady = new Promise((resolve) => { releaseCounts = resolve; });
  await page.route("**/api/admin/counts", async (route) => {
    await countsReady;
    await route.fallback();
  });
  await page.goto("/quan-tri/#ai");
  const nav = page.getByRole("navigation", { name: "Khu quản trị" });
  const aiLink = nav.getByRole("link", { name: "AI", exact: true });
  await expect(aiLink).toHaveAttribute("aria-current", "page");
  await expect(aiLink).toBeInViewport({ ratio: 1 });
  await expect(nav.getByRole("link", { name: /^Góp ý/ }).locator(".adm-nav-count")).toBeHidden();
  releaseCounts();
  await expect(nav.getByRole("link", { name: /^Góp ý/ }).locator(".adm-nav-count")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(aiLink).toBeInViewport({ ratio: 1 });
});

/* ---------- Góp ý, sửa lỗi (nút ở footer) ---------- */

/** Stub Turnstile: widget cấp ngay token "fixture-token"; đếm số lần script được nạp. */
async function stubTurnstile(page) {
  const loads = { count: 0 };
  await page.route("https://challenges.cloudflare.com/**", (route) => {
    loads.count += 1;
    return route.fulfill({
      contentType: "application/javascript",
      body: "window.turnstile={render(box,o){o.callback('fixture-token');return 'w'},reset(){}};",
    });
  });
  return loads;
}

test("khách ẩn danh gửi góp ý qua Turnstile nạp khi mở hộp thoại", async ({ page }) => {
  const calls = await mockCommunityApi(page);
  const turnstile = await stubTurnstile(page);
  await page.goto("/doi-chuan/");

  const opener = page.locator(".site-footer [data-feedback-open]");
  await expect(opener).toHaveText(/Góp ý, sửa lỗi/);
  await expect(page.locator("script[src*='turnstile']")).toHaveCount(0);
  await opener.click();

  const dialog = page.getByRole("dialog", { name: "Góp ý, sửa lỗi" });
  await expect(dialog).toBeVisible();
  await expect(page.locator("script[src*='turnstile']")).toHaveCount(1);
  await expect(dialog.getByLabel("Loại")).toHaveValue("feature");
  await expect(dialog.getByLabel("Loại").locator("option")).toHaveText(["Đề xuất tính năng", "Báo cáo lỗi", "Thông tin sai", "Khác"]);

  await dialog.getByLabel("Loại").selectOption("bug");
  await dialog.getByLabel("Tiêu đề").fill("Bảng tướng không lọc được");
  await dialog.getByLabel("Nội dung").fill("Bấm lọc Ngụy thì danh sách trống.");
  await dialog.getByLabel(/Email/).fill("player@example.com");
  await dialog.getByRole("button", { name: "Gửi góp ý" }).click();

  await expect(dialog.getByRole("status")).toHaveText("Cảm ơn bạn! Góp ý đã được gửi.");
  const sent = calls.find((call) => call.method === "POST" && call.path === "/api/feedback");
  expect(sent.body).toEqual({
    kind: "bug",
    title: "Bảng tướng không lọc được",
    body: "Bấm lọc Ngụy thì danh sách trống.",
    email: "player@example.com",
    page: "/doi-chuan/",
    lang: "vi",
    turnstileToken: "fixture-token",
  });
  await expect(dialog.getByLabel("Tiêu đề")).toHaveValue("");
  expect(turnstile.count).toBe(1);

  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(opener).toBeFocused();
});

test("góp ý: thiếu tiêu đề/nội dung thì không gửi; lỗi 429 giữ nguyên nội dung đã nhập", async ({ page }) => {
  const calls = await mockCommunityApi(page, { feedbackStatus: 429 });
  await stubTurnstile(page);
  await page.goto("/doi-chuan/");
  await page.locator(".site-footer [data-feedback-open]").click();
  const dialog = page.getByRole("dialog", { name: "Góp ý, sửa lỗi" });

  await dialog.getByRole("button", { name: "Gửi góp ý" }).click();
  await expect(dialog.getByLabel("Tiêu đề")).toHaveAttribute("aria-invalid", "true");
  expect(calls.some((call) => call.path === "/api/feedback")).toBe(false);

  await dialog.getByLabel("Tiêu đề").fill("Sai chỉ số");
  await dialog.getByLabel("Nội dung").fill("Chỉ số Trí sai.");
  await dialog.getByRole("button", { name: "Gửi góp ý" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Bạn thao tác quá nhanh. Hãy thử lại sau ít phút.");
  await expect(dialog.getByLabel("Tiêu đề")).toHaveValue("Sai chỉ số");
});

test("người đã đăng nhập: email điền sẵn, không nạp Turnstile", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: { ...PLAYER, email: "luubi@example.com" } });
  const turnstile = await stubTurnstile(page);
  await page.goto("/zh/doi-chuan/");
  await page.locator(".site-footer [data-feedback-open]").click();
  const dialog = page.getByRole("dialog", { name: "意见反馈" });
  await expect(dialog.getByLabel(/邮箱/)).toHaveValue("luubi@example.com");

  await dialog.getByLabel("标题").fill("数据有误");
  await dialog.getByLabel("内容").fill("武将属性不对");
  await dialog.getByRole("button", { name: "提交反馈" }).click();
  await expect(dialog.getByRole("status")).toHaveText("感谢反馈！已成功提交。");
  const sent = calls.find((call) => call.method === "POST" && call.path === "/api/feedback");
  expect(sent.body).toEqual({ kind: "feature", title: "数据有误", body: "武将属性不对", email: "luubi@example.com", page: "/zh/doi-chuan/", lang: "zh" });
  expect(turnstile.count).toBe(0);
});

test("admin xem góp ý, lọc theo trạng thái và đánh dấu đã xử lý", async ({ page }) => {
  const calls = await mockCommunityApi(page, {
    user: ADMIN,
    adminFeedback: [
      { id: "f2", kind: "wrong_info", title: "Sai chỉ số", body: "Chỉ số Trí sai.", email: null, page: "/zh/tra-cuu/", lang: "zh", status: "new", createdAt: "2026-09-26T08:00:00.000Z", author: null },
      { id: "f1", kind: "bug", title: "Lỗi lọc", body: "Danh sách trống.", email: "player@example.com", page: "/doi-chuan/", lang: "vi", status: "done", createdAt: "2026-09-25T08:00:00.000Z", author: { id: "u2", name: "Tào Tháo" } },
    ],
  });
  // Link thẳng tới khu Góp ý bằng hash.
  await page.goto("/quan-tri/#gop-y");
  await expect(page.getByRole("navigation", { name: "Khu quản trị" }).getByRole("link", { name: "Góp ý" })).toHaveAttribute("aria-current", "page");
  const panel = page.getByRole("region", { name: "Góp ý", exact: true });

  await expect(panel.getByLabel("Trạng thái")).toHaveValue("new");
  await expect(panel.locator(".adm-filter-summary")).toHaveText("1 góp ý chưa xử lý · 1 đã xử lý");
  await expect(panel.locator(".cm-feedback-item")).toHaveCount(1);
  const item = panel.locator(".cm-feedback-item").first();
  await expect(item).toContainText("Sai chỉ số");
  await expect(item).toContainText("Thông tin sai");
  await expect(item.getByRole("link", { name: "/zh/tra-cuu/" })).toHaveAttribute("href", "/zh/tra-cuu/");
  // Góp ý ẩn danh ghi rõ "chưa đăng nhập": yêu cầu xoá chỉ xử lý theo user_id của phiên (#202).
  await expect(item.locator(".adm-author")).toHaveText("Ẩn danh (chưa đăng nhập)");
  await expect(item.locator(".adm-mail-note")).toHaveCount(0);

  await item.getByRole("button", { name: "Đánh dấu đã xử lý" }).click();
  await expect.poll(() => calls.find((call) => call.path === "/api/admin/feedback/f2/status")?.body).toEqual({ status: "done" });
  await expect(item.getByRole("button", { name: "Đánh dấu chưa xử lý" })).toBeVisible();
  await expect(panel.locator(".adm-filter-summary")).toHaveText("0 góp ý chưa xử lý · 2 đã xử lý");

  await panel.getByLabel("Trạng thái").selectOption("");
  await expect(panel.locator(".cm-feedback-item")).toHaveCount(2);
  const answered = panel.locator(".cm-feedback-item").nth(1);
  await expect(answered).toContainText("Tào Tháo");
  await expect(answered.locator(".adm-author")).toHaveText("Tào Tháo · Đã đăng nhập u2");
  await expect(answered.getByRole("link", { name: "player@example.com" })).toHaveAttribute("href", /^mailto:player@example\.com/);
  await expect(answered.locator(".adm-mail-note")).toHaveText("email tự khai, chưa xác minh");
});

test("admin cấu hình AI: thêm nhà cung cấp + model tự thêm, chuỗi riêng từng tính năng, lưu không lộ key", async ({ page }) => {
  const DEEPSEEK_LINK = { providerId: "deepseek", modelId: "deepseek-flash", effort: "off" };
  const group = { chain: [DEEPSEEK_LINK], timeoutMs: 45_000, budgetMs: 45_000 };
  const calls = await mockCommunityApi(page, {
    user: ADMIN,
    aiConfig: {
      providers: [
        { id: "deepseek", label: "DeepSeek", preset: "deepseek", endpoint: "https://api.deepseek.com/chat/completions", apiKey: "sk-old-secret-abcd", enabled: true, extraModels: [] },
      ],
      groups: { teamScan: group, rosterRecommend: group, explainSubstitute: group, battleReport: group },
    },
  });
  await page.goto("/quan-tri/");
  await page.getByRole("navigation", { name: "Khu quản trị" }).getByRole("link", { name: "AI", exact: true }).click();
  await expect(page).toHaveURL(/#ai$/);
  const panel = page.getByRole("region", { name: "AI", exact: true });
  const rows = panel.getByRole("list", { name: "Nhà cung cấp", exact: true }).locator(":scope > li");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("••••abcd");
  await expect(panel).toContainText("có hiệu lực trong khoảng 1 phút");
  await expect(panel.getByText("Chưa tính năng nào có mắt xích chạy được")).toBeHidden();
  const section = (id) => panel.locator(`[data-group="${id}"]`);
  await expect(section("battleReport")).toContainText("Chạy được");

  // Nhà cung cấp mới từ mẫu Zen + một model tự thêm (kiểu OpenAI, chỉ văn bản).
  await panel.getByRole("button", { name: "Thêm nhà cung cấp" }).click();
  await panel.getByLabel("Endpoint mẫu").selectOption("opencode-zen");
  await expect(panel.getByLabel("Endpoint", { exact: true })).toHaveValue("https://opencode.ai/zen/v1/chat/completions");
  await expect(panel.getByLabel("Nhãn")).toHaveValue("OpenCode Zen");
  await expect(panel.getByRole("list", { name: "Model sẵn có" })).toContainText("deepseek-v4.1-flash");
  await expect(panel.getByLabel("API key")).toHaveAttribute("type", "password");
  await panel.getByRole("button", { name: "Thêm model" }).click();
  await panel.getByLabel("Model id").fill("glm-5.3-flash");
  await panel.getByLabel("Kiểu tham số suy luận").selectOption("openai");
  await expect(panel.getByLabel("Vừa")).toBeChecked();
  await panel.getByRole("button", { name: "Xong" }).click();
  await expect(panel.getByRole("status")).toHaveText("Nhà cung cấp mới cần API key.");
  await panel.getByLabel("API key").fill("sk-zen-new-5678");
  await panel.getByRole("button", { name: "Xong" }).click();
  await expect(rows).toHaveCount(2);

  // Soi đội: thêm mắt xích Zen — nhóm đọc ảnh chỉ liệt kê model nhận ảnh.
  await section("teamScan").getByRole("button", { name: "Thêm mắt xích" }).click();
  const scanLink = section("teamScan").locator('[data-link="1"]');
  await scanLink.getByLabel("Nhà cung cấp").selectOption({ label: "OpenCode Zen" });
  await expect(scanLink.getByLabel("Model")).toHaveValue("deepseek-v4.1-flash");
  await expect(scanLink.getByLabel("Model").locator("option")).toHaveText(["deepseek-v4.1-flash"]);

  // Giải thích món bù: model văn bản của Zen, effort cao, đưa lên đầu; thời gian riêng.
  const explain = section("explainSubstitute");
  await explain.getByRole("button", { name: "Thêm mắt xích" }).click();
  const explainLink = explain.locator('[data-link="1"]');
  await explainLink.getByLabel("Nhà cung cấp").selectOption({ label: "OpenCode Zen" });
  await explainLink.getByLabel("Model").selectOption("glm-5.3-flash");
  await explainLink.getByLabel("Effort").selectOption({ label: "Cao" });
  await explain.getByRole("button", { name: "Đưa mắt xích 2 lên trên" }).click();
  await explain.getByLabel("Timeout mỗi lượt (giây)").fill("60");
  await explain.getByLabel("Trần tổng (giây)").fill("90");

  // Tắt DeepSeek: các nhóm chỉ còn DeepSeek báo chưa chạy được.
  await rows.first().getByRole("button", { name: "Tắt" }).click();
  await expect(section("battleReport")).toContainText("Chưa cấu hình");
  await expect(section("teamScan")).toContainText("Chạy được");

  // Trần tổng nhỏ hơn timeout -> chặn trước khi gửi. Khu có hai nút Lưu (đầu khu và thanh cuối), cùng một thao tác.
  await section("battleReport").getByLabel("Trần tổng (giây)").fill("10");
  await panel.getByRole("button", { name: "Lưu", exact: true }).first().click();
  await expect(panel.getByRole("status")).toContainText("trần tổng phải là số giây nguyên");
  expect(calls.some((call) => call.method === "PUT")).toBe(false);
  await section("battleReport").getByLabel("Trần tổng (giây)").fill("45");
  await panel.getByRole("button", { name: "Lưu", exact: true }).first().click();

  const zenId = expect.any(String);
  await expect.poll(() => calls.find((call) => call.method === "PUT")?.body).toEqual({
    providers: [
      { id: "deepseek", label: "DeepSeek", preset: "deepseek", endpoint: "https://api.deepseek.com/chat/completions", enabled: false, apiKey: "", extraModels: [] },
      {
        id: zenId,
        label: "OpenCode Zen",
        preset: "opencode-zen",
        endpoint: "https://opencode.ai/zen/v1/chat/completions",
        enabled: true,
        apiKey: "sk-zen-new-5678",
        extraModels: [{ modelId: "glm-5.3-flash", vision: false, effortStyle: "openai", efforts: ["none", "low", "medium", "high"] }],
      },
    ],
    groups: {
      teamScan: { ...group, chain: [DEEPSEEK_LINK, { providerId: zenId, modelId: "deepseek-v4.1-flash", effort: "off" }] },
      rosterRecommend: group,
      explainSubstitute: { chain: [{ providerId: zenId, modelId: "glm-5.3-flash", effort: "high" }, DEEPSEEK_LINK], timeoutMs: 60_000, budgetMs: 90_000 },
      battleReport: group,
    },
  });
  await expect(panel.getByRole("status")).toContainText("Đã lưu");
  await expect(rows.nth(1)).toContainText("••••5678");
  await expect(rows.first()).toContainText("••••abcd");
  await expect(panel).not.toContainText("sk-zen-new-5678");
});

/* ---------- Quản trị người dùng ---------- */

const adminNav = (page) => page.getByRole("navigation", { name: "Khu quản trị" });

test("kiểm duyệt viên: chỉ thấy khu được phép, #ai về khu đầu, không gọi API của root, email che không có mailto", async ({ page }) => {
  const calls = await mockCommunityApi(page, {
    user: MODERATOR,
    users: USER_ROWS().map((u) => ({ ...u, email: "lu***@example.com", emailMasked: true })),
    adminFeedback: [
      { id: "f1", kind: "bug", title: "Lỗi lọc", body: "Danh sách trống.", email: "pl***@example.com", emailMasked: true, page: "/doi-chuan/", lang: "vi", status: "new", createdAt: "2026-09-25T08:00:00.000Z", author: null },
    ],
  });
  await page.goto("/quan-tri/#ai");
  const nav = adminNav(page);
  await expect(page.locator("#community-admin-identity")).toContainText("Kiểm duyệt viên");
  for (const name of ["Duyệt chiến báo", "Bình luận", "Góp ý", "Soi đội", "Người dùng"]) {
    await expect(nav.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  for (const name of ["Bài viết", "Nhật ký"]) await expect(nav.getByRole("link", { name })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "AI", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Duyệt chiến báo" })).toHaveAttribute("aria-current", "page");

  // Hash khu bị cấm khi đổi trong trang cũng về khu đầu.
  await nav.getByRole("link", { name: "Góp ý" }).click();
  await expect(nav.getByRole("link", { name: /^Góp ý/ })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => { location.hash = "#bai-viet"; });
  await expect(nav.getByRole("link", { name: "Duyệt chiến báo" })).toHaveAttribute("aria-current", "page");

  await page.goto("/quan-tri/#gop-y");
  const feedback = page.getByRole("region", { name: "Góp ý", exact: true });
  await expect(feedback.locator(".cm-feedback-item")).toContainText("pl***@example.com");
  await expect(feedback.locator("a[href^='mailto:']")).toHaveCount(0);

  await nav.getByRole("link", { name: "Người dùng" }).click();
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await expect(panel.getByText("Tìm theo tên hoặc email đầy đủ")).toBeVisible();
  await expect(panel.locator(".adm-user").first()).toContainText("lu***@example.com");
  expect(calls.filter((call) => /^\/api\/admin\/(ai|posts|audit)/.test(call.path))).toEqual([]);
});

test("kiểm duyệt viên: chỉ bình luận canDelete có nút Xoá", async ({ page }) => {
  await mockCommunityApi(page, {
    user: MODERATOR,
    adminComments: [
      { id: "c1", body: "Bình luận của user thường", lang: "vi", page: "/doi-chuan/", createdAt: "2026-10-10T08:00:00.000Z", author: { id: "u1", name: "Lưu Bị", image: null }, canDelete: true },
      { id: "c2", body: "Bình luận của root", lang: "vi", page: "/doi-chuan/", createdAt: "2026-10-11T08:00:00.000Z", author: { id: "u9", name: "Quản trị", image: null }, canDelete: false },
    ],
  });
  await page.goto("/quan-tri/#binh-luan");
  const panel = page.getByRole("region", { name: "Bình luận", exact: true });
  await expect(panel.locator(".adm-comment", { hasText: "user thường" }).getByRole("button", { name: "Xoá" })).toBeVisible();
  await expect(panel.locator(".adm-comment", { hasText: "của root" })).toBeVisible();
  await expect(panel.locator(".adm-comment", { hasText: "của root" }).getByRole("button", { name: "Xoá" })).toHaveCount(0);
});

test("root: khu Người dùng liệt kê, lọc có debounce, dòng đủ thông tin", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS() });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  const rows = panel.locator(".adm-user");
  await expect(rows).toHaveCount(6);
  const tao = rows.filter({ hasText: "Tào Tháo" });
  await expect(tao).toContainText("caocao@example.com");
  await expect(tao).toContainText("Khoá đến");
  await expect(tao).toContainText("Chưa ghi nhận");
  await expect(rows.filter({ hasText: "Tôn Quyền" })).toContainText("Khoá vĩnh viễn");
  await expect(rows.filter({ hasText: "Gia Cát" })).toContainText("Đang xoá");
  await expect(rows.filter({ hasText: "Quan Vũ" })).toContainText("Kiểm duyệt viên");
  await expect(rows.first()).toContainText("3 bình luận");

  const before = calls.filter((call) => call.path === "/api/admin/users").length;
  await panel.getByLabel("Tìm kiếm").pressSequentially("tào", { delay: 20 });
  await expect(rows).toHaveCount(1);
  expect(calls.filter((call) => call.path === "/api/admin/users").length - before).toBe(1);
  expect(calls.filter((call) => call.path === "/api/admin/users").at(-1).search.get("q")).toBe("tào");
  await panel.getByLabel("Tìm kiếm").fill("");
  await expect(rows).toHaveCount(6);
  await panel.getByLabel("Vai trò").selectOption("moderator");
  await expect(rows).toHaveCount(1);
  await panel.getByLabel("Vai trò").selectOption("");
  const states = panel.getByRole("group", { name: "Trạng thái" });
  await states.getByRole("button", { name: "Đang bị khoá" }).click();
  await expect(rows).toHaveCount(2);
  await expect(states.getByRole("button", { name: "Đang bị khoá" })).toHaveAttribute("aria-pressed", "true");
  await expect(states.getByRole("button", { name: "Tất cả" })).toHaveAttribute("aria-pressed", "false");
  expect(calls.filter((call) => call.path === "/api/admin/users").at(-1).search.get("status")).toBe("banned");
});

test("root: khoá người dùng bắt buộc lý do, gửi {duration, reason}, rồi mở khoá", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS() });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await expect(panel.getByRole("heading", { name: "Lưu Bị" })).toBeVisible();
  await expect(panel).toContainText("Bình luận gần đây");
  await expect(panel.locator(".adm-user-detail")).not.toHaveText(/null/);
  await expect(panel.locator(".adm-user-detail")).toContainText("Đã duyệt");
  await expect(panel.locator(".adm-user-detail")).not.toContainText("approved");

  await panel.getByRole("button", { name: "Khoá…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Khoá tài khoản" });
  await expect(dialog.getByRole("radio")).toHaveCount(4);
  await expect(dialog.getByRole("radio", { name: "1 ngày" })).toBeChecked();
  await dialog.getByRole("button", { name: "Khoá 1 ngày" }).click();
  await expect(dialog.getByRole("alert")).toContainText("lý do");
  expect(calls.some((call) => call.path === "/api/admin/users/u1/ban")).toBe(false);

  await dialog.getByRole("radio", { name: "7 ngày" }).check();
  await dialog.getByLabel("Lý do").fill("Spam liên tục");
  await dialog.getByRole("button", { name: "Khoá 7 ngày" }).click();
  await expect.poll(() => calls.find((call) => call.path === "/api/admin/users/u1/ban")?.body).toEqual({ duration: "7d", reason: "Spam liên tục" });
  await expect(dialog).toBeHidden();
  await expect(panel.getByText("Đã khoá tài khoản.")).toBeVisible();
  // Đang khoá: không có nút Xoá, có gợi ý mở khoá trước.
  await expect(panel.getByRole("button", { name: /^Xoá tài khoản/ })).toHaveCount(0);
  await expect(panel).toContainText("Mở khoá trước");
  await expect(panel.locator(".adm-user-detail")).not.toHaveText(/null/);
  await panel.getByRole("button", { name: "Mở khoá", exact: true }).click();
  await expect.poll(() => calls.some((call) => call.path === "/api/admin/users/u1/unban")).toBe(true);
  await expect(panel.getByRole("button", { name: "Khoá…", exact: true })).toBeVisible();
});

test("root: cấp/thu quyền kiểm duyệt viên; không có nút trên root và chính mình", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS() });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await panel.getByRole("button", { name: "Cấp quyền kiểm duyệt viên" }).click();
  await expect.poll(() => calls.find((call) => call.path === "/api/admin/users/u1/role")?.body).toEqual({ role: "moderator" });
  await expect(panel.getByRole("button", { name: "Thu quyền kiểm duyệt viên" })).toBeVisible();
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();
  await panel.locator(".adm-user-open", { hasText: "Quản trị" }).click();
  await expect(panel.getByRole("heading", { name: "Quản trị" })).toBeVisible();
  await expect(panel.locator(".adm-user-actions button")).toHaveCount(0);
});

test("root: xoá tài khoản cần gõ đúng email; lỗi delete_incomplete cho thử xoá tiếp", async ({ page }) => {
  const calls = await mockCommunityApi(page, {
    user: ADMIN,
    users: USER_ROWS(),
    failures: { delete: [{ status: 502, code: "delete_incomplete", apply: (target) => { target.deleting = true; } }] },
  });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await panel.getByRole("button", { name: "Xoá tài khoản…" }).click();
  const dialog = page.getByRole("dialog", { name: "Xoá tài khoản" });
  const confirm = dialog.getByRole("button", { name: "Xoá vĩnh viễn" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Nhập lại email để xác nhận").fill("sai@example.com");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Nhập lại email để xác nhận").fill("LUUBI@example.com");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect.poll(() => calls.find((call) => call.method === "DELETE")?.body).toEqual({ confirmEmail: "LUUBI@example.com" });
  await expect(panel.getByRole("alert").or(panel.getByRole("status")).filter({ hasText: "Xoá chưa hoàn tất" })).toBeVisible();

  // Chi tiết được tải lại: đang xoá -> chỉ còn "Thử xoá tiếp", các thao tác khác bị tắt.
  const resume = panel.getByRole("button", { name: "Thử xoá tiếp" });
  await expect(resume).toBeVisible();
  await expect(panel.getByRole("button", { name: "Khoá…", exact: true })).toHaveCount(0);
  await resume.click();
  await page.getByRole("dialog", { name: "Thử xoá tiếp" }).getByLabel("Nhập lại email để xác nhận").fill("luubi@example.com");
  await page.getByRole("dialog", { name: "Thử xoá tiếp" }).getByRole("button", { name: "Xoá vĩnh viễn" }).click();
  await expect.poll(() => calls.filter((call) => call.method === "DELETE").length).toBe(2);
  await expect(panel.getByText("Đã xoá tài khoản.")).toBeVisible();
  await expect(panel.locator(".adm-user")).toHaveCount(5);
});

test("kiểm duyệt viên: không thao tác trên KDV khác, root; không đè khoá của root; lỗi 403/409 dịch theo code", async ({ page }) => {
  const users = USER_ROWS().map((u) => ({ ...u, email: "x***@example.com", emailMasked: true }));
  await mockCommunityApi(page, {
    user: MODERATOR,
    users,
    failures: { ban: [{ status: 403, code: "forbidden" }, { status: 409, code: "user_deleting" }] },
  });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  const actions = panel.locator(".adm-user-actions button");

  await panel.locator(".adm-user-open", { hasText: "Quan Vũ" }).click();
  await expect(actions).toHaveCount(0);
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();
  await panel.locator(".adm-user-open", { hasText: "Quản trị" }).click();
  await expect(actions).toHaveCount(0);
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();
  // Tào Tháo bị root khoá: KDV không mở khoá được. Tôn Quyền bị KDV khoá: mở khoá được.
  await panel.locator(".adm-user-open", { hasText: "Tào Tháo" }).click();
  await expect(panel.getByRole("button", { name: "Mở khoá", exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();
  await panel.locator(".adm-user-open", { hasText: "Tôn Quyền" }).click();
  await expect(panel.getByRole("button", { name: "Mở khoá", exact: true })).toBeVisible();
  await expect(panel.locator(".adm-user-detail")).not.toHaveText(/null/);
  await expect(panel.getByRole("button", { name: /^Xoá tài khoản/ })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /kiểm duyệt viên$/ })).toHaveCount(0);
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();

  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  for (const [reason, message] of [["a", "Bạn không có quyền thao tác trên tài khoản này."], ["b", "Tài khoản đang được xoá; chưa thể thao tác."]]) {
    await panel.getByRole("button", { name: "Khoá…", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Khoá tài khoản" });
    await dialog.getByLabel("Lý do").fill(reason);
    await dialog.getByRole("button", { name: "Khoá 1 ngày" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(message);
    await dialog.getByRole("button", { name: "Huỷ" }).click();
  }
});

test("root: Nhật ký hiển thị nhãn hành động, badge trạng thái, deploy chưa rõ; lọc theo hành động", async ({ page }) => {
  const calls = await mockCommunityApi(page, { user: ADMIN, auditItems: AUDIT_ROWS() });
  await page.goto("/quan-tri/");
  await adminNav(page).getByRole("link", { name: "Nhật ký" }).click();
  await expect(page).toHaveURL(/#nhat-ky$/);
  const panel = page.getByRole("region", { name: "Nhật ký", exact: true });
  const rows = panel.locator(".adm-audit");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Khoá tài khoản");
  await expect(rows.nth(0)).toContainText("Spam quảng cáo");
  await expect(rows.nth(0)).toContainText("Đối tượng: người dùng · Tào Tháo");
  await expect(rows.nth(0)).not.toContainText("user ·");
  await expect(rows.nth(0).locator(".cm-badge[data-status]")).toHaveText("Thành công");
  await expect(rows.nth(1).locator(".cm-badge[data-status]")).toHaveText("Một phần");
  await expect(rows.nth(2)).toContainText("chưa rõ kết quả deploy");
  await panel.getByLabel("Hành động").selectOption("user.ban");
  await expect(rows).toHaveCount(1);
  expect(calls.filter((call) => call.path === "/api/admin/audit").at(-1).search.get("action")).toBe("user.ban");
});

test("/zh/quan-tri/: nhãn tiếng Trung cho khu Người dùng và danh tính", async ({ page }) => {
  await mockCommunityApi(page, { user: MODERATOR, users: USER_ROWS().map((u) => ({ ...u, email: "x***@example.com", emailMasked: true })) });
  await page.goto("/zh/quan-tri/#nguoi-dung");
  await expect(page.locator("#community-admin-identity")).toContainText("版主");
  const nav = page.getByRole("navigation", { name: "管理区域" });
  await expect(nav.getByRole("link", { name: "用户" })).toHaveAttribute("aria-current", "page");
  const panel = page.getByRole("region", { name: "用户", exact: true });
  await expect(panel.getByLabel("搜索")).toBeVisible();
  // Tìm kiếm và Vai trò cùng hàng; chip Trạng thái xuống hàng riêng như artboard.
  const tops = await Promise.all(["搜索", "角色"].map(async (name) => (await panel.getByLabel(name, { exact: true }).boundingBox()).y));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
  await expect(panel.getByRole("group", { name: "状态" }).getByRole("button", { name: "已封禁" })).toBeVisible();
  await expect(panel.getByLabel("角色")).toBeVisible();
  await expect(panel.locator(".adm-user").first()).toContainText("x***@example.com");
});

test("admin mobile: khu Người dùng và hộp thoại khoá không tràn ngang ở 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS(), auditItems: AUDIT_ROWS() });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await expect(panel.locator(".adm-user")).toHaveCount(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await panel.getByRole("button", { name: "Khoá…", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Khoá tài khoản" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
  await adminNav(page).getByRole("link", { name: "Nhật ký" }).click();
  await expect(page.getByRole("region", { name: "Nhật ký", exact: true }).locator(".adm-audit")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

/* ---------- Thông báo bị khoá ---------- */

test("đăng nhập bị chặn: thông báo lấy lý do từ /api/ban-notice, URL được dọn, tham số khác giữ nguyên", async ({ page }) => {
  const calls = await mockCommunityApi(page, { banNotice: { status: 200, body: { until: "2099-01-01T00:00:00.000Z", reason: "Spam quảng cáo", deleting: false } } });
  await page.goto(`${DETAIL_PATH}?error=ACCOUNT_BANNED&error_description=tok%2Fen%3D&keep=1#oauth-x`);
  const notice = page.locator("#community-auth").getByRole("alert");
  await expect(notice).toContainText("Tài khoản đã bị khoá đến");
  await expect(notice).toContainText("Lý do: Spam quảng cáo");
  expect(calls.find((call) => call.path === "/api/ban-notice").search.get("token")).toBe("tok/en=");
  const url = new URL(page.url());
  expect(url.searchParams.has("error")).toBe(false);
  expect(url.searchParams.has("error_description")).toBe(false);
  expect(url.searchParams.get("keep")).toBe("1");
  expect(url.hash).toBe("#oauth-x");
  // Desktop: nút × cùng hàng với chữ, nằm ở góc phải, không rơi xuống dòng riêng.
  const close = page.getByRole("button", { name: "Đóng thông báo" });
  const [textBox, closeBox] = [await notice.boundingBox(), await close.boundingBox()];
  expect(closeBox.y).toBeLessThan(textBox.y + textBox.height);
  expect(closeBox.x).toBeGreaterThanOrEqual(textBox.x + textBox.width);
  await close.click();
  await expect(notice).toHaveCount(0);
});

test("thông báo khoá vĩnh viễn và đang xoá", async ({ page }) => {
  await mockCommunityApi(page, { banNotice: { status: 200, body: { until: null, reason: "Quấy rối", deleting: false } } });
  await page.goto(`${DETAIL_PATH}?error=ACCOUNT_BANNED&error_description=tok`);
  await expect(page.locator("#community-auth").getByRole("alert")).toContainText("Tài khoản đã bị khoá vĩnh viễn");
  await expect(page.locator("#community-auth").getByRole("alert")).toContainText("Lý do: Quấy rối");

  await mockCommunityApi(page, { banNotice: { status: 200, body: { until: null, reason: null, deleting: true } } });
  await page.goto(`${DETAIL_PATH}?error=ACCOUNT_UNAVAILABLE&error_description=tok2`);
  await expect(page.locator("#community-auth").getByRole("alert")).toHaveText("Tài khoản đang được xoá.");
});

test("thông báo khoá giả mạo qua URL: 404 thì chỉ hiện câu cố định, không hiện chữ từ URL", async ({ page }) => {
  await mockCommunityApi(page);
  await page.goto(`${DETAIL_PATH}?error=ACCOUNT_BANNED&error_description=${encodeURIComponent("Bạn bị khoá bởi http://evil.example")}`);
  const notice = page.locator("#community-auth").getByRole("alert");
  await expect(notice).toHaveText("Không đăng nhập được. Thử lại sau.");
  await expect(page.locator("body")).not.toContainText("evil.example");
  expect(new URL(page.url()).searchParams.has("error_description")).toBe(false);
});

test("thông báo khoá còn nguyên khi header vẽ lại sau khi hỏi phiên", async ({ page }) => {
  await mockCommunityApi(page, { banNotice: { status: 200, body: { until: null, reason: "Spam", deleting: false } } });
  await page.addInitScript(() => localStorage.setItem("tqccl:community-session", "1"));
  await page.goto(`${DETAIL_PATH}?error=ACCOUNT_BANNED&error_description=tok`);
  await expect(page.locator("#community-auth").getByRole("alert")).toContainText("Lý do: Spam");
  await expect(page.locator("#community-auth .cm-auth-login")).toBeVisible();
});

test("mã lỗi OAuth khác không chạm vào URL và không gọi /api/ban-notice", async ({ page }) => {
  const calls = await mockCommunityApi(page);
  await page.goto(`${DETAIL_PATH}?error=access_denied&error_description=x`);
  await expect(page.locator("#community-auth .cm-auth-login")).toBeVisible();
  expect(calls.some((call) => call.path === "/api/ban-notice")).toBe(false);
  expect(new URL(page.url()).searchParams.get("error")).toBe("access_denied");
});

/* ---------- Race: phản hồi đến muộn ---------- */

test("phản hồi muộn của thao tác trên A không ghi đè chi tiết của B đang chọn", async ({ page }) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS(), gates: { role: gate } });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await panel.getByRole("button", { name: "Cấp quyền kiểm duyệt viên" }).click();
  await expect.poll(() => calls.some((call) => call.path === "/api/admin/users/u1/role")).toBe(true);
  await panel.getByRole("button", { name: "Quay lại danh sách" }).click();
  await panel.locator(".adm-user-open", { hasText: "Tào Tháo" }).click();
  await expect(panel.getByRole("heading", { name: "Tào Tháo" })).toBeVisible();
  const detailGets = () => calls.filter((call) => call.method === "GET" && call.path === "/api/admin/users/u1").length;
  const before = detailGets();
  release();
  await expect.poll(() => calls.some((call) => call.path === "/api/admin/users/u1/role")).toBe(true);
  await page.waitForTimeout(300);
  await expect(panel.getByRole("heading", { name: "Tào Tháo" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Lưu Bị" })).toHaveCount(0);
  expect(detailGets()).toBe(before);
  await expect(panel.getByText("Đã cấp quyền kiểm duyệt viên.")).toHaveCount(0);
});

test("hộp thoại xoá: sửa email khi DELETE đang chạy không gửi lần hai", async ({ page }) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = await mockCommunityApi(page, { user: ADMIN, users: USER_ROWS(), gates: { delete: gate } });
  await page.goto("/quan-tri/#nguoi-dung");
  const panel = page.getByRole("region", { name: "Người dùng", exact: true });
  await panel.locator(".adm-user-open", { hasText: "Lưu Bị" }).click();
  await panel.getByRole("button", { name: "Xoá tài khoản…" }).click();
  const dialog = page.getByRole("dialog", { name: "Xoá tài khoản" });
  const email = dialog.getByLabel("Nhập lại email để xác nhận");
  const confirm = dialog.getByRole("button", { name: "Xoá vĩnh viễn" });
  await email.fill("luubi@example.com");
  await confirm.click();
  await expect.poll(() => calls.filter((call) => call.method === "DELETE").length).toBe(1);
  await expect(confirm).toBeDisabled();
  await email.fill("luubi@example.co");
  await email.fill("luubi@example.com");
  await expect(confirm).toBeDisabled();
  await confirm.click({ force: true });
  await email.press("Enter");
  release();
  await expect(panel.getByText("Đã xoá tài khoản.")).toBeVisible();
  expect(calls.filter((call) => call.method === "DELETE").length).toBe(1);
});
