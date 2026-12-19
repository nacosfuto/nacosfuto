import { test, expect } from '@playwright/test';

const ROUTES = [
  { path: '/', titlePattern: /NACOS FUTO/i },
  { path: '/portal', titlePattern: /Portal|NACOS/i },
  { path: '/upskill-hub', titlePattern: /Upskill|NACOS/i },
  { path: '/electra', titlePattern: /Electra|Electoral|NACOS/i }
];

for (const { path, titlePattern } of ROUTES) {
  test(`public surface loads cleanly: ${path}`, async ({ page }) => {
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), `${path} should respond 200`).toBeLessThan(400);
    await expect(page).toHaveTitle(titlePattern);
    await expect(page.locator('#root')).toBeAttached();
  });
}

test('API health endpoint reports ok', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.status).toBe('ok');
});

test('protected API endpoints fail closed without auth', async ({ request }) => {
  for (const [method, url] of [
    ['GET', '/api/admin/users'],
    ['POST', '/api/admin/db'],
    ['POST', '/api/student/db'],
    ['POST', '/api/privacy/data-request'],
    ['POST', '/api/ai/generate-curriculum']
  ]) {
    const res =
      method === 'GET'
        ? await request.get(url)
        : await request.post(url, { data: {} });
    expect([401, 403]).toContain(res.status());
  }
});
