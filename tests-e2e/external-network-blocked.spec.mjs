import { test, expect } from "@playwright/test";

// E2E không phụ thuộc mạng ngoài (playwright.config.mjs chặn mọi host ngoài 127.0.0.1/localhost). Hồ sơ tướng ở 390px tải ảnh
// tướng từ image.aligames.com / cloud.lingxigames.com: mọi request ra host ngoài phải lỗi ngay vì không phân giải được, không
// request nào tải xong hay còn treo, và `page.goto` (chờ `load`) không phụ thuộc host ngoài có phản hồi hay không.
test("không request nào ra mạng ngoài: ảnh tướng từ host ngoài lỗi ngay, không tải xong, không treo", async ({ page }) => {
  const pending = new Set();
  const finished = [];
  const failed = [];
  const external = (request) => !["127.0.0.1", "localhost"].includes(new URL(request.url()).hostname);
  page.on("request", (request) => { if (external(request)) pending.add(request); });
  page.on("requestfinished", (request) => {
    if (!external(request)) return;
    pending.delete(request);
    finished.push(request.url());
  });
  page.on("requestfailed", (request) => {
    if (!external(request)) return;
    pending.delete(request);
    failed.push([request.url(), request.failure()?.errorText]);
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tra-cuu/tuong/?id=hero%3Asp-lu-mong");
  await expect(page.locator('body[data-boot="ready"]')).toBeAttached();
  await expect(page.getByRole("dialog")).toBeVisible();

  // Ảnh tướng đầu danh sách nằm trong khung nhìn nên trang có thử tải từ host ngoài; mọi request đó phải đã kết thúc.
  await expect.poll(() => failed.length + finished.length, "trang phải thử tải ảnh từ host ngoài").toBeGreaterThan(0);
  await expect.poll(() => [...pending].map((request) => request.url()), "request ra host ngoài còn treo").toEqual([]);
  expect(finished, "request ra host ngoài đã tải xong").toEqual([]);
  for (const [url, errorText] of failed) expect(errorText, url).toBe("net::ERR_NAME_NOT_RESOLVED");
});
