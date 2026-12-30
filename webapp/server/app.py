"""The HTTP API. The logic is in the other modules."""

import json
import re
import secrets

from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.middleware.gzip import GZipMiddleware

from webapp.server import views
from webapp.server.accounts import SESSION_DAYS, AccountError, Accounts
from webapp.server.audio import MAX_UPLOAD_BYTES, AudioError, MediaStore
from webapp.server.config import Config
from webapp.server.db import Row
from webapp.server.feedback import MAX_CONTACT, MAX_TEXT, Feedback, client_of
from webapp.server.middleware import SecurityMiddleware, error_body
from webapp.server.notify import Notifier
from webapp.server.ops import AnyOp, Locale
from webapp.server.outside import Github, GithubLogin, LoginError, Mailer
from webapp.server.preview import with_preview
from webapp.server.store import ChangeError, Store, utc_now

MAX_JSON_BYTES = 2_000_000
MAX_OPS = 2000
UPLOAD_PATH = "/api/audio"


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ChangeBody(Body):
    id: Annotated[str, Field(pattern=r"^[A-Za-z0-9-]{8,64}$")]
    title: Annotated[str, Field(min_length=1, max_length=300)]
    ops: Annotated[list[AnyOp], Field(min_length=1, max_length=MAX_OPS)]
    dry_run: bool = False


class UndoBody(Body):
    id: Annotated[str, Field(pattern=r"^[A-Za-z0-9-]{8,64}$")]


class TokenBody(Body):
    token: Annotated[str, Field(max_length=200)]


class EmailBody(Body):
    email: Annotated[str, Field(max_length=300)]


class LoginBody(EmailBody):
    password: Annotated[str, Field(max_length=500)]


class ProfileBody(Body):
    credit_name: Annotated[str, Field(max_length=100)] | None = None
    known_locales: Annotated[list[Locale], Field(max_length=100)] | None = None
    can_read_ipa: bool | None = None
    confirm_rights: Literal[True] | None = None
    settings: dict[str, bool | float | str] | None = None
    email: Annotated[str, Field(max_length=300)] | None = None
    password: Annotated[str, Field(max_length=500)] | None = None


class NewAccountBody(Body):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    locales: Annotated[list[Locale], Field(min_length=1)]


class AccountBody(Body):
    name: Annotated[str, Field(min_length=1, max_length=100)] | None = None
    locales: list[Locale] | None = None
    shortcuts: bool | None = None  # a setting of the person


class ApiKeyBody(Body):
    label: Annotated[str, Field(max_length=100)] = ""
    role: Literal["admin", "reviewer"]
    locales: list[Locale] = []  # only for a reviewer
    days: Annotated[int, Field(ge=1, le=3650)] | None = None

    @model_validator(mode="after")
    def _check(self) -> "ApiKeyBody":
        if (self.role == "reviewer") != bool(self.locales):
            raise ValueError(
                "a key for a reviewer needs languages, one for an admin not"
            )
        return self


class DeleteFeedbackBody(Body):
    ids: list[int]


class FeedbackBody(Body):
    # A note can be gone, and the message is still useful.
    deck: Annotated[str, Field(pattern=r"^[a-z0-9_]{0,60}$")] = ""
    note: Annotated[str, Field(pattern=r"^[a-z0-9-]{0,40}$")] = ""
    text: Annotated[str, Field(max_length=MAX_TEXT)]
    contact: Annotated[str, Field(max_length=MAX_CONTACT)] = ""


class Caller:
    """Who sends the request.

    `by_agent`: with an API key, which only admins have. If it is no admin here, the key is limited.
    """

    def __init__(self, account: Row, by_agent: bool) -> None:
        self.account, self.by_agent = account, by_agent

    @property
    def id(self) -> str:
        return self.account["id"]

    @property
    def is_admin(self) -> bool:
        return self.account["role"] == "admin"

    @property
    def has_limited_key(self) -> bool:
        return self.by_agent and not self.is_admin


def _forbidden(message: str) -> HTTPException:
    return HTTPException(403, error_body("forbidden", message))


def create_app(
    config: Config,
    *,
    mailer: Mailer | None = None,
    github: GithubLogin | None = None,
    clock: Callable[[], datetime] = utc_now,
) -> FastAPI:
    media = MediaStore(config.data_dir / "media")
    store = Store(config.data_dir / "ankilangs.sqlite", media, clock, config.source_dir)
    if mailer is None:
        mailer = config.smtp
    if github is None and config.github_client_id:
        github = Github(
            config.github_client_id,
            config.github_client_secret,
            f"{config.public_url}/auth/callback",
        )
    accounts = Accounts(store, mailer, config.ui_url or config.public_url)
    cookie = "__Host-session" if config.https else "session"

    feedback = Feedback(store)
    notifier = None
    if mailer and config.mail_to:
        notifier = Notifier(store, mailer, config.mail_to, config.public_url)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if notifier:
            notifier.start()
        yield
        if notifier:
            notifier.stop()

    app = FastAPI(
        title="AnkiLangs", version=config.version, docs_url=None, lifespan=lifespan
    )
    app.state.store, app.state.accounts = store, accounts
    app.state.feedback = feedback
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        SecurityMiddleware,
        public_url=config.public_url,
        max_json=MAX_JSON_BYTES,
        max_upload=MAX_UPLOAD_BYTES,
        upload_path=UPLOAD_PATH,
    )

    # ------------------------------------------------------------ Errors

    @app.exception_handler(ChangeError)
    def change_error(_: Request, e: ChangeError) -> JSONResponse:
        return JSONResponse({"errors": e.errors}, e.status)

    @app.exception_handler(AccountError)
    def account_error(_: Request, e: AccountError) -> JSONResponse:
        return JSONResponse(error_body(e.code, e.message, e.field), e.status)

    @app.exception_handler(AudioError)
    def audio_error(_: Request, e: AudioError) -> JSONResponse:
        return JSONResponse(error_body(e.code, e.message), 422)

    @app.exception_handler(HTTPException)
    def http_error(_: Request, e: HTTPException) -> JSONResponse:
        body = e.detail
        if not isinstance(body, dict):
            body = error_body("error", str(e.detail))
        return JSONResponse(body, e.status_code)

    @app.exception_handler(RequestValidationError)
    def validation_error(_: Request, e: RequestValidationError) -> JSONResponse:
        errors = []
        for x in e.errors():
            place = [p for p in x["loc"] if p != "body"]
            op = place[1] if place[:1] == ["ops"] and len(place) > 1 else None
            field = str(place[-1]) if place else ""
            errors.append(
                {"op": op, "field": field, "code": "invalid", "message": x["msg"]}
            )
        return JSONResponse({"errors": errors}, 422)

    # ------------------------------------------------------------ Who is it?

    def caller_or_none(request: Request, response: Response) -> Caller | None:
        header = request.headers.get("authorization", "")
        if header:
            account = accounts.by_api_key(header.removeprefix("Bearer ").strip())
            if account is None or not _is_still_admin(account):
                accounts.limits.use(f"api key from {_address(request)}", 30, 15)
                raise HTTPException(401, error_body("login_required", "wrong API key"))
            return Caller(account, by_agent=True)
        token = request.cookies.get(cookie, "")
        found = accounts.by_session(token) if token else None
        if found is None:
            return None
        account, renew = found
        if account["role"] == "admin" and not _is_still_admin(account):
            return None
        if renew:
            _set_cookie(response, token)
        return Caller(account, by_agent=False)

    def _is_still_admin(account: Row) -> bool:
        """The list in the settings counts. On a local server, there is no GitHub login."""
        return not config.https or account["github"] in config.admins

    def signed_in(
        caller: Annotated[Caller | None, Depends(caller_or_none)],
    ) -> Caller:
        if caller is None:
            raise HTTPException(401, error_body("login_required", "sign in first"))
        return caller

    def admin(caller: Annotated[Caller, Depends(signed_in)]) -> Caller:
        if not caller.is_admin:
            raise _forbidden("only for admins")
        return caller

    def admin_in_browser(caller: Annotated[Caller, Depends(admin)]) -> Caller:
        """An API key that somebody stole cannot make accounts or more keys."""
        if caller.by_agent:
            raise _forbidden("not with an API key")
        return caller

    def person(caller: Annotated[Caller, Depends(signed_in)]) -> Caller:
        if caller.by_agent:
            raise _forbidden("not with an API key")
        return caller

    MaybeCaller = Annotated[Caller | None, Depends(caller_or_none)]
    SignedIn = Annotated[Caller, Depends(signed_in)]
    Admin = Annotated[Caller, Depends(admin)]
    AdminInBrowser = Annotated[Caller, Depends(admin_in_browser)]
    Person = Annotated[Caller, Depends(person)]

    def _accept(request: Request) -> str:
        """The languages of the browser"""
        return request.headers.get("accept-language", "")

    def _address(request: Request) -> str:
        return client_of(request.client.host) if request.client else ""

    def _set_cookie(response: Response, token: str) -> None:
        response.set_cookie(
            cookie,
            token,
            max_age=SESSION_DAYS * 86400,
            httponly=True,
            secure=config.https,
            samesite="lax",
        )

    # ------------------------------------------------------------ Session and logins

    def session_body(caller: Caller | None) -> Row:
        body: Row = {
            "account": None,
            "version": config.version,
            "logins": {"github": github is not None, "email": mailer is not None},
        }
        if caller:
            keys = (
                "id name credit_name email role locales known_locales can_read_ipa "
                "license_accepted_at rights_confirmed_at settings has_password"
            ).split()
            body["account"] = {k: caller.account[k] for k in keys}
        return body | views.overview(store)

    @app.get("/api/session")
    def get_session(caller: MaybeCaller) -> Row:
        return session_body(caller)

    @app.patch("/api/session")
    def change_profile(body: ProfileBody, caller: Person, request: Request) -> Row:
        account = caller.account
        values = body.model_dump(
            exclude_none=True, include={"credit_name", "known_locales", "can_read_ipa"}
        )
        if body.credit_name is not None:
            values["credit_name"] = " ".join(body.credit_name.split())
        if body.confirm_rights:  # the text of the checkbox has the license too
            for name in ("license_accepted_at", "rights_confirmed_at"):
                values[name] = account[name] or store.now
        if body.settings is not None:
            settings = {**account["settings"], **body.settings}
            if len(str(settings)) > 5000:
                raise AccountError("too_large", "too many settings")
            try:
                json.dumps(settings, ensure_ascii=False, allow_nan=False).encode()
            except (
                ValueError
            ) as e:  # no answer could have it, also not the one for admins
                raise AccountError("invalid", "these settings cannot be saved") from e
            values["settings"] = settings
        account = accounts.update(account["id"], **values)
        if body.password is not None:
            session = request.cookies.get(cookie, "")
            accounts.set_password(account, body.password, session)
        if body.email is not None:
            accounts.change_email(account, body.email, _accept(request))
        return session_body(Caller(accounts.get(account["id"]), False))

    @app.post("/api/login/look")
    def look_at_link(body: TokenBody, request: Request) -> Row:
        accounts.limits.use(f"link from {_address(request)}", 60, 15)
        return accounts.look_at_link(body.token)

    @app.post("/api/login/link", status_code=204)
    def login_with_link(body: TokenBody, request: Request, response: Response) -> None:
        accounts.limits.use(f"link from {_address(request)}", 60, 15)
        _set_cookie(response, accounts.use_link(body.token))

    @app.post("/api/login/password", status_code=204)
    def login_with_password(
        body: LoginBody, request: Request, response: Response
    ) -> None:
        token = accounts.login(body.email, body.password, _address(request))
        _set_cookie(response, token)

    @app.post("/api/login/email", status_code=204)
    def send_login_email(body: EmailBody, request: Request) -> None:
        accounts.send_link(body.email, _address(request), _accept(request))

    @app.post("/api/logout", status_code=204)
    def logout(request: Request, response: Response) -> None:
        accounts.logout(request.cookies.get(cookie, ""))
        response.delete_cookie(cookie, secure=config.https, httponly=True)

    @app.get("/auth/github")
    def github_login() -> Response:
        if github is None:
            raise HTTPException(404, error_body("not_found", "no GitHub login"))
        state = secrets.token_urlsafe(32)
        answer = RedirectResponse(github.url(state), 303)
        answer.set_cookie(
            "github_state",
            state,
            max_age=600,
            httponly=True,
            secure=config.https,
            samesite="lax",
        )
        return answer

    @app.get("/auth/callback")
    def github_callback(request: Request, code: str = "", state: str = "") -> Response:
        expected = request.cookies.get("github_state", "")
        if github is None or not expected:
            return RedirectResponse("/login?error=browser", 303)
        if not secrets.compare_digest(expected.encode(), state.encode()):
            return RedirectResponse("/login?error=browser", 303)
        accounts.limits.use(f"github from {_address(request)}", 30, 15)
        try:
            token = accounts.by_github(*github.user(code), config.admins)
        except LoginError:
            return RedirectResponse("/login?error=github", 303)
        except AccountError:
            return RedirectResponse("/login?error=not_admin", 303)
        answer = RedirectResponse("/", 303)
        answer.delete_cookie("github_state")
        _set_cookie(answer, token)
        return answer

    # ------------------------------------------------------------ Accounts

    @app.get("/api/accounts")
    def list_accounts(_: AdminInBrowser) -> list[Row]:
        return accounts.all()

    @app.post("/api/accounts", status_code=201)
    def create_account(body: NewAccountBody, _: AdminInBrowser) -> Row:
        account = accounts.create(body.name, body.locales)
        return {**account, "link": accounts.login_link(account["id"])}

    def reviewer(id_: str) -> Row:
        """Admins sign in with GitHub, so there is nothing to do for them here."""
        account = accounts.get(id_)
        if account["role"] == "admin":
            raise _forbidden("the settings of the server have the list of admins")
        return account

    @app.patch("/api/accounts/{account_id}")
    def change_account(account_id: str, body: AccountBody, _: AdminInBrowser) -> Row:
        values = body.model_dump(exclude_none=True)
        # An admin can select their own languages.
        settings = accounts.get(account_id)["settings"]
        if (shortcuts := values.pop("shortcuts", None)) is not None:
            values["settings"] = {**settings, "shortcuts": shortcuts}
        return accounts.update(account_id, **values)

    @app.post("/api/accounts/{account_id}/link")
    def new_login_link(account_id: str, _: AdminInBrowser) -> Row:
        return {"link": accounts.login_link(reviewer(account_id)["id"])}

    @app.post("/api/accounts/{account_id}/cancel", status_code=204)
    def cancel_access(account_id: str, _: AdminInBrowser) -> None:
        accounts.cancel_access(reviewer(account_id)["id"])

    @app.delete("/api/accounts/{account_id}", status_code=204)
    def delete_account(
        account_id: str, _: AdminInBrowser, remove_name: bool = False
    ) -> None:
        accounts.delete(reviewer(account_id)["id"], remove_name)

    @app.post("/api/accounts/{account_id}/undo")
    def undo_account(account_id: str, body: UndoBody, caller: AdminInBrowser) -> Row:
        return store.undo_account(caller.account, account_id, body.id)

    @app.delete("/api/session", status_code=204)
    def delete_own_account(caller: Person, remove_name: bool = False) -> None:
        accounts.delete(reviewer(caller.id)["id"], remove_name)

    @app.get("/api/keys")
    def list_api_keys(caller: AdminInBrowser) -> list[Row]:
        return accounts.api_keys(caller.id)

    @app.post("/api/keys", status_code=201)
    def create_api_key(body: ApiKeyBody, caller: AdminInBrowser) -> Row:
        key = accounts.create_api_key(
            caller.account, body.label, body.locales, body.days
        )
        return {"key": key}

    @app.delete("/api/keys/{key_id}", status_code=204)
    def delete_api_key(key_id: str, caller: AdminInBrowser) -> None:
        accounts.delete_api_key(caller.id, key_id)

    # ------------------------------------------------------------ Data

    def check_locales(value: str) -> list[str]:
        known = set(store.data.locales)
        return [x for x in dict.fromkeys(value.split(",")) if x in known]

    def check_deck(deck_id: str) -> str:
        if deck_id not in store.data.decks | store.data.sentence_decks:
            raise HTTPException(404, error_body("not_found", "no such deck"))
        return deck_id

    def read(caller: Caller | None, request: Request) -> Row | None:
        """The account. The answers are large, so visitors have a limit."""
        if caller:
            return caller.account
        accounts.limits.use(f"visitor {_address(request)}", 300, 10)
        return None

    @app.get("/api/review/{locale}")
    def get_review(locale: str, caller: SignedIn, known: str = "") -> Row:
        languages = check_locales(known) or ["en_us"]
        return views.review(store, caller.account, locale, languages)

    @app.get("/api/concepts")
    def get_table(caller: MaybeCaller, request: Request, locales: str) -> Row:
        """Everybody can read the table, like the decks. Only admins edit it."""
        read(caller, request)
        return views.table(store, check_locales(locales))

    @app.get("/api/concepts/{concept_id}")
    def get_concept(concept_id: str, _: SignedIn) -> Row:
        found = views.concept_details(store, concept_id)
        if found is None:
            raise HTTPException(404, error_body("not_found", "no such concept"))
        return found

    @app.get("/api/words")
    def find_words(_: SignedIn, locale: str, text: str) -> list[Row]:
        return views.same_text(store, locale, text.strip())

    @app.get("/api/todo")
    def get_todo(_: Admin, locales: str = "") -> Row:
        return views.todo(store, check_locales(locales) or store.data.locales)

    @app.get("/api/decks")
    def get_decks(caller: MaybeCaller, request: Request) -> list[Row]:
        """Everybody can read the decks, like the copy in Git."""
        account = read(caller, request)
        return views.deck_list(store) if account else views.public_decks(store)

    @app.get("/api/decks/{deck_id}/cards")
    def get_cards(deck_id: str, caller: MaybeCaller, request: Request) -> Row:
        """For a deck made of sentences, the answer has another shape (`kind`)."""
        account = read(caller, request)
        return views.cards(store, config.source_dir, check_deck(deck_id), account)

    @app.get("/api/decks/{deck_id}/notes/{note_id}")
    def get_note(
        deck_id: str, note_id: str, caller: MaybeCaller, request: Request
    ) -> Row:
        """The links on the cards of learners lead here. This must always work."""
        account = read(caller, request)
        folder = config.source_dir
        return views.one_note(store, folder, check_deck(deck_id), note_id, account)

    @app.get("/api/decks/{deck_id}/problems")
    def get_problems(deck_id: str, caller: MaybeCaller, request: Request) -> list[Row]:
        """Public, like the export: `al-tools release` shows them."""
        read(caller, request)
        return views.deck_problems(store, check_deck(deck_id))

    # ------------------------------------------------------------ Feedback of visitors

    @app.post("/api/feedback", status_code=204)
    def send_feedback(body: FeedbackBody, request: Request) -> None:
        text, contact = body.text.strip(), " ".join(body.contact.split())
        if not text:
            message = "the text is empty"
            raise HTTPException(422, error_body("invalid", message, "text"))
        feedback.add(_address(request), body.deck, body.note, text, contact)

    @app.get("/api/feedback")
    def get_feedback(_: AdminInBrowser) -> list[Row]:
        return views.with_titles(store, feedback.messages())

    @app.post("/api/feedback/delete", status_code=204)
    def delete_feedback(body: DeleteFeedbackBody, _: AdminInBrowser) -> None:
        feedback.delete(body.ids)

    # ------------------------------------------------------------ Comments and changes

    @app.get("/api/issues")
    def get_issues(caller: SignedIn) -> list[Row]:
        found = views.issues(store)
        if caller.is_admin:
            return found
        return [i for i in found if i["account_id"] == caller.id]

    @app.get("/api/changes")
    def get_changes(
        caller: SignedIn, account: str = "", about: str = "", before: int | None = None
    ) -> list[Row]:
        """Reviewers see the history of a word, and their own changes."""
        if not caller.is_admin and not about:
            account = caller.id
        return views.changes(store, account, about, before)

    @app.get("/api/changes/groups")
    def get_change_groups(
        caller: SignedIn,
        account: str = "",
        about: str = "",
        locale: str = "",
        kind: Literal["", "checks", "marks", "changes"] = "",
        by: Literal["", "people", "agents"] = "",
        after: int = 0,
        before: int | None = None,
    ) -> Row:
        """The same as `/api/changes`, but what a person did in one go is together."""
        if not caller.is_admin and not about:
            account = caller.id
        return views.change_groups(
            store, account, about, locale, kind, by, after, before
        )

    @app.post("/api/changes")
    def change(body: ChangeBody, caller: SignedIn) -> Row:
        accounts.limits.use(f"changes of {caller.id}", 600, 10)
        # An admin has no such page, and the key is theirs.
        must_confirm = not caller.is_admin and not caller.by_agent
        if must_confirm and not caller.account["rights_confirmed_at"]:
            raise _forbidden("confirm your rights and accept the license first")
        ops: list[Any] = body.ops
        return store.apply(
            caller.account,
            body.id,
            body.title,
            ops,
            dry_run=body.dry_run,
            by_agent=caller.by_agent,
        )

    @app.post("/api/changes/{change_id}/undo")
    def undo(change_id: str, body: UndoBody, caller: SignedIn) -> Row:
        if caller.has_limited_key:
            # The changes have the account of the admin: it could undo all that they did.
            raise _forbidden("not with a limited API key")
        return store.undo(caller.account, change_id, body.id)

    @app.get("/api/export")
    def get_export(caller: MaybeCaller, request: Request) -> Row:
        read(caller, request)
        return views.export(store)

    # ------------------------------------------------------------ Audio and files

    @app.post(UPLOAD_PATH, status_code=201)
    async def upload_audio(request: Request, caller: SignedIn) -> Row:
        """The body is the file. Any format that ffmpeg can read."""
        from starlette.concurrency import run_in_threadpool

        count = 5000 if caller.is_admin or caller.by_agent else 500
        accounts.limits.use(f"uploads of {caller.id}", count, 60)
        data = await request.body()
        return {"upload": await run_in_threadpool(media.upload, data)}

    @app.get("/api/audio/needed/{locale}")
    def get_audio_needed(locale: str, caller: SignedIn) -> list[Row]:
        """For `al-tools audio`, so also for a limited API key in its languages."""
        if caller.has_limited_key:
            if locale not in caller.account["locales"]:
                raise _forbidden("this is not a language of the API key")
        elif not caller.is_admin:
            raise _forbidden("only for admins")
        return views.audio_needed(store, locale)

    @app.get("/media/uploads/{sha256}.mp3")
    def get_upload(sha256: str, _: SignedIn) -> Response:
        if not re.fullmatch(r"[0-9a-f]{64}", sha256):
            raise HTTPException(404)
        return _file(media.upload_path(sha256))

    @app.get("/media/audio/{name}")
    def get_audio(name: str) -> Response:
        path = media.audio / _file_name(name)
        return _file(path)

    @app.get("/media/fonts/{name}")
    def get_font(name: str) -> Response:
        """The fonts of the cards, for the preview."""
        fonts = config.source_dir / "note_models"
        path = next(fonts.glob(f"*/fonts/{_file_name(name)}"), None)
        if path is None:
            raise HTTPException(404)
        return FileResponse(path)

    @app.get("/media/images/{name}")
    def get_image(name: str) -> Response:
        return _file(media.images / _file_name(name))

    def _file_name(name: str) -> str:
        if not re.fullmatch(r"[\w-][\w. -]*", name):
            raise HTTPException(404)
        return name

    def _file(path: Any) -> Response:
        if not path.is_file():
            raise HTTPException(404)
        return FileResponse(path)

    @app.get("/api/privacy")
    def privacy() -> Row:
        return {"operator": config.operator, "contact": config.contact}

    @app.get("/api/health")
    def health() -> Row:
        return {"version": config.version, "concepts": len(store.data.concepts)}

    # ------------------------------------------------------------ The pages

    @app.get("/{path:path}", include_in_schema=False)
    def page(path: str) -> Response:
        """Files of the UI. All other addresses are pages inside of the app."""
        if path.startswith(("api/", "auth/", "media/", "assets/")):
            file = (config.ui_dir / path).resolve()
            inside = file.is_relative_to(config.ui_dir.resolve())
            if path.startswith("assets/") and inside and file.is_file():
                return FileResponse(file)
            raise HTTPException(404, error_body("not_found", "not found"))
        if re.fullmatch(r"[\w-]+\.(svg|png|ico|webmanifest|txt|js)", path):
            return _file(config.ui_dir / path)
        index = config.ui_dir / "index.html"
        if not index.is_file():
            raise HTTPException(404, error_body("no_ui", "run: make webapp-build"))
        html = index.read_text(encoding="utf-8")
        return HTMLResponse(with_preview(html, path, config.public_url, store))

    return app
