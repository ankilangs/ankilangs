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


def test_the_settings_of_the_server():
    mail = {"AL_SMTP_URL": "smtps://x", "AL_MAIL_FROM": "app@example.org"}
    config = Config.from_env(mail | {"AL_NOTIFY": "a@example.org, b@example.org"})
    assert config.notify == ("a@example.org", "b@example.org")
    with pytest.raises(ValueError, match="AL_NOTIFY"):
        Config.from_env({"AL_NOTIFY": "a@example.org"})
