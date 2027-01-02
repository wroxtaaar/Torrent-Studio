#!/usr/bin/env bash
# Cloudflare Pages build: latest published data bundle -> static data files -> frontend build.
#   Build command:          bash scripts/pages_build.sh
#   Build output directory: frontend/dist
#   Environment variables:  VITE_API_URL=https://<your backend>   (live search, Seedr, streaming go there)
# See docs/cloudflare-pages.md.
set -euo pipefail
cd "$(dirname "$0")/.."
SEED="$(mktemp -d)"
cp -r backend/cache-seed/. "$SEED"/
# Overlay the newest bundle the VPS published (best effort: without it the repo's copy of the data is used).
CACHE_SEED_DIR="$SEED" python3 backend/maintenance/fetch_cache_bundle.py || echo "bundle fetch failed; using the data in the repo"
python3 scripts/export_static_data.py --seed-dir "$SEED" --out frontend/public/data
cd frontend
npm install
VITE_STATIC_DATA=1 npm run build
