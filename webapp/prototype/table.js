// PROTOTYPE, throwaway. The layout that was selected for the table of the admin (see README.md).
// Edits stay in memory. The dots (checked, marked) are invented.
import { $, api, h, lang, statusBar, toast, typing } from "./shared.js";

const app = $("#app");
const phone = matchMedia("(max-width: 799px)");
const D = await api("/api/table");
const L = D.locales;
const name = (loc) => L.find((l) => l.id === loc).name;
const attrs = (loc) => ({ lang: lang(loc), dir: L.find((l) => l.id === loc).rtl ? "rtl" : "ltr" });
const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---------------------------------------------------------------- Data: links[concept][locale] = [main word, extra words …]
const concepts = D.concepts.map((c, id) => ({ ...c, id }));
const links = concepts.map(() => Object.fromEntries(L.map((l) => [l.id, []])));
const words = [];
for (const [loc, list] of Object.entries(D.words))
  for (const w of list) {
    const x = { ...w, loc, n: words.length };
    // Invented: some languages are checked, a few words are marked.
    const r = (x.n * 7919) % 100;
    x.status = r === 13 ? "bad" : ["de_de", "es_es", "sq_al", "pt_pt", "en_us"].includes(loc) && r < 90 ? "checked" : "open";
    words.push(x);
    for (const c of w.concepts) links[c][loc].push(x);
  }
const explain = concepts.map(() => ({}));
for (const [c, s, text] of D.explanations) explain[c][s] = text;
const sources = [...new Set(D.decks.map((d) => d[0]))];
const usedBy = (w) => concepts.filter((c) => links[c.id][w.loc].includes(w));
const decksOf = (loc) => D.decks.filter((d) => d.includes(loc)).length;
const parts = (t) => t.split(/\s*[;/]\s*/);
const severalWords = (w) => /[;/]/.test(w.text);

// ---------------------------------------------------------------- Changes with undo
const undoStack = [];
function change(title, fn) {
  const inverse = [];
  /** Sets obj[key] and remembers the old value. */
  const set = (obj, key, value) => { const old = obj[key]; inverse.push(() => (obj[key] = old)); obj[key] = value; };
  fn(set);
  undoStack.push({ title, undo: () => inverse.reverse().forEach((f) => f()) });
  view.refresh();
  stat();
  toast(title, ["Undo", undo]);
}
function undo() {
  const last = undoStack.pop();
  if (!last) return toast("Nothing to undo");
  last.undo();
  view.refresh();
  stat();
  toast(`Undone: ${last.title}`);
}
const newWord = (loc, text) => ({ text, ipa: "", audio: null, loc, n: words.length, status: "open", edited: true });
function setWord(set, c, old, text) {
  const { loc } = old;
  const same = words.find((w) => w.loc === loc && w.text === text && usedBy(w).length);
  const next = same ?? newWord(loc, text);
  if (!same) words.push(next);
  set(links[c], loc, links[c][loc].map((w) => (w === old ? next : w)));
  return !!same;
}
/** Asks "all concepts or only here?" if the word has several concepts. */
async function editText(c, w, text) {
  text = text.trim();
  if (!text || text === w.text) return;
  const others = usedBy(w).filter((x) => x.id !== c);
  let everywhere = true;
  if (others.length) {
    const answer = await ask(`“${w.text}” has ${plural(others.length + 1, "concept")}`, [
      ["all", `Change all: ${[concepts[c], ...others].map((x) => x.label).join(", ")}`], ["one", `Only for “${concepts[c].label}”`]]);
    if (!answer) return view.refresh();
    everywhere = answer === "all";
  }
  const exists = words.some((x) => x !== w && x.loc === w.loc && x.text === text && usedBy(x).length);
  change(exists ? `Connected to the existing word “${text}”` : `${w.text} → ${text} (${plural(decksOf(w.loc), "deck")})`, (set) => {
    if (everywhere && !exists) { set(w, "text", text); set(w, "edited", true); set(w, "status", "open"); set(w, "old", true); }
    else for (const x of everywhere ? usedBy(w).map((y) => y.id) : [c]) setWord(set, x, w, text);
  });
}
const editIpa = (w, ipa) => ipa !== w.ipa && change(`IPA of ${w.text}`, (set) => { set(w, "ipa", ipa); set(w, "edited", true); });
const addWord = (c, loc, text) => text && change(`${text} is an extra word for “${concepts[c].label}”`, (set) => {
  const w = words.find((x) => x.loc === loc && x.text === text) ?? newWord(loc, text);
  if (!words.includes(w)) words.push(w);
  if (!links[c][loc].includes(w)) set(links[c], loc, [...links[c][loc], w]);
});
/** "el barco; el buque" → main word and extra words */
const splitText = (w) => change(`Split into ${plural(parts(w.text).length, "word")}`, (set) => {
  const texts = parts(w.text);
  for (const c of usedBy(w))
    set(links[c.id], w.loc, texts.map((t) => { let x = words.find((y) => y.loc === w.loc && y.text === t); if (!x) words.push((x = newWord(w.loc, t))); return x; }));
});

function ask(title, choices) {
  return new Promise((resolve) => {
    const d = h("dialog", { onclose: () => { d.remove(); resolve(d.returnValue); } },
      h("form", { method: "dialog", class: "scopebox" }, h("h2", {}, title), choices.map(([value, label], i) => h("button", { class: `btn ${i ? "" : "primary"}`, value }, label)), h("p", { class: "muted" }, "Esc: cancel")));
    document.body.append(d);
    d.showModal();
  });
}
const audio = new Audio();
const say = (w) => { if (!w?.audio) return toast("No audio"); audio.src = `/media/${w.audio}`; audio.play().catch(() => {}); };
const stat = (ms) => bar.stat(`${plural(undoStack.length, "change")}${ms != null ? ` · ${ms.toFixed(0)} ms` : ""}`);
const timed = (fn) => { const t = performance.now(); fn(); requestAnimationFrame(() => stat(performance.now() - t)); };

// ---------------------------------------------------------------- Filter and search
const F = { q: "", filter: "all" };
const FILTERS = {
  all: ["All concepts", () => true],
  shared: ["Word with several concepts", (w) => usedByCount(w) > 1],
  several: ["Several words in one text", severalWords],
  bad: ["Marked by a reviewer (sample)", (w) => w.status === "bad"],
  open: ["Not checked (sample)", (w) => w.status === "open"],
  edited: ["Changed by me", (w) => w.edited],
};
let useCount = new Map();
function countUses() { useCount = new Map(); links.forEach((l) => Object.values(l).flat().forEach((w) => useCount.set(w, (useCount.get(w) ?? 0) + 1))); }
const usedByCount = (w) => useCount.get(w) ?? 0;
function rowsFor(locales) {
  countUses();
  const q = plain(F.q.trim()), test = FILTERS[F.filter][1];
  return concepts.filter((c) => {
    const ws = locales.flatMap((l) => links[c.id][l]);
    return (F.filter === "all" || ws.some(test)) && (!q || plain(c.label).includes(q) || ws.some((w) => plain(w.text).includes(q)));
  });
}
const searchBox = (oninput) => h("input", { type: "search", id: "q", placeholder: matchMedia("(pointer: coarse)").matches ? "Search" : "Search ( / )", "aria-label": "Search", value: F.q, oninput: (e) => { F.q = e.target.value; oninput(); } });
const filterBox = (onchange) => h("select", { "aria-label": "Filter", onchange: (e) => { F.filter = e.target.value; onchange(); } }, Object.entries(FILTERS).map(([k, [label]]) => h("option", { value: k, selected: F.filter === k }, label)));
const dot = (w) => h("span", { class: `dot ${w?.status ?? ""}`, title: { checked: "checked (sample)", bad: "marked by a reviewer (sample)" }[w?.status] ?? "not checked" });

// ---------------------------------------------------------------- One concept with all languages
function conceptDetail(c, go) {
  const { label, clar } = concepts[c];
  const row = (l, w, i) => {
    const field = (key, value, save) => {
      const el = h("input", { type: "text", class: `${key === "ipa" ? "ipa" : ""} ${w.edited ? "edited" : ""}`, value, "aria-label": `${name(l.id)}, ${key}`, ...(key === "text" ? attrs(l.id) : { placeholder: "IPA" }),
        onchange: () => save(el.value) });
      return key === "text" ? h("div", { class: "w" }, el) : el;
    };
    const others = usedBy(w).filter((x) => x.id !== c);
    return h("div", { class: `wordrow ${i ? "extra" : ""}` },
      h("span", { class: "loc" }, dot(w), l.name), h("button", { class: "playbtn", "aria-label": `Play ${w.text}`, onclick: () => say(w) }, "▶"),
      field("text", w.text, (v) => editText(c, w, v)), field("ipa", w.ipa, (v) => editIpa(w, v)),
      h("div", { class: "more" },
        others.map((x) => h("button", { class: "btn small", title: "The same word. Go to this concept", onclick: () => go(x.id) }, `also: ${x.label}`)),
        severalWords(w) && h("button", { class: "btn small", onclick: () => splitText(w) }, "Split"),
        w.old && h("span", { class: "badge warn" }, "audio, IPA out of date"),
        !w.audio && l.id !== "la_la" && h("span", { class: "badge warn" }, "no audio, no IPA"),
        i > 0 ? h("button", { class: "btn small quiet", "aria-label": `Remove ${w.text}`, onclick: () => change(`Removed ${w.text}`, (set) => set(links[c], l.id, links[c][l.id].filter((x) => x !== w))) }, "✕")
          : h("button", { class: "btn small quiet", title: "Add another word with the same meaning", "aria-label": `Add a word in ${l.name}`, onclick: (e) => {
            const input = h("input", { type: "text", placeholder: `Another word, ${l.name}`, ...attrs(l.id), onchange: () => addWord(c, l.id, input.value.trim()), onkeydown: (ev) => ev.key === "Escape" && view.refresh() });
            e.target.closest(".wordrow").after(h("div", { class: "wordrow extra" }, h("span", { class: "loc" }), h("span"), h("div", { class: "w" }, input)));
            input.focus();
          } }, "+")));
  };
  return h("div", {},
    h("div", { class: "row" }, h("h1", {}, label), concepts[c].pic && h("img", { src: `/media/${concepts[c].pic}`, alt: "", height: 44 }), h("button", { class: "btn small", onclick: () => splitDialog(c) }, "Split concept")),
    h("section", { class: "box" }, h("h2", {}, "Meaning"), h("div", { class: "kv" },
      h("span", { class: "muted" }, "Only in the app"), h("input", { type: "text", value: clar, "aria-label": "Description", placeholder: "Description for reviewers", onchange: (e) => change("Description", (set) => set(concepts[c], "clar", e.target.value)) }),
      sources.map((s) => [h("span", { class: "muted" }, `Hint, ${name(s)}`), h("input", { type: "text", value: explain[c][s] ?? "", placeholder: "No hint", ...attrs(s), "aria-label": `Hint, ${name(s)}`, onchange: (e) => change(`Hint for all decks from ${name(s)}`, (set) => set(explain[c], s, e.target.value)) })]))),
    h("section", { class: "box" }, h("h2", {}, "Words"), L.map((l) => links[c][l.id].map((w, i) => row(l, w, i)))));
}
function splitDialog(c) {
  const d = h("dialog", { style: "width:min(44rem,calc(100vw - 1.5rem))", onclose: () => d.remove() });
  d.append(splitForm(c, () => d.close()));
  document.body.append(d);
  d.showModal();
}
/** Each language goes to concept A, concept B or both. */
function splitForm(c, done) {
  const pick = Object.fromEntries(L.map((l) => [l.id, "A"]));
  const nameA = h("input", { type: "text", value: concepts[c].label, "aria-label": "Name of concept A" });
  const nameB = h("input", { type: "text", placeholder: "New name, or an existing concept", list: "all-concepts", "aria-label": "Name of concept B", oninput: () => paint() });
  const info = h("p", { class: "muted" });
  const existing = () => concepts.find((x) => x.label === nameB.value.trim() && x.id !== c);
  const paint = () => { info.textContent = existing() ? `“${nameB.value}” exists. The words of B become extra words of it, if they are new there.` : "B is a new concept. Learners get a new note for it."; };
  paint();
  return h("form", { class: "scopebox", onsubmit: (e) => {
    e.preventDefault();
    if (!nameB.value.trim()) return nameB.focus();
    const target = existing();
    done();
    change(`Split into “${nameA.value}” and “${nameB.value}”`, (set) => {
      let b = target?.id;
      if (b == null) { b = concepts.length; concepts.push({ id: b, label: nameB.value.trim(), clar: "" }); links.push(Object.fromEntries(L.map((l) => [l.id, []]))); explain.push({}); }
      set(concepts[c], "label", nameA.value.trim());
      for (const l of L) {
        const ws = links[c][l.id];
        if (pick[l.id] !== "A") set(links[b], l.id, [...new Set([...links[b][l.id], ...ws])]);
        if (pick[l.id] === "B") set(links[c], l.id, []);
      }
    });
  } },
    h("div", { class: "cards" }, h("label", { class: "card this" }, "Concept A", nameA), h("label", { class: "card" }, "Concept B", nameB)), info,
    h("datalist", { id: "all-concepts" }, concepts.map((x) => h("option", { value: x.label }))),
    h("div", { class: "assign" }, L.map((l) => {
      const seg = h("span", { class: "seg", role: "group", "aria-label": l.name });
      const draw = () => seg.replaceChildren(...["A", "both", "B"].map((v) => h("button", { type: "button", "aria-pressed": String(pick[l.id] === v), onclick: () => { pick[l.id] = v; draw(); } }, v)));
      draw();
      return [h("span", { class: "muted" }, l.name), h("b", attrs(l.id), links[c][l.id].map((w) => w.text).join(", ") || "–"), seg];
    })),
    h("div", { class: "actions" }, h("button", { class: "btn primary" }, "Split"), h("button", { type: "button", class: "btn", onclick: done }, "Cancel")));
}

// ---------------------------------------------------------------- The table (phone: two languages, tap for all)
const A = { cols: ["en_us", "de_de", "es_es", "fr_fr", "sq_al"], pair: ["en_us", "es_es"], r: 0, col: 0, edit: false };
function sheet() {
  const H = 34;
  let rows = [], width = 0;
  const box = h("div", { class: "sheet", tabindex: "0", role: "grid", "aria-label": "Concepts and languages" });
  const inspect = h("div", { class: "inspect" }), count = h("span", { class: "count" });
  const filterRows = () => { rows = rowsFor(A.cols); A.r = Math.min(A.r, Math.max(0, rows.length - 1)); A.edit = false; draw(); };
  const q = searchBox(() => { A.r = 0; box.scrollTop = 0; timed(filterRows); });
  app.replaceChildren(h("div", { class: "tools" }, q, filterBox(filterRows), h("button", { class: "btn small", onclick: columns }, "Languages (C)"), h("span", { class: "sample" }, "dots: sample data"), count), box, inspect);
  const current = () => rows[A.r] && links[rows[A.r].id][A.cols[A.col]][0];

  function cell(c, col, r) {
    const [w, ...extra] = links[c.id][A.cols[col]], cur = r === A.r && col === A.col;
    const el = h("div", { class: `cell ${cur ? "cur" : ""} ${w?.edited ? "edited" : ""}`, role: "gridcell", onmousedown: (e) => { if (cur && A.edit) return; e.preventDefault(); box.focus(); move(r, col); }, ondblclick: () => { A.edit = true; draw(); } });
    if (cur && A.edit) {
      let done = false;
      const finish = (save, dr, dc) => { if (done) return; done = true; A.edit = false; const v = input.value; box.focus(); if (save && w) editText(c.id, w, v); else if (save && v.trim()) addWord(c.id, A.cols[A.col], v.trim()); if (dr || dc) move(A.r + dr, A.col + dc); else draw(); };
      const input = h("input", { type: "text", value: w?.text ?? "", ...attrs(A.cols[col]), "aria-label": "Text", onblur: () => finish(true, 0, 0), onkeydown: (e) => {
        if (e.key === "Enter") finish(true, 1, 0); else if (e.key === "Tab") finish(true, 0, e.shiftKey ? -1 : 1); else if (e.key === "Escape") finish(false, 0, 0); else return;
        e.preventDefault(); e.stopPropagation();
      } });
      el.append(input);
      requestAnimationFrame(() => input.isConnected && input !== document.activeElement && input.select());
    } else el.append(...[dot(w), h("span", { class: "t", ...attrs(A.cols[col]) }, w?.text ?? "–"), extra.length > 0 && h("span", { class: "badge" }, `+${extra.length}`), usedByCount(w) > 1 && h("span", { class: "badge", title: "This word has several concepts" }, `×${usedByCount(w)}`), w && severalWords(w) && h("span", { class: "badge warn" }, "several")].filter(Boolean));
    return el;
  }
  let cells = new Map(), shown = "", at = null;
  const visible = () => { const from = Math.max(0, Math.floor(box.scrollTop / H) - 4); return [from, Math.min(rows.length, from + Math.ceil(box.clientHeight / H) + 8)]; };
  /** Moving the cursor replaces only two cells, so it is fast also with 18 languages. */
  function drawCursor() {
    if (shown !== visible().join()) return draw();
    for (const key of new Set([at, `${A.r},${A.col}`])) { const [r, col] = key.split(",").map(Number); if (cells.has(key)) { const el = cell(rows[r], col, r); cells.get(key).replaceWith(el); cells.set(key, el); } }
    at = `${A.r},${A.col}`;
    drawInspect();
  }
  function draw() {
    if (!box.isConnected) return;
    cells = new Map();
    at = `${A.r},${A.col}`;
    const colW = Math.max(170, (box.clientWidth - 220) / A.cols.length);
    width = 220 + colW * A.cols.length;
    const grid = `width:${width}px;grid-template-columns:220px repeat(${A.cols.length},${colW}px)`;
    const [from, to] = visible();
    shown = `${from},${to}`;
    const canvas = h("div", { class: "canvas", style: `height:${(rows.length + 1) * H}px;width:${width}px` },
      h("div", { class: "gridrow headrow", style: grid, role: "row" }, h("div", { class: "cell first" }, "Concept"), A.cols.map((l) => h("div", { class: "cell", role: "columnheader" }, name(l)))),
      rows.slice(from, to).map((c, n) => h("div", { class: "gridrow", role: "row", style: `${grid};top:${(from + n + 1) * H}px` },
        h("div", { class: "cell first", title: c.clar, onclick: () => overlay(c.id) }, h("span", { class: "t" }, c.label)), A.cols.map((_, col) => { const el = cell(c, col, from + n); cells.set(`${from + n},${col}`, el); return el; }))));
    box.replaceChildren(canvas);
    count.textContent = `${rows.length} of ${concepts.length}`;
    if (!rows.length) box.append(h("p", { class: "empty" }, "No concept matches. Change the search or the filter."));
    drawInspect();
  }
  function drawInspect() {
    const c = rows[A.r], w = current();
    inspect.replaceChildren(...(c && w ? [
      h("div", { class: "line" }, h("span", { class: "big", ...attrs(w.loc) }, w.text), h("span", { class: "ipa" }, w.ipa || "no IPA"), h("span", { class: "muted" }, `${c.label}${c.clar ? `: ${c.clar}` : ""}`),
        usedBy(w).length > 1 && h("span", { class: "badge" }, `also: ${usedBy(w).filter((x) => x !== c).map((x) => x.label).join(", ")}`), links[c.id][w.loc].length > 1 && h("span", { class: "badge" }, `extra: ${links[c.id][w.loc].slice(1).map((x) => x.text).join(", ")}`),
        w.old && h("span", { class: "badge warn" }, "audio, IPA out of date"), h("span", { class: "muted" }, `in ${plural(decksOf(w.loc), "deck")}`)),
      h("div", { class: "keys" }, [["↑↓←→", "move"], ["Enter", "edit, save"], ["Tab", "save, next language"], ["Space", "play"], ["O", "all languages"], ["/", "search"], ["C", "languages"], ["U", "undo"]].map(([k, t]) => h("span", {}, h("kbd", {}, k), " ", t)))] : []));
  }
  function move(r, col) {
    A.r = Math.max(0, Math.min(rows.length - 1, r));
    A.col = Math.max(0, Math.min(A.cols.length - 1, col));
    const top = A.r * H, view = box.clientHeight - 2 * H;
    if (top < box.scrollTop) box.scrollTop = top;
    if (top > box.scrollTop + view) box.scrollTop = top - view;
    const colW = (width - 220) / A.cols.length;
    if (A.col * colW < box.scrollLeft) box.scrollLeft = A.col * colW;
    if ((A.col + 1) * colW + 220 > box.scrollLeft + box.clientWidth) box.scrollLeft = (A.col + 1) * colW + 220 - box.clientWidth;
    timed(drawCursor);
  }
  box.addEventListener("scroll", () => !A.edit && requestAnimationFrame(() => shown !== visible().join() && draw()));
  function columns() {
    const d = h("dialog", { onclose: () => { d.remove(); A.col = Math.min(A.col, A.cols.length - 1); filterRows(); box.focus(); } }, h("form", { method: "dialog", class: "scopebox" }, h("h2", {}, "Languages in the table"),
      h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fill,minmax(9rem,1fr));gap:0 .7rem" }, L.map((l) => h("label", { class: "row", style: "min-height:40px" }, h("input", { type: "checkbox", checked: A.cols.includes(l.id), onchange: (e) => { A.cols = e.target.checked ? [...A.cols, l.id] : A.cols.length > 1 ? A.cols.filter((x) => x !== l.id) : A.cols; } }), l.name))),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn small", onclick: () => { A.cols = L.map((l) => l.id); d.close(); } }, "All"), h("button", { class: "btn primary small" }, "Done"))));
    document.body.append(d);
    d.showModal();
  }
  queueMicrotask(() => { filterRows(); box.focus(); });
  const page = () => Math.floor(box.clientHeight / H) - 2;
  return {
    // An edited row stays visible until the search or the filter changes.
    refresh: () => { if (F.filter === "all" && !F.q) rows = rowsFor(A.cols); else countUses(); draw(); },
    resize: draw,
    keys: {
      ArrowDown: () => move(A.r + 1, A.col), ArrowUp: () => move(A.r - 1, A.col), ArrowLeft: () => move(A.r, A.col - 1), ArrowRight: () => move(A.r, A.col + 1),
      PageDown: () => move(A.r + page(), A.col), PageUp: () => move(A.r - page(), A.col), Home: () => move(0, A.col), End: () => move(rows.length - 1, A.col),
      Enter: () => { A.edit = true; draw(); }, " ": () => say(current()), o: () => rows[A.r] && overlay(rows[A.r].id), c: columns,
    },
    leaveSearch: () => box.focus(),
  };
}
/** All languages of one concept, over the table */
function overlay(c) {
  const base = view, scroll = h("div", { class: "detail" });
  const draw = () => scroll.replaceChildren(conceptDetail(c, (x) => { c = x; draw(); scroll.scrollTop = 0; }));
  const close = () => { el.remove(); view = base; view.refresh(); };
  const el = h("div", { class: "sheetlike" }, h("div", { class: "tools" }, h("button", { class: "btn small", onclick: close }, "← Back ", h("kbd", {}, "Esc"))), scroll);
  document.body.append(el);
  draw();
  view = { ...base, refresh: draw, keys: { Escape: close }, close };
}
function phoneList() {
  const list = h("ul", { class: "list" }), count = h("span", { class: "count" });
  const draw = () => {
    const rows = rowsFor(A.pair);
    count.textContent = rows.length;
    list.replaceChildren(...rows.map((c) => h("li", {}, h("button", { class: "item two", onclick: () => overlay(c.id) }, A.pair.map((l) => {
      const ws = links[c.id][l];
      return h("span", { class: "row", style: "flex-wrap:nowrap" }, dot(ws[0]), h("span", { class: "t", ...attrs(l) }, ws.map((w) => w.text).join(", ") || "–"), usedByCount(ws[0]) > 1 && h("span", { class: "badge" }, `×${usedByCount(ws[0])}`));
    })))));
    if (!rows.length) list.append(h("p", { class: "empty" }, "No concept matches."));
  };
  const pick = (n) => h("select", { "aria-label": `Language ${n + 1}`, onchange: (e) => { A.pair[n] = e.target.value; draw(); } }, L.map((l) => h("option", { value: l.id, selected: l.id === A.pair[n] }, l.name)));
  app.replaceChildren(h("div", { class: "tools" }, searchBox(() => timed(draw)), filterBox(draw), count), h("div", { class: "langs" }, pick(0), pick(1)), list);
  draw();
  return { refresh: () => { const y = list.scrollTop; draw(); list.scrollTop = y; }, keys: {}, resize() {} };
}

// ---------------------------------------------------------------- Keys and start
addEventListener("keydown", (e) => {
  if ($("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (typing(e)) {
    if (e.target.id === "q" && (e.key === "Enter" || e.key === "Escape")) { e.preventDefault(); view.leaveSearch?.(); }
    else if (e.key === "Escape") e.target.blur();
    return;
  }
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if ((key === " " || key === "Enter") && document.activeElement?.matches("button")) return;
  const fn = { u: undo, "/": () => $("#q")?.select(), ...view.keys }[key];
  if (!fn) return;
  e.preventDefault();
  fn();
});
addEventListener("click", (e) => { if (e.detail) e.target.closest?.("button")?.blur(); });
addEventListener("resize", () => view.resize?.());

let view = { refresh() {} };
const mount = () => { view.close?.(); document.querySelectorAll(".sheetlike").forEach((el) => el.remove()); view = phone.matches ? phoneList() : sheet(); };
const bar = statusBar("Table");
phone.addEventListener("change", mount);
mount();
stat();
