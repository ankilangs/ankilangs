// PROTOTYPE, throwaway. The layout that was selected for the listening screen (see README.md).
import { $, api, closeToast, h, lang, statusBar, toast, typing } from "./shared.js";

const app = $("#app");
const S = {
  step: "setup", locales: [], loc: "es_es", known: "en_us", items: [],
  i: 0, phase: "paused", // playing, gap (pause after a word), paused, end
  marks: new Map(), heard: new Set(), confirmed: new Set(),
  pause: 1.5, speed: 1, late: 0.4, ipa: false,
  activeMs: 0, taps: [], moved: 0,
};
const word = (i = S.i) => S.items[i];
const rtl = () => S.locales.find((l) => l.id === S.loc)?.rtl;
const attrs = () => ({ lang: lang(S.loc), dir: rtl() ? "rtl" : "ltr" });
const known = (w) => w.known.join(" · ");
const minutes = (s) => (s < 60 ? "less than 1 min" : `${Math.round(s / 60)} min`);

const PATHS = {
  back: "M19 5v14L9 12zM5 5v14", next: "M5 5v14l10-7zM19 5v14", play: "M7 4l13 8-13 8z", pause: "M8 5v14M16 5v14",
  repeat: "M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5", gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5", x: "M6 6l12 12M18 6L6 18",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3", sound: "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7",
  text: "M4 6h16M12 6v13", ne: "M5 9h14M5 15h14M16 4L8 20", check: "M5 13l4 4L19 7",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<path d="${PATHS[name]}"/>`;
  return svg;
}
const iconBtn = (name, label, onclick, cls = "") => h("button", { class: `iconbtn ${cls}`, "aria-label": label, title: label, onclick }, icon(name));

// ---------------------------------------------------------------- Player
// One audio element for everything: iOS allows sound only for an element that a tap has started.
const audio = new Audio();
let urls = new Map(); // index → object URL
let loading = new Map();
let token = 0, timer, startedAt = 0, endedAt = 0, auto = false, phaseAt = performance.now(), wake = null;

function load(i) {
  if (!S.items[i]) return Promise.resolve();
  if (!loading.has(i)) {
    const [mine, store] = [loading, urls];
    mine.set(i, fetch(`/media/${S.items[i].audio}`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
      .then((b) => store.set(i, URL.createObjectURL(b)))
      .catch((e) => { mine.delete(i); throw e; }));
  }
  return loading.get(i);
}
function setPhase(p) {
  const now = performance.now();
  if (S.phase === "playing" || S.phase === "gap") S.activeMs += now - phaseAt;
  phaseAt = now;
  S.phase = p;
  if (p === "playing") keepAwake(true);
  else if (p !== "gap") keepAwake(false);
  view.update?.();
  stats();
}
async function play(i, isAuto = false) {
  if (i < 0 || i >= S.items.length) return;
  clearTimeout(timer);
  const mine = ++token;
  audio.pause();
  S.i = i;
  auto = isAuto;
  if (!urls.has(i)) {
    try { await load(i); } catch { if (mine === token) { setPhase("paused"); toast("No connection to the server.", ["Try again", () => play(i)]); } return; }
    if (mine !== token) return;
  }
  audio.src = urls.get(i);
  audio.defaultPlaybackRate = audio.playbackRate = S.speed;
  startedAt = performance.now();
  setPhase("playing");
  audio.play().catch((e) => { if (mine === token && e.name !== "AbortError") setPhase("paused"); });
  for (let n = 1; n <= 8; n++) load(i + n).catch(() => {});
}
audio.addEventListener("ended", () => {
  if (S.step !== "listen" || S.phase !== "playing") return;
  S.heard.add(S.i);
  endedAt = performance.now();
  if (S.i === S.items.length - 1) return setPhase("end");
  setPhase("gap");
  timer = setTimeout(() => play(S.i + 1, true), S.pause * 1000);
});
function pause() { clearTimeout(timer); token++; audio.pause(); setPhase("paused"); }
function resume() {
  // In the pause after a word: go on with the next word. In the middle of a word: play it again from the start.
  if (S.heard.has(S.i) && endedAt > startedAt && S.i < S.items.length - 1) play(S.i + 1);
  else play(S.i);
}
const running = () => S.phase === "playing" || S.phase === "gap";
const toggle = () => (S.phase === "end" ? finish() : running() ? pause() : resume());
const repeat = () => play(S.i);
const skip = () => play(S.i + 1);

async function keepAwake(on) {
  try {
    if (on && !wake) { wake = await navigator.wakeLock?.request("screen"); wake?.addEventListener("release", () => (wake = null)); }
    if (!on && wake) await wake.release();
  } catch { /* not possible here: no HTTPS, or low battery */ }
}
document.addEventListener("visibilitychange", () => { if (document.hidden && S.step === "listen" && running()) pause(); });

// ---------------------------------------------------------------- Marks
let last = null; // the newest mark, so that "back" can move it
function setMark(i, on) {
  if (on) S.marks.set(i, S.marks.get(i) ?? {});
  else S.marks.delete(i);
  S.confirmed.delete(i);
  view.update?.();
  stats();
}
/** The button or key "Something is wrong". A tap just after the start of a word is meant for the word before. */
function markNow() {
  const now = performance.now();
  const late = S.phase === "playing" && auto && S.i > 0 && now - startedAt < S.late * 1000;
  const i = late ? S.i - 1 : S.i;
  if (S.marks.has(i) && !late) { setMark(i, false); last = null; return closeToast(); }
  if (S.phase === "gap" || late) S.taps.push({ ms: now - endedAt, late });
  setMark(i, true);
  last = { i, at: now };
  navigator.vibrate?.(20);
  if (late) toast(`Marked the word before: ${word(i).text}`, ["No, this one", () => moveMark(1)]);
  else if (i > 0) toast(`Marked: ${word(i).text}`, ["No, the one before", () => moveMark(-1)]);
}
function moveMark(d) {
  if (!last || !S.items[last.i + d]) return;
  const from = last.i, to = from + d;
  S.moved++;
  S.marks.delete(from);
  last = { i: to, at: performance.now() };
  setMark(to, true);
  toast(`Marked: ${word(to).text}`, ["Undo", () => { last = null; setMark(to, false); }]);
}
/** Back: just after a mark it moves the mark, otherwise it plays the word before. */
const back = () => (last && performance.now() - last.at < 5000 && S.marks.has(last.i) ? moveMark(-1) : play(Math.max(0, S.i - 1)));

function stats() {
  const perMin = S.activeMs > 5000 ? ` · ${Math.round(S.heard.size / (S.activeMs / 60000))}/min` : "";
  bar.stat(`${S.heard.size} heard · ${S.marks.size} marked${perMin}`);
}
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

// ---------------------------------------------------------------- Shared parts
const secondsLeft = () => S.items.reduce((sum, w, i) => sum + (i < S.i || S.heard.has(i) ? 0 : w.seconds / S.speed + S.pause), 0);
function topBar() {
  const text = h("span"), bar = h("progress", { max: S.items.length, "aria-label": "Progress" });
  const el = h("header", { class: "top" },
    h("button", { class: "btn small", onclick: finish }, "Stop"),
    h("div", { class: "info" }, text, bar),
    iconBtn("gear", "Settings (S)", settings, "plain"));
  el.update = () => { text.textContent = `${S.i + 1} of ${S.items.length} · ${minutes(secondsLeft())} left`; bar.value = S.i + 1; };
  return el;
}
/** Shows how long the word and the pause after it are. */
function timeBar() {
  const el = h("div", { class: "time", "aria-hidden": "true" }, h("i"));
  el.update = () => {
    const key = `${S.phase}${token}`;
    if (el.key === key) return;
    el.key = key;
    el.className = "time";
    void el.offsetWidth; // starts the animation again
    el.style.setProperty("--t", `${S.phase === "gap" ? S.pause : (word().seconds || 1) / S.speed}s`);
    if (running()) el.classList.add(S.phase);
  };
  return el;
}
function transport() {
  const main = iconBtn("pause", "Pause (Space)", toggle, "big");
  const el = h("div", { class: "transport" }, iconBtn("back", "Back (←)", back), main, iconBtn("repeat", "Repeat (R)", repeat));
  el.update = () => { main.replaceChildren(icon(running() ? "pause" : "play")); main.setAttribute("aria-label", running() ? "Pause (Space)" : "Play (Space)"); };
  return el;
}
const keyHints = (...extra) => h("div", { class: "keys" },
  [["X", "wrong"], ["←", "back, or move the mark"], ["Space", "pause"], ["R", "repeat"], ["+ −", "speed"], ...extra].map(([k, t]) => h("span", {}, h("kbd", {}, k), " ", t)));

function settings() {
  const was = running();
  if (was) pause();
  const slider = (label, key, min, max, step, show) => {
    const out = h("span");
    const input = h("input", { type: "range", min, max, step, value: S[key], oninput: () => { S[key] = +input.value; paint(); } });
    const paint = () => { out.textContent = `${label}: ${show(S[key])}`; total.textContent = `With these settings: ${minutes(secondsLeft())} left.`; };
    queueMicrotask(paint);
    return h("label", {}, out, input);
  };
  const total = h("p", { class: "muted" });
  const d = h("dialog", { onclose: () => { d.remove(); view.rebuild?.(); if (was) resume(); } },
    h("form", { method: "dialog", class: "settings" },
      h("h2", {}, "Settings"),
      slider("Pause after a word", "pause", 0, 3, 0.25, (v) => `${v} s`),
      slider("Speed", "speed", 0.6, 1.8, 0.1, (v) => `${v.toFixed(1)} ×`),
      slider("A late tap counts for the word before", "late", 0, 1, 0.1, (v) => (v ? `in the first ${v} s` : "never")),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: S.ipa, onchange: (e) => (S.ipa = e.target.checked) }), "Show the IPA"),
      total,
      h("button", { class: "btn primary" }, "Done")));
  document.body.append(d);
  d.showModal();
}

// ---------------------------------------------------------------- The stream of words
function stream() {
  const top = topBar(), time = timeBar(), controls = transport();
  let follow = true, before = -1;
  const rows = S.items.map((w, i) => h("li", {},
    h("button", { class: "line", "aria-pressed": "false", onclick: () => { setMark(i, !S.marks.has(i)); navigator.vibrate?.(20); } },
      h("span", { class: "state" }), h("span", { class: "text", ...attrs() }, w.text, S.ipa && h("span", { class: "ipa", dir: "ltr" }, w.ipa)), h("span", { class: "known" }, known(w))),
    iconBtn("play", `Play from here: ${w.text}`, () => { setFollow(true); play(i); }, "plain from")));
  const list = h("ol", {}, rows);
  const pill = h("button", { class: "btn primary follow", hidden: true, onclick: () => setFollow(true) }, "To the current word");
  const center = (smooth) => list.scrollTo({ top: rows[S.i].offsetTop - list.offsetTop - list.clientHeight / 2 + rows[S.i].offsetHeight / 2, behavior: smooth ? "smooth" : "instant" });
  const setFollow = (on) => { follow = on; pill.hidden = on; if (on) center(true); };
  for (const type of ["wheel", "touchmove"]) list.addEventListener(type, () => setFollow(false), { passive: true });
  app.replaceChildren(top, h("div", { class: "b" }, list, pill, h("div", { class: "foot" }, time, controls)), keyHints(["click", "marks any word"]));
  const paint = (i) => {
    const c = rows[i]?.classList;
    if (!c) return;
    c.toggle("heard", S.heard.has(i)); c.toggle("marked", S.marks.has(i)); c.toggle("now", i === S.i);
    rows[i].firstChild.setAttribute("aria-pressed", S.marks.has(i));
  };
  rows.forEach((_, i) => paint(i));
  return {
    update() {
      if (before === S.i) { for (let i = 0; i < rows.length; i++) if (S.marks.has(i) !== rows[i].classList.contains("marked")) paint(i); paint(S.i); }
      else { paint(before); rows.forEach((r, i) => r.classList.contains("now") && paint(i)); paint(S.i); if (follow) center(before >= 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches); before = S.i; }
      top.update(); time.update(); controls.update();
      if (S.phase === "end") finish();
    },
  };
}

// ---------------------------------------------------------------- Start
async function choose() {
  S.items = []; S.i = 0; S.marks.clear(); S.heard.clear(); S.confirmed.clear(); S.activeMs = 0; S.taps = []; S.moved = 0;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = new Map(); loading = new Map();
  setup();
  const { loc, known: k } = S;
  const { items } = await api(`/api/review/${loc}/${k}`);
  if (loc !== S.loc || k !== S.known) return;
  S.items = items;
  setup();
  for (let n = 0; n < 4; n++) load(n).catch(() => {});
}
function setup() {
  view = {};
  const select = (key, list) => h("select", { onchange: (e) => { S[key] = e.target.value; choose(); } }, list.map((l) => h("option", { value: l.id, selected: l.id === S[key] }, l.name)));
  const ready = S.items.length > 0;
  app.replaceChildren(h("div", { class: "setup" },
    h("h1", {}, "Review a language"),
    h("label", {}, "Language to review", select("loc", S.locales.filter((l) => l.id !== "la_la"))),
    h("label", {}, "Language that you also know", select("known", S.locales)),
    h("p", { class: "muted" }, "The words play one after the other. Tap when something is wrong. You can stop at any time."),
    h("button", { class: "btn primary", disabled: !ready, onclick: listen }, ready ? `Start (${S.items.length} words, ${minutes(secondsLeft())})` : "Loading …")));
}
function listen() { S.step = "listen"; mount(); play(S.i); }
function mount() {
  if (S.step !== "listen") return;
  view = stream();
  view.rebuild = mount;
  view.update();
}
function finish() {
  if (S.phase !== "paused") pause();
  closeToast();
  view = {};
  S.step = "repair";
  S.marks.size ? repair(0) : confirm();
}

// ---------------------------------------------------------------- Repair
let keymap = {};
function repair(n, panel = null, note = null) {
  const ids = [...S.marks.keys()].sort((a, b) => a - b);
  if (n >= ids.length) return confirm();
  const i = ids[n], w = word(i), mark = S.marks.get(i);
  const say = () => load(i).then(() => { audio.src = mark.recording ?? urls.get(i); audio.playbackRate = 1; return audio.play(); }).catch(() => {});
  const done = (kind, value) => { Object.assign(mark, { kind, value }); repair(n + 1); };
  const choice = (key, name, label, fn) => { keymap[key] = fn; return h("button", { class: "choice", onclick: fn }, icon(name), h("b", {}, label), h("kbd", {}, key.toUpperCase())); };
  keymap = { p: say, ArrowLeft: () => n > 0 && repair(n - 1) };

  let body;
  if (panel === "text") {
    const input = h("input", { type: "text", value: w.text, ...attrs(), autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done", "aria-label": "Correct text" });
    body = h("form", { class: "panel", onsubmit: (e) => { e.preventDefault(); if (input.value.trim() === w.text) return repair(n); mark.text = input.value.trim(); repair(n, "sound", `Saved: ${mark.text}. The audio still says the old text.`); } },
      h("label", {}, "Correct text"), input, h("div", { class: "row" }, h("button", { class: "btn primary" }, "Save"), h("button", { type: "button", class: "btn quiet", onclick: () => repair(n) }, "Cancel")));
    setTimeout(() => input.select());
  } else if (panel === "meaning") {
    const input = h("textarea", { rows: 3, "aria-label": "Comment", placeholder: "For example: this word is only for animals." });
    body = h("form", { class: "panel", onsubmit: (e) => { e.preventDefault(); done("meaning", input.value); } },
      h("label", {}, `Why does it not fit “${known(w)}”?`), input, h("div", { class: "row" }, h("button", { class: "btn primary" }, "Save"), h("button", { type: "button", class: "btn quiet", onclick: () => repair(n) }, "Cancel")));
    setTimeout(() => input.focus());
  } else if (panel === "sound") {
    body = soundPanel(mark, note, () => done(mark.text ? "text + sound" : "sound", mark.recording ? "own audio" : "for the admin"), () => repair(n));
  } else {
    body = h("div", { class: "choices" }, h("h2", {}, "What is wrong?"),
      choice("s", "sound", "The sound", () => repair(n, "sound")),
      choice("t", "text", "The text", () => repair(n, "text")),
      choice("m", "ne", "It does not fit the meaning", () => repair(n, "meaning")),
      choice("n", "check", "Nothing, it is right", () => { S.marks.delete(i); stats(); repair(n); }),
      h("button", { class: "btn quiet", onclick: () => done("not specified", "for the admin") }, "I do not know, leave it to the admin"));
  }
  app.replaceChildren(
    h("header", { class: "top" }, h("button", { class: "btn small", disabled: n === 0, onclick: () => repair(n - 1) }, "Back"),
      h("div", { class: "info" }, `Marked word ${n + 1} of ${ids.length}`, h("progress", { max: ids.length, value: n })),
      h("button", { class: "btn small", onclick: confirm }, "Finish")),
    h("div", { class: "page" },
      h("div", { class: "head" }, iconBtn("play", "Play (P)", say, "big"),
        h("div", {}, h("div", { class: "text", ...attrs() }, mark.text ?? w.text), h("div", { class: "muted" }, known(w), w.clar.length > 0 && ` (${w.clar.join("; ")})`))),
      body));
  if (!panel) say();
}

function soundPanel(mark, note, done, cancel) {
  const el = h("div", { class: "panel" });
  const file = h("input", { type: "file", accept: "audio/*", hidden: true, onchange: () => file.files[0] && preview(file.files[0]) });
  let stream, recorder, context;
  const stopAll = () => { stream?.getTracks().forEach((t) => t.stop()); context?.close(); stream = context = null; };
  function preview(blob) {
    mark.recording = URL.createObjectURL(blob);
    const listenTo = () => { audio.src = mark.recording; audio.playbackRate = 1; audio.play().catch(() => toast("This file cannot be played.")); };
    el.replaceChildren(h("p", {}, "Listen to it. Is it right?"),
      h("button", { class: "btn primary rec", onclick: done }, "Use it"),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: listenTo }, "Play again"), h("button", { class: "btn", onclick: record }, "Record again"), h("button", { class: "btn quiet", onclick: () => { mark.recording = undefined; idle(); } }, "Cancel")));
    keymap = { p: listenTo, r: record, Enter: done };
    listenTo();
  }
  async function record() {
    audio.pause();
    if (!navigator.mediaDevices) return toast("Recording needs HTTPS. Start the prototype with --lan.");
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast("No access to the microphone."); }
    const parts = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = () => { const type = recorder.mimeType; stopAll(); preview(new Blob(parts, { type })); };
    const level = h("i");
    const stop = () => recorder.state === "recording" && recorder.stop();
    el.replaceChildren(h("button", { class: "btn rec live", onclick: stop }, "Recording. Say the word, then tap here"), h("div", { class: "level" }, level));
    keymap = { r: stop, " ": stop, Enter: stop };
    recorder.start();
    setTimeout(stop, 10000);
    context = new AudioContext();
    const analyser = context.createAnalyser(), data = new Uint8Array(analyser.fftSize);
    context.createMediaStreamSource(stream).connect(analyser);
    (function draw() {
      if (!stream) return;
      analyser.getByteTimeDomainData(data);
      level.style.width = `${Math.min(100, Math.max(...data.map((v) => Math.abs(v - 128))) * 1.6)}%`;
      requestAnimationFrame(draw);
    })();
  }
  function idle() {
    el.replaceChildren(...[note && h("p", { role: "status" }, note),
      h("button", { class: "btn primary rec", onclick: record }, h("span", { class: "row", style: "justify-content:center" }, icon("mic"), "Record it", h("kbd", {}, "R"))),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => file.click() }, "Upload a file ", h("kbd", {}, "U")), h("button", { class: "btn", onclick: done }, "Leave it to the admin ", h("kbd", {}, "L")),
        h("button", { class: "btn quiet", onclick: cancel }, "Cancel")), file].filter(Boolean));
    keymap = { ...keymap, r: record, u: () => file.click(), l: done };
  }
  idle();
  return el;
}

// ---------------------------------------------------------------- Confirm
function confirm() {
  S.step = "confirm";
  audio.pause();
  const open = [...S.heard].filter((i) => !S.marks.has(i) && !S.confirmed.has(i));
  const already = S.confirmed.size;
  keymap = {};
  const more = () => { S.step = "listen"; const n = S.items.findIndex((_, i) => !S.heard.has(i)); S.i = n < 0 ? 0 : n; mount(); play(S.i); };
  const yes = () => { open.forEach((i) => S.confirmed.add(i)); thanks(more); };
  app.replaceChildren(h("div", { class: "page" },
    h("p", { class: "huge" }, `${new Set([...S.heard, ...S.marks.keys()]).size} words heard, ${S.marks.size} marked.`, already > 0 && ` ${already} are already confirmed.`),
    open.length > 0
      ? [h("p", {}, "You did not mark the other words. Are they right: the text, the sound and the meaning?"), h("button", { class: "btn primary rec", onclick: yes }, `Yes, confirm the other ${open.length}`)]
      : h("button", { class: "btn primary rec", onclick: () => thanks(more) }, "Finish"),
    h("button", { class: "btn", onclick: more }, "Listen to more words"),
    S.marks.size > 0 && [h("h2", {}, "Marked"), h("ul", { class: "summary" }, [...S.marks].sort((a, b) => a[0] - b[0]).map(([i, m]) =>
      h("li", {}, h("span", { ...attrs() }, m.text ? `${word(i).text} → ${m.text}` : word(i).text), h("span", { class: "muted" }, m.kind ? `${m.kind}${m.value ? `: ${m.value}` : ""}` : "not repaired"))))]));
}
function thanks(more) {
  const taps = S.taps.map((t) => t.ms), lateCount = S.taps.filter((t) => t.late).length;
  const perWord = S.heard.size ? S.activeMs / 1000 / S.heard.size : 0;
  const nums = [
    ["Settings", `${S.pause} s pause, ${S.speed} × speed`], ["Words heard", S.heard.size], ["Time of listening", `${(S.activeMs / 60000).toFixed(1)} min`],
    ["A full language would take", perWord ? minutes(perWord * S.items.length) : "–"],
    ["Your tap after the end of a word (median)", taps.length ? `${(median(taps) / 1000).toFixed(1)} s` : "–"], ["Late taps, moved to the word before", lateCount], ["Marks that you moved by hand", S.moved],
  ];
  app.replaceChildren(h("div", { class: "page" },
    h("p", { class: "huge" }, `Thank you. ${S.confirmed.size} words are confirmed.`),
    S.heard.size < S.items.length && h("button", { class: "btn primary", onclick: more }, `Go on (${S.items.length - S.heard.size} words left)`),
    h("div", { class: "panel" }, h("h2", {}, "Numbers of this session ", h("span", { class: "sample" }, "prototype")), h("div", { class: "nums" }, nums.map(([k, v]) => [h("span", {}, k), h("b", {}, String(v))]))),
    h("button", { class: "btn", onclick: () => { S.step = "setup"; choose(); } }, "Start again")));
}

// ---------------------------------------------------------------- Keys
addEventListener("click", (e) => { if (e.detail) e.target.closest?.("button")?.blur(); }); // so that Space means pause, not "click again"
addEventListener("keydown", (e) => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || $("dialog[open]")) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if ((key === " " || key === "Enter") && document.activeElement?.matches("button")) return;
  const speed = (d) => { S.speed = Math.min(1.8, Math.max(0.6, +(S.speed + d).toFixed(1))); audio.playbackRate = S.speed; toast(`Speed: ${S.speed.toFixed(1)} ×`); view.update(); };
  const listenKeys = { x: markNow, " ": toggle, r: repeat, s: settings, ArrowLeft: back, ArrowRight: skip, "+": () => speed(0.1), "-": () => speed(-0.1) };
  const fn = (S.step === "listen" ? listenKeys : keymap)[key];
  if (!fn || (e.repeat && key !== "ArrowLeft" && key !== "ArrowRight")) return;
  e.preventDefault();
  fn();
});

let view = {};
const bar = statusBar("Listening screen");
S.locales = await api("/api/locales");
await choose();
