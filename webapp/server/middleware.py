"""Checks before a request reaches the app (from Ultimate History)."""

from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

SAFE_METHODS = ("GET", "HEAD", "OPTIONS")
CSP = "; ".join(
    (
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    )
)


def error_body(code: str, message: str, field: str = "") -> dict[str, list[dict]]:
    return {"errors": [{"op": None, "field": field, "code": code, "message": message}]}


class SecurityMiddleware:
    """Checks host, origin and size, and sets the security headers."""

    def __init__(
        self,
        app: ASGIApp,
        public_url: str,
        max_json: int,
        max_upload: int,
        upload_path: str,
    ) -> None:
        self.app = app
        self.origin = public_url
        self.host = public_url.split("://")[1]
        self.max_json, self.max_upload = max_json, max_upload
        self.upload_path = upload_path
        self.headers = {
            "Content-Security-Policy": CSP,
            "X-Content-Type-Options": "nosniff",
            # The token of a login link is after the `#`, which is never sent.
            "Referrer-Policy": "same-origin",
            "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
        }
        if public_url.startswith("https://"):
            self.headers["Strict-Transport-Security"] = "max-age=31536000"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path: str = scope["path"]

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers.update(self.headers)
                if message["status"] >= 400 or path.startswith(("/api/", "/auth/")):
                    headers["Cache-Control"] = "no-store"
                elif path.startswith(("/assets/", "/media/audio/")):
                    # The content of such a file never changes.
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
                elif path.startswith("/media/uploads/"):  # only for signed-in people
                    headers["Cache-Control"] = "private, max-age=3600"
                elif path.startswith("/media/"):
                    headers["Cache-Control"] = "public, max-age=3600"
                else:
                    headers["Cache-Control"] = "no-cache"
            await send(message)

        headers = {
            k.decode("latin-1"): v.decode("latin-1") for k, v in scope["headers"]
        }
        # The container checks its own health, with another host name.
        refusal = (
            None
            if path == "/api/health" and scope["method"] == "GET"
            else self._refusal(scope["method"], headers)
        )
        if refusal is None and scope["method"] not in SAFE_METHODS:
            limit = self.max_upload if path == self.upload_path else self.max_json
            body = await self._read_body(receive, limit, headers)
            if body is None:
                message = f"More than {limit // 1_000_000} MB."
                refusal = JSONResponse(error_body("too_large", message), 413)
            else:
                receive = self._replay(body, receive)
        await (refusal or self.app)(scope, receive, send_with_headers)

    def _refusal(self, method: str, headers: dict[str, str]) -> JSONResponse | None:
        if headers.get("host") != self.host:
            return JSONResponse(error_body("forbidden_host", "unexpected host"), 403)
        origin = headers.get("origin")
        if method not in SAFE_METHODS and origin not in (None, self.origin):
            return JSONResponse(error_body("forbidden_origin", "foreign origin"), 403)
        return None

    @staticmethod
    async def _read_body(
        receive: Receive, limit: int, headers: dict[str, str]
    ) -> bytes | None:
        declared = headers.get("content-length", "0")
        if declared.isdigit() and int(declared) > limit:
            return None
        chunks: list[bytes] = []
        size = 0
        while True:
            message = await receive()
            if message["type"] != "http.request":
                return b"".join(chunks)
            chunks.append(message.get("body", b""))
            size += len(chunks[-1])
            if size > limit:
                return None
            if not message.get("more_body", False):
                return b"".join(chunks)

    @staticmethod
    def _replay(body: bytes, receive: Receive) -> Receive:
        sent = False

        async def replayed() -> Message:
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        return replayed
