// PROTOTYPE, throwaway
export const $ = (s, el = document) => el.querySelector(s);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value" || k === "checked") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}

export const lang = (loc) => loc.split("_")[0];
export const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "range";
export const api = (path) => fetch(path).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path}: ${r.status}`))));

let toastTimer;
/** toast("Saved", ["Undo", fn]) */
export function toast(text, ...actions) {
  let el = $("#toast");
  if (!el) document.body.append((el = h("div", { id: "toast", role: "status" })));
  clearTimeout(toastTimer);
  const close = () => el.replaceChildren();
  el.replaceChildren(h("span", {}, text), ...actions.map(([label, fn]) => h("button", { onclick: () => (close(), fn()) }, label)));
  toastTimer = setTimeout(close, 5000);
}
export const closeToast = () => $("#toast")?.replaceChildren();

/** The bar of the prototype with numbers. */
export function statusBar(title) {
  const stat = h("span", { class: "stat" });
  document.body.append(h("nav", { id: "proto", "aria-label": "Prototype" },
    h("a", { href: "/", "aria-label": "Start page" }, "⌂"), h("span", { class: "name" }, title), stat));
  return { stat: (t) => (stat.textContent = t) };
}
