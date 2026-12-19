#!/usr/bin/env python3
"""Add a new Marvel movie to Marvel -> Movies (newest first). The TMDB id is found by searching TMDB, so no id has to be typed.

  python scripts/add_marvel_movie.py "Avengers: Doomsday" 2026 [--seed-dir DIR]

Needs a TMDB key in the environment (TMDB_API_KEY, or TMDB_READ_ACCESS_TOKEN). Run it on the VPS where those are set, then
  scripts/enrich_top_section_metadata.py --section marvel --mode missing   (poster, overview, ratings)
  scripts/scan_missing_torrents.py --sections marvel --source all          (torrents)
"""
import argparse, json, os, sys, urllib.parse, urllib.request
from math import ceil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def tmdb(path: str, **params):
    key, token = os.getenv("TMDB_API_KEY", "").split(",")[0].strip(), os.getenv("TMDB_READ_ACCESS_TOKEN", "").strip()
    if not key and not token:
        raise SystemExit("set TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN")
    if key:
        params["api_key"] = key
    request = urllib.request.Request(f"https://api.themoviedb.org/3{path}?{urllib.parse.urlencode(params)}")
    if token and not key:
        request.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("title")
    ap.add_argument("year", type=int)
    ap.add_argument("--seed-dir", type=Path, default=Path(os.getenv("REFRESH_SEED_DIR") or ROOT / "backend" / "cache-seed"))
    args = ap.parse_args()
    hits = tmdb("/search/movie", query=args.title, year=args.year).get("results") or []
    hits = [h for h in hits if str(h.get("title", "")).lower() == args.title.lower()] or hits
    if not hits:
        raise SystemExit(f"TMDB has no movie called {args.title!r} ({args.year})")
    hit = hits[0]
    tid = int(hit["id"])
    print(f"TMDB: {hit.get('title')} ({hit.get('release_date')}) id {tid}")
    path = args.seed_dir / "marvel.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    node = doc["subsections"]["movies"]
    if any(str(r.get("tmdbId") or r.get("id")) == str(tid) for r in node["results"]):
        print("already in Marvel -> Movies")
        return 0
    node["results"].insert(0, {
        "id": tid, "tmdbId": tid, "title": hit["title"], "year": args.year, "releaseDate": hit.get("release_date") or f"{args.year}-12-18",
        "mediaType": "movie", "marvelCatalogueTitle": hit["title"], "source": "VPS catalogue cache",
        "posterUrl": "https://image.tmdb.org/t/p/w500/api/poster", "tmdbUrl": f"https://www.themoviedb.org/movie/{tid}",
        "overview": hit.get("overview") or "",
    })
    node["totalResults"] = len(node["results"])
    size = int(node.get("pageSize") or 18)
    node["pageCount"] = ceil(len(node["results"]) / size)
    if "pageOffsets" in node:
        node["pageOffsets"] = list(range(0, len(node["results"]), size)) + [len(node["results"])]
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, path)
    print(f"Marvel movies now {node['totalResults']} titles, {node['pageCount']} pages")
    return 0


if __name__ == "__main__":
    sys.exit(main())
