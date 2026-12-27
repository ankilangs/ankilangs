"""Messages of visitors without an account, until an admin closes them (from Ultimate History).

They change no data, and are not in the history. No address of a sender is stored.
"""

from datetime import timedelta
from ipaddress import IPv6Address, ip_address, ip_network

from webapp.server.accounts import AccountError, Limits
from webapp.server.db import Row
from webapp.server.store import Store

MAX_TEXT = 2000
MAX_CONTACT = 200
SECONDS = 10  # between two messages of one client: some people review a whole deck
MAX_STORED = 2000  # so that nobody can fill the disk
KEEP = timedelta(days=365)  # the privacy notice says this


class Feedback:
    def __init__(self, store: Store) -> None:
        self.store = store
        # Not together with the others, which many visitors could fill.
        self.limits = Limits(store)
        with store.writing() as conn:
            self._purge(conn)

    def add(self, address: str, deck: str, note: str, text: str, contact: str) -> None:
        self.limits.use(f"client {client_of(address)}", 1, SECONDS / 60)
        with self.store.writing() as conn:
            self._purge(conn)
            (stored,) = conn.execute("SELECT count(*) FROM feedback").fetchone()
            if stored >= MAX_STORED:
                message = "We have too many messages now. Try again in some days."
                raise AccountError("too_many", message, 429)
            conn.execute(
                "INSERT INTO feedback (at, deck_id, note_id, text, contact) "
                "VALUES (?, ?, ?, ?, ?)",
                (self.store.now, deck, note, text, contact),
            )

    def messages(self) -> list[Row]:
        with self.store.writing() as conn:
            self._purge(conn)
        return self.store.rows("SELECT * FROM feedback ORDER BY id DESC")

    def delete(self, ids: list[int]) -> None:
        with self.store.writing() as conn:
            conn.executemany("DELETE FROM feedback WHERE id = ?", [(i,) for i in ids])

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
