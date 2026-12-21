#!/usr/bin/env python3
"""Download the cover of every real scene-pack member for the PBRMAX 2.0 prototype.

usage: python3 -I scripts/live_media/fetch_pack_members.py <members.json> <out_dir>

<members.json> is the saved answer of scene-pack/list + asset/info: {"packs": {id: {...members: [uid]}},
"assets": {uid: {..., "preview": url, "type": ..., "name": ...}}} (scripts/live_media/scrape_live.py, 2026-12-20).
Each asset's `preview` is fetched as an image of at most CAP px into <out_dir>/<uid>.png. Resumable — a file that
exists and is not empty is skipped. Nothing is executed from <out_dir>; files are only written.
"""
import importlib.util
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True      # loading scrape_live.py must not leave a __pycache__ in the repo

CAP = 1200  # px, longest side; the web copies are made by build_pack_members.py

HERE = os.path.dirname(os.path.abspath(__file__))


def load_scraper():
    """scrape_live.py sits beside this file; -I keeps its folder off sys.path, so load it by path."""
    spec = importlib.util.spec_from_file_location("scrape_live", os.path.join(HERE, "scrape_live.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    src, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    with open(src, encoding="utf-8") as f:
        assets = json.load(f)["assets"]
    os.makedirs(out, exist_ok=True)
    scraper = load_scraper()
    jobs = [(uid, a) for uid, a in assets.items() if a.get("preview")]
    done = [u for u, _ in jobs if os.path.exists(os.path.join(out, u + ".png")) and os.path.getsize(os.path.join(out, u + ".png")) > 0]
    print("members: %d, already downloaded: %d" % (len(jobs), len(done)), flush=True)

    def one(uid_a):
        uid, a = uid_a
        try:
            return scraper.fetch_image(a["preview"], os.path.join(out, uid + ".png"), CAP), uid, ""
        except Exception as e:  # noqa: BLE001
            return "fail", uid, str(e)[:160]

    t0 = time.time()
    failed = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        for i, (status, uid, err) in enumerate(ex.map(one, jobs), 1):
            if status == "fail":
                failed.append({"uid": uid, "error": err})
            if i % 40 == 0 or i == len(jobs):
                print("  %d / %d  failed %d  %.0fs" % (i, len(jobs), len(failed), time.time() - t0), flush=True)
    with open(os.path.join(out, "_failures.json"), "w", encoding="utf-8") as f:
        json.dump(failed, f, ensure_ascii=False, indent=1)
    print("done: %d failed of %d" % (len(failed), len(jobs)), flush=True)


if __name__ == "__main__":
    main()
