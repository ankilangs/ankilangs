import { t } from "../lib/i18n";

/** What comes after listening: nobody expects it otherwise. `now` is 0 before the start. */
export function Steps({ now }: { now: 0 | 1 | 2 | 3 }) {
  const steps = [t("Listen"), t("Say what is wrong"), t("Confirm the rest")];
  return (
    <ol className="steps" aria-label={t("Steps of the review")}>
      {steps.map((text, i) => (
        <li
          key={text}
          className={i + 1 < now ? "finishedstep" : ""}
          aria-current={i + 1 === now ? "step" : undefined}
        >
          <span className="number">{i + 1}</span> {text}
        </li>
      ))}
    </ol>
  );
}
