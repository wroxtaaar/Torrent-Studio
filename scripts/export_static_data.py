#!/usr/bin/env python3
"""Export the browsing data as static files, for the frontend hosted on Cloudflare Pages.

  python scripts/export_static_data.py --seed-dir DIR --out frontend/public/data

Writes
  sections/<section>.json      exactly what GET /api/sections/<section> returns (curation applied)
  torrents/<movie|tv>/<n>.json  the releases of each title, split in 16 small files by TMDB id % 16
                                (what GET /api/sections/all/torrent-options returns, without the long magnet links)
  manifest.json                when it was built and how much it holds

The backend stays the only place with live search, Seedr and streaming; everything read here is the same saved data
the backend serves, so the two never disagree. Nothing is written into the repo seed.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from catalogues import torrent_options  # noqa: E402
from catalogues.section_curation import apply_curation  # noqa: E402
from core.settings import MAX_SEARCH_RESULT_SIZE_BYTES, MIN_SEARCH_RESULT_SIZE_BYTES  # noqa: E402

SECTIONS = torrent_options.SECTIONS
SHARDS = 16


def write_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def export_sections(seed_dir: Path, out: Path) -> int:
    done = 0
    for section in SECTIONS:
        path = seed_dir / f"{section}.json"
        if not path.is_file():
            print(f"skip {section}: {path.name} not found")
            continue
        payload = json.loads(path.read_text(encoding="utf-8"))
        if (
            not isinstance(payload, dict)
            or payload.get("section") != section
            or payload.get("metadataSelfContained") is not True
            or not isinstance(payload.get("subsections"), dict)
        ):
            raise SystemExit(f"{path.name} has an invalid document shape")
        write_json(out / "sections" / f"{section}.json", apply_curation(section, payload))
        done += 1
    return done


def export_torrents(seed_dir: Path, out: Path) -> int:
    """One entry per (media, tmdb id), merged over all sections like torrent_options.lookup(None, ...)."""
    keys: dict[tuple[str, str], tuple[object, object]] = {}
    tracker_sets: list[list[str]] = []   # the sections' tracker lists; rows say which one their magnet uses
    for section in SECTIONS:
        index = torrent_options._index_for(section, seed_dir)
        if index is None:
            continue
        if list(index.trackers) not in tracker_sets:
            tracker_sets.append(list(index.trackers))
        for key, entry in index.by_key.items():
            media, _, tmdb = key.partition(":")
            if media in torrent_options.MEDIA and tmdb.isdigit():
                keys.setdefault((media, tmdb), (entry.get("title"), entry.get("year")))
    shards: dict[tuple[str, int], dict[str, dict[str, list]]] = {}
    for (media, tmdb), (title, year) in sorted(keys.items()):
        entry: dict[str, list] = {}
        for label, large in (("r", False), ("l", True)):
            if large and media != "movie":
                continue
            rows = torrent_options.lookup(
                None, tmdb_id=tmdb, title=str(title or "") or None, year=str(year or "") or None, seed_dir=seed_dir, media=media,
                min_size=MIN_SEARCH_RESULT_SIZE_BYTES, max_size=MAX_SEARCH_RESULT_SIZE_BYTES, only_large=large,
            )
            slim = []
            for row in rows:
                row = dict(row)
                magnet = row.pop("magnetUrl", "")
                # The browser rebuilds the magnet from hash + title + one of the tracker lists; keep the text only when none fits.
                for number, trackers in enumerate(tracker_sets):
                    if magnet == torrent_options.build_magnet(row["infoHash"], str(row.get("title") or ""), trackers):
                        if number:
                            row["tk"] = number
                        break
                else:
                    row["magnetUrl"] = magnet
                slim.append(row)
            if slim:
                entry[label] = slim
        if entry:
            shards.setdefault((media, int(tmdb) % SHARDS), {})[tmdb] = entry
    for (media, number), titles in shards.items():
        write_json(out / "torrents" / media / f"{number}.json", {"v": 1, "trackerSets": tracker_sets, "titles": titles})
    return sum(len(titles) for titles in shards.values())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed-dir", type=Path, default=ROOT / "backend" / "cache-seed")
    ap.add_argument("--out", type=Path, default=ROOT / "frontend" / "public" / "data")
    args = ap.parse_args()
    sections = export_sections(args.seed_dir, args.out)
    titles = export_torrents(args.seed_dir, args.out)
    version_file = args.seed_dir / ".bundle-version"
    write_json(args.out / "manifest.json", {
        "builtAt": datetime.now(timezone.utc).isoformat(),
        "bundleVersion": version_file.read_text(encoding="utf-8").strip() if version_file.is_file() else "",
        "sections": sections, "titlesWithTorrents": titles,
    })
    print(f"exported {sections} sections and torrent options for {titles} titles to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
