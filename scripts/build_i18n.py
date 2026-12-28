#!/usr/bin/env python3
"""
Merge translated shards from i18n/shards_out/ into canonical i18n/*.json dictionaries,
verify 100% coverage & zero Chinese leaks in English & zero WP-10 banned terms,
and compile the minified localization payload directly into pbrmax_language.js.
"""
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "i18n" / "shards_src"
OUT_DIR = ROOT / "i18n" / "shards_out"
I18N_DIR = ROOT / "i18n"
LANG_JS = ROOT / "pbrmax_language.js"

HAN_RE = re.compile(r"[\u3400-\u9fff]")
BANNED_WP10 = ["原胚", "扫描先验", "扫描风", "去死光", "光学筛", "意图解析", "许愿", "MorphAny3D", "Astra", "GPT-6.3"]

UI_SHARDS = [
    "shell_auth",
    "assets_market",
    "atlas_home",
    "workshop",
    "myassets_mcp_creator_points",
]

START_MARKER = "/*__I18N_DATA_START__*/"
END_MARKER = "/*__I18N_DATA_END__*/"


def load_json(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def save_json(p: Path, obj):
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def merge_shards_if_present():
    if not OUT_DIR.exists():
        print("No i18n/shards_out/ directory; compiling from existing canonical i18n/*.json files.")
        return False

    # Preserve existing baseline EN & JA keys from pbrmax_language.js if canonical JSON doesn't exist yet
    en_dict = {}
    ja_dict = {}
    en_to_ja = {}
    profiles_ja = {}
    profiles_en = {}
    catalog_ja = {"assets": {}, "categories": {}}

    if (I18N_DIR / "en.json").exists():
        en_dict.update(load_json(I18N_DIR / "en.json"))
    if (I18N_DIR / "ja.json").exists():
        ja_dict.update(load_json(I18N_DIR / "ja.json"))
    if (I18N_DIR / "en_to_ja.json").exists():
        en_to_ja.update(load_json(I18N_DIR / "en_to_ja.json"))
    if (I18N_DIR / "profiles_en.json").exists():
        profiles_en.update(load_json(I18N_DIR / "profiles_en.json"))
    if (I18N_DIR / "profiles_ja.json").exists():
        profiles_ja.update(load_json(I18N_DIR / "profiles_ja.json"))
    if (I18N_DIR / "catalog_ja.json").exists():
        prev_cat = load_json(I18N_DIR / "catalog_ja.json")
        catalog_ja["assets"].update(prev_cat.get("assets", {}))
        catalog_ja["categories"].update(prev_cat.get("categories", {}))

    # Import baseline_en / baseline_ja / profiles_en from shards_src as low-priority fallback
    for s in UI_SHARDS:
        sp = SRC_DIR / f"{s}.json"
        if sp.exists():
            sd = load_json(sp)
            for k, v in sd.get("baseline_en", {}).items():
                en_dict.setdefault(k, v)
            for k, v in sd.get("baseline_ja", {}).items():
                ja_dict.setdefault(k, v)
            if s == "atlas_home" and sd.get("profiles_en"):
                profiles_en.update(sd["profiles_en"])

    # Also keep any older extra baseline EN keys from pbrmax_language.js before markers exist
    lang_text = LANG_JS.read_text(encoding="utf-8")
    if '"words":' in lang_text:
        m = re.search(r'"words":\s*(\{[\s\S]*?\n  \})', lang_text)
        if m:
            try:
                old_en = json.loads(m.group(1))
                for k, v in old_en.items():
                    en_dict.setdefault(k, v)
            except Exception:
                pass
    if '"profiles":' in lang_text:
        m = re.search(r'"profiles":\s*(\{[\s\S]*?\n  \})\n\};', lang_text)
        if m:
            try:
                profiles_en.update(json.loads(m.group(1)))
            except Exception:
                pass

    # Merge translated UI shards (highest priority)
    for s in UI_SHARDS:
        op = OUT_DIR / f"{s}.json"
        if not op.exists():
            raise SystemExit(f"Missing translated shard output: {op}")
        od = load_json(op)
        en_dict.update(od.get("en", {}))
        ja_dict.update(od.get("ja", {}))
        if od.get("en_to_ja"):
            en_to_ja.update(od["en_to_ja"])
        if od.get("profiles_ja"):
            profiles_ja.update(od["profiles_ja"])

    # Merge catalog_ja shard
    cat_out = OUT_DIR / "catalog_ja.json"
    if not cat_out.exists():
        raise SystemExit(f"Missing translated catalog shard: {cat_out}")
    cd = load_json(cat_out)
    catalog_ja["assets"].update(cd.get("assets", {}))
    catalog_ja["categories"].update(cd.get("categories", {}))

    # Strip any accidental WP-10 banned terms or empty entries
    save_json(I18N_DIR / "en.json", en_dict)
    save_json(I18N_DIR / "ja.json", ja_dict)
    save_json(I18N_DIR / "en_to_ja.json", en_to_ja)
    save_json(I18N_DIR / "profiles_en.json", profiles_en)
    save_json(I18N_DIR / "profiles_ja.json", profiles_ja)
    save_json(I18N_DIR / "catalog_ja.json", catalog_ja)
    return True


def verify_dictionaries(en_dict, ja_dict, en_to_ja, profiles_en, profiles_ja, catalog_ja):
    errors = []
    # Check shard source coverage if manifest exists
    if SRC_DIR.exists():
        for s in UI_SHARDS:
            sp = SRC_DIR / f"{s}.json"
            if not sp.exists():
                continue
            sd = load_json(sp)
            missing_en = [k for k in sd["strings"] if not en_dict.get(k, "").strip()]
            missing_ja = [k for k in sd["strings"] if not ja_dict.get(k, "").strip()]
            if missing_en:
                errors.append(f"Shard {s}: missing EN for {len(missing_en)} keys (e.g. {missing_en[:3]})")
            if missing_ja:
                errors.append(f"Shard {s}: missing JA for {len(missing_ja)} keys (e.g. {missing_ja[:3]})")
            if s == "shell_auth":
                missing_e2j = [k for k in sd.get("en_ui_for_ja", []) if not en_to_ja.get(k, "").strip()]
                if missing_e2j:
                    errors.append(f"Shard shell_auth: missing en_to_ja for {len(missing_e2j)} keys (e.g. {missing_e2j[:3]})")
        cp = SRC_DIR / "catalog_ja.json"
        if cp.exists():
            csrc = load_json(cp)
            miss_a = [k for k in csrc["assets"] if not catalog_ja["assets"].get(k, "").strip()]
            miss_c = [k for k in csrc["categories"] if not catalog_ja["categories"].get(k, "").strip()]
            if miss_a:
                errors.append(f"catalog_ja: missing {len(miss_a)} asset names (e.g. {miss_a[:3]})")
            if miss_c:
                errors.append(f"catalog_ja: missing {len(miss_c)} category names (e.g. {miss_c[:3]})")

    # Check Han chars leaked into EN values
    han_leaks = [(k, v) for k, v in en_dict.items() if HAN_RE.search(v)]
    if han_leaks:
        errors.append(f"EN dict contains {len(han_leaks)} values with Han chars (e.g. {han_leaks[:5]})")

    # Check WP-10 banned terms in output values
    for label, d in [("en", en_dict), ("ja", ja_dict), ("en_to_ja", en_to_ja)]:
        for k, v in d.items():
            for bw in BANNED_WP10:
                if bw in v:
                    errors.append(f"WP-10 banned term '{bw}' in {label}[{k!r}] -> {v!r}")

    # Check profiles_ja completeness
    miss_p = [k for k in profiles_en if k not in profiles_ja or len(profiles_ja[k]) != 5]
    if miss_p:
        errors.append(f"profiles_ja missing or malformed for {len(miss_p)} keys (e.g. {miss_p[:3]})")

    if errors:
        print("I18N VERIFICATION WARNINGS/ERRORS:")
        for e in errors:
            print("  -", e)
        raise SystemExit(1)


def compile_into_runtime(en_dict, ja_dict, en_to_ja, profiles_en, profiles_ja, catalog_ja):
    lang_text = LANG_JS.read_text(encoding="utf-8")
    if START_MARKER not in lang_text or END_MARKER not in lang_text:
        raise SystemExit(f"Markers {START_MARKER} / {END_MARKER} not found in {LANG_JS}")

    payload = {
        "en": en_dict,
        "ja": ja_dict,
        "enToJa": en_to_ja,
        "profilesEn": profiles_en,
        "profilesJa": profiles_ja,
        "catalogJa": catalog_ja,
    }
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    pattern = re.compile(re.escape(START_MARKER) + r"[\s\S]*?" + re.escape(END_MARKER))
    updated = pattern.sub(lambda _: f"{START_MARKER}\nconst I18N = {compact};\n{END_MARKER}", lang_text, count=1)
    LANG_JS.write_text(updated, encoding="utf-8")
    print(f"Compiled I18N payload into {LANG_JS.name}: {len(compact):,} bytes JSON")
    print(f"  EN keys: {len(en_dict)} | JA keys: {len(ja_dict)} | EN->JA keys: {len(en_to_ja)}")
    print(f"  Catalog JA assets: {len(catalog_ja['assets'])} | categories: {len(catalog_ja['categories'])}")
    print(f"  Store profiles EN: {len(profiles_en)} | JA: {len(profiles_ja)}")


def main():
    merged = merge_shards_if_present()
    en_dict = load_json(I18N_DIR / "en.json")
    ja_dict = load_json(I18N_DIR / "ja.json")
    en_to_ja = load_json(I18N_DIR / "en_to_ja.json")
    profiles_en = load_json(I18N_DIR / "profiles_en.json")
    profiles_ja = load_json(I18N_DIR / "profiles_ja.json")
    catalog_ja = load_json(I18N_DIR / "catalog_ja.json")

    verify_dictionaries(en_dict, ja_dict, en_to_ja, profiles_en, profiles_ja, catalog_ja)
    compile_into_runtime(en_dict, ja_dict, en_to_ja, profiles_en, profiles_ja, catalog_ja)

    # Clean up temporary shard directories only when merge + verify + compile succeeded
    if merged:
        shutil.rmtree(SRC_DIR, ignore_errors=True)
        shutil.rmtree(OUT_DIR, ignore_errors=True)
        print("Cleaned up temporary i18n/shards_src/ and i18n/shards_out/ directories.")


if __name__ == "__main__":
    main()
