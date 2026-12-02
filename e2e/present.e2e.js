// End-to-end: the app presentation (Menu › Training › App presentation) · run with: npm run e2e
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { setup, signedIn, text } = require("./helpers");
// A screenshot like the presenter's own (drawn by us): picked in the file chooser during the presentation
const SHOT = path.join(__dirname, "fixtures", "run-screenshot.png");

let app;
test.before(async () => { app = await setup(); });
test.after(async () => { await app.close(); });

// What the text recognition reads from fixtures/run-screenshot.png (checked with tesseract.js 5.1.1)
const OCR_TEXT = "9:41 (—)\n<\n\nMorning Run\nYesterday at 07:42 - Carcavelos\n\nDistance Time\n\n7.42 km 38:15\n\nAvg Pace Elevation\n\n5:09 /km 48 m\n\nCalories Avg Heart Rate\n\n512 kcal 152 bpm\n";

// Plays the presentation like a presenter: Next on info steps, a tap on the highlighted part otherwise
async function present(page) {
  const seen = [];
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => {
      const c = document.querySelector("#guide .tg-card"), end = document.querySelector('#guide [data-tg="done"]');
      return end ? { end: true } : c ? { t: c.querySelector("h3").textContent, tap: !!document.querySelector("#guide .tg-ring") } : {};
    });
    if (st.end) return seen;
    if (!st.t || seen[seen.length - 1] === st.t) continue;
    seen.push(st.t);
    if (st.tap) {
      const p = await page.evaluate(() => { const r = document.querySelector("#guide .tg-ring").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.mouse.click(p.x, p.y);
    } else await page.click("#guide .tg-next");
  }
  throw new Error("the presentation did not end: " + seen.join(" › "));
}

test("the presentation: sign-up with training wishes only, a plan, four features, then everything is put back", async () => {
  const page = await app.open();
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page);
  await page.evaluate(t => { window.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: t } }) }) }; }, OCR_TEXT);
  page.on("filechooser", fc => fc.setFiles(SHOT));   // the presenter picks their screenshot
  await page.evaluate(() => { const t = Date.now() - 5 * 864e5; S.history.push({ id: "mine", type: "yoga", start: t, end: t + 1200e3, yoga: { min: 20 } }); save(); });
  const before = await page.evaluate(() => JSON.stringify({ h: S.history, b: S.badges || {}, p: S.settings.plan || null, pr: S.settings.profile }));

  // Menu › Training: right below the guided tour
  await page.evaluate(() => { screen = "me"; render(); });
  assert.deepEqual(await page.$$eval("#me-train .merow b", b => b.map(x => x.textContent).slice(-2)), ["Guided tour", "App presentation"]);
  await page.click('[data-act="present"]');
  await page.click('[data-pr="signup"]');

  // only training wishes: no name, age, sex or body fields
  assert.equal(await page.$(".pr-full input"), null);
  assert.doesNotMatch(await text(page, ".pr-full h3"), /age|sex|gender|weight|height|name/i);
  // three sports but two sessions: refused with a message
  await page.click('[data-pr="days"][data-v="2"]');
  await page.click('[data-pr="plan"]');
  assert.match(await text(page, "#pr-err"), /at least 3 sessions/);
  await page.click('[data-pr="days"][data-v="5"]');
  await page.click('[data-pr="plan"]');
  assert.equal(await page.$$eval(".pr-week li:not(.off)", l => l.length), 5, "5 sessions in the week");
  await page.click('[data-pr="go"]');

  const steps = await present(page);
  for (const t of ["Your week, ready", "Time to lift more", "Typos don't get through", "Read live on the phone", "5-minute study breaks", "Your week as a story"])
    assert.ok(steps.includes(t), `step “${t}” was shown`);
  // the run came from the screenshot, through the text recognition
  assert.deepEqual(await page.evaluate(() => S.history.filter(e => e.run).slice(-1).map(e => [e.run.km, e.run.min])[0]), [7.42, 38.25]);
  assert.equal(await page.evaluate(() => S.settings.plan.days), 5);

  await page.click('#guide [data-tg="done"]');
  await page.waitForFunction(() => !document.getElementById("guide"));
  assert.equal(await page.evaluate(() => JSON.stringify({ h: S.history, b: S.badges || {}, p: S.settings.plan || null, pr: S.settings.profile })), before, "own data exactly as before");
  assert.deepEqual(await page.done(), []);
});

test("without internet the screenshot step still works: the fields are there to type in", async () => {
  const page = await app.open();
  await signedIn(page);
  await page.evaluate(() => { window.Tesseract = { createWorker: async () => { throw new Error("offline"); } }; });
  await page.evaluate(() => { startPresentation(); });
  await page.click('[data-pr="signup"]');
  await page.click('[data-pr="kind"][data-k="s"]');   // running and yoga only: no gym part
  await page.click('[data-pr="plan"]');
  await page.click('[data-pr="go"]');
  await page.waitForSelector("#guide .tg-card");   // the first step is up, then jump to the run
  await page.evaluate(() => { while (TOUR.steps[TOUR.i + 1] && !/Just went for a run/.test(TOUR.steps[TOUR.i + 1].t || "")) TOUR.i++; guideNext(); });
  await page.waitForSelector('#guide .tg-card h3:has-text("Just went for a run?")');
  assert.equal(await text(page, "#guide .tg-next"), "Choose screenshot");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#guide .tg-next")]);
  await chooser.setFiles(SHOT);
  await page.waitForSelector('.sheet [data-act="shotuse"]', { timeout: 15000 });
  assert.equal(await page.inputValue("#sh-km"), "");
  assert.match(await text(page, ".toast"), /No internet/);
  await page.waitForSelector('#guide .tg-card h3:has-text("Read live on the phone")');   // the presentation goes on
  await page.evaluate(() => guideEnd());
  assert.equal(await page.evaluate(() => S.history.length), 0, "nothing stays");
  assert.deepEqual(await page.done(), []);
});

test("the file chooser closed without a screenshot: back to the upload step", async () => {
  const page = await app.open();
  await signedIn(page);
  await page.evaluate(() => { startPresentation(); });
  await page.click('[data-pr="signup"]');
  await page.click('[data-pr="plan"]');
  await page.click('[data-pr="go"]');
  await page.waitForSelector("#guide .tg-card");
  await page.evaluate(() => { while (TOUR.steps[TOUR.i + 1] && !TOUR.steps[TOUR.i + 1].pick) TOUR.i++; guideNext(); });
  await page.waitForSelector('#guide .tg-card h3:has-text("Just went for a run?")');
  await Promise.all([page.waitForEvent("filechooser"), page.click("#guide .tg-next")]);
  await page.evaluate(() => document.getElementById("runshot").dispatchEvent(new Event("cancel")));
  await page.waitForSelector('#guide .tg-card h3:has-text("Just went for a run?")');
  assert.equal(await text(page, "#guide .tg-next"), "Choose screenshot");
  await page.evaluate(() => guideEnd());
  assert.deepEqual(await page.done(), []);
});
