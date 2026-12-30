#!/usr/bin/env bash
# One run for the new releases listed below: adds each (skipped if already there), fills poster/ratings (IMDb retried),
# looks for torrents and a Hindi release for each film, then publishes once and restarts the app.
#   bash scripts/vps/add_new_releases.sh
# To add more later, add a line:  section|subsection|tmdb-id|title|release date
# (the title and date are used only if TMDB cannot be reached from the VPS)
TITLES=(
  "marvel|movies|1003596|Avengers: Doomsday|2026-12-18"
  "dc|animated|1389765|Batman: Knightfall - Part 2: Knightquest|2026-12-15"
)
set -euo pipefail
HOME_DIR="${TS_HOME:-$HOME/torrent-studio-refresh}"
cd "$HOME_DIR"
git -C repo fetch -q --depth 1 origin main && git -C repo reset -q --hard FETCH_HEAD
eval "$(python3 repo/scripts/vps/load_env.py "$HOME/.config/torrent-studio/env")"
export REFRESH_SEED_DIR="$HOME_DIR/seed"
PY="$HOME_DIR/venv/bin/python"
cd repo
sections=""
for entry in "${TITLES[@]}"; do
  IFS='|' read -r section sub tid name date <<<"$entry"
  $PY scripts/add_title.py --section "$section" --subsection "$sub" --tmdb-id "$tid" --title "$name" --release-date "$date"
  case " $sections " in *" $section "*) ;; *) sections="$sections $section";; esac
done
for section in $sections; do
  $PY scripts/enrich_top_section_metadata.py --section "$section" --mode missing || echo "metadata fill failed for $section; continuing"
done
# IMDb's own daily ratings file fills any score OMDb hasn't picked up yet
$PY scripts/fill_imdb_from_dataset.py --sections "$(echo $sections | tr ' ' ',')" || echo "IMDb file step failed; continuing"
for entry in "${TITLES[@]}"; do
  IFS='|' read -r section sub tid name date <<<"$entry"
  title="$($PY - "$section" "$sub" "$tid" <<'PY'
import json, os, sys
section, sub, tid = sys.argv[1:4]
doc = json.load(open(os.path.join(os.environ["REFRESH_SEED_DIR"], section + ".json")))
print(next((r["title"] for r in doc["subsections"][sub]["results"] if str(r.get("tmdbId")) == tid), ""))
PY
)"
  [ -n "$title" ] || continue
  $PY scripts/scan_missing_torrents.py --sections "$section" --source all --only "$title" --ignore-rest || echo "torrent scan failed for $title; continuing"
  $PY scripts/scan_missing_torrents.py --sections "$section" --add-hindi --source all --only "$title" --ignore-rest || echo "hindi scan failed for $title; continuing"
done
$PY scripts/cam_filter.py --sections "$(echo $sections | tr ' ' ',')" || echo "cam cleanup failed; continuing"
bash scripts/vps/refresh_and_publish.sh publish-only
docker restart torrent-studio
echo "done"
