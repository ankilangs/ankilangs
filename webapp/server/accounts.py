"""Accounts, logins and API keys."""

import hashlib
import json
import re
import secrets
import threading
from collections import defaultdict, deque
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError

from webapp.server.db import Row
from webapp.server.outside import Mailer
from webapp.server.store import Store
from webapp.server.texts import CONFIRM, IN_USE, SIGN_IN, pick_language

LINK_DAYS = 14
EMAIL_LINK_HOURS = 2
SESSION_DAYS = 180
MIN_PASSWORD = 10
LIST_FIELDS = ("locales", "known_locales")


class AccountError(Exception):
    def __init__(self, code: str, message: str, status: int = 422, field: str = ""):
        super().__init__(message)
        self.code, self.message, self.status, self.field = code, message, status, field


class Limits:
    """How often something may happen. In memory: a restart forgets it."""

    def __init__(self, store: Store) -> None:
        self.store = store
        self.times: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def use(self, key: str, count: int, minutes: float) -> None:
        now = self.store.clock().timestamp()
        with self.lock:
            # No address stays longer than necessary. No limit is about more than an hour.
            for old in [k for k, t in self.times.items() if t[-1] < now - 3600]:
                del self.times[old]
            if len(self.times) > 10_000:
                self.times.clear()
            times = self.times[key]
            while times and times[0] < now - minutes * 60:
                times.popleft()
            if len(times) >= count:
                raise AccountError("too_many", "Too many tries. Wait a little.", 429)
            times.append(now)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 200 or not re.fullmatch(
        r"[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@.]+", email
    ):
        raise AccountError("invalid", "This is not an e-mail address.", field="email")
    return email


class Accounts:
    def __init__(self, store: Store, mailer: Mailer | None, public_url: str) -> None:
        self.store, self.mailer, self.public_url = store, mailer, public_url
        self.limits = Limits(store)
        self.hasher = PasswordHasher()
        # To need the same time if there is no such account.
        self._no_password = self.hasher.hash(secrets.token_hex(16))

    # ------------------------------------------------------------ Reading

    def get(self, id_: str) -> Row:
        row = self.store.row(
            "SELECT * FROM account WHERE id = ? AND deleted_at IS NULL", id_
        )
        if row is None:
            raise AccountError("not_found", "This account does not exist.", 404)
        return _decode(row)

    def all(self) -> list[Row]:
        rows = self.store.rows(
            "SELECT a.*, (SELECT count(*) FROM credential c WHERE c.account_id = a.id "
            "AND c.kind = 'session') AS sessions, "
            "(SELECT count(*) FROM change c WHERE c.account_id = a.id) AS changes, "
            "(SELECT count(*) FROM checked c WHERE c.account_id = a.id) AS checked "
            "FROM account a WHERE deleted_at IS NULL ORDER BY a.name COLLATE NOCASE"
        )
        return [_decode(r) for r in rows]

    # ------------------------------------------------------------ Admin

    def create(
        self, name: str, locales: list[str], role: str = "reviewer", github: str = ""
    ) -> Row:
        name = name.strip()
        if not name:
            raise AccountError("empty", "Enter a name.", field="name")
        id_ = secrets.token_hex(8)
        with self.store.writing() as conn:
            conn.execute(
                "INSERT INTO account(id, name, role, locales, github, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    id_,
                    name[:100],
                    role,
                    json.dumps(sorted(set(locales))),
                    github.lower() or None,
                    self.store.now,
                ),
            )
        return self.get(id_)

    def update(self, id_: str, **values: Any) -> Row:
        self.get(id_)
        for name in (*LIST_FIELDS, "settings"):
            if name in values:
                values[name] = json.dumps(values[name])
        if values:
            names = ", ".join(f"{k} = ?" for k in values)
            with self.store.writing() as conn:
                conn.execute(
                    f"UPDATE account SET {names} WHERE id = ?", (*values.values(), id_)
                )
        return self.get(id_)

    def login_link(self, id_: str) -> str:
        self.get(id_)
        return f"{self.public_url}/login#{self._token(id_, 'link', days=LINK_DAYS)}"

    def cancel_access(self, id_: str) -> None:
        """Links, devices and passwords stop to work."""
        self.get(id_)
        with self.store.writing() as conn:
            conn.execute("DELETE FROM credential WHERE account_id = ?", (id_,))
            conn.execute("UPDATE account SET password_hash = NULL WHERE id = ?", (id_,))

    def delete(self, id_: str, remove_name: bool) -> None:
        """The corrections stay. The row stays too, without personal data."""
        account = self.get(id_)
        names = {account["name"], account["credit_name"]} - {""}
        with self.store.writing() as conn:
            conn.execute("DELETE FROM credential WHERE account_id = ?", (id_,))
            conn.execute(
                "UPDATE account SET email = NULL, password_hash = NULL, github = NULL, "
                "github_id = NULL, "
                "settings = '{}', last_visit = NULL, deleted_at = ?, "
                "name = coalesce(nullif(credit_name, ''), 'Deleted account') "
                "WHERE id = ?",
                (self.store.now, id_),
            )
            if remove_name:
                conn.execute(
                    "UPDATE account SET name = 'Deleted account', credit_name = '' "
                    "WHERE id = ?",
                    (id_,),
                )
                for name in names:
                    self._remove_name(conn, id_, name)
        if remove_name:
            self.store.forget()

    @staticmethod
    def _remove_name(conn: Any, account: str, name: str) -> None:
        """Also from the source of their recordings and from the history.

        Only where this person changed something: they select the name, so it can be the one of
        somebody else, or one letter.
        """
        old, new = f"Recording: {name} (", "Recording: a volunteer ("
        theirs = (
            "(SELECT a.about FROM change_about a JOIN change c ON c.id = a.change_id "
            "WHERE c.account_id = ?)"
        )
        for table, key in (
            ("word", "id"),
            ("sentence_note", "id"),
            ("sentence_audio", "note_id"),
        ):
            conn.execute(
                f"UPDATE {table} SET audio_source = replace(audio_source, ?, ?) "
                f"WHERE {key} IN {theirs}",
                (old, new, account),
            )
        for column in ("ops", "inverse"):
            conn.execute(
                f"UPDATE change SET {column} = replace({column}, ?, ?) WHERE id IN "
                f"(SELECT change_id FROM change_about WHERE about IN {theirs})",
                (json.dumps(old, ensure_ascii=False)[1:-1], new, account),
            )
        # The title of `Store.undo_account`, and of its undo
        title = "Undo all changes of "
        conn.execute(
            "UPDATE change SET title = replace(title, ?, ?) "
            "WHERE substr(title, -length(?)) = ?",
            (title + name, f"{title}a deleted account", title + name, title + name),
        )

    # ------------------------------------------------------------ Tokens

    def _token(
        self,
        account: str,
        kind: str,
        label: str = "",
        role: str = "",
        locales: list[str] | None = None,
        **valid: float,
    ) -> str:
        token = secrets.token_urlsafe(32)
        with self.store.writing() as conn:
            conn.execute(
                "DELETE FROM credential WHERE expires_at < ?", (self.store.now,)
            )
            conn.execute(
                "INSERT INTO credential(token_hash, account_id, kind, label, "
                "created_at, expires_at, role, locales) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    token_hash(token),
                    account,
                    kind,
                    label,
                    self.store.now,
                    self.store.later(**valid) if valid else None,
                    role,
                    json.dumps(sorted(set(locales or []))),
                ),
            )
        return token

    def _credential(self, token: str, *kinds: str) -> Row | None:
        row = self.store.row(
            "SELECT c.*, a.name FROM credential c JOIN account a ON a.id = c.account_id "
            "WHERE token_hash = ? AND a.deleted_at IS NULL "
            "AND (expires_at IS NULL OR expires_at > ?)",
            token_hash(token),
            self.store.now,
        )
        return row if row and row["kind"] in kinds else None

    def look_at_link(self, token: str) -> Row:
        """For the page with the button. It does not use the link."""
        found = self._credential(token, "link", "email_link")
        if found is None:
            raise AccountError(
                "link_expired", "This link is too old. Ask for a new one.", 404
            )
        return {"name": found["name"], "confirms_email": found["label"]}

    def use_link(self, token: str) -> str:
        """A link from an admin works on several devices. A link from an e-mail works once."""
        self.look_at_link(token)
        found = self._credential(token, "link", "email_link")
        assert found is not None
        id_ = found["account_id"]
        if found["kind"] == "email_link":
            with self.store.writing() as conn:
                conn.execute(
                    "DELETE FROM credential WHERE token_hash = ?", (token_hash(token),)
                )
                if email := found["label"]:
                    taken = conn.execute(
                        "SELECT 1 FROM account WHERE email = ? AND id <> ?",
                        (email, id_),
                    ).fetchone()
                    if not taken:
                        conn.execute(
                            "UPDATE account SET email = ? WHERE id = ?", (email, id_)
                        )
        return self.new_session(id_)

    def new_session(self, account: str) -> str:
        return self._token(account, "session", days=SESSION_DAYS)

    def by_session(self, token: str) -> tuple[Row, bool] | None:
        """The account, and if the browser should get the cookie again."""
        found = self._credential(token, "session")
        if found is None:
            return None
        account = self.get(found["account_id"])
        today = self.store.now[:10]
        if (account["last_visit"] or "")[:10] == today:
            return account, False
        with self.store.writing() as conn:
            conn.execute(
                "UPDATE account SET last_visit = ? WHERE id = ?",
                (self.store.now, account["id"]),
            )
            conn.execute(
                "UPDATE credential SET expires_at = ? WHERE token_hash = ?",
                (self.store.later(days=SESSION_DAYS), token_hash(token)),
            )
        return self.get(account["id"]), True

    def logout(self, token: str) -> None:
        with self.store.writing() as conn:
            conn.execute(
                "DELETE FROM credential WHERE token_hash = ? AND kind = 'session'",
                (token_hash(token),),
            )

    # ------------------------------------------------------------ API keys

    def create_api_key(
        self,
        account: Row,
        label: str,
        locales: list[str] | None = None,
        days: int | None = None,
    ) -> str:
        """With `locales`, the key can only do what a reviewer of these languages can do."""
        valid = {"days": days} if days else {}
        label = label.strip()[:100] or "API key"
        role = "reviewer" if locales else ""
        return self._token(account["id"], "api_key", label, role, locales, **valid)

    def api_keys(self, account: str) -> list[Row]:
        rows = self.store.rows(
            "SELECT substr(token_hash, 1, 16) AS id, label, created_at, expires_at, "
            "coalesce(nullif(role, ''), 'admin') AS role, locales FROM credential "
            "WHERE account_id = ? AND kind = 'api_key' "
            "AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at",
            account,
            self.store.now,
        )
        return [r | {"locales": json.loads(r["locales"])} for r in rows]

    def delete_api_key(self, account: str, id_: str) -> None:
        with self.store.writing() as conn:
            conn.execute(
                "DELETE FROM credential WHERE account_id = ? AND kind = 'api_key' "
                "AND substr(token_hash, 1, 16) = ?",
                (account, id_),
            )

    def by_api_key(self, token: str) -> Row | None:
        """The account of the admin, with the rights of the key instead of their own."""
        found = self._credential(token, "api_key")
        account = self.get(found["account_id"]) if found else None
        if not found or not account or account["role"] != "admin":
            return None
        if found["role"]:
            account |= {
                "role": found["role"],
                "locales": json.loads(found["locales"]),
            }
        return account

    # ------------------------------------------------------------ E-mail and password

    def _mailer(self) -> Mailer:
        if self.mailer is None:
            raise AccountError("no_email", "This server cannot send e-mails.", 404)
        return self.mailer

    def change_email(self, account: Row, value: str, accept: str = "") -> None:
        """The address counts only after a click in the e-mail."""
        mailer = self._mailer()
        if not value.strip():
            self.update(account["id"], email=None, password_hash=None)
            return
        email = clean_email(value)
        self.limits.use(f"email {account['id']}", 5, 60)
        self.limits.use(f"email to {email}", 3, 60)
        taken = self.store.row(
            "SELECT 1 FROM account WHERE email = ? AND id <> ?", email, account["id"]
        )
        language = pick_language(account["settings"].get("language"), accept)
        if taken:
            subject, text = IN_USE[language]
            mailer.send(email, subject, text.format(link=f"{self.public_url}/login"))
            return
        token = self._token(account["id"], "email_link", email, hours=EMAIL_LINK_HOURS)
        subject, text = CONFIRM[language]
        link = f"{self.public_url}/login#{token}"
        mailer.send(email, subject, text.format(link=link, hours=EMAIL_LINK_HOURS))

    def send_link(self, value: str, address: str, accept: str = "") -> None:
        """No sign to the outside if the address is known."""
        mailer = self._mailer()
        email = clean_email(value)
        self.limits.use(f"email from {address}", 10, 60)
        self.limits.use(f"email to {email}", 3, 60)
        account = self.store.row(
            "SELECT id FROM account WHERE email = ? AND deleted_at IS NULL", email
        )
        if account is None:
            return
        token = self._token(account["id"], "email_link", hours=EMAIL_LINK_HOURS)
        settings = self.get(account["id"])["settings"]
        subject, text = SIGN_IN[pick_language(settings.get("language"), accept)]
        link = f"{self.public_url}/login#{token}"
        text = text.format(link=link, hours=EMAIL_LINK_HOURS)
        # In the background: the time of the answer must not show that there is an account.
        threading.Thread(
            target=mailer.send, args=(email, subject, text), daemon=True
        ).start()

    def set_password(self, account: Row, password: str, session: str) -> None:
        """Signs out all other devices: somebody else may use one of them."""
        if not account["email"]:
            raise AccountError("needs_email", "Confirm an e-mail address first.")
        if len(password) < MIN_PASSWORD:
            raise AccountError(
                "invalid", f"Use at least {MIN_PASSWORD} characters.", field="password"
            )
        self.update(account["id"], password_hash=self.hasher.hash(password[:500]))
        with self.store.writing() as conn:
            conn.execute(
                "DELETE FROM credential WHERE account_id = ? AND kind = 'session' "
                "AND token_hash <> ?",
                (account["id"], token_hash(session)),
            )

    def login(self, value: str, password: str, address: str) -> str:
        email = value.strip().lower()
        self.limits.use(f"login from {address}", 30, 15)
        self.limits.use(f"login of {email}", 10, 15)
        account = self.store.row(
            "SELECT id, password_hash FROM account "
            "WHERE email = ? AND deleted_at IS NULL",
            email,
        )
        known = account["password_hash"] if account else None
        try:
            self.hasher.verify(known or self._no_password, password[:500])
        except (Argon2Error, InvalidHashError):
            known = None
        if account is None or known is None:
            raise AccountError(
                "wrong_login", "The e-mail address or the password is wrong.", 401
            )
        return self.new_session(account["id"])

    def by_github(self, login: str, github_id: int, admins: frozenset[str]) -> str:
        """Session for an admin. The list of admins is in the settings of the server.

        It has names, and GitHub gives an old name to anybody. So the first login saves the number.
        """
        login = login.lower()
        if login not in admins:
            raise AccountError("not_admin", f"{login} is not an admin here.", 403)
        sql = "SELECT id, github_id FROM account WHERE deleted_at IS NULL AND "
        found = self.store.row(f"{sql} github = ?", login)
        if found and found["github_id"] not in (None, github_id):
            raise AccountError("not_admin", f"{login} is another person now.", 403)
        # The same person with a new name keeps the account.
        found = found or self.store.row(f"{sql} github_id = ?", github_id)
        id_ = found["id"] if found else self.create(login, [], "admin", login)["id"]
        self.update(id_, github=login, github_id=github_id)
        return self.new_session(id_)


def _decode(row: Row) -> Row:
    for name in (*LIST_FIELDS, "settings"):
        row[name] = json.loads(row[name])
    row["can_read_ipa"] = bool(row["can_read_ipa"])
    row["has_password"] = bool(row.pop("password_hash"))
    return row
