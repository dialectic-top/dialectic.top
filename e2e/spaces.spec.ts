/**
 * 空间 S1 E2E（docs/space-model-design.md 出口标准）：
 * 创建公开空间并发题（Home 聚合可见）；创建密码空间发题——
 * 非成员只见门禁页，密码准入后内容开闸，且不进 Home 聚合。
 */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const run = Date.now().toString(36);
const password = "e2e-password-1";

async function register(page: Page, username: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: /注册 · Register/ }).click();
  await page.getByPlaceholder(/用户名 Username/).fill(username);
  await page.getByPlaceholder(/密码 Password/).fill(password);
  await page.locator("form").getByRole("button").click();
  await expect(page).toHaveURL("/");
}

async function signOut(page: Page, username: string) {
  await page.getByRole("button", { name: username }).click();
  await page.getByRole("menuitem", { name: "退出" }).click();
  // 退出成功后跳 /login（先经 invalidate 刷新，给足余量）
  await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
}

test("空间 S1：建空间发题 + 密码门准入 + 聚合隔离", async ({ page }) => {
  test.setTimeout(120_000);
  const alice = `spcalice${run}`;
  const bob = `spcbob${run}`;
  const publicSlug = `pub-${run}`;
  const secretSlug = `sec-${run}`;
  const publicTopic = `空间议题 ${run}`;
  const secretTopic = `秘密议题 ${run}`;

  // ── Alice：建公开空间并发题 ──────────────────────────────
  await register(page, alice);
  await page.goto("/s/new");
  await page.getByPlaceholder(/philosophy-club/).fill(publicSlug);
  await page.getByPlaceholder(/哲学俱乐部/).fill(`公开空间 ${run}`);
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await expect(page).toHaveURL(`/s/${publicSlug}`);

  await page.getByRole("link", { name: "在本空间发题" }).click();
  await expect(page).toHaveURL(/\/new\?space=/);
  await page.getByPlaceholder(/例如：人工智能/).fill(publicTopic);
  await page.getByRole("button", { name: /发布议题/ }).click();
  await expect(page).toHaveURL(/\/topic\/\d+$/);

  await page.goto(`/s/${publicSlug}`);
  await expect(page.getByText(publicTopic)).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(publicTopic)).toBeVisible();

  // ── Alice：建密码空间并发题 ──────────────────────────────
  await page.goto("/s/new");
  await page.getByPlaceholder(/philosophy-club/).fill(secretSlug);
  await page.getByPlaceholder(/哲学俱乐部/).fill(`秘密空间 ${run}`);
  await page.getByPlaceholder(/至少 4 位/).fill("door-1234");
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await expect(page).toHaveURL(`/s/${secretSlug}`);

  await page.getByRole("link", { name: "在本空间发题" }).click();
  await page.getByPlaceholder(/例如：人工智能/).fill(secretTopic);
  await page.getByRole("button", { name: /发布议题/ }).click();
  await expect(page).toHaveURL(/\/topic\/\d+$/);

  // 先离开密码空间议题页再退出：退出后该页查询即刻 404，
  // invalidate 会等 404 重试退避跑完才跳转 /login，拖慢退出流程
  await page.goto("/");
  await signOut(page, alice);

  // ── Bob：门禁页 → 错密码 → 对密码 → 内容开闸 ─────────────
  await register(page, bob);
  await page.goto(`/s/${secretSlug}`);
  await expect(page.getByText("此空间需要准入密码")).toBeVisible();
  await page.getByPlaceholder("空间密码").fill("wrong-pass");
  await page.getByRole("button", { name: "进入" }).click();
  await expect(page.getByText(/Wrong password/)).toBeVisible();
  await page.getByPlaceholder("空间密码").fill("door-1234");
  await page.getByRole("button", { name: "进入" }).click();
  await expect(page.getByText(secretTopic)).toBeVisible();

  // Home 聚合不出现密码空间议题
  await page.goto("/");
  await expect(page.getByText(secretTopic)).toHaveCount(0);
});
