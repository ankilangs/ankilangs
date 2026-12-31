import { keyNames, useShortcuts, type Action } from "./keys";

const PATHS = {
  back: "M19 5v14L9 12zM5 5v14",
  play: "M7 4l13 8-13 8z",
  pause: "M8 5v14M16 5v14",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  repeat: "M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  x: "M6 6l12 12M18 6L6 18",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  sound: "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12",
  noSound: "M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5",
  text: "M4 6h16M12 6v13",
  notEqual: "M5 9h14M5 15h14M16 4L8 20",
  check: "M5 13l4 4L19 7",
  question: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0",
  left: "M15 5l-7 7 7 7",
  plus: "M12 5v14M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5",
  keyboard: "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M7 14h10",
  comment: "M4 5h16v11H9l-5 4z",
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export const IconButton = ({
  icon,
  label,
  shortcut,
  onClick,
  className = "",
  disabled,
}: {
  icon: IconName;
  label: string;
  shortcut?: Action;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}) => (
  <button
    type="button"
    className={`iconbtn ${className}`}
    aria-label={label}
    title={
      useShortcuts() && shortcut ? `${label} (${keyNames(shortcut)[0]})` : label
    }
    onClick={onClick}
    disabled={disabled}
  >
    <Icon name={icon} />
  </button>
);
