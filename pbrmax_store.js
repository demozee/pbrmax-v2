/* PBRMAX Unified Asset Store (WP-01) — shared across all frames via localStorage['pbrmax.assets.v1'] */
(function () {
  if (window.PBRMAX_STORE) return;

  var STORE_KEY = 'pbrmax.assets.v1';

  var ASSETS_ROOT = (function () {
    try {
      var o = window.parent && window.parent.location && window.parent.location.origin;
      if (o && o !== 'null' && o.indexOf('http') === 0) return o + '/assets/';
    } catch (_) {}
    return 'http://localhost:8765/assets/';
  })();

  var ROCK_MESH = {
    url: ASSETS_ROOT + 'rock/rock_mesh.json',
    albedo: ASSETS_ROOT + 'rock/8bit_T_Rock_Albedo_1K.png',
    normal: ASSETS_ROOT + 'rock/8bit_T_Rock_Normal_1K_LOD3.png',
    roughness: ASSETS_ROOT + 'rock/8bit_T_Rock_Roughness_1K.png',
    ao: ASSETS_ROOT + 'rock/8bit_T_Rock_AO_1K.png',
    defaultPitch: 0.14,
    scale: 1.0
  };

  var PEACH_MESH = {
    url: ASSETS_ROOT + 'peach/peach_mesh.json',
    albedo: ASSETS_ROOT + 'peach/peach_albedo_1k.png',
    normal: ASSETS_ROOT + 'peach/peach_normal_1k.png',
    roughness: ASSETS_ROOT + 'peach/peach_roughness_1k.png',
    ao: ASSETS_ROOT + 'peach/peach_ao_1k.png',
    defaultPitch: -0.54,
    scale: 0.78
  };

  var BUILTIN = [
    {
      id: 'ast-004',
      title: '风化砂岩巨石',
      stage: 'scan',
      source: 'scan',
      category: 'nature',
      tags: { style: ['写实自然', '峡谷岩体'], material: ['沉积砂岩', '哑光'], detail: ['层状风化', '无烘焙光照'] },
      surface: 'rough',
      rough: 0.84,
      metal: 0.0,
      polyCount: '13.8K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.06,
      image: ASSETS_ROOT + 'rock/Rock.jpg',
      renderStyle: 'photo',
      palette: ['#C5A072', '#7E6140', '#231C14'],
      mesh: ROCK_MESH,
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000001000
    },
    {
      id: 'ast-013',
      title: '鲜切水蜜桃',
      stage: 'scan',
      source: 'scan',
      category: 'organic',
      tags: { style: ['写实静物', '影视特写'], material: ['湿润果肉', '光滑'], detail: ['纤维果核', '无烘焙光照'] },
      surface: 'smooth',
      rough: 0.26,
      metal: 0.0,
      polyCount: '36.8K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 0.96,
      image: ASSETS_ROOT + 'peach/Peach.jpg',
      renderStyle: 'photo',
      palette: ['#E9D8A6', '#A82632', '#C58A63'],
      mesh: PEACH_MESH,
      priceCredits: 120,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000002000
    },
    {
      id: 'ast-001',
      title: '卡拉拉大理石柱础',
      stage: 'scan',
      source: 'scan',
      category: 'western',
      tags: { style: ['古典建筑', '欧陆遗迹'], material: ['卡拉拉大理石', '光滑'], detail: ['天然矿脉', '无烘焙光照'] },
      surface: 'smooth',
      rough: 0.28,
      metal: 0.0,
      polyCount: '184K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'OBJ', 'GLB'],
      aspect: 1.12,
      image: '',
      renderStyle: 'romanColumn',
      palette: ['#E5E1D6', '#A49E92', '#2E2C28'],
      mesh: { url: ROCK_MESH.url, tint: [0.92, 0.90, 0.85], rough: 0.28, defaultPitch: 0.16, scale: 0.96 },
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000003000
    },
    {
      id: 'ast-003',
      title: '柱状玄武岩火山崖块',
      stage: 'scan',
      source: 'scan',
      category: 'nature',
      tags: { style: ['写实自然', '火山地貌'], material: ['致密玄武岩', '粗糙'], detail: ['柱状节理', '锐利棱线'] },
      surface: 'rough',
      rough: 0.78,
      metal: 0.0,
      polyCount: '126K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'OBJ', 'GLB'],
      aspect: 1.24,
      image: '',
      renderStyle: 'basaltCols',
      palette: ['#484C53', '#272A30', '#121417'],
      mesh: { url: ROCK_MESH.url, tint: [0.34, 0.36, 0.40], rough: 0.78, defaultPitch: 0.18, scale: 1.0 },
      priceCredits: 160,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000004000
    },
    {
      id: 'ast-008',
      title: '罗马石灰岩科林斯柱头',
      stage: 'scan',
      source: 'scan',
      category: 'western',
      tags: { style: ['欧陆遗迹', '古典石雕'], material: ['多孔石灰岩', '粗糙'], detail: ['卷草雕刻', '残缺断面'] },
      surface: 'rough',
      rough: 0.72,
      metal: 0.0,
      polyCount: '210K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.04,
      image: '',
      renderStyle: 'romanColumn',
      palette: ['#C8C0AF', '#857C6B', '#282520'],
      mesh: { url: ROCK_MESH.url, tint: [0.80, 0.76, 0.68], rough: 0.72, defaultPitch: 0.14, scale: 0.98 },
      priceCredits: 180,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000005000
    },
    {
      id: 'ast-007',
      title: '明清青砖墙段',
      stage: 'scan',
      source: 'creator',
      category: 'oriental',
      tags: { style: ['东方古建', '明清建筑'], material: ['风化青砖', '粗糙'], detail: ['灰缝剥落', '无缝拼接'] },
      surface: 'rough',
      rough: 0.82,
      metal: 0.0,
      polyCount: '158K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.92,
      image: '',
      renderStyle: 'concrete',
      palette: ['#8C8479', '#57524C', '#1F1E1C'],
      mesh: { url: ROCK_MESH.url, tint: [0.58, 0.54, 0.50], rough: 0.82, defaultPitch: 0.12, scale: 0.96 },
      priceCredits: 120,
      owner: 'creator-01',
      isPublic: true,
      history: [],
      createdAt: 1796000006000
    },
    {
      id: 'ast-009',
      title: '汉白玉螭首古建排水兽',
      stage: 'scan',
      source: 'artist',
      category: 'oriental',
      tags: { style: ['东方古建', '宫殿石雕'], material: ['汉白玉', '半哑'], detail: ['云纹浮雕', '雨水侵蚀'] },
      surface: 'satin',
      rough: 0.54,
      metal: 0.0,
      polyCount: '142K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.14,
      image: '',
      renderStyle: 'carvedStone',
      palette: ['#DDD9CE', '#9D978A', '#312F2B'],
      mesh: { url: ROCK_MESH.url, tint: [0.86, 0.84, 0.79], rough: 0.54, defaultPitch: 0.18, scale: 0.95 },
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000007000
    },
    {
      id: 'ast-010',
      title: '商周铜绿饕餮纹方鼎',
      stage: 'scan',
      source: 'artist',
      category: 'oriental',
      tags: { style: ['东方古建', '青铜礼器'], material: ['氧化青铜', '半哑'], detail: ['饕餮纹饰', '铜绿锈蚀'] },
      surface: 'satin',
      rough: 0.46,
      metal: 0.85,
      polyCount: '165K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.08,
      image: '',
      renderStyle: 'bronzeDing',
      palette: ['#53786B', '#6A5B3E', '#19221F'],
      mesh: { url: ROCK_MESH.url, tint: [0.36, 0.52, 0.45], rough: 0.44, defaultPitch: 0.16, scale: 0.94 },
      priceCredits: 180,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000008000
    },
    {
      id: 'ast-014',
      title: '苔藓石灯笼',
      stage: 'ai3d',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '禅意庭院'], material: ['花岗麻石', '粗糙'], detail: ['镂空火袋', '局部青苔'] },
      surface: 'rough',
      rough: 0.76,
      metal: 0.0,
      polyCount: '64K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.26,
      image: '',
      renderStyle: 'lantern',
      palette: ['#7E8077', '#4D6B44', '#1E211D'],
      mesh: { url: ROCK_MESH.url, tint: [0.48, 0.56, 0.44], rough: 0.76, defaultPitch: 0.14, scale: 0.95 },
      priceCredits: 20,
      owner: 'creator-02',
      isPublic: true,
      history: [],
      createdAt: 1796000009000
    },
    {
      id: 'ast-015',
      title: '爆裂钢筋混凝土路障',
      stage: 'ai3d',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '现代战损'], material: ['粗骨料混凝土', '粗糙'], detail: ['裸露钢筋', '爆裂碎茬'] },
      surface: 'rough',
      rough: 0.86,
      metal: 0.18,
      polyCount: '52K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.90,
      image: '',
      renderStyle: 'concrete',
      palette: ['#8B8983', '#524F49', '#1D1D1C'],
      mesh: { url: ROCK_MESH.url, tint: [0.56, 0.55, 0.52], rough: 0.86, defaultPitch: 0.12, scale: 0.96 },
      priceCredits: 20,
      owner: 'creator-03',
      isPublic: true,
      history: [],
      createdAt: 1796000010000
    },
    {
      id: 'ast-016',
      title: '唐代风化青石狮',
      stage: 'concept',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '盛唐石雕'], material: ['青灰花岗岩', '粗糙'], detail: ['局部青苔', '风化剥落'] },
      surface: 'rough',
      rough: 0.78,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.22,
      image: '',
      renderStyle: 'carvedStone',
      palette: ['#8C8B84', '#4B5B43', '#232422'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000011000
    },
    {
      id: 'ast-017',
      title: '宋代官窑开片青瓷破损瓶',
      stage: 'concept',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '宋式器皿'], material: ['冰裂釉瓷', '光滑'], detail: ['冰裂开片', '瓶口断茬'] },
      surface: 'smooth',
      rough: 0.22,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.18,
      image: '',
      renderStyle: 'celadonVase',
      palette: ['#93AEA8', '#526A67', '#1C2322'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000012000
    },
    {
      id: 'ast-018',
      title: '锈蚀铸铁工业接线箱',
      stage: 'concept',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '硬表面道具'], material: ['涂漆铸铁', '半哑'], detail: ['边缘掉漆', '氧化铁锈'] },
      surface: 'satin',
      rough: 0.58,
      metal: 0.78,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.14,
      image: '',
      renderStyle: 'rustBox',
      palette: ['#6E4A39', '#3F474E', '#181A1E'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000013000
    },
    {
      id: 'ast-019',
      title: '氧化黄铜高压蒸汽阀门',
      stage: 'concept',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '机械管线'], material: ['拉丝黄铜', '光滑'], detail: ['手轮磨损', '油污接缝'] },
      surface: 'smooth',
      rough: 0.32,
      metal: 0.90,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.96,
      image: '',
      renderStyle: 'brassValve',
      palette: ['#B79455', '#5C4A2B', '#1C1710'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000014000
    },
    {
      id: 'ast-020',
      title: '湿润冷杉腐木树桩',
      stage: 'concept',
      source: 'ai',
      category: 'nature',
      tags: { style: ['写实自然', '温带雨林'], material: ['裂纹树皮', '粗糙'], detail: ['年轮断截面', '蕨苔附着'] },
      surface: 'rough',
      rough: 0.68,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.10,
      image: '',
      renderStyle: 'mossStump',
      palette: ['#6F543D', '#3E5E35', '#1B1510'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000015000
    },
    {
      id: 'ast-021',
      title: '裂面黑曜石火山矿簇',
      stage: 'concept',
      source: 'ai',
      category: 'nature',
      tags: { style: ['写实自然', '奇幻矿石'], material: ['火山玻璃', '光滑'], detail: ['锋利折面', '镜面断口'] },
      surface: 'smooth',
      rough: 0.14,
      metal: 0.05,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.16,
      image: '',
      renderStyle: 'obsidian',
      palette: ['#2F3542', '#171A21', '#0B0C10'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000016000
    },
    {
      id: 'ast-022',
      title: '哥特式雨蚀石像鬼',
      stage: 'concept',
      source: 'ai',
      category: 'western',
      tags: { style: ['欧陆遗迹', '哥特教堂'], material: ['烟熏灰岩', '粗糙'], detail: ['水渍竖痕', '锐利翼骨'] },
      surface: 'rough',
      rough: 0.80,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.20,
      image: '',
      renderStyle: 'gargoyle',
      palette: ['#696A6E', '#3D3E42', '#17171A'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000017000
    },
    {
      id: 'ast-023',
      title: '裂口红石榴',
      stage: 'concept',
      source: 'ai',
      category: 'organic',
      tags: { style: ['写实静物', '影视特写'], material: ['晶莹果籽', '光滑'], detail: ['革质果皮', '湿润反光'] },
      surface: 'smooth',
      rough: 0.20,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.98,
      image: '',
      renderStyle: 'pomegranate',
      palette: ['#B5383E', '#7F1B26', '#261012'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000018000
    }
  ];

  var STAGE_RANK = { scan: 4, refining: 3, ai3d: 2, making3d: 1, concept: 0 };
  var listeners = [];

  function loadUserMap() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserList(arr) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(arr)); } catch (_) {}
    notify();
  }

  function allItems() {
    var userArr = loadUserMap();
    var byId = {};
    var out = [];
    userArr.forEach(function (u) { byId[u.id] = u; out.push(u); });
    BUILTIN.forEach(function (b) {
      if (!byId[b.id]) out.push(JSON.parse(JSON.stringify(b)));
    });
    return out;
  }

  function notify() {
    var items = allItems();
    listeners.forEach(function (fn) { try { fn(items); } catch (_) {} });
  }

  function get(id) {
    var items = allItems();
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) return items[i];
    }
    return null;
  }

  function upsert(asset) {
    var userArr = loadUserMap();
    var idx = -1;
    for (var i = 0; i < userArr.length; i++) {
      if (userArr[i].id === asset.id) { idx = i; break; }
    }
    var copy = JSON.parse(JSON.stringify(asset));
    if (!copy.createdAt) copy.createdAt = Date.now();
    if (idx >= 0) userArr[idx] = copy;
    else userArr.unshift(copy);
    saveUserList(userArr);
    return copy;
  }

  function advance(id, nextStage, extraPatch) {
    var cur = get(id);
    if (!cur) return null;
    cur.stage = nextStage;
    if (nextStage === 'ai3d') {
      if (!cur.mesh) {
        cur.mesh = {
          url: ROCK_MESH.url,
          tint: hexToRgbNorm((cur.palette && cur.palette[0]) || '#B8B0A2'),
          rough: typeof cur.rough === 'number' ? cur.rough : 0.65,
          defaultPitch: 0.16,
          scale: 0.96
        };
      }
      if (!cur.polyCount || cur.polyCount === '—') cur.polyCount = '68K 面';
      if (!cur.source) cur.source = 'ai';
    } else if (nextStage === 'scan') {
      cur.source = 'artist';
      cur.resolution = '8K PBR';
      cur.polyCount = '148K 面';
      cur.priceCredits = 150;
    }
    if (extraPatch) {
      Object.keys(extraPatch).forEach(function (k) { cur[k] = extraPatch[k]; });
    }
    return upsert(cur);
  }

  function hexToRgbNorm(hex) {
    var h = (hex || '#B8B0A2').replace('#', '');
    if (h.length !== 6) return [0.72, 0.69, 0.64];
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }

  function list(filter) {
    filter = filter || {};
    return allItems().filter(function (it) {
      if (filter.owner && it.owner !== filter.owner) return false;
      if (filter.category && filter.category !== 'all' && it.category !== filter.category) return false;
      if (filter.surface && filter.surface !== 'all' && it.surface !== filter.surface) return false;
      if (filter.has3d === '3d' && !(it.stage === 'scan' || it.stage === 'ai3d' || it.stage === 'refining')) return false;
      if (filter.has3d === 'concept' && it.stage !== 'concept') return false;
      if (filter.stage && filter.stage !== 'all' && it.stage !== filter.stage) return false;
      return true;
    }).sort(function (a, b) {
      var sr = (STAGE_RANK[b.stage] || 0) - (STAGE_RANK[a.stage] || 0);
      if (sr !== 0) return sr;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function search(query, filter) {
    var base = list(filter);
    var q = (query || '').trim().toLowerCase();
    if (!q) return base;
    var tokens = q.split(/[\s,，/]+/).filter(Boolean);
    var scored = [];
    base.forEach(function (it) {
      var tg = it.tags || {};
      var hay = [it.title, it.category].concat(tg.style || [], tg.material || [], tg.detail || []).join(' ').toLowerCase();
      var score = 0;
      tokens.forEach(function (tk) {
        if (hay.indexOf(tk) !== -1) score += 30;
        else {
          var hit = 0;
          for (var i = 0; i < tk.length; i++) if (hay.indexOf(tk[i]) !== -1) hit++;
          if (hit >= Math.max(2, Math.ceil(tk.length * 0.65))) score += 12;
        }
      });
      if (score > 0) scored.push({ it: it, score: score });
    });
    scored.sort(function (a, b) {
      var sr = (STAGE_RANK[b.it.stage] || 0) - (STAGE_RANK[a.it.stage] || 0);
      if (sr !== 0) return sr;
      return b.score - a.score;
    });
    return scored.map(function (x) { return x.it; });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === STORE_KEY) notify();
  });

  window.PBRMAX_STORE = {
    ASSETS_ROOT: ASSETS_ROOT,
    ROCK_MESH: ROCK_MESH,
    PEACH_MESH: PEACH_MESH,
    list: list,
    get: get,
    search: search,
    upsert: upsert,
    advance: advance,
    subscribe: function (fn) { listeners.push(fn); }
  };
})();
