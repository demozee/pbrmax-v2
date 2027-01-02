/* PBRMAX Shared Global 3-Tier Export Preset Store (localStorage['pbrmax.export.v1']) */
(function () {
  if (window.PBRMAX_EXPORT) return;
  var EXPORT_KEY = 'pbrmax.export.v1';

  var BUILTIN_PRESETS = [
    {
      id: 'general', name: '通用标准', tag: '默认',
      desc: '大众 / Blender / C4D 开箱即用',
      meshes: ['LOD0'], res: '4K', fmt: 'PNG', depth: '8bit',
      workflow: 'mr', normal: 'OpenGL',
      maps: ['Albedo', 'Normal', 'Roughness', 'AO']
    },
    {
      id: 'game', name: '游戏实时', tag: 'UE5 / Unity',
      desc: '多级 LOD + DirectX 法线 + ORM',
      meshes: ['LOD0', 'LOD2', 'LOD4'], res: '4K', fmt: 'PNG', depth: '8bit',
      workflow: 'mr', normal: 'DirectX',
      maps: ['Albedo', 'Normal', 'Roughness', 'Metallic', 'AO']
    },
    {
      id: 'vfx', name: '影视特写', tag: 'PRO',
      desc: 'Maya / Houdini 16bit 全通道置换',
      meshes: ['HIGHPOLY', 'LOD0'], res: '8K', fmt: 'EXR', depth: '16bit',
      workflow: 'mr', normal: 'OpenGL',
      maps: ['Albedo', 'Normal', 'Roughness', 'Metallic', 'AO', 'Cavity', 'Displacement']
    },
    {
      id: 'web', name: '轻量快速', tag: 'Web / 移动',
      desc: '低面数单文件，快速预览与展示',
      meshes: ['LOD3'], res: '2K', fmt: 'JPG', depth: '8bit',
      workflow: 'mr', normal: 'OpenGL',
      maps: ['Albedo', 'Normal', 'Roughness']
    }
  ];

  function load() {
    try {
      var raw = localStorage.getItem(EXPORT_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && p.activePresetId) return p;
      }
    } catch (_) {}
    return {
      activePresetId: 'general',
      savedCustom: null,
      draft: JSON.parse(JSON.stringify(BUILTIN_PRESETS[0]))
    };
  }

  function save(es) {
    try { localStorage.setItem(EXPORT_KEY, JSON.stringify(es)); } catch (_) {}
  }

  function estimateMB(cfg) {
    var meshWeights = { ZTOOL: 210, HIGHPOLY: 145, LOD0: 36, LOD1: 18, LOD2: 9, LOD3: 4, LOD4: 2, LOD5: 1 };
    var mMB = 0;
    (cfg.meshes || ['LOD0']).forEach(function (m) { mMB += (meshWeights[m] || 10); });
    var resMap = { '8K': 44, '4K': 16, '2K': 5.5, '1K': 1.8 };
    var fmtMul = cfg.fmt === 'JPG' ? 0.38 : (cfg.fmt === 'EXR' ? 1.65 : 1.0);
    var depMul = cfg.depth === '16bit' ? 1.85 : 1.0;
    var mapCount = (cfg.maps || []).length || 1;
    var tMB = (resMap[cfg.res] || 16) * fmtMul * depMul * mapCount;
    return Math.max(8, Math.round(mMB + tMB));
  }

  function getActive(es) {
    var st = es || load();
    if (st.activePresetId === 'custom' && st.savedCustom) return st.savedCustom;
    return BUILTIN_PRESETS.find(function (x) { return x.id === st.activePresetId; }) || BUILTIN_PRESETS[0];
  }

  function formatSummary(cfg) {
    var c = cfg || getActive();
    var mStr = (c.meshes && c.meshes.length ? c.meshes.join('+') : '仅贴图');
    return mStr + ' · ' + c.res + ' ' + c.fmt + ' ' + c.depth + ' · ' + (c.maps ? c.maps.length : 4) + ' 通道';
  }

  function json(name, data) {
    const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download=name+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function manifest(items, preset, target=null, meta=null){
    const payload = {
      kind:'export-settings',target,preset,
      assets:items.map(it=>({id:it.id,title:it.title||it.name,resolution:it.resolution,maps:it.maps}))
    };
    if (meta && (meta.projectName || meta.certId)) {
      payload.enterpriseLicense = {
        holderName: meta.holderName || '',
        projectName: meta.projectName || '',
        certId: meta.certId || '',
        downloadedAt: new Date().toISOString()
      };
    }
    const prefix = (meta && meta.certId) ? ('PBRMAX-export-' + meta.certId + '-') : 'PBRMAX-export-';
    json(prefix + Date.now(), payload);
  }
  window.PBRMAX_EXPORT = {
    json,manifest,
    KEY: EXPORT_KEY,
    BUILTIN_PRESETS: BUILTIN_PRESETS,
    load: load,
    save: save,
    estimateMB: estimateMB,
    getActive: getActive,
    formatSummary: formatSummary
  };
})();
