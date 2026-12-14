import { expect, test, type Page } from "@playwright/test";

const hydrated = (page: Page) => page.waitForLoadState("networkidle");

test("search palette: focus trap, Escape, focus returns to the trigger", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  const trigger = page.getByRole("button", { name: "Qidirish" });
  const dialog = page.getByRole("dialog", { name: "Qidiruv" });
  // under parallel dev-server load the first click can land before hydration
  await expect(async () => {
    if (!(await dialog.isVisible())) await trigger.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(dialog.getByRole("combobox")).toBeFocused();
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("catalog: Enter in the price range applies both bounds", async ({ page }) => {
  await page.goto("/catalog");
  await hydrated(page);
  await page.getByLabel("Minimal narx").fill("100000");
  await page.getByLabel("Maksimal narx").fill("500000");
  await page.getByLabel("Maksimal narx").press("Enter");
  // the URL changes when the (server-rendered) results arrive
  await expect(page).toHaveURL(/min=100000.*max=500000|max=500000.*min=100000/, { timeout: 20_000 });
});

test("admin product form keeps the input when the server rejects it", async ({ page }) => {
  await page.goto("/login");
  await hydrated(page);
  await page.getByLabel("Email").fill("admin@bozor.uz");
  await page.getByLabel("Parol", { exact: true }).fill("admin12345");
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page).toHaveURL(/\/admin/, { timeout: 30_000 });

  await page.goto("/admin/products/new");
  await hydrated(page);
  await page.locator("input[name=name]").fill("Saqlanadigan nom");
  await page.locator("input[name=brand]").fill("Sinov");
  await page.locator("select[name=categoryId]").selectOption({ index: 1 });
  await page.locator("textarea[name=description]").fill("Server rad etadigan rasm havolasi bilan.");
  await page.locator("input[name=price]").fill("100000");
  await page.locator("textarea[name=images]").fill("https://example.com/not-allowed.jpg");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(page.locator(".text-anor").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("input[name=name]")).toHaveValue("Saqlanadigan nom");
});
