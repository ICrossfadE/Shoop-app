import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Page, Database } from '../019-shopping-workflow/check-workflow.mts';

// Use the existing production/SQL fixture and real pointer hit testing for the overlay.
export async function checkProductLinks({ db, owner, wid, cid, output, errors }: {
  db: Database; owner: Page; wid: string; cid: string; output: string; errors: string[];
}) {
  const origin = 'http://127.0.0.1:3191';
  const modal = owner.locator('dialog[open]');
  const row = owner.locator('article').filter({ hasText: 'Товар із посиланням' });
  await owner.goto(origin + '/');
  await owner.getByRole('button', { name: 'Додати товар у категорію Їжа', exact: true }).click();
  await modal.getByLabel('Назва', { exact: true }).fill('Товар із посиланням');
  await modal.getByLabel('Ціна за штуку, грн').fill('25');
  const field = modal.getByLabel('Посилання на товар (необов’язково)', { exact: true });
  await field.fill('javascript:alert(1)');
  await modal.getByRole('button', { name: 'Зберегти', exact: true }).click();
  assert.equal(await field.getAttribute('aria-invalid'), 'true');
  assert.equal(Number((await db.query('select count(*) n from public.products where name=$1', ['Товар із посиланням'])).rows[0].n), 0);
  await field.fill('https://example.invalid/item?size=2#details');
  await modal.getByRole('button', { name: 'Зберегти', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  await owner.locator(`[data-category="${cid}"] .category-toggle`).click();
  await row.locator('.product-card-link').waitFor();
  const stored = (await db.query('select id,product_url from public.products where workspace_id=$1 and name=$2', [wid, 'Товар із посиланням'])).rows[0];
  assert.match(String(stored.id), /^[0-9a-f]{64}$/);
  assert.equal(stored.product_url, 'https://example.invalid/item?size=2#details');

  // Stub only the destination page, then exercise the browser's real new-tab behavior.
  const context = owner.context() as unknown as {
    route(url: string, handler: (route: { fulfill(options: object): Promise<void> }) => Promise<void>): Promise<void>;
    waitForEvent(event: 'page'): Promise<{ waitForLoadState(): Promise<void>; url(): string; close(): Promise<void> }>;
  };
  await context.route('https://example.invalid/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Product destination fixture</title>' }));
  const opened = context.waitForEvent('page');
  await row.locator('.product-card-link').click({ position: { x: 16, y: 16 } });
  const destination = await opened;
  await destination.waitForLoadState();
  assert.equal(destination.url(), stored.product_url);
  await destination.close();

  // Cancel navigation only in the fixture; real clicks must land on the native anchor.
  await owner.evaluate(() => {
    document.addEventListener('click', event => {
      const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>('.product-card-link');
      if (anchor) { event.preventDefault(); document.documentElement.dataset.clickedProductUrl = anchor.href; }
    });
  });
  const link = row.locator('.product-card-link');
  assert.equal(await link.getAttribute('target'), '_blank');
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  await link.click({ position: { x: 16, y: 16 } });
  assert.equal(await owner.evaluate(() => document.documentElement.dataset.clickedProductUrl), stored.product_url);
  await owner.evaluate(() => { delete document.documentElement.dataset.clickedProductUrl; });
  await owner.getByRole('button', { name: 'Дії: Товар із посиланням', exact: true }).click();
  await owner.getByRole('button', { name: 'Редагувати', exact: true }).click();
  assert.equal(await field.inputValue(), stored.product_url);
  assert.equal(await owner.evaluate(() => document.documentElement.dataset.clickedProductUrl), undefined, 'Menu must not navigate');
  await modal.getByLabel('Опис (необов’язково)').fill('Опис товару');
  await field.fill('https://example.invalid/replaced');
  await modal.getByRole('button', { name: 'Зберегти', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  assert.equal(await link.getAttribute('href'), 'https://example.invalid/replaced');
  await owner.reload();
  await owner.locator(`[data-category="${cid}"] .category-toggle`).click();
  await link.waitFor();
  assert.equal(await link.getAttribute('href'), 'https://example.invalid/replaced');

  // Every visible content area is covered, action buttons remain on top, themes share accent.
  let layouts = 0;
  for (const theme of ['light','dark','pink','light-blue','light-green','light-pink']) {
    await owner.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    for (const width of [320,390,1280]) {
      await owner.setViewportSize({ width, height: 950 });
      const state = await row.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const anchor = element.querySelector('.product-card-link')!;
        const linkRect = anchor.getBoundingClientRect();
        const targets = ['h3','.product-description','.compact-author','.product-price'];
        const covered = targets.every(selector => {
          const area = element.querySelector(selector)!.getBoundingClientRect();
          return document.elementFromPoint(area.x + area.width / 2, area.y + area.height / 2) === anchor;
        });
        const action = element.querySelector('button')!;
        const button = action.getBoundingClientRect();
        const hit = document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2);
        const probe = document.createElement('span');
        probe.style.color = 'var(--accent)'; element.append(probe);
        const accent = getComputedStyle(probe).color; probe.remove();
        const style = getComputedStyle(element);
        return { covered, buttonWorks: hit === action || action.contains(hit), accent, border: style.borderColor,
          lastChild: element.matches(':last-child'),
          borderWidths: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
          borderStyles: [style.borderTopStyle, style.borderRightStyle, style.borderBottomStyle, style.borderLeftStyle],
          fullArea: Math.abs(rect.width - linkRect.width) <= 2 && Math.abs(rect.height - linkRect.height) <= 2,
          overflow: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      assert.equal(state.covered, true, `${theme}/${width} link coverage`);
      assert.equal(state.buttonWorks, true, `${theme}/${width} actions covered`);
      assert.equal(state.fullArea, true);
      assert.equal(state.border, state.accent);
      // The legacy :last-child rule must never remove the bottom of a linked card.
      assert.equal(state.lastChild, true);
      assert.deepEqual(state.borderWidths, ['1px','1px','1px','1px'], `${theme}/${width} full border`);
      assert.deepEqual(state.borderStyles, ['solid','solid','solid','solid']);
      assert.equal(state.overflow, false);
      layouts++;
      if (width === 390 && ['light','dark'].includes(theme)) await owner.screenshot({ path: path.join(output, `product-${theme}-390.png`), fullPage: true });
    }
  }
  await owner.setViewportSize({ width: 390, height: 950 });
  await owner.getByRole('button', { name: 'Завершити Товар із посиланням', exact: true }).click();
  await modal.waitFor();
  assert.match((await modal.textContent())!, /витрати|покуп/i);
  await modal.getByRole('button', { name: 'Скасувати', exact: true }).click();
  await owner.getByRole('button', { name: 'Дії: Товар із посиланням', exact: true }).click();
  await owner.getByRole('button', { name: 'Редагувати', exact: true }).click();
  await field.fill('');
  await modal.getByRole('button', { name: 'Зберегти', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  assert.equal(await link.count(), 0);
  assert.equal((await db.query('select product_url from public.products where id=$1', [stored.id])).rows[0].product_url, null);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ status: 'PASS', layouts, create: true, validation: true, edit: true, reload: true, clear: true, overlay: true, controls: true, newTab: true }, null, 2));
  console.log('PASS: product link create/edit/clear/reload, SQL persistence, full-card overlay, independent controls and 18 themed layouts.');
}
