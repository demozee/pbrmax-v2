#!/usr/bin/env python3
"""Read-only scrape of the public PBRMAX endpoints for real scene-pack / banner / IP imagery.

usage: python3 -I scripts/live_media/scrape_live.py <step> <datadir>   (steps: meta, download, report)
  meta      scene packs, home banners, the full 雕像/浮雕 lists, then asset/info per asset
  download   every image those records point at (resumable; skips files already present)
  report     what is on disk: counts, dimensions, failures

Requests carry only the public app headers — no account, no login.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.pbrmax.cn/zh-CN"
HEADERS = {"app-name": "WEB", "app-version": "2.0.0", "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}
STATUE_CATEGORIES = [259, 260]  # 设施构建 → 雕像, 浮雕
UA_IMG = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def get_json(url, tries=4):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError("GET failed %s: %s" % (url, last))


def post_json(url, body, tries=4):
    last = None
    data = json.dumps(body).encode("utf-8")
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, method="POST", headers=dict(HEADERS, **{"Content-Type": "application/json"}))
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError("POST failed %s: %s" % (url, last))


def dump(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def load(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def list_category(cat_id):
    items, page = [], 1
    while True:
        body = {"page": page, "limit": 100, "filter": {"category_id": cat_id}, "keyword": [], "source_type": 1,
                "column": 6, "max": 8, "min": 5, "initLimit": 0, "market": "CN"}
        j = post_json(API + "/asset/list", body)
        if j.get("code") != 10200:
            raise RuntimeError("list code %s %s" % (j.get("code"), j.get("message")))
        d = j["data"]
        batch = d.get("items") or d.get("list") or []
        items.extend(batch)
        if page * 100 >= int(d.get("total") or 0) or not batch:
            break
        page += 1
        time.sleep(0.25)
    return items


def step_meta(root):
    os.makedirs(root, exist_ok=True)
    info_dir = os.path.join(root, "asset_info")
    os.makedirs(info_dir, exist_ok=True)

    packs = get_json(API + "/scene-pack/list?page=1&limit=50")
    dump(os.path.join(root, "packs.json"), packs)
    index = get_json(API + "/index?market=CN")
    dump(os.path.join(root, "index.json"), index)

    uids = []
    for cid in STATUE_CATEGORIES:
        items = list_category(cid)
        dump(os.path.join(root, "list_%d.json" % cid), {"category_id": cid, "count": len(items), "items": items})
        print("category %d: %d assets" % (cid, len(items)))
        uids.extend(it["asset_uid"] for it in items if it.get("asset_uid"))
    uids = sorted(set(uids))
    todo = [u for u in uids if not os.path.exists(os.path.join(info_dir, u + ".json"))]
    print("assets: %d, asset/info still to fetch: %d" % (len(uids), len(todo)))

    def fetch(uid):
        try:
            j = get_json(API + "/asset/info?market=CN&asset_uid=" + uid)
            if j.get("code") != 10200:
                return uid, "code %s" % j.get("code")
            dump(os.path.join(info_dir, uid + ".json"), j["data"])
            return uid, None
        except Exception as e:  # noqa: BLE001
            return uid, str(e)[:120]

    fails = []
    done = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        for uid, err in ex.map(fetch, todo):
            done += 1
            if err:
                fails.append((uid, err))
            if done % 100 == 0:
                print("  info fetched %d / %d" % (done, len(todo)), flush=True)
    if fails:
        dump(os.path.join(root, "info_failures.json"), fails)
    print("asset/info done: %d ok, %d failed" % (len(todo) - len(fails), len(fails)))


def safe_name(s):
    return re.sub(r"[^0-9A-Za-z_-]+", "_", s)[:40] or "x"


def fetch_image(url, dest, cap_px=None):
    """Download one image; `cap_px` asks the image CDN for a bounded size (ignored if unsupported)."""
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return "skip"
    parts = urllib.parse.urlsplit(url)
    q = parts.query + ("&" if parts.query else "")
    if cap_px:
        q += "imageMogr2/thumbnail/%dx/ignore-error/1" % cap_px
    full = urllib.parse.urlunsplit((parts.scheme, parts.netloc, urllib.parse.quote(parts.path, safe="/%:@-._~!$&'()*+,;="), q, ""))
    last = None
    for i in range(4):
        try:
            req = urllib.request.Request(full, headers={"User-Agent": UA_IMG})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            if len(data) < 200:
                raise RuntimeError("too small (%d bytes)" % len(data))
            tmp = dest + ".part"
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, dest)
            return "ok"
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError("%s -> %s" % (url, last))


def ext_of(url, default=".png"):
    path = urllib.parse.urlsplit(url).path.lower()
    for e in (".png", ".jpg", ".jpeg", ".webp"):
        if path.endswith(e):
            return ".jpg" if e == ".jpeg" else e
    return default


IP_MIN_PRICE = 2000.0  # public (logged-out) price of an IP 重器; nothing in 雕像/浮雕 is priced 1,000–1,999


def is_ip_candidate(d):
    """The public endpoints never set is_ip_asset (0 on all 954 statues checked on 2026-12-20), so the IP set
    is defined the way the site prices it: public price >= 2,000 (佛光寺/双林寺/镇国寺/南禅寺 彩塑, 应县木塔,
    关帝庙, the 铁佛寺 诸天 …). 北魏佛像预售 (¥50) and 佛龛 (¥50) look the part but are ordinary assets."""
    if d.get("is_ip_asset") == 1:
        return True
    try:
        return float((d.get("trade_attributes") or {}).get("sale_price") or 0) >= IP_MIN_PRICE
    except (TypeError, ValueError):
        return False


def jobs(root):
    """(url, relative destination, cap_px) for every image the scraped records point at."""
    out = []
    packs = load(os.path.join(root, "packs.json"), {}).get("data", {}).get("items", [])
    for p in packs:
        pid = p["external_id"]
        base = os.path.join("packs", pid)
        if p.get("thumbnail"):
            out.append((p["thumbnail"], os.path.join(base, "00_cover" + ext_of(p["thumbnail"])), 3000))
        for i, a in enumerate(p.get("album") or []):
            if a.get("image_url"):
                out.append((a["image_url"], os.path.join(base, "%02d" % (i + 1) + ext_of(a["image_url"])), 3000))
    banners = load(os.path.join(root, "index.json"), {}).get("data", {}).get("banner", [])
    for b in banners:
        u = (b.get("banner") or {}).get("image_url")
        if u:
            out.append((u, os.path.join("banners", "%s_%s%s" % (b["id"], safe_name(b.get("name", "")), ext_of(u))), 3000))
    info_dir = os.path.join(root, "asset_info")
    for fn in sorted(os.listdir(info_dir)) if os.path.isdir(info_dir) else []:
        d = load(os.path.join(info_dir, fn), {}) or {}
        if not is_ip_candidate(d):
            continue
        uid = d.get("asset_uid") or fn[:-5]
        if d.get("preview"):
            out.append((d["preview"], os.path.join("ip", uid, "00_cover" + ext_of(d["preview"])), 2400))
        for i, a in enumerate(d.get("previews") or []):
            u = a.get("url") if isinstance(a, dict) else a
            if u and u != d.get("preview"):
                out.append((u, os.path.join("ip", uid, "%02d" % (i + 1) + ext_of(u)), 2400))
    return out


def step_download(root):
    todo = jobs(root)
    print("images referenced:", len(todo))
    fails = []
    n_ok = n_skip = 0
    t0 = time.time()

    def one(j):
        url, rel, cap = j
        dest = os.path.join(root, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        try:
            return fetch_image(url, dest, cap), rel, None
        except Exception as e:  # noqa: BLE001
            return "fail", rel, str(e)[:200]

    with ThreadPoolExecutor(max_workers=8) as ex:
        for i, (st, rel, err) in enumerate(ex.map(one, todo), 1):
            if st == "ok":
                n_ok += 1
            elif st == "skip":
                n_skip += 1
            else:
                fails.append((rel, err))
            if i % 25 == 0:
                print("  %d / %d  (ok %d, skipped %d, failed %d, %.0fs)" % (i, len(todo), n_ok, n_skip, len(fails), time.time() - t0), flush=True)
    dump(os.path.join(root, "download_failures.json"), fails)
    print("download done: ok %d, skipped %d, failed %d in %.0fs" % (n_ok, n_skip, len(fails), time.time() - t0))
    for rel, err in fails[:30]:
        print("  FAIL", rel, err)


def step_report(root):
    try:
        from PIL import Image
    except Exception as e:  # noqa: BLE001
        print("PIL unavailable:", e)
        return
    groups = {}
    for sub, _, files in os.walk(root):
        if "/asset_info" in sub or sub.endswith("asset_info"):
            continue
        for fn in files:
            p = os.path.join(sub, fn)
            if fn.endswith(".part"):
                continue
            try:
                with Image.open(p) as im:
                    wh = im.size
                    mode = im.mode
            except Exception as e:  # noqa: BLE001
                wh, mode = ("ERR", str(e)[:40])
            key = os.path.relpath(sub, root).split(os.sep)[0]
            groups.setdefault(key, []).append((os.path.relpath(p, root), os.path.getsize(p), wh, mode))
    for key in sorted(groups):
        rows = groups[key]
        total = sum(r[1] for r in rows)
        print("== %s: %d files, %.1f MB" % (key, len(rows), total / 1e6))
        for r in sorted(rows):
            print("   %-58s %8.0f KB  %s %s" % (r[0][:58], r[1] / 1024, r[2], r[3]))


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("meta", "download", "report"):
        print(__doc__)
        sys.exit(2)
    root = os.path.abspath(sys.argv[2])
    {"meta": step_meta, "download": step_download, "report": step_report}[sys.argv[1]](root)
