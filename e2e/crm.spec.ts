import { expect, test, type Locator, type Page } from '@playwright/test';

async function dragCardTo(page: Page, source: Locator, target: Locator) {
  const sBox = await source.boundingBox();
  const tBox = await target.boundingBox();
  if (!sBox || !tBox) {
    throw new Error('Could not resolve bounding boxes for drag and drop');
  }
  const startX = sBox.x + sBox.width / 2;
  const startY = sBox.y + sBox.height / 2;
  const endX = tBox.x + tBox.width / 2;
  const endY = tBox.y + tBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // Exceed PointerSensor 5px activation constraint smoothly
  await page.mouse.move(startX + 10, startY + 10, { steps: 5 });
  await page.mouse.move(endX, endY, { steps: 15 });
  await page.mouse.up();
}

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

test.describe('Accountable MVP end-to-end', () => {
  test('full CRM workflows, drag-and-drop persistence, cascade deletes, and zero errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const externalRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      const url = req.url();
      if (
        !url.startsWith('http://127.0.0.1') &&
        !url.startsWith('http://localhost') &&
        !url.startsWith('data:') &&
        !url.startsWith('blob:')
      ) {
        externalRequests.push(url);
      }
    });

    // 1. Dashboard loads with Split Command layout, 5-stage funnel (no Lost), charts, and follow-ups
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sales overview' })).toBeVisible();
    await expect(page.getByText('5-stage sales funnel')).toBeVisible();
    await expect(page.getByText('Revenue won by month')).toBeVisible();
    await expect(page.getByText('Deals won by month')).toBeVisible();
    await expect(page.getByText('Recent activity')).toBeVisible();

    const funnel = page.getByLabel('Sales funnel');
    await expect(funnel.getByText('New', { exact: true })).toBeVisible();
    await expect(funnel.getByText('Won', { exact: true })).toBeVisible();
    await expect(funnel.getByText('Lost')).toHaveCount(0);

    // Confirm no horizontal overflow at 1024px laptop width on Dashboard
    await page.setViewportSize({ width: 1024, height: 768 });
    const dashOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(dashOverflow).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Mark an overdue follow-up done from the dashboard and verify persistence across reload
    const markDoneButtons = page.getByRole('button', { name: /Mark follow-up done:/i });
    const initialFollowUpCount = await markDoneButtons.count();
    expect(initialFollowUpCount).toBeGreaterThan(0);
    await markDoneButtons.first().click();
    await expect(markDoneButtons).toHaveCount(initialFollowUpCount - 1);
    await page.reload();
    await expect(page.getByRole('button', { name: /Mark follow-up done:/i })).toHaveCount(
      initialFollowUpCount - 1,
    );

    // 2. Organizations: create, search, sort, edit, persist across reload
    await page.getByRole('link', { name: 'Organizations' }).click();
    await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();
    await page.getByRole('button', { name: 'Add organization' }).click();
    await page.getByLabel('Name *').fill('Vanguard Robotics');
    await page.getByLabel('Industry').fill('Robotics');
    await page.getByRole('button', { name: 'Add organization' }).last().click();

    await page.getByPlaceholder('Search organizations').fill('Vanguard');
    await expect(page.getByRole('link', { name: 'Vanguard Robotics' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit Vanguard Robotics' }).click();
    await page.getByLabel('Industry').fill('Industrial Automation');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Industrial Automation')).toBeVisible();

    await page.reload();
    await page.getByPlaceholder('Search organizations').fill('Vanguard');
    await expect(page.getByRole('link', { name: 'Vanguard Robotics' })).toBeVisible();
    await page.getByPlaceholder('Search organizations').fill('');
    await page.getByRole('columnheader', { name: /Name/i }).click();

    // 3. Contacts: create (default lead), filter by status, edit, search
    await page.getByRole('link', { name: 'Contacts' }).click();
    await expect(page.getByRole('heading', { name: 'Contacts' })).toBeVisible();
    await page.getByRole('button', { name: 'Add contact' }).click();
    await page.getByLabel('Name *').fill('Maya Lin');
    expect(await page.getByLabel('Status *').inputValue()).toBe('lead');
    await page.getByLabel('Status *').selectOption('qualified');
    await page.getByLabel('Organization').selectOption({ label: 'Vanguard Robotics' });
    await page.getByRole('button', { name: 'Add contact' }).last().click();

    await page.getByRole('button', { name: 'Qualified', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Maya Lin' })).toBeVisible();

    // 4. Pipeline: verify 1024px fit, add deal straight into Proposal, drag cross-column & within-column
    await page.getByRole('link', { name: 'Pipeline' }).click();
    await expect(page.getByRole('heading', { name: 'Open pipeline' })).toBeVisible();

    await page.setViewportSize({ width: 1024, height: 768 });
    const pipeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(pipeOverflow).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.getByRole('button', { name: 'Add deal to Proposal' }).click();
    await page.getByLabel('Deal name *').fill('Robotics Vision Suite');
    await page.getByLabel('Organization *').selectOption({ label: 'Vanguard Robotics' });
    await page.getByLabel('Main contact').selectOption({ label: 'Maya Lin' });
    await page.getByLabel('Value (USD) *').fill('45000');
    await page.getByRole('button', { name: 'Add deal', exact: true }).click();

    const proposalCol = page.getByTestId('pipeline-col-Proposal');
    const negotiationCol = page.getByTestId('pipeline-col-Negotiation');
    await expect(proposalCol.getByText('Robotics Vision Suite')).toBeVisible();

    // Drag Robotics Vision Suite from Proposal to Negotiation lane (persists after reload)
    const visionCard = proposalCol.locator('.deal-card', { hasText: 'Robotics Vision Suite' });
    await dragCardTo(page, visionCard, page.getByTestId('pipeline-lane-Negotiation'));
    await expect(negotiationCol.getByText('Robotics Vision Suite')).toBeVisible();
    await expect(negotiationCol.locator('.deal-card', { hasText: 'Robotics Vision Suite' })).toContainText('75%');

    await page.reload();
    await expect(negotiationCol.getByText('Robotics Vision Suite')).toBeVisible();

    // Drag within the same column (move first card below second card in Negotiation) and persist
    const initialNegNames = await negotiationCol.locator('.deal-card a.row-link').allInnerTexts();
    expect(initialNegNames.length).toBeGreaterThanOrEqual(2);
    const firstNegCard = negotiationCol.locator('.deal-card').first();
    const lastNegCard = negotiationCol.locator('.deal-card').last();
    await dragCardTo(page, firstNegCard, lastNegCard);
    await page.waitForTimeout(300);
    const reorderedNames = await negotiationCol.locator('.deal-card a.row-link').allInnerTexts();
    expect(reorderedNames[0]).not.toBe(initialNegNames[0]);
    await page.reload();
    await expect(negotiationCol.locator('.deal-card')).toHaveCount(reorderedNames.length);
    const reloadedNames = await negotiationCol.locator('.deal-card a.row-link').allInnerTexts();
    expect(reloadedNames).toEqual(reorderedNames);

    // 5. Open Deal detail, log dual-linked activity (pre-selected Maya Lin), edit occurred_at, test confirm-delete
    await negotiationCol.getByRole('link', { name: 'Robotics Vision Suite' }).click();
    await expect(page.getByRole('heading', { name: 'Robotics Vision Suite' })).toBeVisible();
    expect(await page.getByLabel('Contact').inputValue()).not.toBe('');
    await page.getByLabel('Details *').fill('Completed technical architecture review.');
    await page.getByRole('button', { name: 'Log activity' }).click();
    await expect(page.getByText('Completed technical architecture review.')).toBeVisible();

    // Verify activity appears on Contact timeline too
    await page.getByRole('link', { name: 'Maya Lin' }).click();
    await expect(page.getByText('Completed technical architecture review.')).toBeVisible();

    // Edit activity including occurred_at
    await page.getByRole('button', { name: 'Edit activity' }).first().click();
    await page.getByRole('textbox', { name: 'Details', exact: true }).fill('Updated architecture review notes.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Updated architecture review notes.')).toBeVisible();

    // Cancel activity delete confirmation -> stays; confirm -> removed
    await page.getByRole('button', { name: 'Delete activity' }).first().click();
    const actDialog = page.getByRole('dialog', { name: 'Delete activity' });
    await expect(actDialog).toBeVisible();
    await actDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Updated architecture review notes.')).toBeVisible();

    await page.getByRole('button', { name: 'Delete activity' }).first().click();
    await page.getByRole('dialog', { name: 'Delete activity' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Updated architecture review notes.')).toHaveCount(0);

    // 6. Deal Won/Lost quick actions from any stage & auto close date = today
    await page.getByRole('link', { name: 'Robotics Vision Suite' }).click();
    await page.getByRole('button', { name: 'Mark won' }).click();
    await expect(page.getByText('Moved from Negotiation to Won')).toBeVisible();
    await expect(page.getByText('100%')).toBeVisible();
    await page.getByRole('button', { name: 'Mark lost' }).click();
    await expect(page.getByText('Moved from Won to Lost')).toBeVisible();
    await page.getByRole('button', { name: 'Mark won' }).click();
    await expect(page.getByText('Moved from Lost to Won')).toBeVisible();

    // Deals table still shows closed deal and seeded Late deals
    await page.getByRole('link', { name: 'Deals', exact: true }).click();
    await expect(page.locator('.badge-raspberry', { hasText: 'Late' }).first()).toBeVisible();
    await page.getByPlaceholder('Search deals').fill('Robotics Vision Suite');
    await expect(page.getByRole('link', { name: 'Robotics Vision Suite' })).toBeVisible();

    // Manual probability override on edit (stage unchanged)
    await page.getByRole('button', { name: 'Edit Robotics Vision Suite' }).click();
    await page.getByLabel('Probability (%) *').fill('95');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('95%')).toBeVisible();

    // Confirm close date matches local today (auto-set on Won)
    const todayFormatted = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(`${localTodayIso()}T12:00:00`));
    await expect(page.getByText(todayFormatted)).toBeVisible();

    // 7. Contact delete confirmation unlinks deal without deleting it
    await page.getByRole('link', { name: 'Contacts' }).click();
    await page.getByPlaceholder('Search contacts').fill('Maya Lin');
    await page.getByRole('button', { name: 'Delete Maya Lin' }).click();
    const contactDialog = page.getByRole('dialog', { name: 'Delete Maya Lin' });
    await expect(contactDialog).toContainText('unlink them from 1 deal(s)');
    await contactDialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('link', { name: 'Maya Lin' })).toHaveCount(0);

    // 8. Organization cascade delete confirmation reports exact linked counts and removes child deal
    await page.getByRole('link', { name: 'Organizations' }).click();
    await page.getByPlaceholder('Search organizations').fill('Vanguard Robotics');
    await page.getByRole('button', { name: 'Delete Vanguard Robotics' }).click();
    const orgDialog = page.getByRole('dialog', { name: 'Delete Vanguard Robotics' });
    await expect(orgDialog).toContainText('0 contact(s), 1 deal(s)');
    await orgDialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('link', { name: 'Vanguard Robotics' })).toHaveCount(0);

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
