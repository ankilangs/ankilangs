"""Tells the admins by e-mail what reviewers changed, and what visitors wrote. Optional: `AL_MAIL_TO`.

One e-mail when the people stopped to work, not one per change or message. Only checks are no reason for one.
"""

import json
import logging
import smtplib
import threading
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from webapp.server import views
from webapp.server.db import Row
from webapp.server.outside import Mailer
from webapp.server.store import Store

QUIET = timedelta(minutes=30)
LATEST = timedelta(hours=24)  # if somebody works all day
EVERY_SECONDS = 60
MAX_LINES = 40  # per person
LAST = "notified_change"  # the number of the last change that was in an e-mail
LAST_FEEDBACK = "notified_feedback"  # the same for messages of visitors

END = "To stop these e-mails, remove AL_MAIL_TO from the settings of the server."

log = logging.getLogger(__name__)


class Notifier:
    def __init__(
        self, store: Store, mailer: Mailer, to: tuple[str, ...], url: str
    ) -> None:
        self.store, self.mailer, self.to, self.url = store, mailer, to, url
        self._stop = threading.Event()
        if self._last() is None:  # not the whole history in the first e-mail
            newest = self.store.row("SELECT coalesce(max(number), 0) AS n FROM change")
            self._save(newest["n"] if newest else 0)

    def _last(self, name: str = LAST) -> int | None:
        row = self.store.row("SELECT value FROM state WHERE name = ?", name)
        return int(row["value"]) if row else None

    def _save(self, number: int, name: str = LAST) -> None:
        with self.store.writing() as conn:
            conn.execute(
                "INSERT INTO state VALUES (?, ?) "
                "ON CONFLICT(name) DO UPDATE SET value = excluded.value",
                (name, str(number)),
            )

    def check(self) -> bool:
        """Sends an e-mail if it is time for one."""
        changes = self.store.rows(
            "SELECT c.number, c.at, c.title, c.ops, c.account_id, a.name FROM change c "
            "JOIN account a ON a.id = c.account_id "
            "WHERE c.number > :last AND c.undone_by = '' AND a.role = 'reviewer' "
            # Not the undo of a change that was in no e-mail.
            "AND NOT EXISTS (SELECT 1 FROM change u "
            "WHERE u.undone_by = c.id AND u.number > :last) ORDER BY c.number",
            {"last": self._last() or 0},
        )
        for change in changes:
            change["ops"] = json.loads(change["ops"])
        news = [c for c in changes if not _only_checks(c)]
        if not news:
            return False
        if not self._is_time(news):
            return False
        self._send(*self._message(changes))
        self._save(changes[-1]["number"])
        return True

    def check_feedback(self) -> bool:
        messages = self.store.rows(
            "SELECT * FROM feedback WHERE id > ? ORDER BY id",
            self._last(LAST_FEEDBACK) or 0,
        )
        if not messages or not self._is_time(messages):
            return False
        parts = []
        for m in views.with_titles(self.store, messages[:MAX_LINES]):
            note = f"{m['deck_id']}/{m['note_id']}"
            place = f"n/{note}"
            if not m["deck_id"]:
                place = f"table?concept={m['note_id'].partition('-')[0]}"
            lines = [f"{m['title'] or note}: {self.url}/{place}"]
            lines = lines if m["note_id"] else [m["deck_id"] or "General"]
            lines += [f"    {line}" for line in m["text"].splitlines()]
            lines += [f"    Contact: {m['contact']}"] if m["contact"] else []
            parts.append("\n".join(lines))
        if len(messages) > MAX_LINES:
            parts.append(f"… and {len(messages) - MAX_LINES} more")
        parts += [f"All messages: {self.url}/feedback", END]
        subject = f"AnkiLangs: {_count(len(messages), 'message')} from visitors"
        self._send(subject, "\n\n".join(parts) + "\n")
        self._save(messages[-1]["id"], LAST_FEEDBACK)
        return True

    def _is_time(self, news: list[Row]) -> bool:
        now = self.store.clock()
        return now - _time(news[-1]) >= QUIET or now - _time(news[0]) >= LATEST

    def _send(self, subject: str, text: str) -> None:
        for address in self.to:
            self.mailer.send(address, subject, text)

    def _message(self, changes: list[Row]) -> tuple[str, str]:
        by_person: dict[str, list[Row]] = defaultdict(list)
        for change in changes:
            by_person[change["account_id"]].append(change)
        parts, total = [], 0
        for account, theirs in by_person.items():
            news = [c for c in theirs if not _only_checks(c)]
            checks = sum(op["op"] == "confirm" for c in theirs for op in c["ops"])
            total += len(news)
            lines = [line for c in news for line in _lines(c)]
            if len(lines) > MAX_LINES:
                rest = len(lines) - MAX_LINES
                lines = [*lines[:MAX_LINES], f"- … and {rest} more"]
            parts.append(
                "\n".join(
                    [
                        f"{theirs[0]['name']}: {_count(len(news), 'change')}, "
                        f"{_count(checks, 'check')}",
                        *lines,
                        f"{self.url}/changes?account={account}",
                    ]
                )
            )
        subject = f"AnkiLangs: {_count(total, 'change')} by reviewers"
        return subject, "\n\n".join([*parts, END]) + "\n"

    # ------------------------------------------------------------ In the background

    def start(self) -> None:
        threading.Thread(target=self._run, daemon=True).start()

    def stop(self) -> None:
        self._stop.set()

    def _run(self) -> None:
        wait = EVERY_SECONDS
        while not self._stop.wait(wait):
            try:
                self.check()
                self.check_feedback()
                wait = EVERY_SECONDS
            except (OSError, smtplib.SMTPException) as e:
                # Nothing is lost: the next e-mail has the same news.
                wait = min(wait * 2, 3600)
                log.warning("No e-mail to the admins, next try in %s s: %s", wait, e)


def _only_checks(change: Row) -> bool:
    return all(op["op"] == "confirm" for op in change["ops"])


def _lines(change: Row) -> list[str]:
    comments = [
        op["text"].strip()
        for op in change["ops"]
        if op["op"] == "open_issue" and op.get("text", "").strip()
    ]
    quoted = [f"    {line}" for c in comments for line in c.splitlines()]
    return [f"- {change['title']}", *quoted]


def _time(change: Row) -> datetime:
    at = datetime.strptime(change["at"], "%Y-%m-%dT%H:%M:%SZ")
    return at.replace(tzinfo=timezone.utc)


def _count(n: int, noun: str) -> str:
    return f"{n} {noun}{'' if n == 1 else 's'}"
