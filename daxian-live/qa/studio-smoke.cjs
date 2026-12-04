/** Exercise the opening callers through the actual UI, and capture the result. */
const fs = require('node:fs');
const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
    await page.click('#goLiveBtn');
    await page.click('#closeIntroGuideBtn');
    await page.waitForSelector('[data-cue-id="guide-act1-shake"] [data-cue-cta]', { visible: true });
    await page.click('[data-cue-id="guide-act1-shake"] [data-cue-cta]');
    await page.waitForSelector('[data-cue-id="guide-act2-fish"] [data-cue-cta]', { visible: true, timeout: 15000 });
    await page.screenshot({ path: 'webgl-qa-output/06-studio.png' });
    await page.click('[data-cue-id="guide-act2-fish"] [data-cue-cta]');
    await page.waitForSelector('[data-ctx-say="我猜你穿的是红色"]', { visible: true });
    await page.click('[data-ctx-say="我猜你穿的是红色"]');
    await page.waitForFunction(() => {
      const save = JSON.parse(localStorage.getItem('daxian_2026_live_save_v4'));
      return save.activeCaller && !save.activeCaller.resolved && save.activeCaller.guessHistory?.length;
    });
    let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')));
    if (saved.activeCaller.resolved) throw new Error('Fish revealed immediately after a wrong guess');
    await page.screenshot({ path: 'webgl-qa-output/07-fish-retry.png' });
    const correct = { white: '奶白色', green: '绿色', blue: '深蓝色' }[saved.activeCaller.fishSecret.colorCanon];
    if (!correct) throw new Error('Unexpected fish secret');
    await page.click(`[data-ctx-say="我猜你穿的是${correct}"]`);
    await page.waitForSelector('[data-ctx-say="好吧，是我看错了"]', { visible: true });
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')));
    if (!saved.activeCaller?.resolved || saved.chronicle.callerRecords.at(-1)?.revisedToHit !== true) {
      throw new Error('Correct retry did not reveal and record revised hit');
    }
    await page.screenshot({ path: 'webgl-qa-output/07-fish-reveal.png' });
    const records = JSON.stringify(saved.chronicle.callerRecords);
    await page.click('[data-ctx-say="好吧，是我看错了"]');
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')));
    if (JSON.stringify(saved.chronicle.callerRecords) !== records) throw new Error('Banter changed the actual outcome');
    await page.click('[data-ctx-hangup]');
    await page.waitForSelector('[data-cue-id="guide-act3-skeptic"] [data-cue-cta]', { visible: true, timeout: 20000 });
    await page.click('[data-cue-id="guide-act3-skeptic"] [data-cue-cta]');
    await page.waitForSelector('[data-ctx-say="我猜保温杯里是热红酒"]', { visible: true });
    await page.click('[data-ctx-reveal]');
    await page.waitForSelector('[data-ctx-say="好吧，是我看错了"]', { visible: true });
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')));
    if (!saved.activeCaller?.resolved || saved.activeCaller.id !== 'skeptic') throw new Error('Cup guess did not reveal');
    if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    const encoded = fs.readFileSync('webgl-qa-output/06-studio.png').toString('base64');
    for (let i = 0; i < encoded.length; i += 2048) console.log('STUDIO_QA_IMAGE_PART ' + encoded.slice(i, i + 2048));
    console.log('STUDIO_QA_IMAGE_END');
    console.log('STUDIO_QA_OK: opening, fish wrong/retry/correct/reveal/banter, subsequent direct cup reveal');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
