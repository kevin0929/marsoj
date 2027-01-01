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
  await expect(
    page.getByRole('region', { name: '快速導覽' }).getByRole('link'),
  ).toHaveText([/題目集/, /競賽/]);
  await page.getByRole('link', { name: /查看競賽/ }).click();
  await expect(page).toHaveURL(/\/contests$/);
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

test('marks previously accepted problems in the list', async ({ page }) => {
  await page.goto('/problems');
  await expect(page.getByRole('img', { name: '已解出' })).toHaveCount(0);
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/problems');
  await expect(
    page.getByRole('link', { name: /A101.*兩數相加/ }).getByRole('img', {
      name: '已解出',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /A102.*區間最大值/ }).getByRole('img', {
      name: '已解出',
    }),
  ).toBeVisible();
  await page.setViewportSize({ width: 900, height: 800 });
  const heading = await page.getByText('題號', { exact: true }).boundingBox();
  const code = await page
    .getByRole('link', { name: /A101.*兩數相加/ })
    .locator(':scope > span')
    .nth(1)
    .boundingBox();
  expect(heading && code && Math.abs(heading.x - code.x)).toBeLessThan(1);
  const check = await page
    .getByRole('link', { name: /A101.*兩數相加/ })
    .getByRole('img', { name: '已解出' })
    .boundingBox();
  expect(check && code && check.x + check.width < code.x).toBe(true);
});

test('shows the mock contest and its standings', async ({ page }) => {
  await page.goto('/contests');
  await page.getByRole('link', { name: '演算法練習賽' }).click();
  await expect(
    page.getByRole('heading', { name: '演算法練習賽' }),
  ).toBeVisible();
  const scoreboard = page.getByRole('table', { name: '排行榜' });
  const first = scoreboard.getByRole('row', { name: /student001/ });
  await expect(first).toContainText('B 首殺，第 16 分鐘，答錯 1 次');
  await expect(first).toContainText('0:16');
  const second = scoreboard.getByRole('row', { name: /student002/ });
  await expect(second).toContainText('A 通過，第 34 分鐘');
  await expect(second).toContainText('B 評測中，答錯 2 次');
  await expect(
    scoreboard.getByRole('columnheader', { name: /^A/ }),
  ).toContainText('2/2');
  await expect(
    page.getByRole('progressbar', { name: '比賽進度' }),
  ).toHaveAttribute('aria-valuenow', '50');
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/contests/DEMO-2026');
  await expect(page.getByText('進行中')).toBeVisible();
  await expect(page.getByText('禁止共用程式碼。')).toBeVisible();
  await expect(page.getByText('已加入')).toBeVisible();
  await page.getByRole('link', { name: 'A · 兩數相加' }).click();
  await expect(
    page.getByRole('heading', { name: 'A · 兩數相加' }),
  ).toBeVisible();
});

test('keeps contest submissions inside the contest', async ({ page }) => {
  const submission = {
    _id: 'contest-sub-1',
    status: 'accepted',
    languageKey: 'cpp',
    languageVersion: '17',
    submittedAt: '2026-12-14T04:20:00.000Z',
    sourceCode: 'int main() {}',
    testcaseResults: [],
    userId: { _id: 'someone-else', username: 'student009' },
    problemId: { problemCode: 'A101', title: '兩數相加' },
  };
  await page.route('**/api/v1/admin/submissions?*', (route) => {
    const contest = new URL(route.request().url()).searchParams.get(
      'contestCode',
    );
    const items = contest === 'DEMO-2026' ? [submission] : [];
    return route.fulfill({
      json: { items, page: 1, pageSize: 15, total: items.length },
    });
  });
  await page.route('**/api/v1/admin/submissions/contest-sub-1', (route) =>
    route.fulfill({
      json: {
        ...submission,
        contest: {
          contestCode: 'DEMO-2026',
          title: '演算法練習賽',
          label: 'A',
        },
      },
    }),
  );
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.goto('/submissions');
  await expect(page.getByText('0 筆')).toBeVisible();
  await page.goto('/contests/DEMO-2026');
  await expect(page.getByRole('cell', { name: 'student009' })).toBeVisible();
  await page.getByRole('link', { name: '#st-sub-1' }).click();
  await expect(page.getByRole('heading', { name: '提交結果' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: '載入至題目編輯器' }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: '← 演算法練習賽' }).click();
  await expect(page).toHaveURL(/\/contests\/DEMO-2026#submissions$/);
  await page.goto('/contests/DEMO-2026/problems/A?editor=1&language=cpp');
  await expect(page.getByRole('dialog', { name: '提交程式碼' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: '查看提交紀錄' }),
  ).toHaveAttribute('href', '/contests/DEMO-2026#submissions');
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

test('paginates submissions by 15 and lets an admin open the source code', async ({
  page,
}) => {
  const items = Array.from({ length: 16 }, (_, index) => ({
    _id: `demo-sub-${index + 1}`,
    status: 'accepted',
    submittedAt: '2026-12-14T04:20:00.000Z',
    userId: { username: `student${index + 1}` },
    problemId: { problemCode: 'A101', title: '兩數相加' },
  }));
  await page.route('**/api/v1/admin/submissions?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const current = Number(params.get('page'));
    const pageSize = Number(params.get('pageSize'));
    return route.fulfill({
      json: {
        items: items.slice((current - 1) * pageSize, current * pageSize),
        page: current,
        pageSize,
        total: items.length,
      },
    });
  });
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.waitForURL('**/admin/problems');
  await page.goto('/submissions');
  await expect(page.getByRole('columnheader')).toHaveText([
    '提交 ID',
    '使用者 ID',
    '題目',
    '提交時間',
    '結果',
  ]);
  await expect(page.locator('tbody tr')).toHaveCount(15);
  await expect(
    page.getByRole('link', { name: 'A101-兩數相加' }).first(),
  ).toHaveAttribute('href', '/problems/A101');
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.getByText('第 2 / 2 頁')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '下一頁' })).toBeDisabled();
  await page.getByRole('button', { name: '上一頁' }).click();
  await page.locator('a[href="/submissions/demo-sub-1"]').click();
  await expect(page.getByText('student001')).toBeVisible();
  await expect(page.getByText('#include <iostream>')).toBeVisible();
});

test('renews an expired token without losing unsaved edits', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.waitForURL('**/admin/problems');
  await page.goto('/admin/problems/new');
  const title = page.getByLabel('Title');
  await title.fill('尚未儲存的題目');

  let refreshes = 0;
  await page.route('**/api/v1/auth/refresh', (route) => {
    refreshes += 1;
    return route.fulfill({
      headers: {
        'access-control-allow-origin': 'http://127.0.0.1:3100',
        'access-control-allow-credentials': 'true',
      },
      json: {
        accessToken: 'renewed-token',
        user: {
          id: 'admin-1',
          username: 'admin',
          displayName: 'Admin',
          role: 'admin',
        },
      },
    });
  });
  const tokens: string[] = [];
  await page.route('**/api/v1/admin/problems', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const token = route.request().headers()['authorization'] ?? '';
    tokens.push(token);
    return route.fulfill({
      status: token === 'Bearer renewed-token' ? 409 : 401,
      headers: {
        'access-control-allow-origin': 'http://127.0.0.1:3100',
        'access-control-allow-credentials': 'true',
      },
      json: { message: '題號已存在。' },
    });
  });
  await page.getByRole('button', { name: '儲存草稿' }).click();
  await expect(page.getByText('題號已存在。')).toBeVisible();
  expect(refreshes).toBe(1);
  expect(tokens).toHaveLength(2);
  expect(tokens[1]).toBe('Bearer renewed-token');
  await expect(title).toHaveValue('尚未儲存的題目');
});

test('admin creates, publishes, edits and cancels a contest', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.waitForURL('**/admin/problems');
  await page.goto('/admin/contests');
  await page.getByRole('link', { name: '新增競賽' }).click();
  await page.getByLabel('競賽編號').fill('spring-27');
  await page.getByLabel('名稱').fill('春季賽');
  await page.getByLabel('開始時間').fill('2099-03-01T09:00');
  await page.getByLabel('結束時間').fill('2099-03-01T12:00');
  for (const code of ['A101', 'a102']) {
    await page.getByLabel('題號', { exact: true }).fill(code);
    await page.getByRole('button', { name: '加入題目' }).click();
  }
  await page.getByLabel('題號', { exact: true }).fill('NOPE');
  await page.getByRole('button', { name: '加入題目' }).click();
  await expect(page.getByText('找不到已發布的題目 NOPE。')).toBeVisible();
  await page.getByRole('button', { name: '上移 A102' }).click();
  await page.getByRole('button', { name: '建立競賽' }).click();

  await page.waitForURL('**/admin/contests/SPRING-27');
  await expect(page.getByLabel('開始時間')).toHaveValue('2099-03-01T09:00');
  await expect(page.locator('form li').first()).toContainText(
    'A102-區間最大值',
  );
  await page.getByLabel('開始時間').fill('2020-03-01T09:00');
  const dialog = page.waitForEvent('dialog').then(async (item) => {
    await item.dismiss();
    return item.message();
  });
  await page.getByRole('button', { name: '發布競賽' }).click();
  expect(await dialog).toContain('立即開賽');
  await expect(page.getByRole('button', { name: '發布競賽' })).toBeVisible();
  await page.getByLabel('開始時間').fill('2099-03-01T09:00');
  await page.getByRole('button', { name: '發布競賽' }).click();
  await expect(page.getByText('競賽已發布。')).toBeVisible();
  await expect(page.getByText('即將開始')).toBeVisible();

  await page.getByLabel('名稱').fill('春季公開賽');
  await page.getByRole('button', { name: '儲存競賽' }).click();
  await expect(page.getByText('競賽已儲存。')).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '取消競賽' }).click();
  await expect(page.getByText('競賽已取消。')).toBeVisible();
  await expect(page.getByRole('button', { name: '儲存競賽' })).toHaveCount(0);

  await page.getByRole('link', { name: '返回列表' }).click();
  await expect(page.getByRole('row', { name: /春季公開賽/ })).toContainText(
    '已取消',
  );
});

test('renders formula markdown without activating raw HTML or unsafe links', async ({
  page,
}) => {
  await page.goto('/problems/MATH-1');
  await expect(page.getByRole('heading', { name: '公式測試' })).toBeVisible();
  await expect(page.locator('.katex')).toBeVisible();
  await expect(page.locator('.markdown-content script')).toHaveCount(0);
  // An address saved by an older version follows the site to its current host.
  await expect(page.locator('.markdown-content img')).toHaveCount(1);
  await expect(page.getByAltText('舊圖片')).toHaveAttribute(
    'src',
    /^http:\/\/127\.0\.0\.1:3102\/api\/v1\/assets\/legacy$/,
  );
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
  const description = page.getByRole('textbox', { name: 'Description' });
  await expect(description).toHaveValue(
    /!\[圖片\]\(\/api\/v1\/assets\/image-e2e\)/,
  );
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

test('imports a JSON file to create a problem draft', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('帳號').fill('admin');
  await page.getByLabel('密碼').fill('example-password');
  await page.getByRole('button', { name: '登入' }).click();
  await page.waitForURL('**/admin/problems');
  await page.getByRole('link', { name: '新增題目' }).click();
  const input = page.getByLabel('匯入 JSON 並建立草稿');
  await input.setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(page.getByText('無法讀取 JSON，請確認檔案格式。')).toBeVisible();
  await input.setInputFiles('apps/web/public/problem-example.json');
  await expect(page).toHaveURL(/\/admin\/problems\/demo-\d+$/);
  await expect(page.getByLabel('Title')).toHaveValue('兩倍的整數');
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
