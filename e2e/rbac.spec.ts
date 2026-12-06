/**
 * RBAC E2E（docs/rbac-design.md P2 出口标准）：
 * 站长注册即 admin（webServer 注入 OWNER_UNION_ID）→ 用户管理页把普通用户
 * 提为协管 → 协管登录后看到举报处置入口、无用户管理入口。
 *
 * 站长用户名固定（见 playwright.config.ts），首次跑注册、重复跑走登录分支；
 * 目标用户按时间戳命名，每次全新。
 */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const run = Date.now().toString(36);
const owner = process.env.E2E_OWNER ?? "e2eowner";
const target = `e2etarget${run}`;
const password = "e2e-password-1";

async function fillCredentials(page: Page, username: string) {
  await page.getByPlaceholder(/用户名 Username/).fill(username);
  await page.getByPlaceholder(/密码 Password/).fill(password);
}

async function register(page: Page, username: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: /注册 · Register/ }).click();
  await fillCredentials(page, username);
  await page.locator("form").getByRole("button").click();
  await expect(page).toHaveURL("/");
}

async function login(page: Page, username: string) {
  await page.goto("/login");
  await fillCredentials(page, username);
  await page.locator("form").getByRole("button").click(); // 默认登录模式
  await expect(page).toHaveURL("/");
}

/** 站长专用：首次跑注册（OWNER_UNION_ID 匹配 → admin），重复跑登录 */
async function signInOwner(page: Page) {
  await page.goto("/login");
  await fillCredentials(page, owner);
  await page.locator("form").getByRole("button").click();
  const loggedIn = await page
    .waitForURL("/", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (loggedIn) return;
  await register(page, owner);
}

async function signOut(page: Page, username: string) {
  await page.getByRole("button", { name: username }).click();
  await page.getByRole("menuitem", { name: "退出" }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("RBAC P3：协管直删发言，站长审计页回溯", async ({ page }) => {
  test.setTimeout(90_000);
  const author = `e2eauthor${run}`;
  const mod = `e2emod${run}`;
  const topicTitle = `P3 议题 ${run}`;
  const argumentBody = `P3 待删发言 ${run}，将被协管直接移除。`;

  // ── 作者：发议题 + 发言 ──────────────────────────────
  await register(page, author);
  await page.goto("/new");
  await page.getByPlaceholder(/例如：人工智能/).fill(topicTitle);
  await page.getByRole("button", { name: /发布议题/ }).click();
  await expect(page).toHaveURL(/\/topic\/\d+$/);
  const topicUrl = page.url();
  await page.getByPlaceholder(/写下你的论证/).fill(argumentBody);
  await page.getByRole("button", { name: /发表论证/ }).click();
  await expect(page.getByText(argumentBody)).toBeVisible();
  // 普通用户看不到移除入口
  await expect(
    page.getByRole("button", { name: "移除", exact: true })
  ).toHaveCount(0);
  await signOut(page, author);

  // ── 站长：把协管候选人提为 moderator ──────────────────
  await register(page, mod);
  await signOut(page, mod);
  await signInOwner(page);
  await page.getByRole("button", { name: owner }).click();
  await page.getByRole("menuitem", { name: "用户管理" }).click();
  await page.getByPlaceholder(/搜索用户名/).fill(mod);
  await page.getByPlaceholder(/搜索用户名/).press("Enter");
  const row = page.locator("article", { hasText: mod });
  await row.getByRole("button", { name: "用户", exact: true }).click();
  await page.getByRole("menuitem", { name: "协管" }).click();
  await expect(
    row.getByRole("button", { name: "协管", exact: true })
  ).toBeVisible();
  await signOut(page, owner);

  // ── 协管：议题页直删发言（两段确认），无审计入口 ───────
  await login(page, mod);
  await page.getByRole("button", { name: mod }).click();
  await expect(page.getByRole("menuitem", { name: "审计" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto(topicUrl);
  const card = page.locator("article", { hasText: argumentBody });
  await card.getByRole("button", { name: "移除", exact: true }).click();
  await card.getByRole("button", { name: "确认移除", exact: true }).click();
  await expect(page.getByText(argumentBody)).toHaveCount(0);
  await signOut(page, mod);

  // ── 站长：审计页可见 content.remove 留痕（含快照） ─────
  await signInOwner(page);
  await page.getByRole("button", { name: owner }).click();
  await page.getByRole("menuitem", { name: "审计" }).click();
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await expect(page.getByText("直删内容").first()).toBeVisible();
  // 用含时间戳的完整正文匹配——共享 e2e 库里可能有历史运行的同类快照
  await expect(page.getByText(argumentBody)).toBeVisible();
});

test("RBAC：站长任免协管，协管看到举报入口", async ({ page }) => {
  test.setTimeout(90_000);

  // ── 目标用户：注册即为普通用户，无任何管理入口 ─────────
  await register(page, target);
  await page.getByRole("button", { name: target }).click();
  await expect(page.getByRole("menuitem", { name: "处置" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "用户管理" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await signOut(page, target);

  // ── 站长：用户管理页把目标用户提为协管 ─────────────────
  await signInOwner(page);
  await page.getByRole("button", { name: owner }).click();
  await page.getByRole("menuitem", { name: "用户管理" }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);

  await page.getByPlaceholder(/搜索用户名/).fill(target);
  await page.getByPlaceholder(/搜索用户名/).press("Enter");
  const row = page.locator("article", { hasText: target });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "用户", exact: true }).click();
  await page.getByRole("menuitem", { name: "协管" }).click();
  await expect(
    row.getByRole("button", { name: "协管", exact: true })
  ).toBeVisible();
  await signOut(page, owner);

  // ── 协管：看到举报处置入口，仍无用户管理入口 ───────────
  await login(page, target);
  await page.getByRole("button", { name: target }).click();
  const reportsEntry = page.getByRole("menuitem", { name: "处置" });
  await expect(reportsEntry).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "用户管理" })).toHaveCount(0);

  await reportsEntry.click();
  await expect(page).toHaveURL(/\/admin\/reports$/);
  await expect(page.getByRole("heading", { name: "举报处置" })).toBeVisible();
});
