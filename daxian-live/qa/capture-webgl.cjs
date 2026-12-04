/** Capture the actual Act 5 component in an isolated, software-rendered browser. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const puppeteer = require('puppeteer-core');

const OUTPUT = path.resolve('webgl-qa-output');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
fs.mkdirSync(OUTPUT, { recursive: true });

async function main() {
  const chrome = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/opt/google/chrome/chrome',
  ].find((candidate) => candidate && fs.existsSync(candidate));
  if (!chrome) throw new Error('A Chrome executable was not found on the test runner');

  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const errors = [];
    const failedResponses = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('response', (response) => {
      if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
    });
    await page.goto('http://127.0.0.1:4173/webgl-qa.html', { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('#act5CanvasHost canvas', { timeout: 30000 });
    const info = await page.evaluate(() => {
      const canvas = document.querySelector('#act5CanvasHost canvas');
      const gl = canvas && canvas.getContext('webgl2');
      if (!gl) return { webgl2: false };
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        webgl2: true,
        version: gl.getParameter(gl.VERSION),
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
      };
    });
    console.log('WEBGL_QA_RENDERER ' + JSON.stringify(info));
    if (!info.webgl2) throw new Error('Act 5 fell back to 2D; this is not a WebGL visual capture');

    const shots = [];
    async function capture(name) {
      const screenshot = Buffer.from(await page.screenshot({ path: path.join(OUTPUT, `${name}.png`), type: 'png' }));
      shots.push({ name, screenshot });
      console.log(`WEBGL_QA_CAPTURE ${name} sha256=${crypto.createHash('sha256').update(screenshot).digest('hex')}`);
    }

    await page.waitForSelector('#a5NextConstellationBtn', { visible: true });
    await sleep(4500);
    await capture('01-galaxy');

    await page.click('#a5NextConstellationBtn');
    await page.waitForSelector('#a5AutoConnectBtn', { visible: true });
    await page.click('#a5AutoConnectBtn');
    await page.waitForSelector('#a5NextTreeBtn:not([disabled])', { visible: true });
    await sleep(3500);
    await capture('02-constellation');
    const portraitLoaded = await page.evaluate(() => performance.getEntriesByType('resource')
      .some((entry) => entry.name.includes('daxian_constellation_portrait.png')));
    if (!portraitLoaded || failedResponses.some((url) => url.includes('daxian_constellation_portrait.png'))) {
      throw new Error('Particle portrait source failed to load');
    }
    await page.mouse.move(170, 360);
    await page.mouse.down();
    await page.mouse.move(248, 373, { steps: 8 });
    await capture('02b-constellation-angled');
    await page.mouse.up();

    await page.click('#a5NextTreeBtn');
    await page.waitForSelector('#a5NextGiftBtn', { visible: true });
    await sleep(4500);
    await capture('03-tree');

    await page.click('#a5NextGiftBtn');
    await page.waitForSelector('#a5OpenGiftBtn', { visible: true });
    await sleep(4500);
    await capture('04-gift');

    await page.click('#a5OpenGiftBtn');
    await sleep(500);
    await capture('05-gift-open');
    await page.waitForSelector('#a6LetterSlot:not(.hidden) .a6-letter-card', { visible: true, timeout: 30000 });
    await capture('05b-letter-direct');
    await page.click('#a6BackMeadowBtn');
    await page.waitForSelector('#a6OpenLetterBtn', { visible: true });
    await sleep(800);
    await capture('05c-flower-valley');
    await page.click('#a6GoSignoffBtn');
    await page.waitForSelector('#a7FormalSignOffBtn', { visible: true });

    const hashes = new Set(shots.map(({ screenshot }) => crypto.createHash('sha256').update(screenshot).digest('hex')));
    if (hashes.size !== shots.length) throw new Error('Two captures were byte-identical; inspect the stage transitions');
    fs.writeFileSync(path.join(OUTPUT, 'renderer.json'), JSON.stringify({
      commit: process.env.GITHUB_SHA || 'local',
      browser: await browser.version(),
      renderer: info,
      viewport: { width: 390, height: 844, deviceScaleFactor: 1 },
      screenshots: shots.map(({ name }) => `${name}.png`),
      errors,
      failedResponses,
      note: 'Isolated component fixture, software rendering; this is not a physical phone or full-story run.',
    }, null, 2));

    // Contact sheet is built only from the screenshots just captured above.
    // Emit small, line-chunked JPEG data so the reviewer can inspect it when
    // direct artifact download is unavailable; PNG originals remain artifacts.
    const sheet = await browser.newPage();
    await sheet.setViewport({ width: 790, height: 1310, deviceScaleFactor: 1 });
    const cards = shots.map(({ name, screenshot }) =>
      `<figure><figcaption>${name}</figcaption><img src="data:image/png;base64,${screenshot.toString('base64')}"></figure>`
    ).join('');
    await sheet.setContent(`<style>body{margin:0;background:#17120f;color:#fff;font:14px sans-serif}main{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px}figure{margin:0}figcaption{padding:3px}img{display:block;width:100%;height:auto}</style><main>${cards}</main>`);
    const contact = Buffer.from(await sheet.screenshot({ path: path.join(OUTPUT, 'contact-sheet.jpg'), type: 'jpeg', quality: 65, fullPage: true }));
    const encoded = contact.toString('base64');
    for (let i = 0; i < encoded.length; i += 2048) console.log('WEBGL_QA_IMAGE_PART ' + encoded.slice(i, i + 2048));
    console.log('WEBGL_QA_IMAGE_END');
    if (errors.length) console.log('WEBGL_QA_PAGE_ERRORS ' + JSON.stringify(errors));
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
