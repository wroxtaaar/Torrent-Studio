#!/usr/bin/env python3
"""Fill missing IMDb ratings in section files from IMDb's free daily ratings file (personal, non-commercial use).

Only rows that already have an IMDb id (from TMDB) and no usable rating are touched; nothing else is changed.
  python scripts/fill_imdb_from_dataset.py --sections marvel,dc [--seed-dir DIR]
"""
import argparse, csv, gzip, json, os, re, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
URL = "https://datasets.imdbws.com/title.ratings.tsv.gz"
WORK = Path(os.getenv("IMDB_DATASET_DIR") or Path.home() / ".cache" / "imdb-datasets")
DATASET = WORK / "title.ratings.tsv.gz"
IMDB_ID = re.compile(r"tt\d{6,10}")


def ensure_dataset() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    if DATASET.is_file() and time.time() - DATASET.stat().st_mtime < 12 * 3600:
        return
    print("Downloading IMDb ratings file ...", flush=True)
    request = urllib.request.Request(URL, headers={"User-Agent": "torrent-studio-imdb-dataset/1"})
    tmp = DATASET.with_suffix(".tmp")
    with urllib.request.urlopen(request, timeout=120) as response, open(tmp, "wb") as out:
        while chunk := response.read(1 << 20):
            out.write(chunk)
    os.replace(tmp, DATASET)


def usable(value) -> bool:
    try:
        return 0 < float(value) <= 10
    except (TypeError, ValueError):
        return False


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sections", required=True)
    ap.add_argument("--seed-dir", type=Path, default=Path(os.getenv("REFRESH_SEED_DIR") or ROOT / "backend" / "cache-seed"))
    args = ap.parse_args()
    docs, wanted = {}, set()
    for section in [s.strip() for s in args.sections.split(",") if s.strip()]:
        path = args.seed_dir / f"{section}.json"
        doc = json.loads(path.read_text(encoding="utf-8"))
        docs[path] = doc
        for node in (doc.get("subsections") or {}).values():
            for row in node.get("results", []) if isinstance(node, dict) else []:
                if IMDB_ID.fullmatch(str(row.get("imdbId") or "")) and not usable(row.get("imdbRating")):
                    wanted.add(row["imdbId"])
    if not wanted:
        print("every row with an IMDb id already has a rating")
        return 0
    ensure_dataset()
    ratings = {}
    with gzip.open(DATASET, "rt", encoding="utf-8", newline="") as handle:
        reader = csv.reader(handle, delimiter="\t", quoting=csv.QUOTE_NONE)
        next(reader, None)
        for row in reader:
            if len(row) >= 3 and row[0] in wanted:
                ratings[row[0]] = (float(row[1]), int(row[2]))
    filled = 0
    for path, doc in docs.items():
        changed = False
        for node in (doc.get("subsections") or {}).values():
            for row in node.get("results", []) if isinstance(node, dict) else []:
                imdb_id = str(row.get("imdbId") or "")
                if imdb_id in ratings and not usable(row.get("imdbRating")):
                    rating, votes = ratings[imdb_id]
                    row["imdbRating"], row["imdbVotes"] = rating, votes
                    row["imdbUrl"] = row.get("imdbUrl") or f"https://www.imdb.com/title/{imdb_id}/"
                    row["imdbRatingStatus"] = "found"
                    filled += 1
                    changed = True
                    print(f"  {row.get('title')}: IMDb {rating} ({votes} votes)")
        if changed:
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            os.replace(tmp, path)
    print(f"filled {filled} rating(s); {len(wanted) - len(ratings)} id(s) not in IMDb's file yet")
    return 0


if __name__ == "__main__":
    sys.exit(main())
