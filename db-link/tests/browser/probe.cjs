const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');

const targets = [
  ['chrome', '156.0.8078.48'],
  ['msedge', '156.0.4314.42'],
];

async function main() {
  assert.equal(process.version, 'v20.13.1');
  assert.equal(require('@playwright/test/package.json').version, '1.64.1');
  console.log(JSON.stringify({ date: new Date().toISOString(), node: process.version,
    tool: require.resolve('@playwright/test'), mode: 'headless', formal: false }));
  for (const [channel, expected] of targets) {
    let browser;
    try {
      browser = await chromium.launch({ channel, headless: true, timeout: 15000 });
      assert.equal(browser.version(), expected, `${channel}: runtime version`);
      const page = await browser.newPage();
      assert.equal(await page.evaluate(() => 6 * 7), 42);
      console.log(JSON.stringify({ channel, version: browser.version(),
        pageCreated: true, javascriptResult: 42 }));
    } finally {
      if (browser) {
        await browser.close();
        assert.equal(browser.isConnected(), false);
        console.log(JSON.stringify({ channel, closed: true }));
      }
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
