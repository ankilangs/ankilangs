import { rich, t } from "../lib/i18n";
import { link } from "../lib/router";
import { BankPicture, BenchPicture, RiverPicture } from "./ConceptPictures";
import { HelpTip } from "./HelpTip";

/** Used everywhere the difference matters. The long text is in the help. */
export const ConceptTip = () => (
  <HelpTip about={t("words and concepts")}>
    <p>
      {rich(
        "A <b>concept</b> is one meaning, the same in all languages. A <b>word</b> is how one language says it, and can also be a phrase.",
      )}
    </p>
    <p>
      {t(
        "“The bank” is one English word with two concepts: the bank for money, and the bank of a river. Spanish has two words for them: “el banco” and “la orilla”.",
      )}
    </p>
    <a {...link("/help#concepts")}>{t("More in the help")}</a>
  </HelpTip>
);

export const ConceptSection = () => (
  <>
    <p>
      {rich(
        "A <b>concept</b> is one meaning. It belongs to no language. A <b>word</b> belongs to one language: a text with its sound and its IPA. A phrase like “good morning” is a word here too.",
      )}
    </p>
    <p>
      {t(
        "The concept of “good morning” is a friendly greeting between people at the start of the day. So the Spanish word for it is “buenos días”. It literally says “good days”, but people use it for the same greeting.",
      )}
    </p>
    <p>
      {t(
        "In this table, each picture is a concept. The words are only names for it:",
      )}
    </p>
    <table className="example concepts">
      <thead>
        <tr>
          <th>{t("Concept")}</th>
          <th>{t("English word")}</th>
          <th>{t("Spanish word")}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <BankPicture label={t("the bank (for money)")} />
          </td>
          <td>{t("the bank")}</td>
          <td>el banco</td>
        </tr>
        <tr>
          <td>
            <RiverPicture label={t("the bank (of a river)")} />
          </td>
          <td>{t("the bank")}</td>
          <td>la orilla</td>
        </tr>
        <tr>
          <td>
            <BenchPicture label={t("the bench")} />
          </td>
          <td>{t("the bench")}</td>
          <td>el banco</td>
        </tr>
      </tbody>
    </table>
    <p>
      {t(
        "A card asks for one concept: from its word in one language to its word in the other one. That is why it matters what you change:",
      )}
    </p>
    <ul>
      <li>
        {rich(
          "<b>Correct a word:</b> it changes in all decks with this language. If the word is associated with more than one concept, the app asks for which ones.",
        )}
      </li>
      <li>
        {rich(
          "<b>Add a word to a deck:</b> you make a new concept with its words in the two languages of the deck. Other languages can add their word later.",
        )}
      </li>
      <li>
        {rich(
          "<b>One word, two meanings:</b> these are two concepts, and each one needs its own card with a hint. Two words for the same meaning are one concept.",
        )}
      </li>
    </ul>
  </>
);
