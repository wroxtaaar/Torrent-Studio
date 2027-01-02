"""The static torrent export must give the same rows as torrent_options.lookup (minus the long magnet text)."""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
SPEC = importlib.util.spec_from_file_location("export_static_data", ROOT / "scripts" / "export_static_data.py")
E = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(E)
from catalogues import torrent_options  # noqa: E402

GB = 1024 ** 3


def write_seed(tmp_path):
    def doc(section, titles, trackers):
        (tmp_path / f"{section}-torrents.json").write_text(json.dumps(
            {"schemaVersion": 2, "section": section, "trackers": trackers, "titles": titles}), encoding="utf-8")
    rel = lambda h, size, seeders: {"infoHash": h * 40, "title": f"Movie {h}", "size": size, "seeders": seeders, "leechers": 1}
    doc("hollywood", {"movie:10": {"title": "Movie", "year": 2020, "releases": [rel("a", GB, 5), rel("b", 9 * GB, 2)]},
                      "tv:20": {"title": "Show", "year": 2019, "releases": [{**rel("c", GB, 3), "scope": "complete", "season": 0}]}},
        ["udp://one.example:1"])
    doc("marvel", {"movie:10": {"title": "Movie", "year": 2020, "releases": [rel("d", 2 * GB, 9)]}}, ["udp://two.example:2"])


def test_export_matches_lookup(tmp_path):
    seed, out = tmp_path / "seed", tmp_path / "out"
    seed.mkdir()
    write_seed(seed)
    assert E.export_torrents(seed, out) == 2
    shard = json.loads((out / "torrents" / "movie" / f"{10 % E.SHARDS}.json").read_text(encoding="utf-8"))
    assert len(shard["trackerSets"]) == 2
    entry = shard["titles"]["10"]
    for label, large in (("r", False), ("l", True)):
        want = torrent_options.lookup(None, tmdb_id="10", title="Movie", year="2020", seed_dir=seed, media="movie",
                                      min_size=E.MIN_SEARCH_RESULT_SIZE_BYTES, max_size=E.MAX_SEARCH_RESULT_SIZE_BYTES, only_large=large)
        got = entry[label]
        assert [r["infoHash"] for r in got] == [r["infoHash"] for r in want]
        for row, full in zip(got, want):
            sets = shard["trackerSets"]
            magnet = row.get("magnetUrl") or torrent_options.build_magnet(row["infoHash"], row["title"], sets[row.get("tk", 0)])
            assert magnet == full["magnetUrl"]
    assert (out / "torrents" / "tv" / f"{20 % E.SHARDS}.json").is_file()
