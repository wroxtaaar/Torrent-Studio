"""Theatre recordings: none for older films, at most 2 for brand-new films with no proper release."""
import importlib.util
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("cam_filter", ROOT / "scripts" / "cam_filter.py")
C = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(C)
TODAY = date(2026, 12, 31)


def rel(title, seeders=1):
    return {"title": title, "seeders": seeders}


def test_detects_cam_tags_but_not_the_movie_title():
    assert C.is_cam("Movie 2026 HDTS x264", "Movie")
    assert C.is_cam("Movie 2026 HQ Line Audio", "Movie")
    assert C.is_cam("Movie.2026.HDCAMRip", "Movie")
    assert not C.is_cam("Movie 2026 1080p WEB-DL", "Movie")
    assert not C.is_cam("Cam (2018) 1080p WEB", "Cam")


def test_old_film_loses_all_cams():
    rows = [rel("Old 2020 CAM"), rel("Old 2020 1080p WEB-DL")]
    assert C.prune_releases(rows, "Old", "2020-05-01", 2020, TODAY) == [rows[1]]
    assert C.prune_releases([rel("Old 2020 HDTS")], "Old", "2020-05-01", 2020, TODAY) == []


def test_new_film_keeps_best_two_only_without_a_proper_release():
    cams = [rel("New 2026 CAM", 5), rel("New 2026 HDTS", 50), rel("New 2026 HDCAM", 20)]
    kept = C.prune_releases(cams, "New", "2026-12-18", 2026, TODAY)
    assert [r["seeders"] for r in kept] == [50, 20]
    good = rel("New 2026 WEB-DL")
    assert C.prune_releases(cams + [good], "New", "2026-12-18", 2026, TODAY) == [good]
