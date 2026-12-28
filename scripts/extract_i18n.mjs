#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const ROOT = '/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2';
const OUT_DIR = path.join(ROOT, 'i18n', 'shards_src');
fs.mkdirSync(OUT_DIR, { recursive: true });

const han = /[\u3400-\u9fff]/;

// Clean HTML entity decoder for extracted HTML text nodes
function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function shouldSkip(raw) {
  const s = raw.trim();
  if (!s || !han.test(s)) return true;
  if (s.startsWith('http://') || s.startsWith('https://')) return true;
  if (s.includes('pbrmax_asset_samples/') || s.includes('assets/upload-test-samples/')) return true;
  if (s.includes('assets/everyday/') || s.includes('assets/live/')) return true;
  if (/^data:image\//.test(s)) return true;
  // Skip pure JS regex fragments or template expressions with stray quotes
  if (/^\^|\$$|\\d|\\s|\[\\u/.test(s)) return true;
  // Skip code-like fragments
  if (/^(?:var |let |const |function |return |document\.|window\.|console\.)/.test(s)) return true;
  if (/\$\{/.test(s) || /\{\{/.test(s)) return true;
  return false;
}

function cleanStr(raw) {
  return decodeEntities(raw).replace(/\s+/g, ' ').trim();
}

function extractFromSource(src, isJs) {
  let s = src;
  if (!isJs) {
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '');
    s = s.replace(/<!--[\s\S]*?-->/g, '');
  }
  const out = new Set();
  const enUiOut = new Set();

  if (!isJs) {
    const htmlOnly = s.replace(/<script[\s\S]*?<\/script>/gi, '');
    for (const m of htmlOnly.matchAll(/>([^<]+)</g)) {
      const t = cleanStr(m[1]);
      if (!shouldSkip(t)) out.add(t);
    }
    for (const m of htmlOnly.matchAll(/(?:title|placeholder|aria-label|alt|value|data-tip|data-tooltip)="([^"]+)"/g)) {
      const t = cleanStr(m[1]);
      if (!shouldSkip(t)) out.add(t);
    }
    for (const m of htmlOnly.matchAll(/(?:title|placeholder|aria-label|alt|value|data-tip|data-tooltip)='([^']+)'/g)) {
      const t = cleanStr(m[1]);
      if (!shouldSkip(t)) out.add(t);
    }
  }

  const jsBlocks = isJs
    ? [s]
    : [...s.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);

  for (let js of jsBlocks) {
    js = js.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const line of js.split('\n')) {
      const tr = line.trim();
      if (tr.startsWith('//')) continue;
      // Strip trailing // comment only when preceded by whitespace and not a URL scheme (:)
      const noTail = line.replace(/(?<=\s)\/\/.*$/, (match, off) => {
        const prefix = line.slice(0, off);
        return prefix.endsWith(':') ? match : '';
      });
      for (const m of noTail.matchAll(/'([^'\n\\]{1,220}(?:\\.[^'\n\\]{0,220})*)'|"([^"\n\\]{1,220}(?:\\.[^"\n\\]{0,220})*)"/g)) {
        const buf = (m[1] !== undefined ? m[1] : m[2])
          .replace(/\\'/g, "'")
          .replace(/\\"/g, '"')
          .replace(/\\n/g, ' ');
        if (buf.length > 350) continue;
        if (buf.includes('<') && buf.includes('>')) {
          for (const hm of buf.matchAll(/>([^<>{}]+)</g)) {
            const t = cleanStr(hm[1]);
            if (!shouldSkip(t)) out.add(t);
          }
          for (const am of buf.matchAll(/(?:title|placeholder|aria-label|alt|value|data-tip|data-tooltip)=["']([^"']+)["']/g)) {
            const t = cleanStr(am[1]);
            if (!shouldSkip(t)) out.add(t);
          }
          for (const part of buf.replace(/<[^>]+>/g, '|').split('|')) {
            const t = cleanStr(part);
            if (!shouldSkip(t) && !part.includes('=')) out.add(t);
          }
        } else if (han.test(buf)) {
          const t = cleanStr(buf);
          if (!shouldSkip(t)) out.add(t);
        } else if (/^[A-Z][A-Za-z0-9 &/.,:;!?'"()\-·+→×—%]{2,120}$/.test(buf.trim())) {
          enUiOut.add(buf.trim());
        }
      }
    }
  }
  return { zh: out, enUi: enUiOut };
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// Parse existing pbrmax_language.js baseline
const langJs = read('pbrmax_language.js');
const enBlockMatch = langJs.match(/"words":\s*(\{[\s\S]*?\n  \})/);
const baselineEn = enBlockMatch ? JSON.parse(enBlockMatch[1]) : {};
const extraEnPart = langJs.split('const japanese=')[0].split('Object.assign(words,')[1] || '';
for (const m of extraEnPart.matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)) {
  baselineEn[m[1]] = m[2];
}
const jaPart = (langJs.split('const japanese={')[1] || '').split('};')[0];
const baselineJa = {};
for (const m of jaPart.matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)) {
  baselineJa[m[1]] = m[2];
}
const profilesMatch = langJs.match(/"profiles":\s*(\{[\s\S]*?\n  \}\n\})/);
let baselineProfilesEn = {};
if (profilesMatch) {
  try {
    baselineProfilesEn = JSON.parse(profilesMatch[1].replace(/\n\}$/, ''));
  } catch {
    const pm2 = langJs.match(/"profiles":\s*(\{[\s\S]*?\n  \})\n\};/);
    if (pm2) baselineProfilesEn = JSON.parse(pm2[1]);
  }
}

// Extract CREATOR_PROGRAM_HTML from build_merged_prototype.py
const buildPy = read('build_merged_prototype.py');
const cpMatch = buildPy.match(/CREATOR_PROGRAM_HTML = r"""([\s\S]*?)"""/);
const creatorProgramHtml = cpMatch ? cpMatch[1] : '';

// Load catalog & taxonomy data via VM
const sbCat = { window: {} };
vm.runInNewContext(read('pbrmax_real_catalog.js'), sbCat);
const realAssets = sbCat.window.PBRMAX_REAL_ASSETS || [];
const categories = sbCat.window.PBRMAX_CATEGORIES || {};

const sbB001 = { window: {} };
vm.runInNewContext(read('pbrmax_b001_archives.js'), sbB001);
const b001 = sbB001.window.PBRMAX_B001_ARCHIVES || {};

const sbStore = { window: {} };
try { vm.runInNewContext(read('pbrmax_store.js'), sbStore); } catch {}

// Extra tags from PBRMAX_REAL_ASSETS
const realTags = new Set();
for (const a of realAssets) {
  for (const t of (a.tags || [])) {
    const ct = cleanStr(t);
    if (!shouldSkip(ct)) realTags.add(ct);
  }
}

// Taxonomy terms from PBRMAX_B001_ARCHIVES
const b001Tax = new Set();
for (const r of Object.values(b001)) {
  if (r.scaleClass) b001Tax.add(r.scaleClass);
  if (r.condition) b001Tax.add(r.condition);
  for (const k of ['style', 'era', 'origin', 'domains']) {
    for (const v of (r[k] || [])) {
      const cv = cleanStr(v);
      if (!shouldSkip(cv)) b001Tax.add(cv);
    }
  }
  for (const [ik] of (r.items || [])) {
    const cv = cleanStr(ik);
    if (!shouldSkip(cv)) b001Tax.add(cv);
  }
}
// Ensure standard wiki item keys and synthesized labels are always included
[
  '类属', '产地与年代', '特征', '适合用于', '使用提示', '风格与成色', '交付规格',
  '尺度', '成色', '时代', '风格', '场景', '暂无精确尺寸', '暂无尺寸数据',
  '实景扫描数字资产，保留真实物理尺度与自然表面肌理。',
  'PBRMAX 实景采集数字资产，保留真实物理尺度与自然表面肌理。',
  '8K 实景扫描', 'Eco Plants', '未命名画布', '构建配方（只读）', '返回 3D 视口 →',
  'PBRMAX · 法律条款与隐私声明', 'MCP · 独立原型项目', '在主站中打开 ↗',
  'PBRMAX MCP 独立预览导航', '选择语言', '语言', '已切换语言',
  '个人', '企业', '个人中心', '个人空间', '企业空间',
].forEach((s) => b001Tax.add(s));

// Collect shards
const shardDefs = {
  shell_auth: ['pbrmax_shell_template.html', 'legal.html'],
  assets_market: ['assets_v2.html', 'pbrmax_market_catalog.js', 'pbrmax_checkout.js', 'pbrmax_export.js'],
  atlas_home: ['atlas_v2.html', 'home_aaa.html', 'pbrmax_store.js'],
  workshop: ['workshop_v2.html'],
  myassets_mcp_creator_points: ['my_assets_v2.html', 'mcp_v2.html', 'creator_studio_v2.html', 'pbrmax_points_quota_v2.html', 'pbrmax_credits.js'],
};

const allStrings = new Set();
const shardSets = {};
let shellEnUi = new Set();

for (const [shard, files] of Object.entries(shardDefs)) {
  const s = new Set();
  for (const fn of files) {
    const { zh, enUi } = extractFromSource(read(fn), fn.endsWith('.js'));
    for (const x of zh) s.add(x);
    if (shard === 'shell_auth' && fn === 'pbrmax_shell_template.html') {
      shellEnUi = enUi;
    }
  }
  if (shard === 'assets_market') {
    for (const x of realTags) s.add(x);
    for (const x of b001Tax) s.add(x);
  }
  if (shard === 'myassets_mcp_creator_points' && creatorProgramHtml) {
    const { zh } = extractFromSource(creatorProgramHtml, false);
    for (const x of zh) s.add(x);
  }
  // Deduplicate: keep each string in its FIRST owning shard (preserving clean partition)
  const owned = new Set();
  for (const x of s) {
    if (!allStrings.has(x)) {
      allStrings.add(x);
      owned.add(x);
    }
  }
  shardSets[shard] = [...owned].sort();
}

// Also grab any baseline EN keys that weren't extracted (e.g. legacy runtime strings)
const extraBaseline = Object.keys(baselineEn).filter((k) => han.test(k) && !allStrings.has(k));

// Write UI shards
for (const [shard, arr] of Object.entries(shardSets)) {
  const payload = {
    shard,
    count: arr.length,
    strings: arr,
    baseline_en: Object.fromEntries(arr.filter((k) => baselineEn[k]).map((k) => [k, baselineEn[k]])),
    baseline_ja: Object.fromEntries(arr.filter((k) => baselineJa[k]).map((k) => [k, baselineJa[k]])),
  };
  if (shard === 'shell_auth') {
    // Filter Global Auth/Cert EN strings (exclude CSS/JS ids/code tokens)
    const filteredEn = [...shellEnUi].filter((t) =>
      /[a-z]/.test(t) &&
      !/(?:Arial|Helvetica|Geist|PingFang|Microsoft|Noto|Segoe|Roboto|sans-serif|monospace|rgba|px|rem|linear-gradient|translate|opacity|display|flex|grid|border|margin|padding|Content-Type|Authorization|POST|GET|JSON|Bearer|DOM|SVG|Canvas|WebGL|URL|UTF-8|HTTP|HTTPS|API Key|MCP|OpenUSD|GLB|USDZ|FBX|UE5|Blender|Unity|PBRMAX|Eco Plants|EIN|VAT|VIES|NTA|W-8BEN|T-Number|ArtStation|Behance|Alipay|WeChat Pay|Stripe|PayPal|Wise)/.test(t)
    );
    // Keep concise curated UI English phrases from auth/cert global forms
    payload.en_ui_for_ja = filteredEn.sort();
  }
  if (shard === 'atlas_home') {
    payload.profiles_en = baselineProfilesEn;
  }
  fs.writeFileSync(path.join(OUT_DIR, `${shard}.json`), JSON.stringify(payload, null, 2));
}

// Build catalog_ja source (792 assets + 225 categories)
const catMap = {};
function walkCat(tree) {
  for (const c of tree || []) {
    if (c.name && !catMap[c.name]) catMap[c.name] = c.name_en || '';
    walkCat(c.children);
  }
}
walkCat(categories.tree);

const assetMap = {};
for (const a of realAssets) {
  if (a.title && !assetMap[a.title]) assetMap[a.title] = a.en || '';
}
fs.writeFileSync(
  path.join(OUT_DIR, 'catalog_ja.json'),
  JSON.stringify(
    {
      assets_count: Object.keys(assetMap).length,
      categories_count: Object.keys(catMap).length,
      assets: assetMap,
      categories: catMap,
    },
    null,
    2
  )
);

// Write manifest for build_i18n.py coverage verification
fs.writeFileSync(
  path.join(OUT_DIR, '_manifest.json'),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      totalUniqueStrings: allStrings.size,
      extraBaselineCount: extraBaseline.length,
      shards: Object.fromEntries(Object.entries(shardSets).map(([k, v]) => [k, v.length])),
      catalogAssetsUnique: Object.keys(assetMap).length,
      catalogCategoriesUnique: Object.keys(catMap).length,
      profilesEnCount: Object.keys(baselineProfilesEn).length,
    },
    null,
    2
  )
);

console.log('Extraction complete:');
console.log(JSON.stringify(JSON.parse(fs.readFileSync(path.join(OUT_DIR, '_manifest.json'), 'utf8')), null, 2));
console.log('Baseline EN loaded:', Object.keys(baselineEn).length, '| Baseline JA loaded:', Object.keys(baselineJa).length);
console.log('Shell global EN phrases for JA:', JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'shell_auth.json'), 'utf8')).en_ui_for_ja.length);
