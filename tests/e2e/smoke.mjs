/**
 * End-to-end smoke test: drives the real app in a headless browser.
 *   npm run e2e
 * Starts its own Vite server in Demo mode, then clicks through every page.
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error', envFile: false, define: { 'import.meta.env.VITE_SUPABASE_URL': '""' } });
await server.listen();
const BASE = 'http://localhost:5199';
const browser = await chromium.launch();
const errors = [];
let passed = 0;
const step = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}\n    ${e.message}`);
    process.exitCode = 1;
  }
};

async function login(role) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${BASE}/talent`);
  await page.waitForURL('**/login');
  await page.selectOption('#demo-role', role);
  await page.click('text=Enter demo workspace');
  await page.waitForURL('**/talent');
  return page;
}

try {
  console.log('Owner journey');
  const page = await login('owner');

  await step('redirects to the requested page after login, shows synthetic banner', async () => {
    await page.getByText('Synthetic demo data.').waitFor();
  });

  await step('dashboard KPIs render and filters change them via the URL', async () => {
    await page.goto(`${BASE}/`);
    const tile = page.locator('text=Professionals tracked').locator('..');
    await tile.getByText('50', { exact: true }).waitFor();
    await page.getByLabel('Job function').selectOption('Engineering');
    await page.waitForURL(/fn=Engineering/);
    await page.waitForFunction(() => {
      const t = [...document.querySelectorAll('p')].find((p) => p.textContent === 'Professionals tracked');
      const v = Number(t?.nextElementSibling?.textContent);
      return v > 0 && v < 50;
    });
    await page.reload();
    assert.equal(await page.getByLabel('Job function').inputValue(), 'Engineering');
    await page.click('text=Reset (1)');
    await tile.getByText('50', { exact: true }).waitFor();
  });

  await step('chart table view toggles', async () => {
    await page.getByRole('button', { name: 'Table' }).first().click();
    await page.getByRole('columnheader', { name: 'Elevated' }).first().waitFor();
  });

  await step('talent discovery search, sort and filter', async () => {
    await page.goto(`${BASE}/talent`);
    await page.getByText('of 50 professionals').waitFor();
    await page.getByLabel('Mobility likelihood').selectOption('high');
    await page.waitForURL(/likelihood=high/);
    const rows = await page.locator('tbody tr').count();
    assert.ok(rows > 0 && rows < 50);
    await page.getByRole('button', { name: /^Professional/ }).click();
    await page.waitForURL(/sort=name/);
    await page.getByLabel('Search').fill('zzzz-no-match');
    await page.getByText('No professionals match these filters').waitFor();
    await page.getByRole('button', { name: 'Clear filters' }).click();
  });

  await step('CSV export downloads a file with the disclaimer', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export 50 results/ }).click()]);
    const stream = await dl.createReadStream();
    let text = '';
    for await (const c of stream) text += c;
    assert.match(text, /SYNTHETIC DEMO DATA/);
    assert.match(text, /not a confirmed intention/);
    assert.equal(text.trim().split('\r\n').length, 3 + 1 + 50);
  });

  await step('select professionals and add them to a new list', async () => {
    await page.getByLabel('Select all on this page').check();
    await page.getByRole('button', { name: /Add to list \(25\)/ }).click();
    await page.getByLabel('List', { exact: true }).selectOption('__new__');
    await page.getByLabel('New list name').fill('E2E shortlist');
    await page.getByRole('dialog').getByRole('button', { name: 'Add to list' }).click();
    await page.getByText('Added 25 professionals to list').waitFor();
    await page.goto(`${BASE}/lists`);
    await page.getByRole('button', { name: /E2E shortlist/ }).click();
    assert.equal(await page.locator('tbody tr').count(), 25);
  });

  await step('profile shows prediction, evidence and the three-way split', async () => {
    await page.goto(`${BASE}/talent?sort=score`);
    await page.locator('tbody tr').first().locator('a').first().click();
    await page.waitForURL(/\/talent\/[0-9a-f-]{36}/);
    for (const t of ['Predictive intelligence', 'Why this professional was identified', 'Observed facts', 'Model estimates', 'Missing information', 'Career history', 'Data provenance']) {
      await page.getByText(t, { exact: true }).first().waitFor();
    }
    assert.ok((await page.locator('table tbody tr').count()) > 0, 'evidence rows');
  });

  await step('correction request is validated and logged', async () => {
    await page.getByRole('button', { name: /Request correction/ }).click();
    await page.getByRole('button', { name: 'Submit request' }).click();
    await page.getByText(/at least 10 characters/).waitFor();
    await page.getByLabel('Details').fill('Job title is out of date according to the candidate.');
    await page.getByRole('button', { name: 'Submit request' }).click();
    await page.getByText('Request logged for review').waitFor();
  });

  await step('company monitor toggle', async () => {
    await page.goto(`${BASE}/companies`);
    await page.locator('tbody tr').first().locator('a').click();
    await page.waitForURL(/\/companies\/[0-9a-f-]{36}/);
    await page.getByText('Historical signal timeline').waitFor();
    const btn = page.getByRole('button', { name: /^Monitor/ });
    const before = await btn.getAttribute('aria-pressed');
    await btn.click();
    await page.waitForFunction((b) => document.querySelector('button[aria-pressed]')?.getAttribute('aria-pressed') !== b, before);
    await page.getByText('Historical signal timeline').waitFor();
  });

  await step('forecasting periods and evidence drill-down', async () => {
    await page.goto(`${BASE}/forecasting`);
    await page.getByRole('tab', { name: 'Next 30 days' }).click();
    await page.waitForURL(/period=30/);
    await page.getByText('30-day forecast').waitFor();
    await page.locator('tbody tr').first().click();
    await page.getByText('Evidence summary · source · date detected').first().waitFor();
  });

  await step('settings tabs, scoring model and audit log', async () => {
    await page.goto(`${BASE}/settings?tab=model`);
    await page.getByText('Baseline rules — not yet validated against outcomes').waitFor();
    await page.getByRole('tab', { name: 'Privacy & audit' }).click();
    await page.getByText('export.talent_csv').first().waitFor();
    await page.getByText('data_request.create').first().waitFor();
    await page.getByRole('tab', { name: 'Profile' }).click();
    await page.getByLabel('Full name').fill('A');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Enter your name').waitFor();
  });

  await step('create a job from a pasted description and get a ranked shortlist', async () => {
    await page.goto(`${BASE}/matching`);
    await page.getByRole('link', { name: 'New job' }).first().click();
    await page.getByLabel('Job description text').fill('Title: Senior Data Engineer\n\nLondon fintech hiring. 5+ years with Python and SQL. Hybrid working.');
    await page.getByRole('button', { name: 'Extract requirements' }).click();
    assert.equal(await page.getByLabel('Job title').inputValue(), 'Senior Data Engineer');
    await page.getByText('Extraction summary').waitFor();
    await page.getByRole('button', { name: 'Create job and generate shortlist' }).click();
    await page.waitForURL(/\/matching\/[0-9a-f-]{36}/);
    await page.getByRole('heading', { name: 'Senior Data Engineer' }).waitFor();
    await page.getByText(/^Shortlist · \d+ of 50 professionals/).waitFor();
    await page.getByRole('button', { name: 'Save matches' }).click();
    await page.getByText(/Saved \d+ matches/).waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    let text = '';
    for await (const c of await dl.createReadStream()) text += c;
    assert.match(text, /not an automated employment decision/);
  });

  await step('manual job form validates required fields', async () => {
    await page.goto(`${BASE}/matching/new`);
    await page.getByRole('tab', { name: 'Create manually' }).click();
    await page.getByRole('button', { name: 'Create job and generate shortlist' }).click();
    await page.getByText('Enter a job title').waitFor();
    await page.getByText('Add at least one required skill').waitFor();
  });

  await step('record feedback and review a prediction on a profile', async () => {
    await page.goto(`${BASE}/talent?sort=score`);
    await page.locator('tbody tr').first().locator('a').first().click();
    await page.waitForURL(/\/talent\/[0-9a-f-]{36}/);
    await page.getByRole('button', { name: 'Record outcome' }).click();
    await page.getByLabel('What happened?').selectOption('interested');
    await page.getByLabel('Notes (optional)').fill('Open to a conversation in the new year.');
    await page.getByRole('dialog').getByRole('button', { name: 'Record' }).click();
    await page.getByText('Outcome against current prediction:').waitFor();
    await page.getByText('Responded positively').first().waitFor();
    await page.getByRole('button', { name: 'Flag' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Flag' }).click();
    await page.getByText('Explain briefly why this estimate looks wrong.').waitFor();
    await page.getByLabel('Reason').fill('Employer data looks out of date.');
    await page.getByRole('dialog').getByRole('button', { name: 'Flag' }).click();
    await page.getByText('Flagged', { exact: true }).waitFor();
  });

  await step('reports build, switch type and export CSV', async () => {
    await page.goto(`${BASE}/reports`);
    await page.getByRole('heading', { name: 'Talent market insights' }).waitFor();
    await page.getByRole('button', { name: /Prediction performance/ }).click();
    await page.waitForURL(/type=performance/);
    await page.getByText(/Not enough outcomes to measure performance yet/).waitFor();
    await page.getByRole('cell', { name: 'Responded positively' }).waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    let text = '';
    for await (const c of await dl.createReadStream()) text += c;
    assert.match(text, /Outcomes by estimated likelihood/);
  });

  await step('sign out returns to login', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login');
  });

  console.log('Viewer journey');
  const viewer = await login('viewer');
  await step('viewer cannot export, edit lists, monitor or read the audit log', async () => {
    await viewer.getByText('Export not permitted for your role').waitFor();
    assert.equal(await viewer.getByRole('button', { name: /Add to list/ }).count(), 0);
    await viewer.goto(`${BASE}/companies`);
    assert.equal(await viewer.getByRole('button', { name: /^Monitor/ }).count(), 0);
    await viewer.goto(`${BASE}/settings?tab=privacy`);
    await viewer.getByText('Only owners and admins can view the audit log.').waitFor();
    await viewer.goto(`${BASE}/matching`);
    await viewer.getByText('Role Matching', { exact: true }).first().waitFor();
    assert.equal(await viewer.getByRole('link', { name: 'New job' }).count(), 0);
  });

  await step('no browser errors during the run', async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  await browser.close();
  await server.close();
  console.log(`\n${passed} steps passed${process.exitCode ? ', some FAILED' : ''}`);
}
