import { useRef } from "react";
import { t } from "../lib/i18n";
import { Store, useStore } from "../lib/store";

/**
 * Sizes that a person chose. They are for this browser and not for the account: a laptop needs other
 * sizes than a large screen. A phone does not use them.
 */
interface Layout {
  /** The width of the bar with the list, in pixels */
  side: number;
  /** The size of the cards. 1: as in Anki */
  card: number;
}
const STANDARD: Layout = { side: 352, card: 1 };
export const SIDE = { min: 160, max: 720, step: 16 };
const CARD = { min: 0.5, max: 1.5, step: 0.05 };
const SAVED = "layout";

const within = (value: unknown, min: number, max: number, other: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : other;

export function readLayout(text: string | null): Layout {
  type Saved = Partial<Record<keyof Layout, unknown>> | null;
  let saved = null as Saved;
  try {
    saved = JSON.parse(text ?? "null") as Saved;
  } catch {
    // Something else wrote it.
  }
  return {
    side: within(saved?.side, SIDE.min, SIDE.max, STANDARD.side),
    card: within(saved?.card, CARD.min, CARD.max, STANDARD.card),
  };
}

const layout = new Store<Layout>(STANDARD);
const show = ({ side, card }: Layout): void => {
  const { style } = document.documentElement;
  style.setProperty("--side", `${side}px`);
  style.setProperty("--card-size", String(card));
};
function change(next: Partial<Layout>): void {
  const all = readLayout(JSON.stringify({ ...layout.get(), ...next }));
  layout.set(all);
  show(all);
  localStorage.setItem(SAVED, JSON.stringify(all));
}

export function startLayout(): void {
  layout.set(readLayout(localStorage.getItem(SAVED)));
  show(layout.get());
}

/** The right border of an `aside` in `.split`: drag it, or use the arrow keys. A double click resets it. */
export function SideHandle() {
  const { side } = useStore(layout);
  const from = useRef<{ x: number; side: number }>(null);
  return (
    <div
      className="sidehandle"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t("Width of the list")}
      aria-valuemin={SIDE.min}
      aria-valuemax={SIDE.max}
      aria-valuenow={Math.round(side)}
      title={t("Drag to change the width. Double-click to reset it.")}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault(); // no selection of text
        e.currentTarget.setPointerCapture(e.pointerId);
        // The real width: a narrow window can show less than the saved one.
        const now = e.currentTarget.parentElement?.offsetWidth ?? side;
        from.current = { x: e.clientX, side: now };
      }}
      onPointerMove={(e) => {
        if (from.current)
          change({ side: from.current.side + e.clientX - from.current.x });
      }}
      onLostPointerCapture={() => {
        from.current = null;
      }}
      onDoubleClick={() => change({ side: STANDARD.side })}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -SIDE.step, ArrowRight: SIDE.step }[e.key];
        if (!step) return;
        e.preventDefault(); // the arrows also go to the next card
        change({ side: side + step });
      }}
    />
  );
}

/** Smaller cards, so that all of them fit on the screen, or larger ones that are easy to read. */
export function CardSize() {
  const { card } = useStore(layout);
  return (
    <label className="cardsize notphone">
      {t("Card size")}
      <input
        type="range"
        {...CARD}
        value={card}
        aria-valuetext={`${Math.round(card * 100)} %`}
        onChange={(e) => change({ card: +e.target.value })}
        // The keys belong to the page again, and not to the slider.
        onPointerUp={(e) => e.currentTarget.blur()}
      />
      <span className="muted">{Math.round(card * 100)} %</span>
    </label>
  );
}
