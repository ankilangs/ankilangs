import { useEffect, useMemo, useRef } from "react";
import { messageOf } from "../lib/api";
import type { Card, DeckCards, DeckNote } from "../lib/types";
import { audioPath, playSound } from "../review/player";
import { toast } from "../ui/toast";
import { render, withMedia } from "./template";

const EXTRA_CSS = `
:host { display: block; }
.card { padding: .75em .5em 1em; min-height: 9rem; overflow-wrap: anywhere; }
.placeholder { max-width: 150px; height: 60px; fill: #e4e4e4; }
.value--image img { max-height: 100px; width: auto; }
pre { white-space: pre-wrap; font-family: Gentium, "Gentium Plus", serif; margin: .25em 0 0; }
.sound { min-width: 48px; min-height: 40px; font-size: 16px; border: 1px solid #a9bdc0;
  border-radius: 20px; background: #fff; color: #0b6a73; cursor: pointer; }
`;

/** One side of a card, with the real template and the real style. */
export function CardPreview({
  model,
  note,
  card,
  answer,
}: {
  model: DeckCards["model"];
  note: DeckNote;
  card: Card;
  answer: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const fields = Object.fromEntries(
      model.fields.map((name, i) => [name, note.fields[i] ?? ""]),
    );
    const { front, back } = model.templates[card];
    const side = answer ? back : front;
    // Our own styles come after, so that a card fits into the page.
    return `<style>${model.css}${EXTRA_CSS}</style><div class="card">${withMedia(
      render(side, fields),
    )}</div>`;
  }, [model, note, card, answer]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    // The style of the cards must not change the page, and the other way round.
    const root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    root.innerHTML = html;
    const play = (event: Event) => {
      const button =
        event.target instanceof Element && event.target.closest(".sound");
      const file = button && button.getAttribute("data-sound");
      if (file) playSound(audioPath(file)).catch((e) => toast(messageOf(e)));
    };
    root.addEventListener("click", play);
    return () => root.removeEventListener("click", play);
  }, [html]);
  return <div ref={host} />;
}
