import { useEffect, useMemo, useRef } from "react";
import type { NoteModel } from "../lib/types";
import { audioPath, playSound } from "../review/player";
import { toastError } from "../ui/toast";
import {
  countVersions,
  render,
  showOne,
  withMedia,
  withoutIpa,
} from "./template";

const EXTRA_CSS = `
:host { display: block; }
.card { box-sizing: border-box; padding: .75em 1em 1.5em; min-height: 22rem; overflow-wrap: break-word; }
.placeholder { max-width: 150px; height: 60px; fill: #e4e4e4; }
.value--image img { max-height: 100px; width: auto; }
pre { white-space: pre-wrap; font-family: Gentium, "Gentium Plus", serif; margin: .25em 0 0; }
pre:empty { display: none; }
.sound { min-width: 48px; min-height: 40px; font-size: 16px; border: 1px solid #a9bdc0;
  border-radius: 20px; background: #fff; color: #0b6a73; cursor: pointer; }
.sound.now { background: #0b6a73; color: #fff; }
`;

const loaded = new Set<string>();
/** Fonts work only in the page itself, not inside of the card. */
function loadFonts(css: string): void {
  for (const [face] of css.matchAll(/@font-face\s*\{[^}]*\}/g)) {
    if (loaded.has(face)) continue;
    loaded.add(face);
    const style = document.createElement("style");
    style.textContent = face.replace(
      /url\("([^"/:]+)"\)/g,
      'url("/media/fonts/$1")',
    );
    document.head.append(style);
  }
}

interface Side {
  model: NoteModel;
  note: { fields: string[] };
  card: string;
  answer: boolean;
  ipa?: boolean;
}
function sideOf({ model, note, card, answer, ipa = true }: Side): string {
  const fields = Object.fromEntries(
    model.fields.map((name, i) => [name, note.fields[i] ?? ""]),
  );
  const { front, back } = model.templates[card] ?? { front: "", back: "" };
  return withMedia(
    render(answer ? back : front, ipa ? fields : withoutIpa(fields)),
  );
}

/** Some cards show another text from day to day. How many are there on this side? */
export const versionsOf = (side: Side): number => countVersions(sideOf(side));

/** One side of a card, with the real template and the real style. */
export function CardPreview({
  model,
  note,
  card,
  answer,
  shown = 0,
  ipa = true,
  sound = "",
}: Side & {
  /** Which version, see `versionsOf` */
  shown?: number;
  /** The audio file that plays now */
  sound?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(
    () =>
      // Our own styles come after, so that a card fits into the page.
      `<style>${model.css}${EXTRA_CSS}</style><div class="card">${sideOf({ model, note, card, answer, ipa })}</div>`,
    [model, note, card, answer, ipa],
  );
  useEffect(() => {
    loadFonts(model.css);
    const element = host.current;
    if (!element) return;
    // The style of the cards must not change the page, and the other way round.
    const root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    root.innerHTML = html;
    showOne(root, shown);
    const play = (event: Event) => {
      const button =
        event.target instanceof Element && event.target.closest(".sound");
      const file = button && button.getAttribute("data-sound");
      if (file) playSound(audioPath(file)).catch(toastError);
    };
    root.addEventListener("click", play);
    return () => root.removeEventListener("click", play);
  }, [html, shown, model.css]);
  useEffect(() => {
    const buttons = host.current?.shadowRoot?.querySelectorAll(".sound") ?? [];
    for (const button of buttons)
      button.classList.toggle(
        "now",
        !!sound && button.getAttribute("data-sound") === sound,
      );
  }, [html, shown, model.css, sound]);
  return <div ref={host} className="preview" />;
}
