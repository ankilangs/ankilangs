import { rich, t } from "../lib/i18n";
import { link } from "../lib/router";
import { HelpTip } from "../ui/HelpTip";

const StepsTip = () => (
  <HelpTip about={t("how the review works")}>
    <p>
      {rich(
        "<b>1.</b> You do not have to be fast: you can also tap a word that played before. Stop when you want, you do not have to hear all words.",
      )}
    </p>
    <p>
      {rich(
        "<b>2.</b> The app shows you again the words that you tapped. Correct them, or leave them to the admin. If you tapped no word, this step does not come.",
      )}
    </p>
    <p>
      {rich(
        "<b>3.</b> Only when you confirm the other words, they count as checked. If you do not confirm them, they come again next time.",
      )}
    </p>
    <p>{t("You cannot break anything: all changes can be undone.")}</p>
    <a {...link("/help#words")}>{t("More in the help")}</a>
  </HelpTip>
);

/** Before the start, in full sentences: nobody expects that something comes after listening. */
export function HowItWorks({ silent }: { silent: boolean }) {
  const steps = [
    silent
      ? t("Read the words. Tap the ones that are wrong.")
      : t("The words play one after the other. Tap the ones that are wrong."),
    t("Say what is wrong with the words that you tapped."),
    t("Confirm that the other words are right."),
  ];
  return (
    <section className="howitworks">
      <h2 className="row">
        {t("How does the review work?")}
        <StepsTip />
      </h2>
      <ol>
        {steps.map((text, i) => (
          <li key={text}>
            <span className="number">{i + 1}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Where the person is now. The page to listen has its own (?). */
export function Steps({ now }: { now: 1 | 2 | 3 }) {
  const steps = [t("Listen"), t("Say what is wrong"), t("Confirm the rest")];
  return (
    <div className="steps">
      <ol aria-label={t("Steps of the review")}>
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
      {now > 1 && <StepsTip />}
    </div>
  );
}
