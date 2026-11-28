import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

test('reset hides prior results and leaves a clean workbench', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/tools/audio-convert`);
  const fileInput = page.locator('[data-file-workbench] input[type="file"]');
  await fileInput.setInputFiles(fixture('tone.wav'));
  await page.locator('[data-run]').click();
  await expect(page.locator('[data-result-wrap]')).toBeVisible({ timeout: 15_000 });

  await page.locator('[data-reset]').click();
  await expect(page.locator('[data-result-wrap]')).toBeHidden();
  await expect(page.locator('[data-error]')).toBeHidden();
  await expect(page.locator('[data-progress-wrap]')).toBeHidden();
  await expect(page.locator('[data-file-list]')).toBeEmpty();
  await expect(page.locator('[data-run]')).toBeDisabled();
});

test('an in-flight run cannot publish a result after cancel and reset', async ({
  page,
  baseURL,
}) => {
  // file-encrypt derives a key with 600k PBKDF2 rounds, so encrypting a 24 MiB
  // buffer stays in-flight long enough to cancel deterministically.
  await page.goto(`${baseURL}/tools/file-encrypt`);
  await page.locator('[data-opt-key="password"]').fill('correct horse battery staple');
  const fileInput = page.locator('[data-file-workbench] input[type="file"]');
  await fileInput.setInputFiles({
    name: 'payload.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(24 * 1024 * 1024, 0x5a),
  });
  await page.locator('[data-run]').click();
  await expect(page.locator('[data-cancel]')).toBeVisible({ timeout: 5_000 });
  await page.locator('[data-cancel]').click();
  await page.locator('[data-reset]').click();
  // Give any late worker message a chance to land, then assert nothing stale reappears.
  await page.waitForTimeout(1_000);
  await expect(page.locator('[data-result-wrap]')).toBeHidden();
  await expect(page.locator('[data-error]')).toBeHidden();
});

test('a file name is rendered as text, never as markup', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/tools/audio-convert`);
  const fileInput = page.locator('[data-file-workbench] input[type="file"]');
  await fileInput.setInputFiles({
    name: '<img src=x onerror=alert(1)>.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('RIFF'),
  });
  const list = page.locator('[data-file-list]');
  await expect(list).toContainText('<img src=x onerror=alert(1)>.wav');
  // The injected markup must not have become an element.
  expect(await list.locator('img').count()).toBe(0);
});

test('result stats are rendered as a key/value list', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/tools/barcode`);
  await page.locator('[data-input]').fill('Holiday');
  await page.locator('[data-opt-key="symbology"]').selectOption('code128');
  await page.locator('[data-run]').click();
  await expect(page.locator('[data-result-wrap]')).toBeVisible({ timeout: 15_000 });

  // The encoder reports the symbology, module count and the human-readable text.
  const stats = page.locator('[data-stats]');
  await expect(stats).not.toBeHidden();
  await expect(stats).toContainText('Symbology:');
  await expect(stats).toContainText('Holiday');
  await expect(stats).toContainText('Modules:');
});

test('a hostile stats value is rendered as text, never as markup', async ({ page, baseURL }) => {
  // The input text flows verbatim into `stats.Text`, so it is the one place a
  // user can inject markup through the results path. The workbench must escape it.
  const title = '<img src=x onerror=alert(1)>';
  await page.goto(`${baseURL}/tools/barcode`);
  await page.locator('[data-input]').fill(title);
  await page.locator('[data-opt-key="symbology"]').selectOption('code128');
  await page.locator('[data-run]').click();
  await expect(page.locator('[data-result-wrap]')).toBeVisible({ timeout: 15_000 });

  const stats = page.locator('[data-stats]');
  await expect(stats).toContainText(title);
  // The injected markup must not have become an element.
  expect(await stats.locator('img').count()).toBe(0);
});
