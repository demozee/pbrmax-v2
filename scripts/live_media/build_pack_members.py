#!/usr/bin/env python3
"""Turn the real scene-pack members into web assets for the PBRMAX 2.0 prototype.

usage: python3 -I scripts/live_media/build_pack_members.py <raw_dir> <repo_dir>

Reads  <raw_dir>/pack_members.json (the saved answer of scene-pack/list + asset/info, see scrape_live.py and
       fetch_pack_members.py) and the covers <raw_dir>/members/<uid>.png.
Writes <repo_dir>/assets/live/members/<uid>.webp and adds two entries to <repo_dir>/pbrmax_live_media.js:
       `members` (one record per asset) and `packs[pid].members` (the pack's members in the site's order). Every
       other entry of that manifest is written back byte for byte (the script checks that it round-trips first).
A cover is flattened the way the 792 sample covers were (cover_keying.py): the baked background of an opaque cover
is removed, a decal is keyed off the sphere it is drawn on, cut-outs and material balls are kept as they are.
A cover whose web copy already exists is not processed again; its record is read back from that file.
Nothing is executed from the downloaded folder; files are only written.
"""
import importlib.util
import json
import os
import re
import sys
import time
from collections import Counter

import numpy as np
from PIL import Image, ImageOps

sys.dont_write_bytecode = True      # loading cover_keying.py must not leave a __pycache__ in the repo
Image.MAX_IMAGE_PIXELS = None

CAP = 960                 # px, longest side of the web copy
QUALITY = 82
SPHERE_MIN_OPAQUE = 0.4   # a decal cover whose opaque part fills more of the canvas than this is drawn on the sphere
                          # (the sphere is 931 px wide in a 1200 px canvas: 48 % of it, the same silhouette as every other)
HERE = os.path.dirname(os.path.abspath(__file__))


def load_keying():
    """cover_keying.py sits beside this file; -I keeps its folder off sys.path, so load it by path."""
    spec = importlib.util.spec_from_file_location("cover_keying", os.path.join(HERE, "cover_keying.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def web_path(uid):
    return "assets/live/members/%s.webp" % uid


def save_webp(rgba, dest):
    """downscale so the longest side <= CAP; the alpha channel is kept sharp (it is the cut-out's edge)"""
    w, h = rgba.size
    scale = min(1.0, CAP / float(max(w, h)))
    if scale < 1.0:
        rgba = rgba.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".tmp"
    rgba.save(tmp, "WEBP", quality=QUALITY, alpha_quality=100, method=4)
    os.replace(tmp, dest)
    return rgba.size


def is_cut_out(rgba):
    return float((np.asarray(rgba.getchannel("A")) < 250).mean()) > 0.02


def member_record(a, action, size, alpha):
    price = a.get("price")
    try:
        price = float(price) if price not in (None, "") else None
    except (TypeError, ValueError):
        price = None
    return {"name": a.get("name", ""), "type": a.get("type", ""), "originId": a.get("origin_id", ""),
            "price": price, "isFree": bool(a.get("is_free")), "category": a.get("category") or [],
            "cover": web_path(a["uid"]), "size": list(size), "ratio": round(size[0] / float(size[1]), 3),
            "alpha": alpha, "flatten": action}


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    raw, repo = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    with open(os.path.join(raw, "pack_members.json"), encoding="utf-8") as f:
        pm = json.load(f)
    assets, packs = pm["assets"], pm["packs"]
    keying = load_keying()
    t0 = time.time()
    records, missing, actions = {}, [], Counter()

    # ---- sort the covers by the work they need; a cover with a web copy is left to the second pass
    kept, baked, spheres = {}, {}, {}
    for uid, a in sorted(assets.items()):
        path, dest = os.path.join(raw, "members", uid + ".png"), os.path.join(repo, web_path(uid))
        if os.path.exists(dest):
            continue
        if not (os.path.exists(path) and os.path.getsize(path) > 0):
            missing.append(uid)
            continue
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)
            opaque = "A" not in im.getbands() and not (im.mode == "P" and "transparency" in im.info)
            if opaque:
                baked[uid] = np.asarray(im.convert("RGB"))
                continue
            rgba = im.convert("RGBA")
        arr = np.asarray(rgba)
        if a.get("type") == "Decals" and float((arr[..., 3] >= 250).mean()) > SPHERE_MIN_OPAQUE:
            spheres.setdefault(arr.shape[:2], []).append((uid, arr[..., :3], arr[..., 3]))
        else:
            kept[uid] = rgba
    print("members: %d | cut-outs to keep %d | baked backgrounds %d | drawn on the sphere %d | no cover %d | built earlier %d" % (
        len(assets), len(kept), len(baked), sum(len(v) for v in spheres.values()), len(missing),
        sum(1 for u in assets if os.path.exists(os.path.join(repo, web_path(u))))), flush=True)

    templates = {shape: keying.SphereTemplates([(rgb, al) for _, rgb, al in covers]) for shape, covers in spheres.items()}

    # ---- process and write
    for uid, rgba in kept.items():
        size = save_webp(rgba, os.path.join(repo, web_path(uid)))
        records[uid] = member_record(assets[uid], "kept", size, is_cut_out(rgba))
        actions["kept"] += 1
    for uid, rgb in baked.items():
        tpl = templates.get(rgb.shape[:2])
        if assets[uid].get("type") == "Decals" and tpl is not None and tpl.templates:
            rms, t, kind = tpl.reference(rgb)
            F, al = tpl.key(rgb, t, kind)
            action = "sphere-removed"
        else:
            F, al = keying.key_jpeg(rgb)
            action = "background-removed"
        rgba = Image.fromarray(np.dstack([F, al]), "RGBA")
        size = save_webp(rgba, os.path.join(repo, web_path(uid)))
        records[uid] = member_record(assets[uid], action, size, is_cut_out(rgba))
        actions[action] += 1
    for shape, covers in spheres.items():
        tpl = templates[shape]
        for uid, rgb, _ in covers:
            rms, t, kind = tpl.reference(rgb)
            F, al = tpl.key(rgb, t, kind)
            rgba = Image.fromarray(np.dstack([F, al]), "RGBA")
            size = save_webp(rgba, os.path.join(repo, web_path(uid)))
            records[uid] = member_record(assets[uid], "sphere-removed", size, is_cut_out(rgba))
            actions["sphere-removed"] += 1
    print("written: %s  %.0fs" % (dict(actions), time.time() - t0), flush=True)

    # ---- the manifest: add `members` and each pack's member list, nothing else
    man_path = os.path.join(repo, "pbrmax_live_media.js")
    with open(man_path, encoding="utf-8") as f:
        man_src = f.read()
    start = man_src.index("{", man_src.index("window.PBRMAX_LIVE_MEDIA"))
    end = man_src.rindex("}") + 1
    dump = lambda x: json.dumps(x, ensure_ascii=False, indent=1)      # noqa: E731
    manifest = json.JSONDecoder().raw_decode(man_src, start)[0]
    if dump(manifest) != man_src[start:end]:
        sys.exit("pbrmax_live_media.js does not round-trip byte for byte; not touching it")
    earlier = {u: r for u, r in (manifest.get("members") or {}).items() if isinstance(r, dict)}
    for uid, a in assets.items():        # covers built in an earlier run: size and transparency from the file, action kept
        if uid in records or uid in missing:
            continue
        with Image.open(os.path.join(repo, web_path(uid))) as im:
            rgba = im.convert("RGBA")
        records[uid] = member_record(a, earlier.get(uid, {}).get("flatten", "kept"), rgba.size, is_cut_out(rgba))
    manifest["members"] = records
    for pid, p in packs.items():
        if pid in manifest["packs"]:
            manifest["packs"][pid]["members"] = [u for u in p.get("members", []) if u in records]
    note_re = r"/\* members and packs\[\*\]\.members: [^\n]*\*/\n"          # one note, never a stack of them
    assign = man_src.index("window.PBRMAX_LIVE_MEDIA")
    head = re.sub(note_re, "", man_src[:assign])
    head += ("/* members and packs[*].members: scripts/live_media/build_pack_members.py on %s "
             "(the public endpoints of 2026-12-20) */\n" % time.strftime("%Y-%m-%d"))
    head += man_src[assign:start]
    with open(man_path, "w", encoding="utf-8") as f:
        f.write(head + dump(manifest) + man_src[end:])
    print("manifest: %d members, %d packs with a member list, %d members without a cover" % (
        len(records), sum(1 for p in manifest["packs"].values() if "members" in p), len(missing)))
    if missing:
        print("  without a cover:", " ".join(missing[:20]))


if __name__ == "__main__":
    main()
