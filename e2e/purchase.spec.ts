import { expect, test } from "@playwright/test";

// Places a real order in the local dev database (demo user, cash on delivery).
test("katalog → savat → kirish → checkout → buyurtma", async ({ page }) => {
  await page.goto("/catalog");
  await page.waitForLoadState("networkidle");
  const card = page.locator("article").filter({ has: page.getByRole("button", { name: "Savatga qo'shish" }) }).first();
  await card.getByRole("button", { name: "Savatga qo'shish" }).click();
  await expect(page.locator("[data-cart-target]")).toContainText("1");

  await page.goto("/cart");
  await page.getByRole("link", { name: "Rasmiylashtirish" }).click();

  await expect(page).toHaveURL(/\/login\?next=%2Fcheckout/, { timeout: 30_000 }); // dev server compiles /login on first hit
  await page.waitForLoadState("networkidle"); // fill only after hydration, or React resets the inputs
  await page.getByLabel("Email").fill("demo@bozor.uz");
  await page.getByLabel("Parol", { exact: true }).fill("demo12345");
  await page.getByRole("button", { name: "Kirish" }).click();

  await expect(page).toHaveURL(/\/checkout/, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  const next = page.getByRole("button", { name: "Davom etish" });
  await next.click();
  await expect(page.locator("[aria-current=step]")).toContainText("Yetkazish");
  await expect(next).toHaveCount(1); // previous step finished its exit animation
  await next.click();
  await page.getByRole("radio", { name: /Qabul qilganda/ }).click();
  await page.getByRole("button", { name: "Buyurtma berish" }).click();

  await expect(page).toHaveURL(/\/order\/.+\?new=1/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
