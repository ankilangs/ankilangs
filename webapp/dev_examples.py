"""Examples for `make dev`, so that each page has something to show: feedback and changes."""

import secrets
from collections.abc import Callable
from datetime import timedelta

from al_tools.model import MAIN, Word
from webapp.server import ops
from webapp.server.db import Row, audio_value, word_value
from webapp.server.store import ChangeError, Store, stamp

# Days ago, deck, note, text, contact. As from visitors: about a card, a deck, the table or the app.
FEEDBACK = (
    (0, "en_to_es_625", "c0217", 'In Mexico we also say "la banca" for this.', ""),
    (0, "en_to_es_625", "c0361", "The audio is very quiet.", "eve@example.org"),
    (0, "", "", "I love it! Will there be a deck for Japanese?", "Kenji, @kenji"),
    (
        1,
        "en_to_de_625",
        "c0248",
        'Ist der Hinweis hier nötig? "Die Katze" hat doch nur eine Bedeutung.\n\n'
        "Bei den anderen Tieren gibt es auch keinen.",
        "",
    ),
    (1, "", "c0574", "The Italian word is missing in the table.", "Luca"),
    (
        2,
        "en_to_fr_625",
        "",
        "Which app do I need to open this file?",
        "sam@example.org",
    ),
    (2, "", "", "BUY CHEAP WATCHES http://spam.example", "win@spam.example"),
    (2, "", "", "BUY CHEAP WATCHES http://spam.example", "win@spam.example"),
    (2, "", "", "best casino bonus http://spam.example/casino", ""),
    (
        9,
        "en_to_es_625",
        "",
        "Thank you for this deck, I use it every day. Some wishes: it would help me to "
        "see an example sentence on each card, because I often know the word but not how "
        "to use it. Also, the cards for verbs could show if they are irregular. And could "
        "you add the plural for the nouns where it is a surprise? I am a teacher and could "
        "help with the sentences if you tell me how.",
        "Maria Example, maria@example.org",
    ),
    (30, "en_to_es_625", "c9999", "This card has a typing error.", ""),  # a gone card
    (200, "en_to_en_natural_english", "s0042", "Nobody says this in Ireland.", ""),
)


def add_feedback(store: Store) -> None:
    rows = [
        ((store.clock() - timedelta(days=days, minutes=7 * i)), *rest)
        for i, (days, *rest) in enumerate(FEEDBACK)
    ]
    with store.writing() as conn:  # the newest has the highest ID, as in the real app
        conn.executemany(
            "INSERT INTO feedback (at, deck_id, note_id, text, contact) "
            "VALUES (?, ?, ?, ?, ?)",
            [(stamp(at), *rest) for at, *rest in rows[::-1]],
        )


class _Examples:
    """Uses the real operations, so that undo and all filters work as for real changes."""

    def __init__(self, store: Store, accounts: list[Row]) -> None:
        self.store = store
        self.people = {a["name"]: a for a in accounts}
        self.start = store.clock()

    def word(self, concept: str, locale: str) -> Word:
        return self.store.data.words_of(concept, locale, MAIN)[0]

    def add(
        self,
        days: float,
        who: str,
        title: str,
        make: Callable[[], list[ops.Op]],
        *,
        agent: bool = False,
    ) -> Row | None:
        """None if the data has no such word (any more): an example must not stop `make dev`."""
        self._at(days)
        try:
            if found := make():
                id_ = secrets.token_hex(12)
                account = self.people[who]
                return self.store.apply(account, id_, title, found, by_agent=agent)
        except (KeyError, IndexError, OSError, ChangeError):
            pass
        return None

    def undo(self, days: float, who: str, change: Row | None) -> None:
        self._at(days)
        if change:
            self.store.undo(self.people[who], change["id"], secrets.token_hex(12))

    def _at(self, days: float) -> None:
        at = self.start - timedelta(days=days)
        self.store.clock = lambda: at

    # -------------------------------------------------------- Operations

    def text(self, concept: str, locale: str, text: str) -> list[ops.Op]:
        word = self.word(concept, locale)
        return [
            ops.SetWord(
                op="set_word", concept=concept, word=word.id, text=text, old=word.text
            )
        ]

    def ipa(self, concept: str, locale: str, ipa: str) -> list[ops.Op]:
        word = self.word(concept, locale)
        return [
            ops.UpdateWord(
                op="update_word", word=word.id, field="ipa", value=ipa, old=word.ipa
            )
        ]

    def explain(self, concept: str, locale: str, value: str) -> list[ops.Op]:
        old = self.store.data.concepts[concept].explanations.get(locale, "")
        return [
            ops.SetExplanation(
                op="set_explanation",
                concept=concept,
                locale=locale,
                value=value,
                old=old,
            )
        ]

    def mark(
        self, concept: str, locale: str, kind: str, text: str = ""
    ) -> list[ops.Op]:
        word = self.word(concept, locale).id
        return [
            ops.OpenIssue(
                op="open_issue", kind=kind, concept=concept, word=word, text=text
            )
        ]

    def checks(self, locale: str, first: int, count: int) -> list[ops.Op]:
        out: list[ops.Op] = []
        for concept in list(self.store.data.concepts)[first : first + count]:
            for word in self.store.data.words_of(concept, locale, MAIN):
                value = word_value(word.text)
                out.append(
                    ops.Confirm(
                        op="confirm",
                        aspect="word",
                        concept=concept,
                        word=word.id,
                        value=value,
                    )
                )
                if word.audio and not word.audio_outdated:
                    value = audio_value(word.text, word.audio)
                    out.append(
                        ops.Confirm(
                            op="confirm", aspect="audio", word=word.id, value=value
                        )
                    )
        return out

    def recording(self, concept: str, locale: str) -> list[ops.Op]:
        """The old file again: these examples have no voice."""
        word = self.word(concept, locale)
        upload = self.store.media.stage(
            (self.store.media.audio / word.audio).read_bytes()
        )
        return [
            ops.SetAudio(op="set_audio", word=word.id, upload=upload, old=word.audio)
        ]

    def concept(self, concept: str, field: str, value: str) -> list[ops.Op]:
        old = getattr(self.store.data.concepts[concept], field)
        return [
            ops.UpdateConcept(
                op="update_concept", concept=concept, field=field, value=value, old=old
            )
        ]

    def shorter_ipa(self, locale: str, count: int) -> list[ops.Op]:
        words = [
            w
            for w in self.store.data.words.values()
            if w.locale == locale and "." in w.ipa and not w.ipa_outdated
        ]
        return [
            ops.UpdateWord(
                op="update_word",
                word=w.id,
                field="ipa",
                value=w.ipa.replace(".", ""),
                old=w.ipa,
            )
            for w in words[:count]
        ]


def add_changes(store: Store, accounts: list[Row]) -> None:
    """The history of some weeks: each kind of change, marks, checks, undo and a conflict."""
    clock = store.clock
    x = _Examples(store, accounts)
    try:
        _write_history(x)
    finally:
        store.clock = clock
    _sort_by_time(store)


def _write_history(x: _Examples) -> None:
    # Weeks of checks, so that the list has a second page.
    for i in range(14):
        who, locale = (("Ana", "es_es"), ("Dieter", "de_de"))[i % 2]
        ops_ = x.checks(locale, i // 2 * 12, 12)
        words = sum(op.aspect == "word" for op in ops_)  # type: ignore[attr-defined]
        x.add(70 - 4 * i, who, f"{words} words checked", lambda o=ops_: o)  # type: ignore[misc]

    # A correction with a question. The admin takes it back, and closes the question.
    computer = x.add(
        12,
        "Ana",
        "Corrected: la computadora",
        lambda: x.text("c0264", "es_es", "la computadora"),
    )
    question = x.add(
        11.998,
        "Ana",
        "Comment on la computadora",
        lambda: x.mark(
            "c0264",
            "es_es",
            "comment",
            'In Spain we say "el ordenador", and in Latin America "la computadora".\n'
            "Which one do we want?",
        ),
    )
    x.undo(11, "Ada", computer)
    if question:
        issue = question["results"][0]["issue"]
        x.add(
            10.999,
            "Ada",
            "Comment closed: el ordenador",
            lambda: [ops.CloseIssue(op="close_issue", issue=issue)],
        )

    x.add(
        9,
        "Ada",
        "Hints for things in the house",
        lambda: [
            *x.explain("c0259", "de_de", "Gerät"),
            *x.explain("c0403", "de_de", "zum Schreiben"),
            *x.explain("c0252", "de_de", "Möbel"),
            *x.explain("c0429", "de_de", "auf dem Haus"),
        ],
        agent=True,
    )

    # The cards and the sentences of a deck
    x.add(8, "Dieter", "IPA of der Bus", lambda: x.ipa("c0242", "de_de", "/deːɐ̯ bʊs/"))
    x.add(
        7.998,
        "Dieter",
        "Hint of the letter",
        lambda: [
            ops.SetHint(
                op="set_hint",
                deck="en_to_de_625",
                concept="c0359",
                card="Spelling",
                addition="in an envelope",
            )
        ],
    )
    x.add(
        7.996,
        "Dieter",
        "Note of the pen",
        lambda: [
            ops.SetNotes(
                op="set_notes",
                deck="en_to_de_625",
                concept="c0403",
                value='"Der Kugelschreiber" is a pen with a ball.',
                old="",
            )
        ],
    )
    x.add(
        7.99,
        "Dieter",
        "New note: etwas auf dem Schirm haben",
        lambda: [
            ops.CreateSentenceNote(
                op="create_sentence_note",
                deck="de_to_de_sentences",
                fields={
                    "word": "etwas auf dem Schirm haben",
                    "definition": "an etwas denken, es nicht vergessen",
                    "sentence_1": "Den Termin {hatte} ich nicht {auf dem Schirm}.",
                },
            )
        ],
    )
    x.add(
        7.985,
        "Dieter",
        "Comment on sich auf etwas freuen",
        lambda: [
            ops.OpenIssue(
                op="open_issue",
                kind="comment",
                concept="s0077",
                deck="de_to_de_sentences",
                text="Der zweite Satz ist sehr leicht.",
            )
        ],
    )

    # From right to left
    x.add(6, "Pari", "Corrected: قلم", lambda: x.text("c0403", "fa_ir", "قلم"))
    x.add(
        5.998,
        "Pari",
        "Comment on ساعت",
        lambda: x.mark(
            "c0259",
            "fa_ir",
            "comment",
            "«ساعت» هم به معنی وسیله است و هم به معنی زمان.",
        ),
    )
    x.add(
        5.996,
        "Pari",
        "3 words marked",
        lambda: [
            op
            for c in ("c0238", "c0246", "c0252")
            for op in x.mark(c, "fa_ir", "unclear")
        ],
    )

    x.add(
        5,
        "Ada",
        "Corrected: the pen",
        lambda: x.concept("c0403", "clarification", "thing to write with, with ink"),
    )
    x.add(4.999, "Ada", "the roof", lambda: x.concept("c0429", "priority", "2"))
    x.add(
        4.99,
        "Ada",
        "New word: the hedgehog",
        lambda: [
            ops.CreateConcept(
                op="create_concept",
                label="the hedgehog",
                clarification="small animal with spines",
                priority="3",
                words={
                    "en_us": "the hedgehog",
                    "de_de": "der Igel",
                    "es_es": "el erizo",
                },
            )
        ],
    )

    x.add(4, "Ana", "New recording: el gato", lambda: x.recording("c0248", "es_es"))
    x.add(
        3.999,
        "Ana",
        "Audio is wrong: el pan",
        lambda: x.mark("c0238", "es_es", "audio", "The end is cut off."),
    )
    x.add(
        3.5,
        "Ada",
        "Audio removed: el pan",
        lambda: [
            ops.SetAudio(
                op="set_audio",
                word=(word := x.word("c0238", "es_es")).id,
                upload="",
                old=word.audio,
            )
        ],
    )

    # Two people change the same value: an undo of the first one is a conflict.
    x.add(
        3,
        "Ana",
        "Hint of to drive",
        lambda: x.explain("c0541", "es_es", "un vehículo"),
    )
    x.add(
        2.5,
        "Ada",
        "Hint of to drive",
        lambda: x.explain("c0541", "es_es", "un coche o una moto"),
    )

    # A person takes back their own change.
    run = x.add(
        2, "Dieter", "Corrected: laufen", lambda: x.text("c0574", "de_de", "laufen")
    )
    x.undo(1.999, "Dieter", run)

    x.add(
        1,
        "Ada",
        "IPA without the marks between syllables",
        lambda: x.shorter_ipa("es_es", 25),
        agent=True,
    )

    # Today, with checks and changes in the same visit
    x.add(0.03, "Ana", "5 words checked", lambda: x.checks("es_es", 100, 5))
    x.add(
        0.029,
        "Ana",
        "Something is wrong: el niño",
        lambda: x.mark(
            "c0236",
            "es_es",
            "text",
            'I am not sure about this one. "El niño" is a small child, and "el chico" can '
            'also be a teenager. In the other direction, "the boy" can be both. For '
            "beginners I would keep it, but the hint must then say how old he is.",
        ),
    )
    x.add(
        0.028,
        "Ana",
        "Corrected: el piso",
        lambda: x.text("c0203", "es_es", "el piso"),
    )
    x.add(0.01, "Dieter", "1 word marked", lambda: x.mark("c0475", "de_de", "unclear"))


def _sort_by_time(store: Store) -> None:
    """The history is in the order of the numbers. A folder from before can have changes of today."""
    with store.writing() as conn:
        conn.execute("UPDATE change SET number = -number")
        ids = conn.execute("SELECT id FROM change ORDER BY at, number DESC").fetchall()
        conn.executemany(
            "UPDATE change SET number = ? WHERE id = ?",
            [(n, row[0]) for n, row in enumerate(ids, 1)],
        )
