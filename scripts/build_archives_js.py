#!/usr/bin/env python3
"""Compile PBRMAX real audited asset archive batches (b001 + b002 + ...) into pbrmax_b001_archives.js."""
import json
from pathlib import Path

BATCH_FILES = [
    ("b001", Path("/Users/xijie/.zcode/workspace/4aa833cc-ec15-437f-823c-7252cbbde072/pbrmax_intro_study/batch/b001/out/b001.json")),
    ("b002", Path("/Users/xijie/.zcode/workspace/4aa833cc-ec15-437f-823c-7252cbbde072/pbrmax_intro_study/batch/b002/out/b002.json")),
]
OUT_PATH = Path("/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2/pbrmax_b001_archives.js")

MAJOR_AUDIT_SET = {
    "NAME_WRONG",
    "CATEGORY_WRONG",
    "IMAGE_MISMATCH",
    "SIZE_SUSPECT",
    "SUSPECTED_REPLICA",
}
ITEM_KEYS = ["类属", "产地与年代", "特征", "适合用于", "使用提示"]


def fmt_num(v):
    if v is None:
        return None
    f = float(v)
    if f <= 0:
        return None
    return f"{f:.2f}".rstrip("0").rstrip(".")


def fmt_dims(d):
    if not isinstance(d, dict):
        return None
    parts = [fmt_num(d.get(k)) for k in ("x", "y", "z")]
    if all(parts):
        return f"{parts[0]} × {parts[1]} × {parts[2]} m"
    return None


def extract_sources(entry):
    seen = set()
    sources = []
    for fact in entry.get("facts") or []:
        src = fact.get("source")
        if not isinstance(src, dict):
            continue
        url = (src.get("url") or "").strip()
        name = (src.get("name") or "").strip()
        tier = (src.get("tier") or "T2").strip()
        if not url or not name or url in seen:
            continue
        seen.add(url)
        sources.append({"name": name, "tier": tier, "url": url})
    # Put T1 sources before T2 while preserving original relative order
    sources.sort(key=lambda s: 0 if s["tier"] == "T1" else 1)
    return sources


def build_search_text(a, e, lead):
    attrs = e.get("attributes") or {}
    parts = []
    for val in [
        a.get("name_suggested"),
        e.get("canonical_name"),
        e.get("canonical_name_en"),
        e.get("short_name_en"),
    ]:
        if val:
            parts.append(str(val).strip())
    for arr in [
        e.get("aliases"),
        e.get("aliases_en"),
        a.get("tags_suggested"),
        attrs.get("scene_domains"),
        a.get("scene_domains_en"),
        attrs.get("era"),
        attrs.get("origin"),
        attrs.get("material"),
    ]:
        if isinstance(arr, list):
            for x in arr:
                if x:
                    parts.append(str(x).strip())
    if lead:
        parts.append(lead.strip())
    # Deduplicate tokens while keeping order
    seen = set()
    uniq = []
    for p in parts:
        k = p.lower()
        if k and k not in seen:
            seen.add(k)
            uniq.append(p)
    return " ".join(uniq)


def compile_batches():
    out = {}
    stats = {"batches": {}, "t1_assets": 0, "major_audit_assets": 0, "dims_assets": 0}
    all_entries = {}

    # Preload entries across all batches so cross-batch cache references always resolve
    batch_data = []
    for batch_name, path in BATCH_FILES:
        data = json.loads(path.read_text(encoding="utf-8"))
        for e in data.get("entries") or []:
            all_entries[e["entry_id"]] = e
        batch_data.append((batch_name, data))

    for batch_name, data in batch_data:
        local_entries = {e["entry_id"]: e for e in (data.get("entries") or [])}
        copies = {c["asset_id"]: c for c in (data.get("copy") or [])}
        count = 0
        for a in data.get("assets") or []:
            aid = a["asset_id"]
            e = local_entries.get(a["entry_id"]) or all_entries.get(a["entry_id"])
            if not e:
                raise RuntimeError(f"Missing entry {a['entry_id']} for asset {aid}")
            c = copies.get(aid) or {}
            final_copy = c.get("final") or c.get("generated") or {}
            lead = (final_copy.get("一句话") or "").strip()
            items = []
            for k in ITEM_KEYS:
                v = (final_copy.get(k) or "").strip()
                if v:
                    items.append([k, v])

            sources = extract_sources(e)
            dims = fmt_dims(a.get("dimensions_m"))
            sc_raw = a.get("scale_class")
            scale_class = sc_raw.get("value", "") if isinstance(sc_raw, dict) else (sc_raw or "")
            attrs = e.get("attributes") or {}
            major_audit = [code for code in (a.get("audit_codes") or []) if code in MAJOR_AUDIT_SET]

            rec = {
                "batch": batch_name,
                "entryId": a["entry_id"],
                "canonical": e.get("canonical_name") or "",
                "nameSuggested": (a.get("name_suggested") or "").strip(),
                "lead": lead,
                "items": items,
                "sources": sources,
                "dims": dims,
                "scaleClass": scale_class,
                "condition": (a.get("condition") or "").strip(),
                "style": a.get("style") or attrs.get("style") or [],
                "era": attrs.get("era") or [],
                "origin": attrs.get("origin") or [],
                "domains": attrs.get("scene_domains") or [],
                "tags": a.get("tags_suggested") or [],
                "majorAudit": major_audit,
                "search": build_search_text(a, e, lead),
            }
            out[aid] = rec
            count += 1
            if any(s["tier"] == "T1" for s in sources):
                stats["t1_assets"] += 1
            if major_audit:
                stats["major_audit_assets"] += 1
            if dims:
                stats["dims_assets"] += 1
        stats["batches"][batch_name] = count

    header = f"/* PBRMAX Real Audited Asset Archives ({len(out)} assets: " + " + ".join(f"{k}={v}" for k, v in stats["batches"].items()) + ") */\n"
    js_body = header + "window.PBRMAX_B001_ARCHIVES = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT_PATH.write_text(js_body, encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({len(js_body):,} bytes)")
    print("Stats:", json.dumps({"total": len(out), **stats}, ensure_ascii=False))


if __name__ == "__main__":
    compile_batches()
