/** Exercise and capture the restored, real 2.5D travel scenes. */
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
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
    await page.goto('http://127.0.0.1:4173/travel-qa.html?act=la', { waitUntil: 'networkidle0' });
    await page.waitForSelector('#laBoardwalkPano canvas', { visible: true });
    await sleep(1200);
    await page.screenshot({ path: 'webgl-qa-output/08-la-boardwalk.png' });
    await page.click('#laWalkToPier');
    await page.waitForFunction(() => window.travelProgress.laDaxianX > 0.30, { timeout: 20000 });
    await page.screenshot({ path: 'webgl-qa-output/09-la-moving.png' });
    await page.waitForSelector('#laBoardwalkContinueBtn', { visible: true, timeout: 30000 });
    await page.click('#laBoardwalkContinueBtn');
    await page.waitForSelector('#laBoardwalkPano', { hidden: true, timeout: 30000 });
    if (!await page.evaluate(() => window.travelProgress.laExploredSpots.includes('pier_reunion_v45'))) {
      throw new Error('Walking to the pier did not persist the story checkpoint');
    }
    await page.goto('http://127.0.0.1:4173/travel-qa.html?act=swiss', { waitUntil: 'networkidle0' });
    await page.waitForSelector('#swissMarketPano canvas', { visible: true });
    await sleep(1200);
    await page.screenshot({ path: 'webgl-qa-output/10-swiss-market.png' });
    await page.click('#act3WalkStation');
    await page.waitForSelector('#act3BoardTrainBtn', { visible: true, timeout: 30000 });
    await page.click('#act3BoardTrainBtn');
    await page.waitForSelector('#act3TrainCanvas', { visible: true });
    await sleep(5000);
    if (!await page.$('#act3TrainCanvas')) throw new Error('Train leaves automatically before the player can experience it');
    await page.screenshot({ path: 'webgl-qa-output/11-snow-train.png' });
    await page.click('#act3ShareWindowBtn');
    if (!await page.evaluate(() => window.travelMoments?.some(x => x.includes('给直播间看窗外')))) {
      throw new Error('Optional train moment was not recorded');
    }
    await page.click('#act3PiggyTrustBtn');
    if (!await page.evaluate(() => window.travelProgress.swissPiggyHasTalisman)) {
      throw new Error('Giving the talisman to the pig was not persisted');
    }
    await page.click('#act3TunnelSkipBtn');
    await page.waitForSelector('#act3PiggyCanvas', { visible: true });
    if (!await page.evaluate(() => document.body.textContent?.includes('刚把符借给它看'))) {
      throw new Error('Pig encounter did not reflect the player choice');
    }
    await sleep(800);
    await page.screenshot({ path: 'webgl-qa-output/12-tunnel-piggy.png' });
    if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    console.log('TRAVEL_QA_OK: LA walking and checkpoint, Swiss station, paced train interaction, tunnel');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
