#!/usr/bin/env python3
"""Turn the scraped originals into web-sized assets for the PBRMAX 2.0 prototype.

usage: python3 -I scripts/live_media/build_web_assets.py <raw_dir> <repo_dir>

Reads  <raw_dir>/packs.json, index.json, asset_info/*.json and the downloaded originals.
Writes <repo_dir>/assets/live/**.webp and <repo_dir>/pbrmax_live_media.js (a manifest the pages read).
Nothing is executed from the repository; files are only written.
"""
import json
import os
import re
import sys
import time
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None

SIZES = {  # longest-side caps in px
    "cover": 1920, "card": 960, "album": 1600, "banner": 1920,
    "ip": 1200, "ip_album": 960, "ip_thumb": 640,
}
IP_MIN_PRICE = 2000.0  # public price of an IP 重器; see is_ip_candidate in scrape_live.py
BANNER_SLUGS = {30: "buddha_presale"}


def load(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def slug(s):
    return re.sub(r"[^0-9A-Za-z]+", "_", s or "").strip("_")[:24] or "x"


def save_webp(src, dest, cap, quality=82):
    """Downscale so the longest side <= cap; keep alpha when the source has it."""
    if os.path.exists(dest):
        with Image.open(dest) as probe:
            return probe.size
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        im = im.convert("RGBA" if has_alpha else "RGB")
        w, h = im.size
        scale = min(1.0, cap / float(max(w, h)))
        if scale < 1.0:
            im = im.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        tmp = dest + ".tmp"
        im.save(tmp, "WEBP", quality=quality, method=4)
        os.replace(tmp, dest)
        return im.size


def has_alpha(src):
    with Image.open(src) as im:
        return im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)


def ordered_files(folder, prefix=""):
    if not os.path.isdir(folder):
        return []
    return sorted(os.path.join(folder, f) for f in os.listdir(folder)
                  if f.startswith(prefix) and f.lower().endswith((".png", ".jpg", ".jpeg", ".webp")))


def main():
    raw, repo = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    out_root = os.path.join(repo, "assets", "live")
    manifest = {"generated": time.strftime("%Y-%m-%d %H:%M"), "source": "www.pbrmax.cn public endpoints (scene-pack/list, index, asset/info)",
                "packs": {}, "banners": [], "ip": {}}

    # ---- scene packs
    packs = load(os.path.join(raw, "packs.json"), {}).get("data", {}).get("items", [])
    for p in packs:
        pid = p["external_id"]
        folder = os.path.join(raw, "packs", pid)
        files = ordered_files(folder)
        if not files:
            continue
        covers = [f for f in files if os.path.basename(f).startswith("00_cover")]
        album_src = [f for f in files if not os.path.basename(f).startswith("00_cover")]
        entry = {"name": p.get("name", ""), "description": (p.get("description") or "").strip(),
                 "assetCount": p.get("asset_count"), "imageCount": p.get("image_count"),
                 "source_cover": p.get("thumbnail"), "album": []}
        if covers:
            entry["cover"] = "assets/live/scene_packs/%s/cover.webp" % pid
            entry["coverSize"] = save_webp(covers[0], os.path.join(out_root, "scene_packs", pid, "cover.webp"), SIZES["cover"])
            entry["card"] = "assets/live/scene_packs/%s/card.webp" % pid
            save_webp(covers[0], os.path.join(out_root, "scene_packs", pid, "card.webp"), SIZES["card"], 80)
        for i, src in enumerate(album_src, 1):
            rel = "assets/live/scene_packs/%s/r%d.webp" % (pid, i)
            save_webp(src, os.path.join(repo, rel), SIZES["album"], 80)
            entry["album"].append(rel)
        manifest["packs"][pid] = entry

    # ---- home banners
    for b in load(os.path.join(raw, "index.json"), {}).get("data", {}).get("banner", []):
        u = (b.get("banner") or {}).get("image_url") or ""
        cands = [f for f in ordered_files(os.path.join(raw, "banners"), "%s_" % b["id"])]
        if not cands:
            continue
        # name files by the scene pack they promote; the two IP promos that have no pack get a fixed slug
        stem = b.get("scene_pack_id") or BANNER_SLUGS.get(b["id"]) or slug(b.get("name")) or "banner"
        rel = "assets/live/banners/%s_%s.webp" % (b["id"], stem)
        size = save_webp(cands[0], os.path.join(repo, rel), SIZES["banner"])
        manifest["banners"].append({"id": b["id"], "name": b.get("name", ""), "description": (b.get("description") or "").strip(),
                                    "packId": b.get("scene_pack_id") or "", "image": rel, "size": size, "source": u})

    # ---- IP assets (temple sculptures: see is_ip_candidate in scrape_live.py)
    info_dir = os.path.join(raw, "asset_info")
    for fn in sorted(os.listdir(info_dir)) if os.path.isdir(info_dir) else []:
        d = load(os.path.join(info_dir, fn), {}) or {}
        name = "%s %s" % (d.get("name") or "", d.get("chinese_name") or "")
        sale = (d.get("trade_attributes") or {}).get("sale_price")
        try:
            price = float(sale) if sale not in (None, "") else None
        except (TypeError, ValueError):
            price = None
        if not (d.get("is_ip_asset") == 1 or (price or 0) >= IP_MIN_PRICE):
            continue
        uid = d.get("asset_uid") or fn[:-5]
        folder = os.path.join(raw, "ip", uid)
        files = ordered_files(folder)
        if not files:
            continue
        cats = [c.get("label_zh") for c in (d.get("categories") or [])]
        entry = {"name": d.get("name") or d.get("chinese_name") or "", "nameEn": d.get("english_name") or "",
                 "price": price, "category": cats, "alpha": has_alpha(files[0]),
                 "tags": [t.get("name") if isinstance(t, dict) else t for t in (d.get("ip_tag_info") or [])],
                 "source_cover": d.get("preview"), "album": []}
        for i, src in enumerate(files):
            stem = "cover" if i == 0 else "p%d" % i
            rel = "assets/live/ip/%s/%s.webp" % (uid, stem)
            entry[stem] = rel
            size = save_webp(src, os.path.join(repo, rel), SIZES["ip"] if i == 0 else SIZES["ip_album"], 82 if i == 0 else 78)
            if i == 0:
                entry["coverSize"] = size
                entry["thumb"] = "assets/live/ip/%s/thumb.webp" % uid
                save_webp(src, os.path.join(repo, entry["thumb"]), SIZES["ip_thumb"], 80)
            else:
                entry["album"].append(rel)
        manifest["ip"][uid] = entry

    js = ("/* Generated by scripts/live_media/build_web_assets.py on %s from the public PBRMAX endpoints — do not edit by hand. */\n"
          "window.PBRMAX_LIVE_MEDIA = %s;\n" % (manifest["generated"], json.dumps(manifest, ensure_ascii=False, indent=1)))
    with open(os.path.join(repo, "pbrmax_live_media.js"), "w", encoding="utf-8") as f:
        f.write(js)
    print("packs with images: %d / %d" % (len(manifest["packs"]), len(packs)))
    for pid, e in manifest["packs"].items():
        print("  %-10s %-34s cover %-12s album %d" % (pid, e["name"][:32], "x".join(map(str, e.get("coverSize", ()))), len(e["album"])))
    print("banners: %d" % len(manifest["banners"]))
    for b in manifest["banners"]:
        print("  %-3d %-34s pack %-9s %s %s" % (b["id"], b["name"][:32], b["packId"], "x".join(map(str, b["size"])), b["image"]))
    print("ip assets with images: %d" % len(manifest["ip"]))
    for uid, e in manifest["ip"].items():
        print("  %-14s %-30s ¥%-8s album %d  %s" % (uid, e["name"][:28], e["price"], len(e["album"]), "x".join(map(str, e["coverSize"]))))


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    main()
