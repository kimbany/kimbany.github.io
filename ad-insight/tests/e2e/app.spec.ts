import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const PAGES = ["dashboard", "today", "agency", "ai", "alerts", "sales", "products", "profitability", "costs", "ads", "sa", "gfa", "search-terms", "simulation", "events", "traffic", "competitors", "reports", "data", "settings"];

test("로그인 안 하면 로그인 화면으로", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  const r = await page.request.get("/api/imports");
  expect(r.status()).toBe(401);
});

test("모든 메뉴가 열리고 NaN · Infinity 가 보이지 않음", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  for (const p of PAGES) {
    const res = await page.goto(`/${p}`);
    expect(res?.status(), p).toBe(200);
    const text = await page.locator("main").innerText();
    expect(text, p).not.toMatch(/NaN|Infinity|undefined/);
  }
  expect(errors).toEqual([]);
});

test("대행사 샘플 문구 검증 → 과장 · 질문 정리", async ({ page }) => {
  await login(page);
  await page.goto("/agency");
  await page.click("text=샘플 문구 불러오기");
  await page.click('button:has-text("검증하기")');
  await page.waitForURL(/\/agency\/.+/);
  const text = await page.locator("main").innerText();
  expect(text).toContain("실제보다 좋게 해석");
  expect(text).toContain("대행사");
  expect(text).not.toMatch(/NaN|Infinity/);
});

test("AI 비서: 키가 없으면 규칙 기반으로 답함", async ({ page }) => {
  await login(page);
  await page.goto("/ai");
  await page.click("text=광고비가 가장 많이 낭비된 곳은?");
  await expect(page.getByText("규칙 기반 답변 (AI 키 없음)").or(page.getByText("AI 답변"))).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("chat-log")).toContainText("샤인머스켓");
});

test("엑셀 · CSV 업로드: 미리보기(오류 · 합계 줄 표시) → 저장 → 취소", async ({ page }) => {
  await login(page);
  await page.goto("/data");
  await page.selectOption("#ub", "monfruit");
  await page.selectOption("#ut", "STORE_DAILY");
  const csv = `일자,결제금액,환불금액,결제건수,유입수\n2026.11.02,"120,000",0,4,150\n2026.11.03,"=1+1",0,3,120\n2026.11.04,90000,10000,3,100\n합계,210000,10000,7,370\n`;
  await page.setInputFiles("#uf", { name: `e2e-${Date.now()}.csv`, mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.click("text=1. 미리보기");
  const pv = page.getByTestId("upload-preview");
  await expect(pv).toContainText("저장 가능 2줄");
  await expect(pv).toContainText("오류 1줄");
  await expect(pv).toContainText("합계 줄 1개 건너뜀");
  await page.click("text=3. 저장하기");
  await expect(page.getByText("2줄을 저장했어요")).toBeVisible();
  const row = page.getByTestId("import-history").locator("tr", { hasText: "e2e-" }).first();
  await row.getByRole("button", { name: "취소" }).click();
  await expect(page.getByTestId("import-history").locator("tr", { hasText: "e2e-" }).first()).toContainText("취소됨");
});

test("API 인증정보는 암호화 저장되고 화면에 비밀키가 보이지 않음", async ({ page }) => {
  await login(page);
  await page.goto("/settings");
  const secret = `secret-${Date.now()}-zzzz`;
  await page.selectOption("#cb", "monfruit");
  await page.fill("#c1", "998877");
  await page.fill("#c2", "e2e-api-key-12345");
  await page.fill("#c3", secret);
  await page.click("text=암호화해서 저장");
  await expect(page.getByText("암호화해서 저장했어요")).toBeVisible();
  await page.reload();
  const html = await page.content();
  expect(html).not.toContain(secret);
  expect(html).not.toContain("e2e-api-key-12345");
  // 정리
  const row = page.locator("tr", { hasText: "검색광고 API" }).filter({ hasText: "몽프루이" }).first();
  await row.getByRole("button", { name: "삭제" }).click();
  await expect(page.locator("tr", { hasText: "검색광고 API" }).filter({ hasText: "몽프루이" })).toHaveCount(0);
});

test("알림 점검 → 알림 생성 · 확인 처리", async ({ page }) => {
  await login(page);
  await page.goto("/alerts?show=all");
  await page.goto("/alerts");
  await page.click("text=지금 점검하기");
  await expect(page.getByText(/새 알림/)).toBeVisible({ timeout: 60_000 });
  await page.goto("/alerts?show=all");
  await expect(page.getByTestId("alert-list")).toContainText("광고");
});

test("상태 확인", async ({ request }) => {
  const r = await request.get("/api/health");
  expect((await r.json()).ok).toBe(true);
});
