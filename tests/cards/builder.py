"""Makes small sets of language data for tests."""

from al_tools.model import (
    EXTRA,
    MAIN,
    Concept,
    ConceptList,
    Data,
    DeckData,
    Word,
)


class Builder:
    """`concept("sky", en="the sky", de="der Himmel")`. A list of texts gives extra words."""

    def __init__(self, source: str = "en", target: str = "es") -> None:
        self.data = Data()
        self.data.lists["words"] = ConceptList("words", "Words")
        self.deck("deck", source, target)

    def deck(self, id_: str, source: str, target: str, list_: str = "words", **more):
        deck = self.data.decks[id_] = DeckData(id_, list_, source, target, **more)
        return deck

    def concept(self, label: str, list_: str = "words", **words) -> str:
        id_ = f"c{len(self.data.concepts) + 1:04}"
        explain = words.pop("explain", {})
        self.data.concepts[id_] = Concept(id_, label, explanations=dict(explain))
        self.data.links[id_] = {}
        for locale, texts in words.items():
            texts = [texts] if isinstance(texts, str) else texts
            for i, text in enumerate(texts):
                word = self.word(locale, text)
                self.data.links[id_][word.id] = EXTRA if i else MAIN
        self.data.lists.setdefault(list_, ConceptList(list_, list_))
        self.data.lists[list_].concepts.append(id_)
        for deck in self.data.decks.values():
            deck.guids[id_, ""] = f"{deck.id}-{id_}"
        return id_

    def word(self, locale: str, text: str) -> Word:
        """`text` can have an IPA: "la mer /mɛʁ/". The same text and IPA is the same word."""
        text, _, ipa = text.partition(" /")
        ipa = f"/{ipa}" if ipa else ""
        for word in self.data.words.values():
            if (word.locale, word.text, word.ipa) == (locale, text, ipa):
                return word
        id_ = f"w{len(self.data.words) + 1:05}"
        word = Word(
            id_, locale, text, ipa, ipa_for=text if ipa else "", audio=f"{id_}.mp3"
        )
        word.audio_for = text
        self.data.words[id_] = word
        return word
