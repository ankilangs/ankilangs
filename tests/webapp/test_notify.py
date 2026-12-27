import socketserver
import threading
import pytest

from webapp.server.config import Config
from webapp.server.notify import Notifier

ADDRESS = "ada@example.org"
WORD = {"op": "update_word", "word": "w00010", "field": "ipa", "old": ""}
COMMENT = {"op": "open_issue", "kind": "comment", "concept": "c0004"}
CHECK = {"op": "confirm", "aspect": "word", "concept": "c0004", "word": "w00010"}


@pytest.fixture
def notifier(server):
    return Notifier(server.store, server.mailer, (ADDRESS,), "https://al.example")


def test_one_email_after_the_reviewer_stopped(server, ana, notifier):
    ana.send(WORD | {"value": "/ˈɡato/"}, title="IPA of el gato")
    server.clock.wait(minutes=20)
    ana.send(COMMENT | {"text": "Or la gata?"}, title="Comment on the cat")
    ana.send(CHECK | {"value": "el gato"})
    server.clock.wait(minutes=20)
    assert not notifier.check()

    server.clock.wait(minutes=20)
    assert notifier.check()
    ((to, text),) = server.mailer.sent
    assert to == ADDRESS
    assert "Ana: 2 changes, 1 check\n- IPA of el gato\n- Comment on the cat\n" in text
    assert "    Or la gata?\n" in text
    assert f"https://al.example/changes?account={ana.id}" in text
    assert not notifier.check()


def test_a_long_day_does_not_stop_the_email(server, ana, notifier):
    for number in range(60):
        ana.send(COMMENT | {"text": f"{number}"})
        server.clock.wait(minutes=25)
    assert notifier.check()
    assert "… and 80 more" in server.mailer.sent[0][1]


def test_no_email_for_checks_admins_and_undone_changes(server, ana, admin, notifier):
    ana.send(CHECK | {"value": "el gato"})
    admin.send(COMMENT | {"text": "x"})
    ana.undo(ana.send(COMMENT | {"text": "y"})["id"])
    server.clock.wait(days=2)
    assert not notifier.check()


def test_changes_before_the_first_start_and_errors(server, ana):
    ana.send(COMMENT | {"text": "old"})
    notifier = Notifier(server.store, server.mailer, (ADDRESS,), "")
    server.clock.wait(days=2)
    assert not notifier.check()

    ana.send(COMMENT | {"text": "new"})
    server.clock.wait(hours=1)

    class Broken:
        def send(self, *_):
            raise OSError("no connection")

    notifier.mailer = Broken()
    with pytest.raises(OSError):
        notifier.check()
    # The state is in the database, so a restart changes nothing.
    again = Notifier(server.store, server.mailer, (ADDRESS,), "")
    assert again.check()
    assert "new" in server.mailer.sent[0][1]


MAIL = {"AL_SMTP_HOST": "smtp.example.org", "AL_MAIL_FROM": "app@example.org"}


def test_mail_settings():
    assert Config.from_env({"AL_SMTP_HOST": "", "AL_MAIL_TO": ""}).smtp is None
    config = Config.from_env(
        MAIL | {"AL_MAIL_TO": "a@example.org, b@example.org", "AL_SMTP_PORT": ""}
    )
    assert config.mail_to == ("a@example.org", "b@example.org")
    assert config.smtp and (config.smtp.security, config.smtp.port) == ("starttls", 587)
    login = {"AL_SMTP_USER": "me", "AL_SMTP_PASSWORD": "secret"}
    config = Config.from_env(MAIL | login | {"AL_SMTP_SECURITY": "tls"})
    assert config.smtp and config.smtp.port == 465
    assert "secret" not in repr(config)


@pytest.mark.parametrize(
    ("env", "name"),
    [
        ({"AL_MAIL_TO": "a@example.org"}, "AL_SMTP_HOST"),
        ({"AL_SMTP_HOST": "smtp.example.org"}, "AL_MAIL_FROM"),
        (MAIL | {"AL_SMTP_SECURITY": "ssl"}, "AL_SMTP_SECURITY"),
        (MAIL | {"AL_SMTP_USER": "me"}, "AL_SMTP_PASSWORD"),
        (
            MAIL
            | {"AL_SMTP_USER": "me", "AL_SMTP_PASSWORD": "secret"}
            | {"AL_SMTP_SECURITY": "none"},
            "without encryption",
        ),
    ],
)
def test_wrong_mail_settings(env: dict[str, str], name: str):
    with pytest.raises(ValueError, match=name):
        Config.from_env(env)


def test_mail_arrives():
    """A very small mail server, for the settings of a server on the same machine."""
    got: list[str] = []

    class Handler(socketserver.StreamRequestHandler):
        def handle(self) -> None:
            self.wfile.write(b"220 hello\r\n")
            data = False
            for line in self.rfile:
                got.append(line.decode().strip())
                if data and got[-1] != ".":
                    continue
                data = got[-1].upper() == "DATA"
                bye = got[-1].upper() == "QUIT"
                self.wfile.write(
                    b"354 go\r\n" if data else b"221 bye\r\n" if bye else b"250 ok\r\n"
                )

    with socketserver.TCPServer(("127.0.0.1", 0), Handler) as server:
        threading.Thread(target=server.handle_request, daemon=True).start()
        port = server.server_address[1]
        env = {"AL_SMTP_SECURITY": "none", "AL_SMTP_PORT": str(port)}
        smtp = Config.from_env(MAIL | env | {"AL_SMTP_HOST": "127.0.0.1"}).smtp
        assert smtp
        smtp.send("ana@example.org", "Hello", "The text")
    assert "Subject: Hello" in got
    assert "The text" in got
