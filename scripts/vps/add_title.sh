#!/usr/bin/env bash
# Run on the VPS by the "Add a title" GitHub workflow (or by hand):
#   add_title.sh <section> <subsection> <tmdb-id> [--no-scan]
# Adds the title, fills its poster/ratings, looks for torrents (and a Hindi release) for that one title, publishes, restarts.
set -euo pipefail
SECTION="${1:?section}"; SUB="${2:?subsection}"; TID="${3:?tmdb id}"; SCAN="${4:-scan}"
HOME_DIR="${TS_HOME:-$HOME/torrent-studio-refresh}"
cd "$HOME_DIR"
git -C repo fetch -q --depth 1 origin main && git -C repo reset -q --hard FETCH_HEAD
eval "$(python3 repo/scripts/vps/load_env.py "$HOME/.config/torrent-studio/env")"
export REFRESH_SEED_DIR="$HOME_DIR/seed"
PY="$HOME_DIR/venv/bin/python"
cd repo
$PY scripts/add_title.py --section "$SECTION" --subsection "$SUB" --tmdb-id "$TID"
$PY scripts/enrich_top_section_metadata.py --section "$SECTION" --mode missing || echo "metadata fill failed; continuing"
if [ "$SCAN" != "--no-scan" ]; then
  TITLE="$($PY - <<PY
import json,os
d=json.load(open(os.path.join(os.environ["REFRESH_SEED_DIR"],"$SECTION.json")))
print(next((r["title"] for r in d["subsections"]["$SUB"]["results"] if str(r.get("tmdbId"))=="$TID"),""))
PY
)"
  if [ -n "$TITLE" ]; then
    $PY scripts/scan_missing_torrents.py --sections "$SECTION" --source all --only "$TITLE" --ignore-rest || echo "torrent scan failed; continuing"
    $PY scripts/scan_missing_torrents.py --sections "$SECTION" --add-hindi --source all --only "$TITLE" --ignore-rest || echo "hindi scan failed; continuing"
  fi
fi
bash scripts/vps/refresh_and_publish.sh publish-only
docker restart torrent-studio
echo "done: $SECTION / $SUB / $TID"
