#!/usr/bin/env python3
"""Add one title to a cached section by TMDB id (newest first). Details come from TMDB, so only the id is needed.

  python scripts/add_title.py --section dc --subsection animated --tmdb-id 1389765 [--seed-dir DIR]

Needs TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN in the environment (scripts/vps/add_title.sh loads them).
"""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from math import ceil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def tmdb(path: str):
    key = os.getenv("TMDB_API_KEY", "").replace(";", ",").split(",")[0].strip()
    token = os.getenv("TMDB_READ_ACCESS_TOKEN", "").replace(";", ",").split(",")[0].strip()
    if not key and not token:
        raise SystemExit("set TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN")
    url = f"https://api.themoviedb.org/3{path}" + (f"?{urllib.parse.urlencode({'api_key': key})}" if key else "")
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; TorrentStudio/1.0)", "Accept": "application/json"})
    if not key:
        request.add_header("Authorization", f"Bearer {token}")
    last: Exception | None = None
    for attempt in range(4):                      # TMDB sometimes resets a connection; a retry usually works
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 404):
                raise SystemExit(f"TMDB answered {exc.code} for {path}")
            last = exc
        except (urllib.error.URLError, OSError) as exc:
            last = exc
        time.sleep(2 * (attempt + 1))
    raise ConnectionError(str(last))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--section", required=True)
    ap.add_argument("--subsection", required=True)
    ap.add_argument("--tmdb-id", type=int, required=True)
    ap.add_argument("--title", default="", help="used only if TMDB cannot be reached")
    ap.add_argument("--release-date", default="", help="YYYY-MM-DD, used only if TMDB cannot be reached")
    ap.add_argument("--seed-dir", type=Path, default=Path(os.getenv("REFRESH_SEED_DIR") or ROOT / "backend" / "cache-seed"))
    args = ap.parse_args()
    path = args.seed_dir / f"{args.section}.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    node = (doc.get("subsections") or {}).get(args.subsection)
    if not node:
        raise SystemExit(f"{args.section} has no subsection {args.subsection!r}; choose from {sorted(doc.get('subsections') or {})}")
    tv = node.get("mediaType") == "tv"
    try:
        info = tmdb(f"/{'tv' if tv else 'movie'}/{args.tmdb_id}")
    except ConnectionError as exc:
        if not args.title:
            raise SystemExit(f"TMDB unreachable ({exc}); pass --title and --release-date to add it anyway")
        print(f"TMDB unreachable ({exc}); using the title and date given")
        info = {"name" if tv else "title": args.title, "first_air_date" if tv else "release_date": args.release_date}
    title = info.get("name") if tv else info.get("title")
    date = (info.get("first_air_date") if tv else info.get("release_date")) or ""
    print(f"TMDB: {title} ({date}) id {args.tmdb_id}")
    if not title:
        raise SystemExit("TMDB returned no title for that id")
    existing = next((r for r in node["results"] if str(r.get("tmdbId") or r.get("id")) == str(args.tmdb_id)), None)
    if existing is not None:
        fixed = False
        if info.get("poster_path") and (not existing.get("posterUrl") or str(existing["posterUrl"]).endswith("/api/poster")):
            existing["posterUrl"] = f"https://image.tmdb.org/t/p/w500{info['poster_path']}"
            fixed = True
        if info.get("backdrop_path") and not existing.get("backdropUrl"):
            existing["backdropUrl"] = f"https://image.tmdb.org/t/p/w780{info['backdrop_path']}"
            fixed = True
        if fixed:
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            os.replace(tmp, path)
            print("already there; poster filled in")
        else:
            print("already there")
        return 0
    sample = node["results"][0] if node["results"] else {}
    row = {
        "id": args.tmdb_id, "tmdbId": args.tmdb_id, "title": title, "year": int(date[:4]) if date[:4].isdigit() else None,
        "releaseDate": date, "mediaType": "tv" if tv else "movie", "source": "VPS catalogue cache",
        "posterUrl": f"https://image.tmdb.org/t/p/w500{info['poster_path']}" if info.get("poster_path") else "https://image.tmdb.org/t/p/w500/api/poster",
        "tmdbUrl": f"https://www.themoviedb.org/{'tv' if tv else 'movie'}/{args.tmdb_id}",
        "overview": info.get("overview") or "",
    }
    if info.get("backdrop_path"):
        row["backdropUrl"] = f"https://image.tmdb.org/t/p/w780{info['backdrop_path']}"
    for key in ("catalogueKey",):              # same list key as its neighbours
        if key in sample:
            row[key] = sample[key]
    if "marvelCatalogueTitle" in sample:
        row["marvelCatalogueTitle"] = title
    node["results"].insert(0, row)
    size = int(node.get("pageSize") or 18)
    node["totalResults"] = len(node["results"])
    node["pageCount"] = ceil(len(node["results"]) / size)
    if "pageOffsets" in node:
        node["pageOffsets"] = list(range(0, len(node["results"]), size)) + [len(node["results"])]
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, path)
    print(f"{args.section} / {args.subsection} now {node['totalResults']} titles")
    return 0


if __name__ == "__main__":
    sys.exit(main())
