"""Messages of visitors without an account, until an admin closes them (from Ultimate History).

They change no data, and are not in the history. No address of a sender is stored.
"""

import logging
import smtplib
from datetime import timedelta
from ipaddress import IPv6Address, ip_address, ip_network

from webapp.server.accounts import Limits
from webapp.server.db import Row
from webapp.server.outside import Mailer
from webapp.server.store import Store

MAX_TEXT = 2000
MAX_CONTACT = 200
PER_CLIENT, PER_HOUR = 5, 100
KEEP = timedelta(days=365)  # the privacy notice says this

log = logging.getLogger(__name__)


class Feedback:
    def __init__(
        self, store: Store, mailer: Mailer | None, to: tuple[str, ...], url: str
    ) -> None:
        self.store, self.mailer, self.to, self.url = store, mailer, to, url
        # Not together with the others, which many visitors could fill.
        self.limits = Limits(store)
        with store.writing() as conn:
            self._purge(conn)

    def add(self, address: str, deck: str, note: str, text: str, contact: str) -> None:
        self.limits.use(f"client {client_of(address)}", PER_CLIENT, 60)
        self.limits.use("all", PER_HOUR, 60)
        with self.store.writing() as conn:
            self._purge(conn)
            conn.execute(
                "INSERT INTO feedback (at, deck_id, note_id, text, contact) "
                "VALUES (?, ?, ?, ?, ?)",
                (self.store.now, deck, note, text, contact),
            )

    def tell(self, deck: str, note: str, title: str, text: str, contact: str) -> None:
        """An e-mail to the admins. The message is saved already, so an error loses nothing."""
        if not self.mailer:
            return
        about = f"{self.url}/n/{deck}/{note}" if note else ""
        lines = [text, "", f"Card: {title}" if title else "", about]
        lines += [f"Contact: {contact}" if contact else "", f"{self.url}/feedback"]
        subject = f"AnkiLangs feedback: {title or deck}".removesuffix(": ")
        for to in self.to:
            try:
                self.mailer.send(to, " ".join(subject.split()), "\n".join(lines) + "\n")
            except (OSError, smtplib.SMTPException) as e:
                log.warning("No e-mail about feedback: %s", e)

    def messages(self) -> list[Row]:
        with self.store.writing() as conn:
            self._purge(conn)
        return self.store.rows("SELECT * FROM feedback ORDER BY id DESC")

    def close(self, id_: int) -> bool:
        with self.store.writing() as conn:
            found = conn.execute("DELETE FROM feedback WHERE id = ?", (id_,))
            return found.rowcount > 0

    def _purge(self, conn) -> None:
        oldest = (self.store.clock() - KEEP).strftime("%Y-%m-%dT%H:%M:%SZ")
        conn.execute("DELETE FROM feedback WHERE at < ?", (oldest,))


def client_of(address: str) -> str:
    """One household has a whole IPv6 network, so its addresses count as one."""
    try:
        ip = ip_address(address)
    except ValueError:
        return address
    if isinstance(ip, IPv6Address):
        return str(ip_network((ip, 64), strict=False))
    return address
