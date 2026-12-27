import { t } from "../lib/i18n";
import { useId, useRef, useState, type ReactNode } from "react";

const WIDTH = 320;
const DELAY = 200;

/** A small (?) with a short explanation: on hover, click, tap or Enter. */
export function HelpTip({
  about,
  children,
}: {
  /** For screen readers: "Help: {about}" */
  about: string;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState({});
  // After a click it stays, until the next click, also somewhere else, or Esc.
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const place = () => {
    const at = button.current?.getBoundingClientRect();
    if (!at) return;
    const width = Math.min(WIDTH, innerWidth - 16);
    const middle = at.left + at.width / 2 - width / 2;
    const left = Math.max(8, Math.min(innerWidth - width - 8, middle));
    setStyle(
      at.bottom > innerHeight * 0.6
        ? { width, left, bottom: innerHeight - at.top + 6 }
        : { width, left, top: at.bottom + 6 },
    );
  };
  const later = (action: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(action, DELAY);
  };
  const enter = (e: { pointerType: string }) => {
    if (e.pointerType === "mouse") later(() => tip.current?.showPopover());
  };
  const leave = (e: { pointerType: string }) => {
    if (e.pointerType === "mouse")
      later(() => {
        if (!pinned.current) tip.current?.hidePopover();
      });
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="helptip"
        aria-label={t("Help: {about}", { about })}
        aria-expanded={open}
        popoverTarget={id}
        popoverTargetAction="show"
        onClick={(e) => {
          clearTimeout(timer.current);
          if (pinned.current) {
            e.preventDefault(); // the browser would show it again
            tip.current?.hidePopover();
          } else pinned.current = true;
        }}
        onPointerEnter={enter}
        onPointerLeave={leave}
      >
        ?
      </button>
      <div
        ref={tip}
        id={id}
        popover="auto"
        className="tip"
        style={style}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onBeforeToggle={(e) => {
          const opens = e.newState === "open";
          if (opens) place();
          else pinned.current = false;
          setOpen(opens);
        }}
      >
        {open && children}
      </div>
    </>
  );
}
