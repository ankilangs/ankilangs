import { link } from "../lib/router";
import { HelpTip } from "./HelpTip";

/** Used everywhere the difference matters. The long text is in the help. */
export const ConceptTip = () => (
  <HelpTip about="words and concepts">
    <p>
      A <b>concept</b> is one meaning, the same in all languages. A <b>word</b>{" "}
      is how one language says it, and can also be a phrase.
    </p>
    <p>
      “The bank” is one English word with two concepts: the bank for money, and
      the bank of a river. Spanish has two words for them: “el banco” and “la
      orilla”.
    </p>
    <a {...link("/help#concepts")}>More in the help</a>
  </HelpTip>
);

export const ConceptSection = () => (
  <>
    <p>
      A <b>concept</b> is one meaning. It belongs to no language. A <b>word</b>{" "}
      belongs to one language: a text with its sound and its IPA. A phrase like
      “good morning” is a word here too.
    </p>
    <table className="example">
      <thead>
        <tr>
          <th>Concept</th>
          <th>English word</th>
          <th>Spanish word</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>the bank (for money)</td>
          <td>the bank</td>
          <td>el banco</td>
        </tr>
        <tr>
          <td>the bank (of a river)</td>
          <td>the bank</td>
          <td>la orilla</td>
        </tr>
        <tr>
          <td>the bench</td>
          <td>the bench</td>
          <td>el banco</td>
        </tr>
      </tbody>
    </table>
    <p>
      A card asks for one concept: from its word in one language to its word in
      the other one. That is why it matters what you change:
    </p>
    <ul>
      <li>
        <b>Correct a word:</b> it changes in all decks with this language. If
        the word has more than one concept, the app asks for which ones.
      </li>
      <li>
        <b>Add a word to a deck:</b> you make a new concept with its words in
        the two languages of the deck. Other languages can add their word later.
      </li>
      <li>
        <b>One word, two meanings:</b> these are two concepts, and each one
        needs its own card with a hint. Two words for the same meaning are one
        concept.
      </li>
    </ul>
  </>
);
