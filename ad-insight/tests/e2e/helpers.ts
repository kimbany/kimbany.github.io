import type { Page } from "@playwright/test";

export async function login(page: Page) {
  await page.goto("/login");
  await page.fill("#email", process.env.ADMIN_EMAIL ?? "admin@example.com");
  await page.fill("#password", process.env.ADMIN_PASSWORD ?? "demo1234!");
  await page.click('button:has-text("로그인")');
  await page.waitForURL("**/dashboard");
}
