import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {returningVisitor} from './returning-visitor.mjs';

const browser = await chromium.launch({headless: true});
try {
  for (const width of [390, 768]) {
    const page = await browser.newPage({viewport: {width, height: 1000}, isMobile: true, hasTouch: true});
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await returningVisitor(page);
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:4173/work-and-ai/');
    await page.getByRole('tab', {name: 'Occupation map', exact: true}).click();
    const map = page.getByTestId('occupation-map');
    await page.getByTestId('map-node').first().waitFor();
    await map.scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    const touch = async (type, points) => {
      await cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points.map(([id, x, y]) => ({id, x, y}))});
      await page.evaluate(() => new Promise(requestAnimationFrame));
    };
    const view = async () => (await map.getAttribute('viewBox')).split(' ').map(Number);
    const center = async () => {const b = await map.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2];};
    const pinch = async (from, to) => {
      const [x, y] = await center();
      await touch('touchStart', [[1, x - from, y], [2, x + from, y]]);
      for (let i = 1; i <= 8; i++) {
        const d = from + (to - from) * i / 8;
        await touch('touchMove', [[1, x - d, y], [2, x + d, y]]);
      }
      await touch('touchEnd', []);
    };
    const anchor = await center();
    const worldAt = () => map.evaluate((svg, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
      return [p.x, p.y];
    }, anchor);
    const worldBefore = await worldAt();
    await pinch(30, 60);
    const worldAfter = await worldAt();
    assert(Math.hypot(worldAfter[0] - worldBefore[0], worldAfter[1] - worldBefore[1]) < 1, 'pinch stays anchored between the fingers');
    assert(Math.abs((await view())[2] - 360) < 1, 'native pinch zooms from the initial full view');
    assert.equal(await page.locator('[data-testid="map-node"][aria-pressed="true"]').count(), 0, 'pinch does not select a circle');
    await pinch(15, 100);
    assert.equal((await view())[2], 180, 'zoom caps at 4x');
    await pinch(100, 10);
    assert.deepEqual(await view(), [0, 0, 720, 660], 'pinch out restores full view and caps at 1x');

    // Start on an actual occupation: pinch must not trigger its tap selection.
    const node = page.getByTestId('map-node').first();
    const box = await node.boundingBox();
    const nx = box.x + box.width / 2, ny = box.y + box.height / 2;
    const direction = nx < width / 2 ? 1 : -1;
    await touch('touchStart', [[1, nx, ny], [2, nx + direction * 25, ny]]);
    await touch('touchMove', [[1, nx, ny], [2, nx + direction * 50, ny]]);
    assert(Math.abs((await view())[2] - 360) < 1, 'pinch starting on a circle zooms');
    await touch('touchEnd', [[2, nx + direction * 50, ny]]);
    const beforePan = await view();
    await touch('touchMove', [[1, nx - direction * 20, ny + 20]]);
    assert.notDeepEqual(await view(), beforePan, 'remaining finger continues panning');
    await touch('touchCancel', []);
    assert.equal(await page.locator('[data-testid="map-node"][aria-pressed="true"]').count(), 0);
    await page.getByRole('button', {name: 'Reset view', exact: true}).click();
    await map.scrollIntoViewIfNeeded();
    await node.tap();
    assert.equal(await node.getAttribute('aria-pressed'), 'true', 'fresh tap selects after cancelled gesture');
    await page.getByRole('button', {name: 'Reset view', exact: true}).click();
    await map.scrollIntoViewIfNeeded();
    await pinch(30, 60);
    assert.equal(await node.getAttribute('aria-pressed'), 'true', 'pinch preserves existing selection');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1, 'map zoom does not zoom the page');
    const scrollBefore = await page.evaluate(() => scrollY);
    await touch('touchStart', [[1, 2, 700]]);
    await touch('touchMove', [[1, 2, 600]]);
    await touch('touchMove', [[1, 2, 500]]);
    await touch('touchEnd', []);
    assert((await page.evaluate(() => scrollY)) > scrollBefore, 'swiping outside the map scrolls the page');
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`PASS: native touch zoom, limits, node gestures, pan, cancellation, taps and page scrolling at ${width}px`);
  }
} finally {
  await browser.close();
}
