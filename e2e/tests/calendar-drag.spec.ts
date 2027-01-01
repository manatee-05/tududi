import { test, expect, Page, Locator } from '@playwright/test';

// Dragging needs real layout, so the slot under the pointer, the drop and the
// way back to the list are checked here rather than in the unit tests.
const today = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const openWeek = async (page: Page, baseURL: string, name: string) => {
    await page.goto(`${baseURL}/login`);
    await page
        .getByTestId('login-email')
        .fill(process.env.E2E_EMAIL || 'test@tududi.com');
    await page
        .getByTestId('login-password')
        .fill(process.env.E2E_PASSWORD || 'password123');
    await page.getByTestId('login-submit').click();
    await page.waitForURL(/\/(dashboard|today|welcome)/, { timeout: 15000 });
    // A new account lands on the welcome page first; finish it so the calendar opens.
    await page.goto(`${baseURL}/welcome`);
    const welcomeStart = page.getByTestId('welcome-start');
    const isNew = await welcomeStart
        .waitFor({ timeout: 3000 })
        .then(() => true)
        .catch(() => false);
    if (isNew) {
        await welcomeStart.click();
        await page.waitForURL(/\/today/, { timeout: 15000 });
    }

    const { csrfToken } = await (
        await page.request.get(`${baseURL}/api/csrf-token`)
    ).json();
    const created = await page.request.post(`${baseURL}/api/task`, {
        headers: { 'x-csrf-token': csrfToken },
        data: { name, estimated_minutes: 60 },
    });
    expect(created.ok()).toBeTruthy();
    const { uid } = await created.json();
    // Blocks push each other down, so none may stay behind.
    const cleanUp = () =>
        page.request.delete(`${baseURL}/api/task/${uid}`, {
            headers: { 'x-csrf-token': csrfToken },
        });

    await page.goto(`${baseURL}/calendar?lng=en`);
    await page.getByRole('button', { name: 'Week', exact: true }).click();
    const row = page
        .locator('[data-drop="list"]')
        .getByRole('button', { name });
    await expect(row).toBeVisible();
    return { row, block: page.locator(`[title^="${name}, "]`), cleanUp };
};

const middle = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const slot = async (page: Page, hour: number) => {
    const cell = page.locator(
        `[data-drop="time"][data-date="${today()}"][data-hour="${hour}"]`
    );
    await cell.scrollIntoViewIfNeeded();
    const box = (await cell.boundingBox())!;
    return {
        x: box.x + box.width / 2,
        y: box.y + 2,
        width: box.width,
        height: box.height,
    };
};

test.describe('Dragging on the calendar', () => {
    // Both tests plan the same account's day.
    test.describe.configure({ mode: 'serial' });
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a task shows in each slot while dragged, and goes back to the list', async ({
        page,
        baseURL,
    }) => {
        const name = `Drag ${Date.now()}`;
        const { row, block, cleanUp } = await openWeek(page, baseURL!, name);

        const ten = await slot(page, 10);
        const from = await middle(row);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(ten.x, ten.y, { steps: 5 });
        await expect(block).toHaveAttribute('title', /10:00/);
        await page.mouse.move(ten.x, ten.y + ten.height / 4);
        await expect(block).toHaveAttribute('title', /10:15/);
        // An hour long: the row with its line, less the gap around a block.
        expect((await block.boundingBox())!.height).toBe(ten.height + 1 - 8);

        const saving = page.waitForResponse(
            (r) => r.url().includes('/work-time/') && r.ok()
        );
        await page.mouse.up();
        await expect(block).toHaveAttribute('title', /10:15/);
        await expect(row).toHaveCount(0);
        await saving;

        // The drop is not a click, and a click still opens the block.
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await block.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);

        // Escape puts a block back where it was.
        const held = await middle(block);
        await page.mouse.move(held.x, held.y);
        await page.mouse.down();
        await page.mouse.move(held.x, held.y + ten.height, { steps: 5 });
        await expect(block).toHaveAttribute('title', /11:15/);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await expect(block).toHaveAttribute('title', /10:15/);
        await expect(page.getByRole('dialog')).toHaveCount(0);

        const list = await middle(page.locator('[data-drop="list"]'));
        await page.mouse.move(held.x, held.y);
        await page.mouse.down();
        await page.mouse.move(list.x, list.y, { steps: 5 });
        await expect(row).toBeVisible();
        await page.mouse.up();
        await expect(block).toHaveCount(0);
        await expect(row).toBeVisible();

        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(block).toHaveAttribute('title', /10:15/);
        await expect(row).toHaveCount(0);
        await cleanUp();
    });

    test('a touch drag starts by holding still', async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({
            viewport: { width: 1366, height: 1024 },
            hasTouch: true,
        });
        const page = await context.newPage();
        const name = `Touch ${Date.now()}`;
        const { row, block, cleanUp } = await openWeek(page, baseURL!, name);
        const touch = await context.newCDPSession(page);
        const send = (type: string, points: { x: number; y: number }[]) =>
            touch.send('Input.dispatchTouchEvent', {
                type: type as 'touchStart',
                touchPoints: points,
            });

        const drag = async (
            item: Locator,
            to: { x: number; y: number },
            seen: RegExp
        ) => {
            const from = await middle(item);
            await send('touchStart', [from]);
            await page.waitForTimeout(450);
            for (let step = 1; step <= 6; step++) {
                await send('touchMove', [
                    {
                        x: from.x + ((to.x - from.x) * step) / 6,
                        y: from.y + ((to.y - from.y) * step) / 6,
                    },
                ]);
            }
            await expect(block).toHaveAttribute('title', seen);
            await send('touchEnd', []);
            await expect(block).toHaveAttribute('title', seen);
        };

        const nine = await slot(page, 9);
        await drag(row, nine, /9:00/);
        const half = await middle(block);
        // To another day of this week (Monday first) and two hours on.
        const weekday = new Date().getDay();
        const day = weekday > 0 && weekday < 4 ? nine.width : -nine.width;
        await drag(
            block,
            { x: half.x + day, y: half.y + 2 * nine.height },
            /11:00/
        );
        await cleanUp();
        await context.close();
    });
});
