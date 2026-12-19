import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

test('renders the home page with the Foundation theme', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Mars Online Judge');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Mars Online Judge',
  );
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );
});

test('fits the heading on a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS(
    'font-size',
    '28px',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

test('shows published mock problems', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '最近題目' })).toBeVisible();
  await page.goto('/problems');
  await expect(page.getByRole('heading', { name: '題目集' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /A101.*兩數相加/ }),
  ).toBeVisible();
});

test('shows the mock contest and its standings', async ({ page }) => {
  await page.goto('/contests');
  await page.getByRole('link', { name: '演算法練習賽' }).click();
  await expect(
    page.getByRole('heading', { name: '演算法練習賽' }),
  ).toBeVisible();
  await expect(page.getByText('student001')).toBeVisible();
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/contests/DEMO-2026');
  await page.getByRole('link', { name: 'A · 兩數相加' }).click();
  await expect(
    page.getByRole('heading', { name: 'A · 兩數相加' }),
  ).toBeVisible();
});

test('shows the admin overview after login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '管理後台' })).toBeVisible();
  await expect(page.getByText('Redis 佇列')).toBeVisible();
  await page.getByRole('link', { name: '管理帳號' }).click();
  await expect(page.getByRole('heading', { name: '帳號管理' })).toBeVisible();
  await expect(page.getByText('admin', { exact: true }).first()).toBeVisible();
  await page.goto('/admin/audit-logs');
  await expect(page.getByText('problem.publish')).toBeVisible();
});

test('admin can review and rejudge a mock submission', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/admin/submissions');
  await expect(page.getByRole('heading', { name: '評測管理' })).toBeVisible();
  await expect(page.getByText('3 筆')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '重新評測' }).first().click();
  await expect(page.getByRole('cell', { name: '等待評測' })).toBeVisible();
});

test('shows mock submissions and languages without mobile overflow', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.setViewportSize({ width: 375, height: 720 });
  for (const path of [
    '/',
    '/login',
    '/problems',
    '/problems/A101',
    '/admin/problems',
    '/admin/languages',
    '/submissions',
    '/submissions/demo-sub-1',
  ]) {
    await page.goto(path);
    if (path === '/submissions') {
      await expect(page.getByText('3 筆')).toBeVisible();
      await page.getByLabel('結果').selectOption('wrong_answer');
      await page.getByRole('button', { name: '篩選提交' }).click();
      await expect(page.getByText('1 筆')).toBeVisible();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path,
    ).toBeLessThanOrEqual(375);
  }
  await expect(page.getByRole('heading', { name: '提交結果' })).toBeVisible();
  await page.getByRole('button', { name: '載入至題目編輯器' }).click();
  await expect(page).toHaveURL(/\/problems\/A101\?editor=1&language=cpp$/);
  await expect(page.getByRole('dialog', { name: '提交程式碼' })).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('語言')).toHaveValue('cpp');
});

test('renders formula markdown without activating raw HTML or unsafe links', async ({
  page,
}) => {
  await page.goto('/problems/MATH-1');
  await expect(page.getByRole('heading', { name: '公式測試' })).toBeVisible();
  await expect(page.locator('.katex')).toBeVisible();
  await expect(
    page.locator('.markdown-content img, .markdown-content script'),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: '危險連結' })).toHaveCount(0);
  await expect(page.locator('pre code').first()).toHaveText('7 8');
});

test('opens a mock problem in the field editor and creates a draft', async ({
  page,
}) => {
  await page.route('**/api/v1/admin/assets', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'image-e2e',
        url: '/api/v1/assets/image-e2e',
      }),
    }),
  );
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await expect(page).toHaveURL(/\/admin\/problems$/);
  await expect(
    page.getByRole('link', { name: /A101.*兩數相加/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: /A101.*兩數相加/ }).click();
  await expect(page).toHaveURL(/\/admin\/problems\/demo-1$/);
  await expect(page.getByLabel('Title')).toHaveValue('兩數相加');
  await page
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('**新的題目敘述**');
  await page.getByRole('button', { name: '預覽' }).first().click();
  await expect(page.locator('.markdown-content strong').first()).toHaveText(
    '新的題目敘述',
  );
  await page.getByRole('button', { name: '編輯' }).first().click();
  await page
    .locator('input[accept="image/png,image/jpeg,image/gif,image/webp"]')
    .first()
    .setInputFiles({
      name: 'diagram.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
  await expect(page.getByText('圖片已加入欄位，請儲存草稿。')).toBeVisible();
  await page.getByRole('button', { name: '儲存草稿' }).click();
  await expect(page.getByText('草稿已儲存。')).toBeVisible();
  await page.getByRole('link', { name: '返回列表' }).click();
  await page.getByRole('link', { name: '新增題目' }).click();
  await page.getByLabel('題號').fill('A104');
  await page.getByLabel('Title').fill('新題目');
  await page
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('範例敘述');
  await page.getByRole('button', { name: '儲存草稿' }).click();
  await expect(page).toHaveURL(/\/admin\/problems\/demo-\d+$/);
  await page.locator('input[accept=".zip,application/zip"]').setInputFiles({
    name: 'tests.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('mock-zip'),
  });
  await expect(page.getByText('測資已上傳。')).toBeVisible();
  await page.getByRole('button', { name: '發布新版本' }).click();
  await expect(page.getByText('題目狀態已更新。')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 720 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test('submits code through the workbench', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'e2e-admin-token',
        user: {
          id: 'admin-1',
          username: 'admin',
          displayName: '管理員',
          role: 'admin',
        },
      }),
    }),
  );
  await page.goto('/problems/MATH-1');
  await page.getByRole('button', { name: '提交程式碼' }).click();
  const dialog = page.getByRole('dialog', { name: '提交程式碼' });
  await expect(dialog.getByRole('heading', { name: '程式碼' })).toBeVisible();
  await expect(dialog.getByLabel('自訂輸入')).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: '執行自訂輸入' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: '正式提交' }).click();
  await expect(page.getByText('評測結果 #sion-e2e')).toBeVisible();
  await expect(page.getByText('測資 1')).toBeVisible();
  await dialog.getByRole('button', { name: '關閉視窗' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: '評測統計' }).click();
  await expect(page.getByRole('dialog', { name: '評測統計' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});
