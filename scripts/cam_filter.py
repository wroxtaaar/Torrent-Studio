#!/usr/bin/env python3
"""Theatre-recording (CAM / HDTS / telesync ...) releases: remove them from the saved torrent caches.

Rules (NEW_DAYS = 90):
  * Movie released more than 90 days ago (or no date and an older year): every cam-type release is removed.
  * Movie released within 90 days: cam-type releases are removed as soon as any proper release (WEB-DL, WEBRip,
    BluRay, HDRip ...) exists. If there is none yet, only the 2 best (most seeders) cam releases are kept.

  python scripts/cam_filter.py --sections marvel,dc,hollywood --dry-run
  python scripts/cam_filter.py            # all sections in REFRESH_SEED_DIR (default backend/cache-seed)

Library use: is_cam(name, movie_title), prune_releases(releases, title, release_date, year), register_dates(rows).
"""
from __future__ import annotations

import argparse, json, os, re, sys
from datetime import date, datetime, timedelta
from pathlib import Path

NEW_DAYS = 90
KEEP_WHEN_NEW = 2
ROOT = Path(__file__).resolve().parents[1]

_LONG = r"hd[ ._-]?cam(?:[ ._-]?rip)?|hq[ ._-]?cam|cam[ ._-]?rip|cam|hd[ ._-]?ts|ts[ ._-]?rip|tele[ ._-]?sync|tele[ ._-]?cine|pre[ ._-]?dvd|p[ ._-]?dvd|dvd[ ._-]?scr(?:eener)?|screener|workprint|line[ ._-]?audio|r5"
_SHORT = r"ts|tc|wp|hdts"   # only as standalone tags
CAM = re.compile(rf"(?<![a-z0-9])(?:{_LONG}|{_SHORT})(?![a-z0-9])", re.I)


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(s or "").lower()).strip()


def is_cam(name: str, movie_title: str = "") -> bool:
    """True when the release name carries a theatre-recording tag. The movie's own title is removed first, so a
    film called 'Cam' or 'TS' is not mistaken for a recording."""
    text = " " + _norm(name) + " "
    t = _norm(movie_title)
    if t:
        text = text.replace(" " + t + " ", " ", 1)
    return bool(CAM.search(text))


def _parse(d: object) -> date | None:
    try:
        return datetime.strptime(str(d)[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def is_new(release_date: object, year: object, today: date | None = None) -> bool:
    today = today or date.today()
    d = _parse(release_date)
    if d:
        return today - d <= timedelta(days=NEW_DAYS)
    try:
        return int(year) >= today.year and today.month <= 4   # no date: only a very recent year counts as new
    except (TypeError, ValueError):
        return False


def prune_releases(releases: list[dict], title: str, release_date: object, year: object, today: date | None = None) -> list[dict]:
    cams = [r for r in releases if is_cam(r.get("title", ""), title)]
    if not cams:
        return releases
    good = [r for r in releases if r not in cams]
    if not is_new(release_date, year, today) or good:
        return good
    best = sorted(cams, key=lambda r: -(r.get("seeders") or 0))[:KEEP_WHEN_NEW]
    return best


# date registry for the scanners: (normalised title, year) -> release date
DATES: dict[tuple[str, str], str] = {}


def register_dates(rows: list[dict]) -> None:
    for r in rows:
        if r.get("releaseDate"):
            DATES[(_norm(r.get("title")), str(r.get("year") or ""))] = r["releaseDate"]


def date_for(title: str, year: object) -> str:
    return DATES.get((_norm(title), str(year or "")), "")


def _dates_for_section(seed: Path, section: str) -> dict[str, str]:
    out: dict[str, str] = {}
    p = seed / f"{section}.json"
    if not p.exists():
        return out
    doc = json.loads(p.read_text(encoding="utf-8"))
    for node in (doc.get("subsections") or {}).values():
        if isinstance(node, dict):
            for row in node.get("results") or []:
                tid = row.get("tmdbId") or row.get("id")
                if tid and row.get("releaseDate"):
                    out[f"movie:{tid}"] = row["releaseDate"]
    return out


def prune_file(seed: Path, section: str, write: bool) -> tuple[int, int]:
    path = seed / f"{section}-torrents.json"
    if not path.exists():
        return 0, 0
    data = json.loads(path.read_text(encoding="utf-8"))
    dates = _dates_for_section(seed, section)
    removed = emptied = 0
    dirty = False
    for key, entry in list(data.get("titles", {}).items()):
        if not entry.get("releases"):
            del data["titles"][key]       # left over from an earlier cleanup
            dirty = True
            continue
        if not key.startswith("movie:"):
            continue
        rels = entry.get("releases") or []
        keep = prune_releases(rels, entry.get("title", ""), dates.get(key, ""), entry.get("year"))
        if len(keep) != len(rels):
            removed += len(rels) - len(keep)
            if keep:
                entry["releases"] = keep
            else:
                del data["titles"][key]   # a title with no releases is simply "missing" and may be searched again
                emptied += 1
    if (removed or dirty) and write:
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.replace(tmp, path)
    return removed, emptied


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sections", default="", help="comma list; default every <section>-torrents.json in the seed dir")
    ap.add_argument("--seed-dir", default=os.getenv("REFRESH_SEED_DIR") or str(ROOT / "backend" / "cache-seed"))
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    seed = Path(a.seed_dir)
    sections = [s for s in a.sections.split(",") if s] or sorted(p.name[:-len("-torrents.json")] for p in seed.glob("*-torrents.json"))
    total = 0
    for s in sections:
        removed, emptied = prune_file(seed, s, not a.dry_run)
        total += removed
        print(f"[{s}] {'would remove' if a.dry_run else 'removed'} {removed} cam release(s); {emptied} title(s) left with none")
    return 0


if __name__ == "__main__":
    sys.exit(main())
