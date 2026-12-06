/**
 * 核心链路 E2E：注册 → 发起议题 → 发表论证 → 认同 → 举报。
 * 每次运行用时间戳用户名，可重复跑（共享 .pglite-e2e 数据库）。
 */
import { test, expect } from "@playwright/test";

const run = Date.now().toString(36);
const username = `e2e${run}`;
const password = "e2e-password-1";
const topicTitle = `E2E 议题 ${run}`;
const argumentBody = `这是 E2E 写下的正方论证 ${run}。`;

test("核心链路：注册 → 发议题 → 发言 → 认同 → 举报", async ({ page }) => {
  // ── 注册 ──────────────────────────────────────────────
  await page.goto("/login");
  await page.getByRole("button", { name: /注册 · Register/ }).click();
  await page.getByPlaceholder(/用户名 Username/).fill(username);
  await page.getByPlaceholder(/密码 Password/).fill(password);
  await page.getByRole("button", { name: /创建账号/ }).click();
  await expect(page).toHaveURL("/");
  // 导航栏出现用户菜单（头像旁用户名）
  await expect(page.getByText(username)).toBeVisible();

  // ── 发起议题 ──────────────────────────────────────────
  await page.goto("/new");
  await page.getByPlaceholder(/例如：人工智能/).fill(topicTitle);
  await page.getByPlaceholder(/补充背景/).fill("E2E 背景补充");
  await page.getByRole("button", { name: /发布议题/ }).click();
  await expect(page).toHaveURL(/\/topic\/\d+$/);
  await expect(page.getByRole("heading", { name: topicTitle })).toBeVisible();

  // ── 发表论证 ──────────────────────────────────────────
  await page.getByPlaceholder(/写下你的论证/).fill(argumentBody);
  await page.getByRole("button", { name: /发表论证/ }).click();
  await expect(page.getByText(argumentBody)).toBeVisible();

  // ── 认同（SealButton）─────────────────────────────────
  const seal = page.getByRole("button", { name: /认同/ }).first();
  await seal.click();
  await expect(
    page.getByRole("button", { name: /已认同/ }).first()
  ).toBeVisible();

  // ── 举报 ──────────────────────────────────────────────
  await page
    .getByRole("button", { name: /^举报$/ })
    .first()
    .click();
  await page.getByPlaceholder(/违规招揽/).fill("E2E 举报测试");
  await page.getByRole("button", { name: /提交举报/ }).click();
  await expect(page.getByText(/已提交，管理员会尽快处理/)).toBeVisible();
});

test("未登录访问 /new 跳回登录页，注册后回跳 /new", async ({ page }) => {
  await page.goto("/new");
  // 跳转登录页并携带回跳参数
  await expect(page).toHaveURL(/\/login\?redirect=%2Fnew/);

  // 在登录页直接注册，成功后应回跳到 /new 而非首页
  await page.getByRole("button", { name: /注册 · Register/ }).click();
  await page.getByPlaceholder(/用户名 Username/).fill(`e2eredirect${run}`);
  await page.getByPlaceholder(/密码 Password/).fill(password);
  await page.getByRole("button", { name: /创建账号/ }).click();
  await expect(page).toHaveURL(/\/new$/);
});
