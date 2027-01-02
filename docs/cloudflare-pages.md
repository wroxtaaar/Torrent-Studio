# Frontend on Cloudflare Pages, backend stays on Render

Browsing (section lists, torrent options for a title) is read from static files next to the page, so it works at once even
when Render is asleep. Live search, Seedr, streaming, posters and the rest still call the backend directly.

## One-time setup

1. Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git -> `wroxtaaar/Torrent-Studio`, branch `main`.
2. Build settings
   - Build command: `bash scripts/pages_build.sh`
   - Build output directory: `frontend/dist`
3. Environment variables (Production)
   - `VITE_API_URL` = your backend URL, e.g. `https://torrent-studio-e5v2.onrender.com` (no trailing slash)
   - `PYTHON_VERSION` = `3.12` (only if the build says the Python version is too old)
4. On the backend (Render -> Environment) so the browser may call it from the Pages address:
   - `CORS_ORIGINS` = the Pages URL, e.g. `https://torrent-studio.pages.dev` (add the old values too, comma separated)
   - `SEEDR_SESSION_SAMESITE` = `none` (the Seedr login cookie is sent from another site)
5. Optional, to refresh the static data after every VPS refresh: Pages project -> Settings -> Builds -> Deploy hooks -> add
   one, and put it on the VPS in `~/.config/torrent-studio/env` as `PAGES_DEPLOY_HOOK=<url>`.

## How it works

- `scripts/pages_build.sh` downloads the latest data bundle, runs `scripts/export_static_data.py` (writes
  `frontend/public/data/`, not committed), then builds the frontend with `VITE_STATIC_DATA=1`.
- The frontend (`src/api/staticData.ts`) reads `/data/sections/<key>.json` and `/data/torrents/<movie|tv>/<n>.json`
  first and asks the backend only when the static copy cannot answer.
- Every commit to `main` also rebuilds Pages, and so does a VPS refresh when `PAGES_DEPLOY_HOOK` is set.
