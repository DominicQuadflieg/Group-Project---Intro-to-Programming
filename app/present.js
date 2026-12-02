/* NOVAFit · App presentation (Menu › Training › App presentation)
   A 5-minute walk-through for presenting the app: a short sign-up with training wishes only
   (no name, age or body data), the plan NOVAFit makes from them, then four features live on the
   real screens: the smart gym log, a run read from a screenshot the presenter uploads, yoga for study days and Progress.
   It runs on the guided tour (guide.js): same overlay, same sandbox. Everything is saved before it
   starts and put back at the end, so the presentation never changes the user's own data.
   Uses app.js and guide.js globals. */
"use strict";

const PR_GOALS = {s:["muscle", "pullup", "squat50"], r:["run10k", "run5k", "half"], y:["exam", "back", "sleep"]};
const PR_KIND = {s:["🏋️", "Gym"], r:["🏃", "Running"], y:["🧘", "Yoga"]};
let PR = null;   // the answers of the short sign-up

const prDefaults = () => ({k:{s:true, r:true, y:true}, g:{s:"muscle", r:"run10k", y:"exam"}, days:4, level:"intermediate", min:45, err:""});
const prKinds = () => ["s", "r", "y"].filter(k => PR.k[k]);

/* ---- Start: a cover page for the audience ---- */
function startPresentation(){
  if(TOUR) return;
  closeSheet(); if(STORY) closeStory(); if(TM) finishTimer(false);
  screen = "home"; TAB = "today"; render(); window.scrollTo(0,0);
  TOUR = {steps:null, i:-1, present:true, skip:"End presentation", finish:presentFinish};
  guideSnapshot();                      // from here on everything is put back at the end
  ocrWorker().catch(() => {});          // the text recognition loads in the background meanwhile
  PR = prDefaults();
  prLayer().innerHTML = `<div class="tg-full pr-cover" role="dialog" aria-modal="true" aria-labelledby="pr-ct">
    <p class="tg-eb">NOVAFit · App presentation</p><h2 id="pr-ct">Train around your studies.</h2>
    <p>Gym, running and yoga in one plan that fits a student's week. In 5 minutes:</p>
    <ul><li><b>Sign-up</b>a few training wishes, then your plan</li><li><b>Gym</b>a smart log that suggests more weight</li>
      <li><b>Running</b>a run read from a screenshot, live</li><li><b>Yoga · Progress</b>study breaks, your week as a story</li></ul>
    <p class="pr-note">Example data only: your own data stays exactly as it is.</p>
    <button class="tg-big" data-pr="signup">Start presentation</button><button class="tg-ghost" data-tg="end">Back</button></div>`;
}
function prLayer(){
  const lay = guideLayer();
  if(!lay.dataset.pr){ lay.dataset.pr = "1"; lay.addEventListener("click", prClick); lay.addEventListener("submit", ev => ev.preventDefault()); }
  return lay;
}

/* ---- 1. The short sign-up: what, which goal, how often, how hard, how long ---- */
function prSignup(){
  const chip = (attrs, on, label) => `<button type="button" class="pr-chip" ${attrs} aria-pressed="${on}">${label}</button>`;
  const kinds = ["s", "r", "y"].map(k => chip(`data-pr="kind" data-k="${k}"`, !!PR.k[k], `<span aria-hidden="true">${PR_KIND[k][0]}</span> ${PR_KIND[k][1]}`)).join("");
  const goals = prKinds().map(k => `<p class="pr-sub">${PR_KIND[k][1]}</p><div class="pr-chips">${PR_GOALS[k].map(id => chip(`data-pr="goal" data-k="${k}" data-g="${id}"`, PR.g[k]===id, esc(NFPlan.goalById(id).label))).join("")}</div>`).join("");
  const days = [2, 3, 4, 5, 6].map(n => chip(`data-pr="days" data-v="${n}"`, PR.days===n, String(n))).join("");
  const level = [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"]].map(([v, t]) => chip(`data-pr="level" data-v="${v}"`, PR.level===v, t)).join("");
  const mins = [30, 45, 60].map(n => chip(`data-pr="min" data-v="${n}"`, PR.min===n, `${n} min`)).join("");
  prLayer().innerHTML = `<div class="pr-full" role="dialog" aria-modal="true" aria-labelledby="pr-st">
    <p class="tg-eb"><span>Sign-up</span><span>Step 1 of 2</span></p>
    <h2 id="pr-st">How do you want to train?</h2>
    <p class="muted small">Only your training wishes: no name, age or body data needed for the plan.</p>
    <h3>What do you want to do?</h3><div class="pr-chips">${kinds}</div>
    ${goals ? `<h3>Your goal</h3>${goals}` : ""}
    <h3>Sessions per week</h3><div class="pr-chips pr-seg">${days}</div>
    <h3>Your level</h3><div class="pr-chips pr-seg">${level}</div>
    <h3>Time per session</h3><div class="pr-chips pr-seg">${mins}</div>
    <p class="err" id="pr-err" role="alert">${esc(PR.err || "")}</p>
    <button class="tg-next pr-go" data-pr="plan">Create my plan</button>
    <button class="tg-skip" data-tg="end">End presentation</button></div>`;
}
// The answers as the real sign-up gives them to plan.js: at least one session per sport, the rest to gym and running
function prAnswers(){
  const K = prKinds(), mix = {s:0, r:0, y:0};
  K.forEach(k => mix[k] = 1);
  const grow = K.filter(k => k!=="y").length ? K.filter(k => k!=="y") : K;
  let left = PR.days - K.length, j = 0;
  while(left > 0){ mix[grow[j % grow.length]]++; left--; j++; }
  return {days:PR.days, mix, goals:K.map(k => PR.g[k]), level:PR.level, min:PR.min};
}
function prPlan(){
  const K = prKinds();
  if(!K.length){ PR.err = "Pick at least one sport."; return prSignup(); }
  if(PR.days < K.length){ PR.err = `Pick at least ${K.length} sessions for ${K.length} sports.`; return prSignup(); }
  const a = prAnswers();
  let p = null;
  try{ p = NFPlan.suggestPlans(a)[0]; }catch(e){ PR.err = e.message; return prSignup(); }
  PR.err = ""; PR.a = a; PR.p = p;
  const DN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const rows = DN.map((d, i) => {
    const se = p.sessions.find(x => x.day===i);
    return `<li class="${se ? "k-" + se.kind : "off"}"><b>${d}</b><span>${se ? esc(shortName(se)) + (se.title && se.title!==shortName(se) ? ` <em>${esc(se.title)}</em>` : "") : "Rest"}</span></li>`;
  }).join("");
  const lv = {beginner:"Beginner", intermediate:"Intermediate", advanced:"Advanced"}[a.level];
  prLayer().innerHTML = `<div class="pr-full" role="dialog" aria-modal="true" aria-labelledby="pr-pt">
    <p class="tg-eb"><span>Your plan</span><span>Step 2 of 2</span></p>
    <h2 id="pr-pt">Your week</h2>
    <p class="muted small">${p.days} sessions a week · ${p.min} min · ${lv}${p.split ? ` · ${esc(p.split.name)}` : ""}. Hard days are spread out, so there is time to recover.</p>
    <ul class="pr-week">${rows}</ul>
    <p class="muted small">Goals: ${a.goals.map(id => esc(NFPlan.goalById(id).label)).join(" · ")}</p>
    <button class="tg-next pr-go" data-pr="go">Start my week</button>
    <button class="tg-skip" data-pr="signup">Change answers</button></div>`;
}
// The plan goes into the sandbox with a few weeks of example training, so there is something to show
function prGo(){
  const a = PR.a, p = PR.p;
  S.settings.plan = Object.assign({chosen:Date.now()}, p); S.settings.answers = clone(a); S.settings.goal = p.days;
  delete S.settings.trainKinds;
  S.history = []; S.badges = {}; S.active = null;
  loadExample();
  TOUR.steps = presentSteps(); TOUR.i = -1;
  prLayer().innerHTML = "";
  screen = "home"; TAB = "today"; render(); window.scrollTo(0,0);
  guideNext();
}
function prClick(ev){
  const b = ev.target.closest("[data-pr]"); if(!b || !TOUR || !PR) return;
  ev.preventDefault(); ev.stopPropagation();
  const a = b.dataset.pr, d = b.dataset;
  if(a==="signup"){ PR.err = ""; return prSignup(); }
  if(a==="kind"){ PR.k[d.k] = !PR.k[d.k]; PR.err = ""; if(PR.days < prKinds().length) PR.days = prKinds().length; return prSignup(); }
  if(a==="goal"){ PR.g[d.k] = d.g; return prSignup(); }
  if(a==="days"){ PR.days = +d.v; PR.err = ""; return prSignup(); }
  if(a==="level"){ PR.level = d.v; return prSignup(); }
  if(a==="min"){ PR.min = +d.v; return prSignup(); }
  if(a==="plan") return prPlan();
  if(a==="go") return prGo();
}

/* ---- 2. The features, on the real screens ---- */
const prHome = () => { closeSheet(); summary = null; screen = "home"; TAB = "today"; render(); window.scrollTo(0,0); };
const prCard = () => [...document.querySelectorAll("#app article.card")].find(x => !x.classList.contains("warmcard"));
let PR_TYPO = null;
function prTypo(on){
  if(on){
    const inp = [...document.querySelectorAll('#app [data-in="set"][data-f="kg"]')].find(x => !x.closest(".warmcard"));
    if(!inp) return;
    PR_TYPO = {id:inp.id, v:inp.value};
    inp.value = "800"; inp.dispatchEvent(new Event("input", {bubbles:true}));
    inp.closest(".setrow").scrollIntoView({block:"center"});
  } else if(PR_TYPO){
    const inp = document.getElementById(PR_TYPO.id);
    if(inp){ inp.value = PR_TYPO.v; inp.dispatchEvent(new Event("input", {bubbles:true})); }
    PR_TYPO = null;
  }
}
const prAllDone = () => { if(S.active && S.active.sets){ Object.values(S.active.sets).forEach(a => a.forEach(s => { s.ok = true; if(!s.r) s.r = "10"; })); save(); renderSession(); } };
function prStartRun(){ prHome(); startSession("lauf", "out"); window.scrollTo(0,0); }

/* The presenter uploads a screenshot of their own run: it goes through the same text recognition
   as in the app (run.js parseShot). Picker closed without a file: back to the upload step.
   No internet for the text recognition: the fields stay empty to type in, and a note says why. */
function prPick(){
  const inp = $q("#runshot"); if(!inp) return;
  const picked = ev => {
    ev.stopPropagation(); inp.removeEventListener("cancel", cancel);   // not the app's own handler: the presentation reads it
    const f = ev.target.files && ev.target.files[0]; ev.target.value = "";
    if(f) presentShot(f); else prBackToUpload();
  };
  const cancel = () => { inp.removeEventListener("change", picked, true); prBackToUpload(); };
  inp.addEventListener("change", picked, {capture:true, once:true});
  inp.addEventListener("cancel", cancel, {once:true});
  inp.click();
}
function prBackToUpload(){
  if(!TOUR || !TOUR.steps) return;
  closeSheet();
  TOUR.i = TOUR.steps.findIndex(s => s.pick) - 1; TOUR.busy = false;
  guideNext();
}
async function presentShot(file){
  if(!S.active || !S.active.run) return;
  if(file.type && !/^image\//.test(file.type)){ toast("Please choose a screenshot (PNG or JPG)."); return prBackToUpload(); }
  sheet(`<div class="ocrwait"><div class="spin"></div><h3>Reading screenshot …</h3><p class="muted small" id="ocrp" style="margin:0">${OCRW ? "Just a moment." : "Loading the text recognition …"}</p><p class="muted small" style="margin:0">The image stays on this phone.</p></div>`);
  const late = ms => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
  let c = null, r = null, live = false;
  try{ c = await shotCanvas(file); }
  catch(e){ toast("This image can't be opened. Take a normal screenshot (PNG or JPG)."); return prBackToUpload(); }
  try{
    const w = await Promise.race([ocrWorker(), late(30000)]);
    r = NFRun.parseShot((await Promise.race([w.recognize(c), late(30000)])).data.text);
    live = true;
  }catch(e){ r = null; }
  if(!TOUR || !S.active || !S.active.run) return;
  shotDrop(); SHOT = {url:URL.createObjectURL(file), r};
  shotConfirm(r ? {km:r.km>0 ? fmt(r.km, 2) : "", time:r.min>0 ? hms(r.min) : "", date:r.at ? localDT(r.at) : ""} : {km:"", time:"", date:""}, {});
  if(!live) toast("No internet for the text recognition: type the values from the screenshot.");
}

function presentSteps(){
  const kinds = trainKinds(), has = k => kinds.includes(k);
  const L = [
    {ch:"Your plan", t:"Your week, ready", b:"From those answers NOVAFit made the plan. The next session is always on top: one tap starts it.", el:() => $q("#app .heroset") || $q("#app section.hero"), block:"start",
      before:() => { if(typeof HERO_FIRST==="function") HERO_FIRST(); }},
    {ch:"Your plan", t:"What's coming", b:"The next days of the plan at a glance, with a heads-up before exams. The plan moves with you when a day doesn't work.", el:() => $q(".nextsec")}
  ];
  const gymW = (S.settings.plan.sessions || []).find(x => x.kind==="s" && W[x.workout]);
  if(has("s") && gymW) L.push(
    {ch:"Smart gym log", t:"Last time is already filled in", b:"Reps and weights from your last workout are ready, with drawings and tips for every exercise. You only tick them off.", el:prCard, block:"start", maxh:340,
      before:() => { prHome(); startSession(gymW.workout); window.scrollTo(0,0); }},
    {ch:"Smart gym log", t:"Time to lift more", b:"All sets done last time? NOVAFit suggests a bit more weight. Tap Apply.", el:() => $q("[data-act=applyup]"), tap:true},
    {ch:"Smart gym log", t:"Typos don't get through", b:"800 kg instead of 80? The app catches it before anything is saved. Runs, yoga and the profile are checked the same way.", el:() => $q("#app .setrow.bad"),
      before:() => prTypo(true), after:() => prTypo(false)},
    {ch:"Smart gym log", t:"Done a set? Tick it", b:"The rest timer starts by itself and rings when it's time for the next set.", el:() => notWarm("[data-act=tick]"), tap:true},
    {ch:"Smart gym log", t:"Finish the workout", b:"Tap Finish session.", el:() => $q("[data-act=finish]"), tap:true, noscroll:true, before:prAllDone},
    {ch:"Smart gym log", t:"Save it", b:"Tap Finish and save.", el:() => $q(".sheet [data-act=finishok]"), tap:true, noscroll:true},
    {ch:"Smart gym log", t:"Records and muscles", b:"After every workout: new records, the muscles you trained and the badges you earned.", el:() => $q("#app"), nospot:true, noscroll:true, before:() => window.scrollTo(0,0)}
  );
  L.push(
    {ch:"Run from a screenshot", t:"Just went for a run?", b:"No typing: upload the screenshot from your running app or watch.", el:() => $q(".shotcta"), pick:true,
      before:prStartRun, last:"Choose screenshot", after:prPick},
    {ch:"Run from a screenshot", t:"Read live on the phone", b:"Text recognition runs right in the browser: distance, time and date come straight from the picture, which never leaves the phone.", el:() => $q(".sheet .shotok"), wait:180000, noscroll:true, maxh:320},
    {ch:"Run from a screenshot", t:"Looks right?", b:"Tap Use these values.", el:() => $q(".sheet [data-act=shotuse]"), tap:true, noscroll:true},
    {ch:"Run from a screenshot", t:"Pace worked out", b:"Distance, time and date are in, the pace is calculated. Tap Save run.", el:() => $q("[data-act=finish]"), tap:true, noscroll:true},
    {ch:"Run from a screenshot", t:"Run saved", b:"It counts for the plan, the records and the race prediction, just like a run from Strava or a GPX file.", el:() => $q("#app"), nospot:true, noscroll:true, before:() => window.scrollTo(0,0)}
  );
  if(has("y")) L.push(
    {ch:"Yoga for study days", t:"5-minute study breaks", b:"Short routines for neck, back and hips between two library sessions, with a timer and a voice that reads the poses aloud.", el:() => $q(".spchips"),
      before:() => { prHome(); SPORT = "y"; screen = "sport"; render(); window.scrollTo(0,0); }}
  );
  L.push(
    {ch:"Progress", t:"See how it's going", b:"Tap Progress.", el:() => $q(".tabbar [data-t=progress]"), tap:true, noscroll:true, before:prHome},
    {ch:"Progress", t:"Only what you train", b:"Numbers for each sport you do, for example the strength score as a curve.", el:() => $q(".pblock2 .pc")},
    {ch:"Progress", t:"Your week as a story", b:"Every Sunday the week becomes a short story to share. Tap This week.", el:() => $q(".revrow"), tap:true},
    {ch:"Progress", t:"This week, including today", b:"The workout and the run from a minute ago are already in it.", el:() => $q("#story"), nospot:true, noscroll:true, compact:true, wait:3000,
      after:() => { try{ closeStory(); }catch(e){} render(); }, last:"Finish"}
  );
  return NFTour.number(L);
}

/* ---- 3. The end: what was shown, then everything is put back ---- */
function presentFinish(){
  TOUR.i = TOUR.steps.length;
  guideLayer().innerHTML = `<div class="tg-full end" role="dialog" aria-modal="true"><p class="tg-eb">That was NOVAFit</p><h2>Thank you. Questions?</h2>
    <ul><li><b>Plan</b>from a few training wishes</li><li><b>Gym</b>filled in, more weight suggested, typos caught</li>
      <li><b>Running</b>read from a screenshot on the phone</li><li><b>Progress</b>numbers per sport, the week as a story</li></ul>
    <p class="pr-note">Works offline, in 4 languages, and keeps all data on the phone. Code and tests: github.com/juveith/Group-Project---Intro-to-Programming</p>
    <button class="tg-big" data-tg="done">End presentation</button></div>`;
}
