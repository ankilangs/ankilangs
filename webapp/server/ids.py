"""IDs of new concepts, words and notes with their own fields.

Old IDs are numbers (`c0949`). Two apps would give the same number to different things. New ones, for
example `c3mq7x2k9abd`, have 7 characters for the time in seconds, and 4 random ones. The time is
first because the lowest ID decides which GUID a card has: a new concept must sort after the old ones,
or learners lose their progress.
"""

import secrets
from collections.abc import Callable
from datetime import datetime

# In the order of ASCII. Without 0, 1, l and o: easy to read, and `3…` is after all old numbers.
ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz"
PREFIXES = {"concept": "c", "word": "w", "sentence_note": "s"}


def new_id(table: str, now: str, is_used: Callable[[str], bool]) -> str:
    seconds = int(datetime.fromisoformat(now).timestamp())
    time = ""
    for _ in range(7):
        seconds, rest = divmod(seconds, len(ALPHABET))
        time = ALPHABET[rest] + time
    while True:
        chance = "".join(secrets.choice(ALPHABET) for _ in range(4))
        id_ = PREFIXES[table] + time + chance
        if not is_used(id_):
            return id_
