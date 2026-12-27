# From the root of the repository: docker build -f webapp/Dockerfile -t ankilangs-app .

# The result is the same for all platforms, so it needs no emulation.
FROM --platform=$BUILDPLATFORM node:24-slim AS ui
WORKDIR /repo/webapp/ui
COPY webapp/ui/package.json webapp/ui/package-lock.json ./
RUN npm ci
COPY webapp/ui/ ./
COPY src/media/_GentiumPlus-Regular.ttf /repo/src/media/
RUN npm run build

FROM astral/uv:python3.13-bookworm-slim AS python
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock README.md ./
# Without Google Cloud: only al-tools on the computer of the maintainer needs them.
RUN uv sync --locked --only-group server

FROM python:3.13-slim-bookworm
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --uid 10001 --create-home app \
  && install --directory --owner=app --group=app /data
WORKDIR /app
COPY --from=python /app/.venv /app/.venv
COPY al_tools/ ./al_tools/
COPY webapp/__init__.py ./webapp/
COPY webapp/server/ ./webapp/server/
COPY src/note_models/ ./src/note_models/
COPY src/data/i18n/ ./src/data/i18n/
# The decks of letters, sounds and minimal pairs, which are not in the database
COPY decks.yaml ./
COPY src/data/alphabet/ ./src/data/alphabet/
COPY src/data/ipa/ ./src/data/ipa/
COPY src/data/minimal_pairs-*.csv ./src/data/
COPY src/media/audio/ ./src/media/audio/
COPY --from=ui /repo/webapp/ui/dist ./webapp/ui/dist
ARG VERSION=dev
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 AL_DATA_DIR=/data AL_VERSION=$VERSION
USER app
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --start-period=30s CMD ["python", "-c", "import urllib.request as r; r.urlopen('http://127.0.0.1:8000/api/health', timeout=5)"]
CMD ["python", "-m", "webapp.server", "serve", "--host", "0.0.0.0", "--proxy", "*"]
