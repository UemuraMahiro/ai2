const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium, expect } = require('@playwright/test');
const { assetTasks, fetchBody, withOwnedServer, describeError, environmentEvidence } = require('./verification-runtime.cjs');

const root = path.resolve(__dirname, '..', '..');
const base = 'http://127.0.0.1:8765';
const log = path.join(root, 'docs', 'tests', 'unit', `implementation-20261029-ir02-04-${Date.now()}.json`);
const result = { date: new Date().toISOString(), formal: false, mode: 'headless',
  officialStable: 'unverified', node: process.version, checks: [], errors: [] };
const hash = data => createHash('sha256').update(data).digest('hex');
function passed(id, actual) {
  result.checks.push({ id, actual, status: 'pass' });
}
async function facts(section) {
  return section.locator('dl').evaluateAll(lists => lists.flatMap(list =>
    [...list.querySelectorAll('dt')].map(dt => [dt.textContent, dt.nextElementSibling.textContent])));
}

async function checkBrowser(channel, version, resources, own) {
  const browser = await chromium.launch({ channel, headless: true, timeout: 15000 });
  const tasks = assetTasks();
  const failures = [];
  try {
    await own();
    assert.equal(browser.version(), version);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const traffic = { external: [], failed: [], pageErrors: [], assets: [] };
    context.on('request', request => {
      if (new URL(request.url()).origin !== base) traffic.external.push(request.url());
    });
    context.on('requestfailed', request => traffic.failed.push({
      url: request.url(), error: request.failure(),
    }));
    context.on('response', response => {
      if (response.status() >= 400) traffic.failed.push({ url: response.url(), status: response.status() });
      if (/\.(js|css)$/.test(new URL(response.url()).pathname)) {
        tasks.add(async () => {
          assert.equal(response.status(), 200);
          const relative = new URL(response.url()).pathname.slice(1);
          const bytes = await response.body();
          assert.equal(hash(bytes), hash(fs.readFileSync(path.join(root, 'backend', 'web', relative))));
          traffic.assets.push({ relative, sha256: hash(bytes) });
        });
      }
    });
    const page = await context.newPage();
    page.on('pageerror', error => traffic.pageErrors.push(error.message));
    const routes = [
      ['dashboard', 'ダッシュボード'], ['orders', 'オーダー履歴'],
      ['lines', '回線一覧'], ['routers', 'ルーター一覧'],
      ['new', '新規作成申込'], ['change', '変更申込'], ['delete', '廃止申込'],
      ['activity', '通知・操作履歴'], ['settings', '設定'],
    ];
    for (const [route, title] of routes) {
      await page.goto(`${base}/#${route}`);
      await expect(page.locator('h1')).toHaveText(title);
      await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
      assert.equal(await page.locator('main').evaluate(el => getComputedStyle(el).display), 'block');
      passed(`${channel}-screen-${route}`, title);
    }
    for (const screen of ['new', 'change', 'delete']) {
      for (const kind of ['line', 'router']) {
        const id = `${channel}-${screen}-${kind}`;
        await page.goto(`${base}/#${screen}`);
        await page.locator(`#${screen}-resource-type-${kind}`).check();
        let selected;
        if (screen !== 'new') {
          await page.locator('#select-resource').click();
          const row = page.getByRole('table', { name: '対象リソース', exact: true })
            .locator('tbody tr').first();
          await expect(row).toBeVisible();
          const resourceId = await row.locator('td').first().textContent();
          selected = resources.find(item => item.resource_id === resourceId);
          assert.ok(selected);
          assert.equal(selected.resource_type, kind);
          await row.getByRole('button', { name: '選択', exact: true }).click();
        }
        const labels = [kind === 'line' ? '回線名' : '機器名', '設置場所',
          kind === 'line' ? 'プラン名' : '機種名'];
        const keys = ['name', 'location', 'detail'];
        const before = selected && [selected.name, selected.location,
          kind === 'line' ? selected.plan_name : selected.model_name];
        const values = [`${kind}-name-checked`, `${kind}-location-checked`, `${kind}-detail-checked`];
        if (screen !== 'delete') {
          for (let i = 0; i < keys.length; i++) {
            await page.locator(`#${screen}-${keys[i]}`).fill(values[i]);
          }
          const invalid = '😀'.repeat(101);
          await page.locator(`#${screen}-name`).fill(invalid);
          await page.getByRole('button', { name: '確認へ', exact: true }).click();
          await expect(page.locator(`#${screen}-name`)).toHaveValue(invalid);
          await expect(page.locator(`#${screen}-name`)).toHaveAttribute('aria-invalid', 'true');
          await expect(page.getByRole('heading', { name: '申込内容の確認', exact: true })).toHaveCount(0);
          await expect(page.locator(`#${screen}-location`)).toHaveValue(values[1]);
          await page.locator(`#${screen}-name`).fill(values[0]);
          await expect(page.locator(`#${screen}-name`)).toHaveAttribute('aria-invalid', 'false');
          passed(`${id}-invalid-reedit`, { codePoints: 101, retained: true });
        }
        await page.getByRole('button', { name: '確認へ', exact: true }).click();
        const section = page.locator('main > section').filter({
          has: page.getByRole('heading', { name: '申込内容の確認', exact: true }),
        });
        await expect(section).toBeVisible();
        await expect(section.locator('p').filter({ hasText: /^リソースID:/ }))
          .toHaveText(`リソースID: ${selected ? selected.resource_id : '未割当'}`);
        if (screen === 'change') {
          const rows = section.getByRole('table', { name: '申込内容', exact: true }).locator('tbody tr');
          assert.deepEqual(await rows.evaluateAll(items => items.map(row =>
            [...row.children].map(cell => cell.textContent))), labels.map((label, i) =>
            [label, before[i], values[i]]));
        } else {
          const actual = await facts(section);
          const expected = labels.map((label, i) => [label, screen === 'new' ? values[i] : before[i]]);
          for (const pair of expected) assert.ok(actual.some(item => JSON.stringify(item) === JSON.stringify(pair)));
          if (selected) assert.ok(actual.some(item => item[0] === 'リソースID' && item[1] === selected.resource_id));
        }
        passed(`${id}-confirmation`, { labels, target: selected?.resource_id ?? '未割当', before, after: screen === 'delete' ? undefined : values });
        await page.getByRole('button', { name: '入力に戻る', exact: true }).click();
        if (screen !== 'delete') {
          for (let i = 0; i < keys.length; i++) {
            await expect(page.locator(`#${screen}-${keys[i]}`)).toHaveValue(values[i]);
          }
        } else {
          await expect(page.locator('main')).toContainText(selected.resource_id);
        }
        passed(`${id}-back-retention`, true);
      }
    }
    await page.goto(`${base}/#lines`);
    const detailLink = page.locator('main a[href^="#resource/"]').first();
    await expect(detailLink).toBeVisible();
    await detailLink.click();
    await expect(page.locator('h1')).toHaveText('リソース詳細');
    passed(`${channel}-resource-detail-transition`, page.url());
    await page.goto(`${base}/#orders`);
    const orderLink = page.locator('main a[href^="#orders/"]').first();
    await expect(orderLink).toBeVisible();
    await orderLink.click();
    await expect(page.locator('h1')).toHaveText(/^オーダー詳細:/);
    passed(`${channel}-order-detail-transition`, page.url());
    await tasks.drain();
    assert.ok(traffic.assets.some(item => item.relative.endsWith('.js')));
    assert.ok(traffic.assets.some(item => item.relative.endsWith('.css')));
    assert.deepEqual(traffic.external, []);
    assert.deepEqual(traffic.failed, []);
    assert.deepEqual(traffic.pageErrors, []);
    passed(`${channel}-traffic-assets`, traffic);
    await context.close();
  } catch (error) {
    failures.push(error);
  } finally {
    try {
      await browser.close();
      assert.equal(browser.isConnected(), false);
    } catch (error) {
      failures.push(error);
    }
    try {
      await tasks.drain();
    } catch (error) {
      if (!failures.includes(error)) failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, `${channel}: limited verification failed`);
}

async function main() {
  assert.equal(process.version, 'v20.13.1');
  assert.equal(require('@playwright/test/package.json').version, '1.64.1');
  result.environment = environmentEvidence();
  result.tool = require.resolve('@playwright/test');
  const assets = ['index.html', ...fs.readdirSync(path.join(root, 'backend', 'web', 'assets'))
    .map(name => `assets/${name}`)];
  result.assets = assets.map(relative => {
    const embedded = fs.readFileSync(path.join(root, 'backend', 'web', relative));
    assert.equal(hash(embedded), hash(fs.readFileSync(path.join(root, 'frontend', 'dist', relative))));
    return { relative, sha256: hash(embedded) };
  });
  const exe = path.join(root, 'build', 'db-link.exe');
  result.exe = { path: exe, sha256: hash(fs.readFileSync(exe)) };
  await withOwnedServer({ exe, port: 8765, readyText: `${base}\n` }, result, async own => {
    await fetchBody(base, 'text');
    await own();
    const resources = (await fetchBody(`${base}/api/resources?page_size=100`, 'json')).items;
    await own();
    assert.equal(resources.length, 60);
    for (const [channel, version] of [['chrome', '156.0.8078.48'], ['msedge', '156.0.4314.42']]) {
      await own();
      await checkBrowser(channel, version, resources, own);
      await own();
    }
  });
  result.status = 'pass';
}

main().catch(error => {
  result.status = 'failed';
  result.errors.push(describeError(error));
  process.exitCode = 1;
}).finally(() => {
  fs.writeFileSync(log, JSON.stringify(result, null, 2), { flag: 'wx' });
  console.log(JSON.stringify({ status: result.status, checks: result.checks.length, log, errors: result.errors }));
});
