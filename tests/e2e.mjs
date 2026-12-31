// Plays a real game across several browsers: `npm run build`, then `npm run test:e2e`.
// Needs Playwright with Chromium installed. Screenshots go to the folder given as argument.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2] ?? '/tmp/tandem-shots';
await mkdir(shots, { recursive: true });

// Serve the build under a sub-path without any special headers, as GitHub Pages does.
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', wasm: 'application/wasm', woff2: 'font/woff2' };
const web = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.replace(/^\/tandem-chess\//, '') || 'index.html';
  try {
    const body = await readFile(new URL(`../dist/${path}`, import.meta.url));
    res.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] ?? 'text/plain' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4180, '127.0.0.1');
const signalling = PeerServer({ port: 9009, host: '127.0.0.1', path: '/' });
const URL0 = 'http://localhost:4180/tandem-chess/?peer=localhost:9009';

const browser = await chromium.launch();
const problems = [];
async function person(options = {}, from = browser) {
  const context = await from.newContext({ ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('  console:', m.text()));
  return page;
}
const seat = (page, label) => page.locator('.seat button', { hasText: label }).first();
const square = (page, name) => page.locator(`.playable [aria-label^="${name}"]`);
async function play(page, from, to) {
  await page.locator('.status.mine').waitFor({ timeout: 15_000 });
  await square(page, from).click();
  await square(page, to).click();
}

async function together() {
  console.log('Host creates a game for three people');
  const host = await person({ viewport: { width: 1280, height: 800 } });
  await host.goto(URL0);
  await host.waitForFunction(() => window.crossOriginIsolated);
  await host.screenshot({ path: `${shots}/home.png` });
  await host.getByLabel('Your name').fill('Hanna');
  await host.locator('.settings label', { hasText: /^3$/ }).first().click();
  await host.getByRole('button', { name: 'Create game' }).click();
  await host.locator('.qr svg').waitFor();
  await host.waitForFunction(() => !document.querySelector('.warning'));
  const code = await host.locator('.gamecode').textContent();

  console.log('Ben scans the QR code with the website’s own scanner');
  // Film the QR code: one picture as an uncompressed video for the fake camera.
  const luma = await host.evaluate(async () => {
    const svg = new XMLSerializer().serializeToString(document.querySelector('.qr svg'));
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 480 });
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 480, 480);
    c.drawImage(image, 60, 60, 360, 360);
    return Array.from(c.getImageData(0, 0, 480, 480).data).filter((_, i) => i % 4 === 0);
  });
  const film = `${shots}/qr.y4m`;
  await writeFile(film, Buffer.concat([
    Buffer.from('YUV4MPEG2 W480 H480 F10:1 Ip A1:1 C420\nFRAME\n'), Buffer.from(luma), Buffer.alloc(480 * 480 / 2, 128),
  ]));
  const withCamera = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`],
  });
  const ben = await person({ ...devices['iPhone 13'], defaultBrowserType: undefined }, withCamera);
  await ben.goto(URL0);
  await ben.waitForFunction(() => window.crossOriginIsolated);
  await ben.screenshot({ path: `${shots}/home-phone.png`, fullPage: true });
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByRole('button', { name: 'Scan QR code' }).click();
  await ben.locator('.lobby').waitFor({ timeout: 15_000 });

  console.log('Cleo opens the link from the QR code');
  const cleo = await person({ viewport: { width: 375, height: 667 }, hasTouch: true, deviceScaleFactor: 2 });
  await cleo.goto(`${URL0}#j=${code}`);
  await cleo.getByLabel('Your name').fill('Cleo');
  await cleo.getByRole('button', { name: `Join ${code}` }).click();
  await cleo.locator('.lobby').waitFor({ timeout: 15_000 });
  await host.getByText('Everyone is here').waitFor();
  await host.screenshot({ path: `${shots}/lobby.png` });
  await ben.screenshot({ path: `${shots}/lobby-phone.png`, fullPage: true });

  console.log('Late guest is refused');
  const late = await person();
  await late.goto(`${URL0}#j=${code}`);
  await late.getByRole('button', { name: `Join ${code}` }).click();
  await late.getByText('already full').waitFor();

  // Hanna: white on A. Ben: black on B (her teammate). Cleo: black on A. Bot: white on B.
  assert.match(await seat(host, 'Cleo').textContent(), /Board A, black/);
  await host.getByRole('button', { name: 'Start with 1 bot' }).click();
  await play(host, 'e2', 'e4');
  await play(cleo, 'd7', 'd5');
  await play(host, 'e4', 'd5');
  console.log('Ben receives the captured pawn and places it');
  await ben.locator('.main button.slot:not(.empty)').waitFor();
  await play(ben, 'a7', 'a6');
  await ben.locator('.status.mine').waitFor({ timeout: 15_000 });
  await ben.locator('.main button.slot:not(.empty)').click();
  const target = ben.locator('.playable .square.target').first();
  await ben.screenshot({ path: `${shots}/drop-phone.png` });
  const label = await target.getAttribute('aria-label');
  await target.click();
  await square(ben, `${label.slice(0, 2)} black pawn`).waitFor();
  await ben.locator('.main button.slot.empty').nth(4).waitFor();
  await host.locator('.side .last').first().waitFor();

  console.log('Dragging a piece works, and an illegal drag does nothing');
  await play(cleo, 'g8', 'f6');
  await host.locator('.status.mine').waitFor();
  await square(host, 'g1').dragTo(square(host, 'g5'));
  await square(host, 'g1 white knight').waitFor();
  await square(host, 'g1').dragTo(square(host, 'f3'));
  await square(cleo, 'f3 white knight').waitFor();
  await host.screenshot({ path: `${shots}/game.png` });
  await cleo.screenshot({ path: `${shots}/game-small-phone.png` });

  console.log('Ben reloads and is back in his seat; the host reloads and the game goes on');
  await ben.reload();
  await ben.locator('.game').waitFor({ timeout: 15_000 });
  await host.reload();
  await host.locator('.game').waitFor();
  await square(host, 'f3 white knight').waitFor();
  await play(cleo, 'f6', 'd5');
  await square(host, 'd5 black knight').waitFor({ timeout: 40_000 });

  console.log('Resigning needs both teammates');
  await ben.waitForFunction(() => !document.querySelector('.notice p'), null, { timeout: 40_000 });
  await host.getByRole('button', { name: 'Resign' }).click();
  await host.getByRole('button', { name: 'Sure?' }).click();
  await ben.getByText('Your teammate wants to resign').waitFor();
  assert.equal(await cleo.locator('.notice p').count(), 0);
  await ben.locator('.notice').getByRole('button', { name: 'Play on' }).click();
  await host.locator('.notice p').waitFor({ state: 'detached' });
  await ben.getByRole('button', { name: 'Resign' }).click();
  await ben.getByRole('button', { name: 'Sure?' }).click();
  await host.locator('.notice').getByRole('button', { name: 'Resign' }).click();
  await cleo.getByText('Your team wins').waitFor();
  await cleo.screenshot({ path: `${shots}/result-phone.png` });
  await host.getByText('You resigned together').waitFor();
  await host.screenshot({ path: `${shots}/result.png` });

  await withCamera.close();
}

async function alone() {
  console.log('One person against and with three expert bots');
  const solo = await person({ viewport: { width: 1280, height: 800 } });
  await solo.goto(URL0);
  await solo.waitForFunction(() => window.crossOriginIsolated);
  await solo.locator('.settings label', { hasText: /^1$/ }).first().click();
  await solo.getByLabel('Expert').click();
  await solo.getByRole('button', { name: 'Create game' }).click();
  await solo.getByText('Settings', { exact: true }).click();
  await solo.getByText('Bots are played by Fairy-Stockfish').waitFor({ timeout: 15_000 });
  await solo.getByRole('button', { name: 'Start with 3 bots' }).click();
  await play(solo, 'e2', 'e4');
  await solo.locator('.status.mine').waitFor({ timeout: 15_000 });
  await solo.waitForTimeout(12_000);
  assert.ok(await solo.locator('.side .last').count());
  await solo.screenshot({ path: `${shots}/solo.png` });
}

try {
  await Promise.all([together(), alone()]);
  assert.deepEqual(problems, []);
  console.log('All good');
} finally {
  await browser.close();
  web.close();
  signalling.close?.();
  setTimeout(() => process.exit(), 500);
}
