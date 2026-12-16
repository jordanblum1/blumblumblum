// Easter-egg checks. Run: npx playwright test (EVIDENCE=1 also saves
// screenshots to docs/egg-evidence and records videos in test-results).
import { test, expect, chromium } from '@playwright/test';

const shot = (page, name) =>
  process.env.EVIDENCE &&
  page.screenshot({ path: `docs/egg-evidence/${test.info().project.name}-${name}.png`, scale: 'css' });

const isMobile = () => Boolean(test.info().project.use.isMobile);
const tap = (locator) => (isMobile() ? locator.tap() : locator.click());

const open = async (page) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/is-ready/);
};

const center = async (locator) => {
  const box = await locator.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};

// A point that actually lands on the piece's paint, nearest its center.
const hit = (page, selector) =>
  page.locator(selector).evaluate((piece) => {
    const r = piece.getBoundingClientRect();
    const points = [];
    for (let i = 0; i <= 12; i += 1) {
      for (let j = 0; j <= 12; j += 1) points.push([r.x + (r.width * i) / 12, r.y + (r.height * j) / 12]);
    }
    const d = ([x, y]) => Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2);
    points.sort((a, b) => d(a) - d(b));
    return points.find(([x, y]) => document.elementFromPoint(x, y)?.closest('.logo-piece') === piece);
  });

// Real touch input on the phone project, mouse on desktop.
const pointer = async (page) => {
  if (!isMobile()) {
    return {
      down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); },
      move: (x, y) => page.mouse.move(x, y, { steps: 10 }),
      up: () => page.mouse.up(),
    };
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  let at;
  return {
    down: (x, y) => touch('touchStart', [(at = { x, y })]),
    move: async (x, y) => {
      const from = at;
      for (let i = 1; i <= 10; i += 1) {
        at = { x: from.x + ((x - from.x) * i) / 10, y: from.y + ((y - from.y) * i) / 10 };
        await touch('touchMove', [at]);
      }
    },
    up: () => touch('touchEnd', []),
  };
};

test('clay egg: triple tap morphs into clay, squishes, and exits', async ({ page }) => {
  await open(page);
  const logo = page.locator('[data-logo-button]');
  const grab = await hit(page, '.logo-piece-1');
  for (let i = 0; i < 3; i += 1) await tap(logo);
  await expect(page.locator('.logo-panel')).toHaveClass(/is-clay/, { timeout: 20_000 });
  await page.waitForTimeout(900);
  await shot(page, 'clay');

  const p = await pointer(page);
  await p.down(...grab);
  await page.waitForTimeout(350);
  await shot(page, 'clay-squish');
  await p.move(grab[0] + 140, grab[1] + 20);
  await p.up();
  await page.waitForTimeout(500);
  await shot(page, 'clay-spin');

  if (isMobile()) await tap(page.getByRole('button', { name: 'Restore logo' }));
  else await page.keyboard.press('Escape');
  await expect(page.locator('.logo-panel')).not.toHaveClass(/is-clay/);
});

test('catch the letters: bbb drops the pieces, dragging them home rebuilds the logo', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('b');
  await expect(page.locator('.loose-letter')).toHaveCount(4);
  await page.waitForTimeout(1250);
  await shot(page, 'catch-fallen');

  const p = await pointer(page);
  for (let i = 1; i <= 4; i += 1) {
    const piece = page.locator('.loose-letter').nth(i - 1);
    const grab = await center(piece);
    const [px, py] = await center(piece);
    const [sx, sy] = await center(page.locator('.brand-mark .logo-piece').nth(i - 1));
    await p.down(...grab);
    await p.move(sx + grab[0] - px, sy + grab[1] - py);
    await p.up();
    await expect(piece).toBeDisabled();
    if (i === 2) await shot(page, 'catch-half');
  }

  await expect(page.locator('[data-toast]')).toContainText('blumblumblum');
  await expect(page.locator('.loose-letter')).toHaveCount(0);
  await shot(page, 'catch-done');
});

test('catch the letters: Esc puts the pieces back', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('b');
  await expect(page.locator('.loose-letter')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(page.locator('.loose-letter')).toHaveCount(0);
  await expect
    .poll(() => page.locator('.logo-piece-4').evaluate((el) => getComputedStyle(el).translate))
    .toBe('none');
});

test('Lucky Links: long-press reveals the slot machine and does not count as a tap', async ({ page }) => {
  await open(page);
  const logo = page.locator('[data-logo-button]');
  const p = await pointer(page);
  await p.down(...(await hit(page, '.logo-piece-1')));
  await page.waitForTimeout(750);
  await p.up();
  await page.waitForTimeout(600);
  await shot(page, 'lucky-long-press');

  await expect(page.locator('[data-lucky-machine]')).toBeVisible();
  await expect(page.locator('[data-lucky-winner]')).toBeHidden();
  await shot(page, 'lucky-reveal');
  await page.getByRole('button', { name: 'Return to links', exact: true }).click();

  // Had the long-press counted as tap one, two more taps would summon the clay.
  await tap(logo);
  await tap(logo);
  await page.waitForTimeout(1_500);
  await expect(page.locator('.logo-panel')).not.toHaveClass(/is-clay/);
});

test('a short tap replays the logo and never opens Lucky Links', async ({ page }) => {
  await open(page);
  const logo = page.locator('[data-logo-button]');
  await tap(logo);
  await expect(logo).toHaveClass(/is-replaying/);
  await page.waitForTimeout(1_500);
  await expect(page.locator('[data-lucky-machine]')).toBeHidden();
  await expect(page.locator('[data-toast]')).not.toContainText('Today');
});

test('HTML-in-Canvas feature probe', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'probe once');
  const args = ['--enable-blink-features=CanvasDrawElement', '--enable-features=CanvasDrawElement'];
  for (const channel of [undefined, 'chrome']) {
    const browser = await chromium.launch({ channel, args }).catch(() => null);
    if (!browser) {
      console.log(`[html-in-canvas] ${channel} is not installed`);
      continue;
    }
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:4501/');
    const detect = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      return {
        drawElementImage: 'drawElementImage' in CanvasRenderingContext2D.prototype,
        texElementImage2D: gl?.texElementImage2D?.length ?? false,
        texElementSubImage2D: Boolean(gl && 'texElementSubImage2D' in gl),
        requestPaint: 'requestPaint' in HTMLCanvasElement.prototype,
        contentDrawable: 'content' in HTMLCanvasElement.prototype,
      };
    });
    console.log(`[html-in-canvas] ${channel ?? 'bundled chromium'} ${browser.version()} ${JSON.stringify(detect)}`);
    await browser.close();
  }
});

test('film frames toggle the stored theme and play without typing or motion permission', async ({ page }) => {
  await page.addInitScript(() => {
    window.motionRequests = 0;
    Object.defineProperty(window, 'DeviceMotionEvent', { value: {
      requestPermission: async () => { window.motionRequests++; return 'denied'; },
    } });
  });
  await open(page);
  const darkroom = page.getByRole('switch', { name: 'Darkroom' });
  await tap(darkroom);
  await expect(darkroom).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-darkroom', 'on');
  await page.reload();
  await expect(darkroom).toBeChecked();
  await tap(darkroom);
  await expect(page.locator('html')).not.toHaveAttribute('data-darkroom');
  await tap(page.getByRole('button', { name: 'Catch the letters' }));
  await expect(page.locator('.loose-letter')).toHaveCount(4);
  expect(await page.evaluate(() => window.motionRequests)).toBe(0);
  await tap(page.getByRole('button', { name: 'Restore logo' }));
  await expect(page.locator('.loose-letter')).toHaveCount(0);
  await tap(page.getByRole('button', { name: 'Shake to play' }));
  await expect(page.locator('[data-toast]')).toContainText('Motion unavailable');
  expect(await page.evaluate(() => window.motionRequests)).toBe(1);
});

test('a sideways film pull starts the puzzle without switching themes', async ({ page }) => {
  await open(page);
  const p = await pointer(page);
  const frame = page.getByRole('switch', { name: 'Darkroom' });
  const [x, y] = await center(frame);
  await p.down(x, y);
  await p.move(x - 88, y);
  await p.up();
  await expect(page.locator('.loose-letter')).toHaveCount(4);
  await expect(frame).not.toBeChecked();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(page.locator('[data-toast]')).toContainText('Rebuilt');
  await expect(page.locator('[data-link-stage]')).toHaveJSProperty('inert', false);
});

test('the puzzle keeps progress through toolbar changes, rotation and tablet resizing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await tap(page.locator('[data-catch]'));
  const loose = page.locator('.loose-letter:enabled');
  for (const [width, height] of [[382, 616], [382, 580], [320, 568], [540, 720], [768, 1024], [1024, 768], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(loose).toHaveCount(height === 616 ? 4 : 3);
    await expect.poll(() => loose.evaluateAll(pieces => {
      const boxes = pieces.map(piece => piece.getBoundingClientRect()).sort((a, b) => a.x - b.x);
      return boxes.every((box, i) => box.left >= (boxes[i - 1]?.right ?? 0) && box.right <= innerWidth &&
        box.top >= 0 && box.bottom <= innerHeight &&
        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.matches('.loose-letter'));
    })).toBe(true);
    if (height === 616) await tap(loose.first());
  }
  for (let i = 0; i < 3; i++) await tap(loose.first());
  await expect(page.locator('[data-toast]')).toContainText('Rebuilt');
  await expect(page.locator('.letter-board')).toHaveCount(0);
  await expect(page.locator('[data-link-stage]')).toHaveJSProperty('inert', false);
});

test('shake needs permission and deliberate reversals, with or without gravity', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'DeviceMotionEvent', { value: { requestPermission: async () => 'granted' } });
  });
  await open(page);
  const shake = page.getByRole('button', { name: 'Shake to play' });
  const board = page.locator('.letter-board');
  const samples = (xs, linear = true) => page.evaluate(async ({ xs, linear }) => {
    for (const x of xs) {
      const event = new Event('devicemotion');
      const name = linear ? 'acceleration' : 'accelerationIncludingGravity';
      window.dispatchEvent(Object.assign(event, { [name]: { x, y: 0, z: linear ? 0 : 9.81 } }));
      await new Promise(resolve => setTimeout(resolve, 85));
    }
  }, { xs, linear });
  await samples([12, -12, 12]);
  await expect(board).toHaveCount(0);
  await tap(shake);
  await samples([0, 2, -1, 3, -2, 0, 15, 0, 0, 0]);
  await expect(board).toHaveCount(0);
  await samples([0, 0, 0, 12, -12, 12]);
  await expect(board).toBeVisible();
  await tap(page.locator('.logo-exit'));
  await expect(board).toHaveCount(0);
  await samples([0, 13, -13, 13], false);
  await expect(board).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(board).toHaveCount(0);
  await tap(shake);
  await samples([12, -12, 12]);
  await expect(board).toHaveCount(0);
});

test('sliding BLUM makes clay without starting the slot machine', async ({ page }) => {
  await open(page);
  const p = await pointer(page);
  const [x, y] = await center(page.locator('[data-logo-button]'));
  await p.down(x, y);
  await p.move(x + 78, y);
  await p.up();
  await expect(page.locator('.logo-panel')).toHaveClass(/is-clay/, { timeout: 20000 });
  await expect(page.locator('[data-lucky-machine]')).toBeHidden();
  await tap(page.locator('.logo-exit'));
  await expect(page.locator('.logo-panel')).not.toHaveClass(/is-clay/);
});

test('an interrupted drag remains playable and a silent sensor falls back to the film', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'DeviceMotionEvent', { value: { requestPermission: async () => 'granted' } });
  });
  await open(page);
  const shake = page.locator('[data-shake]');
  await tap(shake);
  await expect(shake).toHaveAttribute('aria-pressed', 'true');
  await expect(shake).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-toast]')).toContainText('Slide the film');
  await tap(page.locator('[data-catch]'));
  const first = page.locator('.loose-letter').first();
  await page.waitForTimeout(1150);
  const p = await pointer(page);
  const [x, y] = await center(first);
  await p.down(x, y);
  await p.move(x, y - 80);
  await p.up();
  await expect(first).toBeEnabled();
  await tap(first);
  await expect(first).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.letter-board')).toHaveCount(0);
});
