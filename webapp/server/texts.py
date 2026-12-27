"""The e-mails to reviewers, in the languages of the app (see webapp/ui/src/lib/i18n.ts)."""

import re

Mail = tuple[str, str]  # subject and text

SIGN_IN: dict[str, Mail] = {
    "en": (
        "AnkiLangs: sign in",
        "Open this link to sign in to AnkiLangs:\n\n{link}\n\n"
        "It works once, for {hours} hours.\n",
    ),
    "de": (
        "AnkiLangs: Anmelden",
        "Öffne diesen Link, um dich bei AnkiLangs anzumelden:\n\n{link}\n\n"
        "Er funktioniert einmal, {hours} Stunden lang.\n",
    ),
    "es": (
        "AnkiLangs: entrar",
        "Abre este enlace para entrar en AnkiLangs:\n\n{link}\n\n"
        "Funciona una vez, durante {hours} horas.\n",
    ),
    "fr": (
        "AnkiLangs : se connecter",
        "Ouvrez ce lien pour vous connecter à AnkiLangs :\n\n{link}\n\n"
        "Il fonctionne une fois, pendant {hours} heures.\n",
    ),
}
CONFIRM: dict[str, Mail] = {
    "en": (
        "AnkiLangs: confirm your e-mail address",
        "Open this link to use this address for your AnkiLangs account:\n\n{link}\n\n"
        "It works for {hours} hours. If this was not you, do nothing.\n",
    ),
    "de": (
        "AnkiLangs: E-Mail-Adresse bestätigen",
        "Öffne diesen Link, um diese Adresse für dein AnkiLangs-Konto zu verwenden:"
        "\n\n{link}\n\n"
        "Er funktioniert {hours} Stunden lang. Wenn du das nicht warst, tu nichts.\n",
    ),
    "es": (
        "AnkiLangs: confirma tu dirección de correo",
        "Abre este enlace para usar esta dirección en tu cuenta de AnkiLangs:"
        "\n\n{link}\n\n"
        "Funciona durante {hours} horas. Si no fuiste tú, no hagas nada.\n",
    ),
    "fr": (
        "AnkiLangs : confirmez votre adresse e-mail",
        "Ouvrez ce lien pour utiliser cette adresse pour votre compte AnkiLangs :"
        "\n\n{link}\n\n"
        "Il fonctionne pendant {hours} heures. Si ce n’était pas vous, ne faites rien.\n",
    ),
}
IN_USE: dict[str, Mail] = {
    "en": (
        "AnkiLangs: this address is in use",
        "Somebody wants to use this address for an AnkiLangs account, but it belongs "
        "to another account already. If this was you: sign in with it at {link}\n",
    ),
    "de": (
        "AnkiLangs: Diese Adresse wird schon verwendet",
        "Jemand möchte diese Adresse für ein AnkiLangs-Konto verwenden, aber sie "
        "gehört schon zu einem anderen Konto. Wenn du das warst: Melde dich damit an: "
        "{link}\n",
    ),
    "es": (
        "AnkiLangs: esta dirección ya está en uso",
        "Alguien quiere usar esta dirección para una cuenta de AnkiLangs, pero ya "
        "pertenece a otra cuenta. Si fuiste tú, entra con ella en {link}\n",
    ),
    "fr": (
        "AnkiLangs : cette adresse est déjà utilisée",
        "Quelqu’un veut utiliser cette adresse pour un compte AnkiLangs, mais elle "
        "appartient déjà à un autre compte. Si c’était vous, connectez-vous avec "
        "elle : {link}\n",
    ),
}


def pick_language(selected: object, accept: str) -> str:
    """What the person selected in the app, or the first language of the browser that we have."""
    wishes = [str(selected), *re.findall(r"(?:^|,)\s*([a-z]{2})\b", accept.lower())]
    return next((w for w in wishes if w in SIGN_IN), "en")
