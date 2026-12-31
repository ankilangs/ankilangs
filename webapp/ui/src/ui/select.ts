/**
 * Our list for a `<select>`, in browsers where CSS cannot style it (Firefox, older Safari). The others
 * use `base-select` in style.css. The `<select>` stays: its label, its value, and the keys while it is
 * closed come from the browser. A finger gets the list of the phone, which is better there.
 */
interface Open {
  select: HTMLSelectElement;
  list: HTMLElement;
  options: { element: HTMLElement; option: HTMLOptionElement }[];
  active: number;
  typed: string;
  typedAt: number;
}
let open: Open | null = null;
let count = 0;

const isSelect = (target: EventTarget | null): target is HTMLSelectElement =>
  target instanceof HTMLSelectElement && !target.disabled && !target.multiple;

function nameOf(select: HTMLSelectElement): string {
  const name = select.getAttribute("aria-label");
  if (name) return name;
  const label = select.labels[0]?.cloneNode(true) as HTMLElement | undefined;
  label?.querySelectorAll("select, button").forEach((e) => e.remove());
  return label?.textContent.trim() ?? "";
}

function activate(index: number, scroll = true): void {
  if (!open?.options.length) return;
  const { options, list } = open;
  options[open.active]?.element.classList.remove("active");
  open.active = Math.min(options.length - 1, Math.max(0, index));
  const element = options[open.active]?.element;
  if (!element) return;
  element.classList.add("active");
  list.setAttribute("aria-activedescendant", element.id);
  if (scroll) element.scrollIntoView({ block: "nearest" });
}

function close(focus = true): void {
  if (!open) return;
  const { select, list } = open;
  open = null; // first, because the list loses the focus now
  delete select.dataset.open;
  if (focus) select.focus();
  list.remove();
}

function choose(): void {
  if (!open) return;
  const { select, options, active } = open;
  const option = options[active]?.option;
  close();
  if (!option || option.selected) return;
  option.selected = true;
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function place({ select, list }: Open): void {
  const at = select.getBoundingClientRect();
  const gap = 4;
  const below = innerHeight - at.bottom - 2 * gap;
  const above = at.top - 2 * gap;
  list.style.minWidth = `${at.width}px`;
  const wanted = Math.min(list.scrollHeight + 2, 416);
  const up = below < wanted && above > below;
  list.style.maxHeight = `${Math.min(wanted, up ? above : below)}px`;
  const { width, height } = list.getBoundingClientRect();
  list.style.top = `${up ? at.top - gap - height : at.bottom + gap}px`;
  list.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`;
}

function show(select: HTMLSelectElement): void {
  close(false);
  const list = document.createElement("div");
  const id = `options-${++count}`;
  const options: Open["options"] = [];
  list.className = "options";
  list.tabIndex = -1;
  list.popover = "manual";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", nameOf(select));
  const add = (option: HTMLOptionElement, parent: HTMLElement) => {
    const element = document.createElement("div");
    element.id = `${id}-${options.length}`;
    element.textContent = option.label;
    element.setAttribute("role", "option");
    element.setAttribute("aria-selected", String(option.selected));
    parent.append(element);
    if (option.disabled) element.setAttribute("aria-disabled", "true");
    else options.push({ element, option });
  };
  for (const child of select.children)
    if (child instanceof HTMLOptionElement) add(child, list);
    else if (child instanceof HTMLOptGroupElement) {
      const group = document.createElement("div");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", child.label);
      const title = document.createElement("div");
      title.className = "grouptitle";
      title.textContent = child.label;
      title.ariaHidden = "true";
      group.append(title);
      for (const option of child.querySelectorAll("option")) add(option, group);
      list.append(group);
    }

  const find = (event: Event) =>
    options.findIndex(({ element }) => element.contains(event.target as Node));
  list.addEventListener("pointermove", (event) => {
    const index = find(event);
    if (index >= 0 && index !== open?.active) activate(index, false);
  });
  // `pointerup`: also after press, move and release. `click`: from a screen reader.
  for (const name of ["pointerup", "click"])
    list.addEventListener(name, (event) => {
      const index = find(event);
      if (index < 0 || open?.list !== list) return;
      activate(index, false);
      choose();
    });
  list.addEventListener("focusout", () => {
    if (open?.list === list) close(false);
  });

  // A dialog blocks everything outside it.
  (select.closest("dialog") ?? document.body).append(list);
  open = { select, list, options, active: 0, typed: "", typedAt: 0 };
  select.dataset.open = "";
  list.showPopover();
  place(open);
  list.focus({ preventScroll: true });
  activate(options.findIndex(({ option }) => option.selected));
}

/** The next option that starts with the typed letters. One letter again: the next one with it. */
function type(key: string, now: number): void {
  if (!open) return;
  const { options, active } = open;
  open.typed = (now - open.typedAt > 700 ? "" : open.typed) + key.toLowerCase();
  open.typedAt = now;
  const same = [...open.typed].every((c) => c === open?.typed[0]);
  const text = same ? key.toLowerCase() : open.typed;
  const from = same ? active + 1 : active;
  for (let i = 0; i < options.length; i++) {
    const index = (from + i) % options.length;
    if (options[index]?.option.label.toLowerCase().startsWith(text))
      return activate(index);
  }
}

function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey) return;
  const { key, altKey, target } = event;
  if (!open) {
    const opens =
      [" ", "Enter", "F4"].includes(key) ||
      (altKey && /^Arrow(Up|Down)$/.test(key));
    if (!opens || !isSelect(target)) return;
    show(target);
  } else {
    const { active, options, typed, typedAt } = open;
    const typing = typed && event.timeStamp - typedAt < 700;
    if (key === "Tab") return choose(); // and the browser goes on from the field
    if (key === "Escape" || (altKey && key === "ArrowUp")) close();
    else if (key === "Enter" || (key === " " && !typing)) choose();
    else if (key === "ArrowDown") activate(active + 1);
    else if (key === "ArrowUp") activate(active - 1);
    else if (key === "PageDown") activate(active + 8);
    else if (key === "PageUp") activate(active - 8);
    else if (key === "Home") activate(0);
    else if (key === "End") activate(options.length - 1);
    else if (key.length === 1) type(key, event.timeStamp);
    else return;
  }
  // Not for the browser, the form or the shortcuts of the page
  event.preventDefault();
  event.stopPropagation();
}

export function startSelects(): void {
  if (CSS.supports("appearance", "base-select")) return;
  let byFinger = false;
  let wasOpen = false;
  const onPointer = (event: PointerEvent) => {
    byFinger = event.pointerType === "touch";
    wasOpen = !!open && open.select === event.target;
    if (open && !open.list.contains(event.target as Node)) close(false);
  };
  const onMouse = (event: MouseEvent) => {
    if (open?.list.contains(event.target as Node)) event.preventDefault();
    const select =
      event.target instanceof Element ? event.target.closest("select") : null;
    if (event.button || byFinger || !isSelect(select)) return;
    event.preventDefault();
    if (wasOpen) select.focus();
    else show(select);
  };
  const onMove = (event: Event) => {
    if (
      open &&
      !(event.target instanceof Node && open.list.contains(event.target))
    )
      close();
  };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("mousedown", onMouse, true);
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("scroll", onMove, true);
  window.addEventListener("resize", onMove);
}
