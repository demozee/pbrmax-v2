/* PBRMAX V1 Global Cart, Painless License Verification & Certificate Issuer */
(function () {
  if (window.PBRMAX_CHECKOUT) return;
  var CART_PREFIX = 'pbrmax.cart.';
  var OWNED_PREFIX = 'pbrmax.owned.';
  var CERT_KEY = 'pbrmax.certs.v1';
  var PROJ_KEY = 'pbrmax.enterprise.projects.v1';
  var DL_LOG_KEY = 'pbrmax.download.log.v1';
  var directBuyItem = null;
  var cartTab = 'pay';
  var checkoutSelectedProj = '';
  var checkoutProjErr = '';
  var activeModalEscHandler = null;
  var DEFAULT_ENT_PROJECTS = [
    { id: 'proj-tang-ue5', name: '唐代雨后废墟', engine: '', status: 'active', createdAt: '2026-12-08' },
    { id: 'proj-xianxia-ue5', name: '仙侠新项目', engine: '', status: 'active', createdAt: '2026-12-18' }
  ];
  function stripDefaultProjEngine(name) {
    var s = String(name || '');
    if (s === '唐代雨后废墟 · UE5') return '唐代雨后废墟';
    if (s === '仙侠新项目 · UE5') return '仙侠新项目';
    return s;
  }

  function activeAcct() {
    if (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getState) {
      return window.PBRMAX_CREDITS.getState().accountType === 'enterprise' ? 'enterprise' : 'personal';
    }
    try {
      var raw = JSON.parse(localStorage.getItem('pbrmax.credits.v2') || '{}');
      return raw.accountType === 'enterprise' ? 'enterprise' : 'personal';
    } catch (_) { return 'personal'; }
  }
  function cartKey(acct) {
    var mode = acct || activeAcct();
    if (mode === 'enterprise') {
      var mid = 'mem-adm0';
      try {
        var cr = window.PBRMAX_CREDITS;
        if (cr && cr.getCurrentMember) {
          var cm = cr.getCurrentMember();
          if (cm && cm.id) mid = cm.id;
        } else {
          var raw = JSON.parse(localStorage.getItem('pbrmax.credits.v2') || '{}');
          if (raw.enterpriseWorkspace && raw.enterpriseWorkspace.currentMemberId) {
            mid = raw.enterpriseWorkspace.currentMemberId;
          }
        }
      } catch (_) {}
      return CART_PREFIX + 'enterprise.' + mid + '.v1';
    }
    return CART_PREFIX + mode + '.v1';
  }
  function ownedKey(acct) { return OWNED_PREFIX + (acct || activeAcct()) + '.v1'; }

  var DEFAULT_OWNED = {
    personal: [
      { id: 'ast-013', name: '鲜切水蜜桃', image: 'assets/peach/Peach.jpg', priceTier: 's', tierLabel: 'PBRMAX 扫描级', spec: '4K PBR · 36.8K 面', typeZh: '3D模型', certId: '', ownedAt: '2026-12-09 11:05', licenseType: 'personal', projectName: '个人非商业用途' }
    ],
    enterprise: [
      { id: 'ast-004', name: '雕花石灯塔', image: 'assets/lantern_rakszo/lantern.png', priceTier: 's', tierLabel: 'PBRMAX 扫描级', spec: '4K PBR · 120.3K 面', typeZh: '3D模型', certId: 'PBRMAX-CIP-2026-0041', ownedAt: '2026-12-08 14:22', licenseType: 'enterprise', projectName: '唐代雨后废墟' }
    ]
  };

  var DEFAULT_CERTS = [
    {
      id: 'PBRMAX-CIP-2026-0041',
      certScope: 'standard',
      issuedAt: '2026-12-08 14:22',
      issuedTs: Date.now() - 86400000,
      projectEditCount: 0,
      projectLocked: false,
      licenseType: 'enterprise',
      provenance: 'clean_ip',
      holderName: '深空互动娱乐有限公司',
      contact: '91310115MA1K48X92Q',
      projectName: '唐代雨后废墟',
      items: [{ id: 'ast-004', name: '雕花石灯塔', image: 'assets/lantern_rakszo/lantern.png', priceTier: 's', paid: 100, tierLabel: 'PBRMAX 扫描级' }],
      totalPaid: 100,
      hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    }
  ];

  function healSampleImg(src) {
    if (typeof src !== 'string') return '';
    if (/\/(MDCNT34QZK52|MDCNRD7NIP40)\.png$/i.test(src)) return src.replace(/\.png$/i, '.webp');
    return src;
  }
  function healItemList(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.map(function (it) {
      if (!it) return it;
      var cur = it;
      if (it.id === 'ast-004' && (String(it.image || '').indexOf('assets/rock/') !== -1 || String(it.image || '').indexOf('lantern_rakszo/lantern.jpg') !== -1 || it.name === '风化砂岩巨石')) {
        cur = Object.assign({}, it, {
          name: '雕花石灯塔',
          image: 'assets/lantern_rakszo/lantern.png',
          spec: '4K PBR · 120.3K 面'
        });
      }
      if (!cur.image) return cur;
      var fixed = healSampleImg(cur.image);
      return fixed !== cur.image ? Object.assign({}, cur, { image: fixed }) : cur;
    });
  }

  function loadCart(acct) {
    try {
      var key = cartKey(acct);
      var raw = localStorage.getItem(key);
      // One-time migration from legacy shared enterprise cart into first admin's isolated cart
      if (raw === null && key === CART_PREFIX + 'enterprise.mem-adm0.v1') {
        var legacy = localStorage.getItem(CART_PREFIX + 'enterprise.v1');
        if (legacy !== null) {
          localStorage.setItem(key, legacy);
          raw = legacy;
        }
      }
      var arr = JSON.parse(raw || '[]');
      return healItemList(arr);
    } catch (_) { return []; }
  }
  function saveCart(arr, acct) {
    localStorage.setItem(cartKey(acct), JSON.stringify(arr));
    notifyCart(arr.length);
    try { window.dispatchEvent(new CustomEvent('pbrmax:cart-changed', { detail: { count: arr.length, accountType: acct || activeAcct() } })); } catch (_) {}
  }
  function loadOwned(acct) {
    var mode = acct || activeAcct();
    try {
      var raw = localStorage.getItem(ownedKey(mode));
      if (!raw) {
        var init = (DEFAULT_OWNED[mode] || []).slice();
        localStorage.setItem(ownedKey(mode), JSON.stringify(init));
        return init;
      }
      var arr = JSON.parse(raw);
      if (mode === 'enterprise' && Array.isArray(arr)) {
        arr = arr.map(function (it) {
          if (it && it.projectName) {
            var nextP = stripDefaultProjEngine(it.projectName);
            if (nextP !== it.projectName) return Object.assign({}, it, { projectName: nextP });
          }
          return it;
        });
      }
      return healItemList(arr);
    } catch (_) { return (DEFAULT_OWNED[mode] || []).slice(); }
  }
  function saveOwned(arr, acct) {
    var mode = acct || activeAcct();
    localStorage.setItem(ownedKey(mode), JSON.stringify(arr));
    try { window.dispatchEvent(new CustomEvent('pbrmax:owned-changed', { detail: { accountType: mode, items: arr } })); } catch (_) {}
  }
  function recordOwnedItems(items, cert) {
    var mode = cert && cert.licenseType === 'enterprise' ? 'enterprise' : 'personal';
    var list = loadOwned(mode);
    (items || []).forEach(function (it) {
      if (!it || !it.id) return;
      var idx = list.findIndex(function (x) { return x.id === it.id; });
      var entry = {
        id: it.id,
        name: it.name || it.title || it.id,
        image: it.image || '',
        priceTier: it.priceTier || 'l2',
        tierLabel: it.tierLabel || 'PBRMAX 扫描级',
        spec: it.spec || '8K PBR',
        typeZh: it.typeZh || '3D 模型',
        certId: cert ? cert.id : '',
        ownedAt: cert ? cert.issuedAt : nowStr(),
        licenseType: mode,
        projectName: cert ? cert.projectName : ''
      };
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], entry);
      else list.unshift(entry);
    });
    saveOwned(list, mode);
  }
  function isOwned(assetId, acct) {
    if (!assetId) return false;
    return loadOwned(acct).some(function (x) { return x.id === assetId; });
  }
  function notifyCart(cnt) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'pbrmax-cart-updated', count: cnt, accountType: activeAcct() }, '*');
      }
    } catch (_) {}
  }

  function loadCerts(includeAll) {
    var all;
    try {
      var raw = localStorage.getItem(CERT_KEY);
      if (!raw) {
        localStorage.setItem(CERT_KEY, JSON.stringify(DEFAULT_CERTS));
        all = DEFAULT_CERTS.slice();
      } else {
        var arr = JSON.parse(raw);
        all = Array.isArray(arr) ? arr.filter(function (c) { return c && c.id !== 'PBRMAX-BOM-2026-0108'; }) : DEFAULT_CERTS.slice();
        var certMigrated = false;
        all = all.map(function (c) {
          if (!c) return c;
          var nextC = c;
          if (c.projectName) {
            var nextP = stripDefaultProjEngine(c.projectName);
            if (nextP !== c.projectName) {
              certMigrated = true;
              nextC = Object.assign({}, nextC, { projectName: nextP });
            }
          }
          if (Array.isArray(c.items)) {
            var healedItems = healItemList(c.items);
            if (healedItems.some(function (it, idx) { return it !== c.items[idx]; })) {
              certMigrated = true;
              nextC = Object.assign({}, nextC, { items: healedItems });
            }
          }
          return nextC;
        });
        if (certMigrated) {
          try { localStorage.setItem(CERT_KEY, JSON.stringify(all)); } catch (_) {}
        }
      }
    } catch (_) { all = DEFAULT_CERTS.slice(); }
    if (includeAll) return all.filter(function (c) { return c.licenseType === 'enterprise'; });
    if (activeAcct() !== 'enterprise') return [];
    return all.filter(function (c) { return c.licenseType === 'enterprise'; });
  }
  function saveCerts(arr) {
    localStorage.setItem(CERT_KEY, JSON.stringify(arr));
  }

  function emitProjectsChanged() {
    try { window.dispatchEvent(new CustomEvent('pbrmax:projects-changed')); } catch (_) {}
  }

  function loadEnterpriseProjects(opts) {
    var includeArchived = Boolean(opts && opts.includeArchived);
    var list;
    try {
      var raw = localStorage.getItem(PROJ_KEY);
      if (!raw) {
        list = DEFAULT_ENT_PROJECTS.map(function (p) { return Object.assign({}, p); });
        localStorage.setItem(PROJ_KEY, JSON.stringify(list));
      } else {
        var parsed = JSON.parse(raw);
        list = Array.isArray(parsed) ? parsed.filter(function (p) { return p && p.name; }) : DEFAULT_ENT_PROJECTS.map(function (p) { return Object.assign({}, p); });
        var projMigrated = false;
        list = list.map(function (p) {
          var nextP = stripDefaultProjEngine(p.name);
          if (nextP !== p.name) {
            projMigrated = true;
            return Object.assign({}, p, { name: nextP, engine: '' });
          }
          return p;
        });
        if (projMigrated) {
          var seenPm = {};
          list = list.filter(function (p) {
            var k = String(p.name).trim();
            if (seenPm[k]) return false;
            seenPm[k] = true;
            return true;
          });
          try { localStorage.setItem(PROJ_KEY, JSON.stringify(list)); } catch (_) {}
        }
      }
    } catch (_) {
      list = DEFAULT_ENT_PROJECTS.map(function (p) { return Object.assign({}, p); });
    }
    var known = {};
    list.forEach(function (p) { known[String(p.name).trim()] = true; });
    var merged = false;
    loadCerts(true).forEach(function (c) {
      var pn = String((c && c.projectName) || '').trim();
      if (pn && !known[pn]) {
        known[pn] = true;
        list.push({
          id: 'proj-' + fakeHash(pn).slice(0, 8),
          name: pn,
          engine: '',
          status: 'active',
          createdAt: String((c && c.issuedAt) || nowStr()).slice(0, 10)
        });
        merged = true;
      }
    });
    if (merged) {
      try { localStorage.setItem(PROJ_KEY, JSON.stringify(list)); } catch (_) {}
    }
    return includeArchived ? list : list.filter(function (p) { return p.status !== 'archived'; });
  }

  function addEnterpriseProject(input, opts) {
    var name = String(typeof input === 'string' ? input : ((input && input.name) || '')).trim();
    var engine = String((input && typeof input === 'object' && input.engine) || '').trim();
    if (!name) return { ok: false, error: '请输入项目名称' };
    var list = loadEnterpriseProjects({ includeArchived: true });
    var existing = list.find(function (p) { return String(p.name).trim() === name; });
    if (existing) {
      if (existing.status === 'archived') {
        if (!(opts && opts.internal) && activeAcct() === 'enterprise' && window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.canManageProjects && !window.PBRMAX_CREDITS.canManageProjects()) {
          return { ok: false, error: '仅企业空间管理员可恢复已归档项目' };
        }
        existing.status = 'active';
        if (engine) existing.engine = engine;
        localStorage.setItem(PROJ_KEY, JSON.stringify(list));
        emitProjectsChanged();
        return { ok: true, project: existing, reactivated: true };
      }
      return { ok: true, project: existing, existed: true };
    }
    if (!(opts && opts.internal) && activeAcct() === 'enterprise' && window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.canManageProjects && !window.PBRMAX_CREDITS.canManageProjects()) {
      return { ok: false, error: '仅企业空间管理员可新建商用项目' };
    }
    var proj = {
      id: 'proj-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      name: name,
      engine: engine,
      status: 'active',
      createdAt: nowStr().slice(0, 10)
    };
    list.unshift(proj);
    localStorage.setItem(PROJ_KEY, JSON.stringify(list));
    emitProjectsChanged();
    return { ok: true, project: proj };
  }

  function setEnterpriseProjectStatus(idOrName, status) {
    var nextStatus = status === 'archived' ? 'archived' : 'active';
    var key = String(idOrName || '').trim();
    if (!key) return null;
    var list = loadEnterpriseProjects({ includeArchived: true });
    var target = list.find(function (p) { return p.id === key || p.name === key; });
    if (!target) return null;
    target.status = nextStatus;
    localStorage.setItem(PROJ_KEY, JSON.stringify(list));
    emitProjectsChanged();
    return target;
  }

  function getAssetCertificates(assetId) {
    if (!assetId) return [];
    return loadCerts(true).filter(function (c) {
      return c && Array.isArray(c.items) && c.items.some(function (x) { return x && x.id === assetId; });
    });
  }

  function getAssetLicensedProjects(assetId) {
    if (!assetId) return [];
    var seen = {};
    var out = [];
    getAssetCertificates(assetId).forEach(function (c) {
      var pn = String(c.projectName || '').trim();
      if (!pn || seen[pn]) return;
      seen[pn] = true;
      out.push({
        projectName: pn,
        certId: c.id,
        issuedAt: c.issuedAt || '',
        holderName: c.holderName || ''
      });
    });
    return out;
  }

  function getDownloadLogs() {
    try {
      var raw = JSON.parse(localStorage.getItem(DL_LOG_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) { return []; }
  }

  function recordDownloadLog(entry) {
    if (!entry) return null;
    var logs = getDownloadLogs();
    var rec = {
      id: 'dl-' + Date.now().toString(36),
      time: nowStr(),
      assetIds: Array.isArray(entry.assetIds) ? entry.assetIds.slice() : [],
      assetNames: Array.isArray(entry.assetNames) ? entry.assetNames.slice() : [],
      projectName: String(entry.projectName || ''),
      certId: String(entry.certId || ''),
      target: entry.target || 'download'
    };
    logs.unshift(rec);
    try { localStorage.setItem(DL_LOG_KEY, JSON.stringify(logs.slice(0, 100))); } catch (_) {}
    return rec;
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function nowStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function fakeHash(seed) {
    var s = String(seed || Date.now());
    var h = '';
    for (var i = 0; i < 64; i++) {
      h += ((s.charCodeAt(i % s.length) * (i + 17) + i * 31) % 16).toString(16);
    }
    return h;
  }

  function toast(msg) {
    if (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.showToast) {
      window.PBRMAX_CREDITS.showToast(msg);
    }
  }

  function addToCart(item) {
    if (!item || !item.id || isOwned(item.id)) return false;
    var cart = loadCart();
    if (cart.some(function (x) { return x.id === item.id; })) {
      toast('「' + item.name + '」已在购物车中');
      return false;
    }
    var isIp = item.priceTier === 'ip';
    cart.push({
      id: item.id,
      name: item.name,
      image: item.image || '',
      typeZh: item.typeZh || '3D模型',
      priceTier: item.priceTier || 'l2',
      fixedPrice: typeof item.fixedPrice === 'number' ? item.fixedPrice : null,
      noCertificate: Boolean(item.noCertificate),
      tierLabel: item.tierLabel || 'PBRMAX 扫描级',
      provenance: item.tier === 'gen' ? 'ai_assisted' : 'clean_ip',
      spec: item.spec || '8K PBR',
      isDailyFree: !!item.isDailyFree
    });
    saveCart(cart);
    toast(isIp ? ('已加入单独咨询清单：' + item.name) : ('已加入购物车：' + item.name + '（共 ' + cart.length + ' 件）'));
    return true;
  }

  function removeFromCart(id) {
    var cart = loadCart().filter(function (x) { return x.id !== id; });
    saveCart(cart);
    renderDrawer();
  }

  function ensureStyles() {
    if (document.getElementById('pbrmax-co-styles')) return;
    var s = document.createElement('style');
    s.id = 'pbrmax-co-styles';
    s.textContent = [
      '.pco-ov{position:fixed;inset:0;z-index:99985;background:transparent;display:flex;justify-content:flex-end;font-family:"PingFang SC","Geist","Microsoft YaHei",system-ui,sans-serif;color:#FFFFFF;}',
      '.pco-ov button:focus-visible,.pco-ov a:focus-visible,.pco-ov [role="button"]:focus-visible{outline:2px solid #2FB1FF;outline-offset:2px;}',
      '.pco-ov.closing{pointer-events:none;}',
      '.pco-ov.center{z-index:99992;background:rgba(0,0,0,0.72);justify-content:center;align-items:center;padding:24px;}',
      '.pco-drawer{width:100%;max-width:460px;height:100%;background:var(--drawer-bg,#141414);border-left:none;display:flex;flex-direction:column;box-shadow:-20px 0 48px rgba(0,0,0,0.55);transform:translate3d(100%,0,0);will-change:transform;contain:layout paint;transition:transform 220ms cubic-bezier(0.22,1,0.36,1);}',
      '.pco-ov.open .pco-drawer{transform:translate3d(0,0,0);}',
      '.pco-drawer.no-anim{transition:none !important;}',
      '.pco-head{padding:18px 20px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-head-clear{border:none;background:transparent;padding:4px 6px;color:var(--ui-text-muted,rgba(255,255,255,0.50));font-size:12.5px;font-weight:500;cursor:pointer;transition:color 120ms;}',
      '.pco-head-clear:hover{color:var(--ui-text-1,#FFFFFF);}',
      '.pco-head-x{width:34px;height:34px;margin-right:-6px;border-radius:999px;border:none;background:transparent;color:var(--ui-text-secondary,rgba(255,255,255,0.72));display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-head-x:hover{background:var(--ui-tint-10,rgba(255,255,255,0.10));color:var(--ui-text-1,#FFFFFF);}',
      '.pco-body{flex:1;overflow-y:auto;padding:8px 20px 18px;display:flex;flex-direction:column;gap:8px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.08) transparent;}',
      '.pco-body::-webkit-scrollbar,.pco-dlg::-webkit-scrollbar,.pco-modal::-webkit-scrollbar{width:4px;height:4px;}',
      '.pco-body::-webkit-scrollbar-track,.pco-dlg::-webkit-scrollbar-track,.pco-modal::-webkit-scrollbar-track{background:transparent;}',
      '.pco-body::-webkit-scrollbar-thumb,.pco-dlg::-webkit-scrollbar-thumb,.pco-modal::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.08);border-radius:999px;}',
      '.pco-foot{padding:16px 20px 20px;background:var(--drawer-bg,#141414);border-top:1px solid var(--ui-tint-10,rgba(255,255,255,0.10));display:flex;flex-direction:column;gap:12px;}',
      '.pco-card{padding:12px 14px;border-radius:8px;border:1px solid #262626;background:#161616;}',
      '.pco-item-card{padding:8px 10px;border:0;border-radius:12px;background:var(--ui-surface-hover,#1E1E1E);transition:background 120ms;}',
      '.pco-item-card:hover{background:var(--grey-4,#242424);}',
      '.pco-item-rm{width:26px;height:26px;border-radius:8px;color:var(--ui-text-muted,rgba(255,255,255,0.50));font-size:15px;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:0;cursor:pointer;transition:background 120ms,color 120ms;}',
      '.pco-item-rm:hover{background:var(--ui-tint-10,rgba(255,255,255,0.10));color:var(--ui-text-1,#FFFFFF);}',
      '.pco-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-btn{height:36px;padding:0 14px;border-radius:8px;border:1px solid #363636;background:#262626;color:#FFFFFF;font-size:12.5px;font-weight:500;cursor:pointer;transition:background-color 120ms,border-color 120ms,color 120ms;}',
      '.pco-btn:hover{background:#363636;border-color:#484848;}',
      '@keyframes pcoPillSweep{0%{transform:translateX(-125%) skewX(-22deg);opacity:0}20%{opacity:.9}80%{opacity:.9}100%{transform:translateX(260%) skewX(-22deg);opacity:0}}',
      '.pco-btn.primary{position:relative;overflow:hidden;isolation:isolate;background:linear-gradient(96deg,#1B7F69 0%,#1A6EA8 100%);color:#FFFFFF;border:none;border-radius:999px;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,0.18),0 4px 14px rgba(10,32,46,0.34);transition:background 180ms,box-shadow 220ms,transform 180ms;}',
      '.pco-btn.primary::after{content:"";position:absolute;inset:-4px 0;width:44%;pointer-events:none;background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.22) 50%,transparent 100%);transform:translateX(-130%) skewX(-22deg);opacity:0;}',
      '.pco-btn.primary:hover{background:linear-gradient(96deg,#21947B 0%,#2080C0 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.26),0 8px 22px rgba(26,110,168,0.30);transform:translateY(-1px);}',
      '.pco-btn.primary:hover::after{animation:pcoPillSweep 0.78s cubic-bezier(.22,1,.36,1) forwards;}',
      '.pco-btn.pay-lg{height:44px;border-radius:999px;font-size:14.5px;font-weight:600;letter-spacing:0.01em;}',
      '.pco-btn.sm{height:28px;padding:0 10px;font-size:11.5px;}',
      '.pco-in{width:100%;height:42px;padding:0 14px;border-radius:12px;border:1px solid #E4E4E4;background:#F7F7F7;color:#111111;font-size:13.5px;outline:none;transition:border-color 130ms ease,background-color 130ms ease;}',
      '.pco-in:focus{border-color:#2FB1FF;background:#FFFFFF;}',
      '.pco-in::placeholder{color:#8C8C8C;}',
      '.pco-dlg{width:100%;max-width:560px;max-height:min(90vh,780px);overflow-y:auto;border-radius:20px;border:1px solid #E4E4E4;background:#FFFFFF;color:#111111;box-shadow:0 32px 96px rgba(0,0,0,0.56);padding:24px 28px 22px;display:flex;flex-direction:column;gap:16px;}',
      '.pco-dlg>*{flex-shrink:0;}',
      '.pco-dlg-hd{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}',
      '.pco-dlg-title{margin:0;font-size:19px;font-weight:700;color:#111111;letter-spacing:-0.02em;line-height:1.25;}',
      '.pco-dlg-x{width:28px;height:28px;margin:-4px -6px 0 0;border-radius:6px;border:0;background:transparent;color:#767676;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:color 130ms;}',
      '.pco-dlg-x:hover{background:transparent;color:#111111;}',
      '.pco-dlg-asset{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:12px;background:#F7F7F7;border:1px solid #E4E4E4;}',
      '.pco-dlg-thumb{width:48px;height:48px;border-radius:10px;overflow:hidden;background:#161616;flex-shrink:0;display:flex;align-items:center;justify-content:center;}',
      '.pco-dlg-thumb img{width:100%;height:100%;object-fit:contain;padding:3px;display:block;}',
      '.pco-dlg-ameta{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;}',
      '.pco-dlg-aname{font-size:14px;font-weight:600;color:#111111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlg-asub{font-size:12px;color:#666666;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlg-desc{margin:-4px 0 0;font-size:12.5px;color:#666666;line-height:1.65;}',
      '.pco-dlg-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;}',
      '@media(max-width:540px){.pco-dlg-grid2{grid-template-columns:1fr;}}',
      '.pco-dlg-fld{display:flex;flex-direction:column;gap:7px;}',
      '.pco-dlg-lbl{font-size:12.5px;font-weight:600;color:#111111;display:flex;align-items:center;justify-content:space-between;}',
      '.pco-dlg-lbl span.opt{font-weight:400;color:#8C8C8C;font-size:11.5px;}',
      '.pco-dlg-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;border-top:1px solid #E4E4E4;}',
      '.pco-dlg-hint{font-size:11.5px;color:#666666;}',
      '.pco-dlg-btns{display:flex;align-items:center;gap:10px;}',
      '.pco-dlg-cancel{height:38px;padding:0 16px;border-radius:999px;background:transparent;border:none;color:#666666;font-size:13.5px;font-weight:500;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-dlg-cancel:hover{background:#F0F0F0;color:#111111;}',
      '.pco-dlg-sub{height:40px;padding:0 24px;border-radius:999px;font-size:13.5px;}',
      '.pco-dlg .pco-btn.primary,.pco-cert-dlg .pco-btn.primary{background:#111111;color:#FFFFFF;box-shadow:none;transform:none;}',
      '.pco-dlg .pco-btn.primary::after,.pco-cert-dlg .pco-btn.primary::after{display:none;}',
      '.pco-dlg .pco-btn.primary:hover,.pco-cert-dlg .pco-btn.primary:hover{background:#2A2A2A;box-shadow:none;transform:none;}',
      '.pco-dlg .pco-btn.primary:disabled,.pco-cert-dlg .pco-btn.primary:disabled{background:#D4D4D4;color:#8C8C8C;opacity:1;}',
      '.pco-tabs{display:flex;gap:6px;padding:0 20px 10px;}',
      '.pco-tab{flex:1;height:34px;border-radius:8px;border:0;background:var(--ui-surface-hover,#1E1E1E);color:#A1A1A1;font-size:12.5px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background 130ms,color 130ms;}',
      '.pco-tab:hover{background:var(--grey-4,#242424);color:#FFFFFF;}',
      '.pco-tab.active{background:var(--grey-5,#2A2A2A);color:#FFFFFF;font-weight:500;}',
      '.pco-tab-cnt{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;font-variant-numeric:tabular-nums;opacity:0.72;}',
      '.pco-seg{display:inline-flex;padding:2px;border-radius:7px;background:#111111;border:1px solid rgba(255,255,255,0.06);gap:2px;}',
      '.pco-seg button{height:24px;padding:0 10px;border-radius:5px;font-size:11.5px;color:#9A9A9A;border:none;background:none;cursor:pointer;}',
      '.pco-seg button.active{background:#2C2C2C;color:#FFFFFF;font-weight:500;}',
      '.pco-y{color:#FAE319;font-family:"Geist Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums;font-weight:600;}',
      '.pco-modal{width:100%;max-width:600px;max-height:90vh;overflow:auto;border-radius:14px;border:1px solid #363636;background:#141414;box-shadow:0 30px 90px rgba(0,0,0,0.9);}',
      '.pco-cert-box{padding:20px;border-radius:10px;border:1px solid #363636;background:#1A1A1A;display:flex;flex-direction:column;gap:12px;}',
      '.pco-cert-kv{display:grid;grid-template-columns:110px 1fr;gap:8px;font-size:12px;padding:7px 0;border-bottom:1px solid #262626;}',
      '.pco-cert-kv:last-child{border-bottom:none;}',
      '.pco-dlg.is-bom{max-width:680px;}',
      '.pco-bom-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}',
      '.pco-bom-stat{padding:10px 12px;border-radius:10px;background:#F7F7F7;border:1px solid #E4E4E4;min-width:0;}',
      '.pco-bom-sk{font-size:11px;color:#666666;}',
      '.pco-bom-sv{font-family:"Geist Mono",ui-monospace,monospace;font-size:15px;font-weight:700;color:#111111;margin-top:3px;font-variant-numeric:tabular-nums;}',
      '.pco-bom-ss{font-size:11px;color:#767676;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-bom-list{border-radius:12px;background:#FFFFFF;border:1px solid #E4E4E4;overflow:hidden;}',
      '.pco-bom-list-hd{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#F7F7F7;border-bottom:1px solid #E4E4E4;font-size:12px;font-weight:600;color:#333333;}',
      '.pco-bom-rows{max-height:190px;overflow-y:auto;}',
      '.pco-bom-row{display:grid;grid-template-columns:1fr 84px 96px 64px;gap:8px;align-items:center;padding:8px 14px;border-bottom:1px solid #F0F0F0;font-size:12px;color:#333333;}',
      '.pco-bom-row:last-child{border-bottom:0;}',
      '.pco-bom-rname{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#111111;font-weight:500;}',
      '.pco-bom-rid{font-family:"Geist Mono",ui-monospace,monospace;font-size:10.5px;color:#8C8C8C;margin-top:1px;}',
      '.pco-bom-brand{font-size:11px;color:#666666;white-space:nowrap;}',
      '.pco-bom-tag{display:inline-flex;align-items:center;justify-content:center;height:20px;padding:0 7px;border-radius:6px;font-size:10.5px;font-weight:600;white-space:nowrap;}',
      '.pco-bom-tag.clean{background:#EBFAF4;color:#0F7A55;border:1px solid #8DE4C3;}',
      '.pco-bom-tag.ai{background:#F0F0F0;color:#555555;border:1px solid #DCDCDC;}',
      '.pco-bom-paid{font-family:"Geist Mono",ui-monospace,monospace;font-size:11.5px;color:#333333;text-align:right;font-variant-numeric:tabular-nums;}',
      '.pco-bill-sec{border-radius:12px;background:#161616;border:1px solid #262626;padding:12px 14px;display:flex;flex-direction:column;gap:10px;}',
      '.pco-bill-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
      '.pco-bill-tabs{display:inline-flex;gap:3px;padding:2px;border-radius:999px;background:#0F0F0F;border:1px solid #262626;}',
      '.pco-bill-tab{height:24px;padding:0 10px;border-radius:999px;border:0;background:transparent;color:#8E8E8E;font-size:11px;font-weight:500;cursor:pointer;transition:background-color 140ms ease,color 140ms ease;}',
      '.pco-bill-tab:hover{color:#FFFFFF;}',
      '.pco-bill-tab.active{background:#262626;color:#FFFFFF;}',
      '.pco-bill-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;font-size:12px;}',
      '.pco-bill-k{font-size:11px;color:#7C7C7C;}',
      '.pco-bill-v{color:#E4E4E4;margin-top:2px;font-variant-numeric:tabular-nums;word-break:break-all;}',
      '.pco-proj-card-box{margin:4px 20px 14px;padding:15px 16px;border-radius:14px;background:var(--grey-2,#1A1A1A);border:1px solid rgba(85,201,255,0.44);box-shadow:inset 0 1px 0 rgba(85,201,255,0.12);display:flex;flex-direction:column;gap:11px;flex-shrink:0;}',
      '.pco-proj-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.pco-proj-title{display:inline-flex;align-items:center;gap:7px;font-size:13.5px;font-weight:600;color:#FFFFFF;letter-spacing:-0.01em;}',
      '.pco-proj-pills{display:flex;flex-wrap:wrap;gap:7px;max-height:118px;overflow-y:auto;}',
      '.pco-proj-pill{height:34px;padding:0 15px;border-radius:999px;border:none;background:#222222;color:#CCCCCC;font-size:12.5px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:background 130ms,color 130ms;}',
      '.pco-proj-pill:hover:not(:disabled):not(.active){background:#2E2E2E;color:#FFFFFF;}',
      '.pco-proj-pill.active{background:#FFFFFF;color:#000000;font-weight:600;}',
      '.pco-proj-pill:disabled{background:#1A1A1A;color:#5E5E5E;cursor:not-allowed;}',
      '.pco-proj-pill.add{background:#222222;color:#2FB1FF;font-weight:500;}',
      '.pco-proj-pill.add:hover{background:#2E2E2E;color:#55C9FF;}',
      '.pco-proj-err{font-size:11.5px;color:#FE6E6E;line-height:1.4;}',
      '.pco-np-dlg{width:min(480px,94vw);border-radius:20px;border:1px solid #E4E4E4;background:#FFFFFF;color:#111111;box-shadow:0 32px 96px rgba(0,0,0,0.56);display:flex;flex-direction:column;overflow:hidden;}',
      '.pco-np-hd{padding:22px 26px 18px;border-bottom:1px solid #EAEAEA;background:#FFFFFF;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}',
      '.pco-np-kicker{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#0A6EB0;letter-spacing:0.01em;margin-bottom:6px;line-height:1.2;}',
      '.pco-np-title{margin:0;font-size:20px;font-weight:700;color:#111111;letter-spacing:-0.02em;line-height:1.25;}',
      '.pco-np-sub{margin:6px 0 0;font-size:12.5px;color:#666666;line-height:1.55;}',
      '.pco-np-bd{padding:20px 26px 22px;background:#FFFFFF;display:flex;flex-direction:column;gap:8px;}',
      '.pco-np-lbl{font-size:12.5px;font-weight:600;color:#111111;}',
      '.pco-np-in{width:100%;height:42px;padding:0 14px;border-radius:12px;border:1px solid #D4D4D4;background:#FFFFFF;color:#111111;font-size:13.5px;outline:none;transition:border-color 130ms ease;}',
      '.pco-np-in::placeholder{color:#8C8C8C;}',
      '.pco-np-in:focus{border-color:#2FB1FF;}',
      '.pco-np-err{font-size:12px;color:#D92D20;font-weight:500;line-height:1.4;}',
      '.pco-np-ft{padding:15px 26px 18px;border-top:1px solid #EAEAEA;background:#FFFFFF;display:flex;align-items:center;justify-content:flex-end;gap:12px;}',
      '.pco-np-cancel{height:38px;padding:0 16px;border-radius:999px;border:none;background:transparent;color:#666666;font-size:13.5px;font-weight:500;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-np-cancel:hover{background:#F5F5F5;color:#111111;}',
      '.pco-np-submit{height:38px;padding:0 22px;border-radius:999px;border:none;background:#111111;color:#FFFFFF;font-size:13.5px;font-weight:600;cursor:pointer;transition:opacity 130ms;}',
      '.pco-np-submit:hover{opacity:0.86;}',
      '.pco-list-hd{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:2px 4px 2px;}',
      '.pco-list-hd-t{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;color:#8E8E8E;min-width:0;}',
      '.pco-list-hd-dot{width:6px;height:6px;border-radius:50%;background:#2FB1FF;flex-shrink:0;}',
      '.pco-list-hd-proj{color:#FFFFFF;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-list-hd-cnt{font-family:"Geist Mono",ui-monospace,monospace;font-size:11.5px;color:#737373;flex-shrink:0;font-variant-numeric:tabular-nums;}',
      '.pco-list-exp{display:inline-flex;align-items:center;gap:5px;border:none;background:transparent;padding:4px 6px;margin-right:-6px;border-radius:6px;color:#8A8A8A;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:color 120ms,background 120ms;}',
      '.pco-list-exp:hover{color:#FFFFFF;background:rgba(255,255,255,0.06);}',
      '.pco-dlp-sec{display:flex;flex-direction:column;gap:8px;}',
      '.pco-dlp-lbl{font-size:12px;font-weight:600;color:#666666;display:flex;align-items:center;justify-content:space-between;}',
      '.pco-dlp-row{width:100%;padding:12px 14px;border-radius:12px;background:#F7F7F7;border:1px solid #E4E4E4;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;transition:background 130ms,border-color 130ms;}',
      '.pco-dlp-row.is-pick{cursor:pointer;}',
      '.pco-dlp-row.is-pick:hover{background:#F0F0F0;}',
      '.pco-dlp-row.active{background:#EEF8FF;border-color:#0A6EB0;}',
      '.pco-dlp-l{display:flex;align-items:center;gap:10px;min-width:0;flex:1;}',
      '.pco-dlp-rad{width:16px;height:16px;border-radius:50%;border:1.5px solid #BDBDBD;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;}',
      '.pco-dlp-row.active .pco-dlp-rad{border-color:#0A6EB0;}',
      '.pco-dlp-row.active .pco-dlp-rad::after{content:"";width:8px;height:8px;border-radius:50%;background:#0A6EB0;}',
      '.pco-dlp-name{font-size:13.5px;font-weight:600;color:#111111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlp-meta{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;color:#666666;margin-top:2px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlp-tag{font-size:11px;font-weight:600;color:#0A6EB0;white-space:nowrap;flex-shrink:0;}',
      '.pco-dlp-tag.off{color:#8C8C8C;}',
      '.pco-drawer .pco-dlp-addbtn{height:30px;padding:0 12px;border-radius:999px;border:none;background:#262626;color:#FFFFFF;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:background 130ms;}',
      '.pco-drawer .pco-dlp-addbtn:hover{background:#343434;}',
      '.pco-dlg .pco-dlp-addbtn{height:30px;padding:0 13px;border-radius:999px;border:1px solid #D4D4D4;background:#FFFFFF;color:#111111;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:background 130ms,border-color 130ms;}',
      '.pco-dlg .pco-dlp-addbtn:hover{background:#F0F0F0;border-color:#B8B8B8;}',
      '.pco-dlp-newlink{height:34px;padding:0 12px;border-radius:999px;border:none;background:transparent;color:#0A6EB0;font-size:12.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:background 130ms;}',
      '.pco-dlp-newlink:hover{background:#EEF8FF;}',
      '.pco-dlp-cancel{height:38px;padding:0 18px;border-radius:999px;border:none;background:#F0F0F0;color:#333333;font-size:13px;font-weight:500;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-dlp-cancel:hover{background:#E4E4E4;color:#111111;}',
      '.pco-btn.primary:disabled{opacity:0.42;cursor:not-allowed;transform:none;box-shadow:none;}',
      '.pco-cert-dlg{width:100%;max-width:600px;max-height:min(90vh,800px);overflow-y:auto;border-radius:20px;border:1px solid #E4E4E4;background:#FFFFFF;color:#111111;box-shadow:0 32px 96px rgba(0,0,0,0.56);padding:26px 30px 22px;display:flex;flex-direction:column;gap:18px;}',
      '.pco-cert-dlg>*{flex-shrink:0;}',
      '.pco-cert-kicker{display:inline-flex;align-items:center;gap:7px;font-size:11.5px;font-weight:600;color:#0A6EB0;letter-spacing:0.02em;margin-bottom:6px;}',
      '.pco-cert-badge{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;background:#EBFAF4;border:1px solid #8DE4C3;color:#0F7A55;font-size:10.5px;font-weight:600;}',
      '.pco-cert-asset{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:12px;background:#F7F7F7;border:1px solid #E4E4E4;}',
      '.pco-cert-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 24px;padding:2px 0;}',
      '@media(max-width:520px){.pco-cert-grid{grid-template-columns:1fr;}}',
      '.pco-cert-f{display:flex;flex-direction:column;gap:4px;min-width:0;}',
      '.pco-cert-f.full{grid-column:1 / -1;}',
      '.pco-cert-k{font-size:11.5px;color:#767676;}',
      '.pco-cert-v{font-size:13.5px;font-weight:600;color:#111111;line-height:1.45;word-break:break-word;}',
      '.pco-cert-v.mono{font-family:"Geist Mono",ui-monospace,monospace;font-size:12.5px;font-variant-numeric:tabular-nums;}',
      '.pco-cert-v.hash{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;color:#555555;font-weight:400;background:#F7F7F7;border:1px solid #EAEAEA;border-radius:8px;padding:8px 11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-cert-terms{padding-top:16px;border-top:1px solid #E4E4E4;display:flex;flex-direction:column;gap:10px;}',
      '.pco-cert-term{display:flex;align-items:flex-start;gap:9px;font-size:12.5px;line-height:1.65;color:#555555;}',
      '.pco-cert-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;border-top:1px solid #E4E4E4;}',
      '.pco-exp-wrap{position:relative;flex-shrink:0;}',
      '.pco-exp-menu{position:absolute;top:calc(100% + 6px);right:0;z-index:40;min-width:176px;padding:4px;border-radius:10px;background:#1E1E1E;border:1px solid rgba(255,255,255,0.12);box-shadow:0 12px 32px rgba(0,0,0,0.65);display:none;flex-direction:column;gap:2px;}',
      '.pco-exp-menu.open{display:flex;}',
      '.pco-exp-item{height:32px;padding:0 10px;border-radius:7px;border:0;background:transparent;color:#E4E4E4;font-size:12px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:8px;white-space:nowrap;text-align:left;transition:background-color 120ms ease,color 120ms ease;}',
      '.pco-exp-item:hover{background:rgba(255,255,255,0.08);color:#FFFFFF;}'
    ].join('');
    document.head.appendChild(s);
  }

  function notifyDrawer(isOpen) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'pbrmax-drawer-state', open: Boolean(isOpen) }, '*');
      }
    } catch (_) {}
  }

  function notifyModal(isOpen) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'pbrmax-co-modal-state', open: Boolean(isOpen) }, '*');
      }
    } catch (_) {}
  }

  function resetCheckoutProjState() {
    checkoutSelectedProj = '';
    checkoutProjErr = '';
  }

  var drawerCloseTimer = null;
  function closeDrawer(silent, instant) {
    var isSilent = silent === true;
    directBuyItem = null;
    resetCheckoutProjState();
    if (!isSilent) notifyDrawer(false);
    if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
    var el = document.getElementById('pbrmax-co-drawer-ov');
    if (!el) return;
    if (instant) {
      el.remove();
      return;
    }
    var dr = el.querySelector('.pco-drawer');
    if (dr) dr.classList.remove('no-anim');
    el.classList.add('closing');
    el.classList.remove('open');
    var finishClose = function () {
      if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
      if (el.isConnected && el.classList.contains('closing')) el.remove();
    };
    if (dr) {
      var onEnd = function (e) {
        if (e.target !== dr || e.propertyName !== 'transform') return;
        dr.removeEventListener('transitionend', onEnd);
        finishClose();
      };
      dr.addEventListener('transitionend', onEnd);
    }
    drawerCloseTimer = setTimeout(finishClose, 260);
  }

  function closeModal() {
    var el = document.getElementById('pbrmax-co-modal-ov');
    if (el) el.remove();
    notifyModal(false);
  }

  function handleGlobalEsc(e) {
    if (e.key !== 'Escape') return;
    var modalOv = document.getElementById('pbrmax-co-modal-ov');
    if (modalOv) {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
      return;
    }
    var drawerOv = document.getElementById('pbrmax-co-drawer-ov');
    if (drawerOv && !drawerOv.classList.contains('closing')) {
      e.preventDefault();
      e.stopPropagation();
      closeDrawer(false, false);
    }
  }
  document.addEventListener('keydown', handleGlobalEsc, true);

  function openNewProjectModal(opts) {
    if (activeAcct() === 'enterprise' && window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.canManageProjects && !window.PBRMAX_CREDITS.canManageProjects()) {
      toast('仅企业空间管理员可新建商用项目');
      return;
    }
    ensureStyles();
    closeModal();
    var shieldSvg = '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0"><defs><linearGradient id="pco-np-shd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#55C9FF"/><stop offset="100%" stop-color="#1594E8"/></linearGradient></defs><path d="M12 2L4.2 5.4v5.7c0 5.1 3.3 9.8 7.8 10.9 4.5-1.1 7.8-5.8 7.8-10.9V5.4L12 2z" fill="url(#pco-np-shd)"/></svg>';
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'pco-np-title');
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-np-dlg">' +
      '<div class="pco-np-hd">' +
        '<div>' +
          '<div class="pco-np-kicker">' + shieldSvg + '<span>企业项目管理</span></div>' +
          '<h2 class="pco-np-title" id="pco-np-title">新增商用项目</h2>' +
          '<p class="pco-np-sub">新增项目免审核，创建后即可在结账或跨项目购买授权时绑定；已签发电子授权书的历史项目仍受锁定保护。</p>' +
        '</div>' +
        '<button type="button" class="pco-dlg-x" id="pco-np-close" aria-label="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
      '<form id="pco-np-form" style="margin:0;display:flex;flex-direction:column">' +
        '<div class="pco-np-bd">' +
          '<label class="pco-np-lbl" for="pco-np-name">项目名称 *</label>' +
          '<input id="pco-np-name" class="pco-np-in" type="text" maxlength="48" placeholder="例如：赛博古城" autocomplete="off" />' +
          '<div id="pco-np-err" class="pco-np-err" hidden></div>' +
        '</div>' +
        '<div class="pco-np-ft">' +
          '<button type="button" class="pco-np-cancel" id="pco-np-cancel">取消</button>' +
          '<button type="submit" class="pco-np-submit">创建项目</button>' +
        '</div>' +
      '</form>' +
    '</div>';
    document.body.appendChild(ov);
    notifyModal(true);
    var inp = ov.querySelector('#pco-np-name');
    var err = ov.querySelector('#pco-np-err');
    var form = ov.querySelector('#pco-np-form');
    ov.querySelector('#pco-np-close').onclick = closeModal;
    ov.querySelector('#pco-np-cancel').onclick = closeModal;
    if (inp) {
      inp.oninput = function () {
        if (err) { err.hidden = true; err.textContent = ''; }
      };
      setTimeout(function () { inp.focus(); }, 30);
    }
    if (form) {
      form.onsubmit = function (e) {
        e.preventDefault();
        var val = String((inp && inp.value) || '').trim();
        if (!val) {
          if (err) { err.textContent = '请输入项目名称'; err.hidden = false; }
          if (inp) inp.focus();
          return;
        }
        var res = addEnterpriseProject({ name: val });
        if (!res.ok) {
          if (err) { err.textContent = res.error || '创建失败'; err.hidden = false; }
          if (inp) inp.focus();
          return;
        }
        closeModal();
        if (opts && typeof opts.onCreated === 'function') {
          opts.onCreated(res);
        } else {
          toast(res.existed ? ('已选择已有项目「' + res.project.name + '」') : ('已新增商用项目「' + res.project.name + '」'));
        }
      };
    }
  }

  function openCart(preserveDirect, instant, silent) {
    ensureStyles();
    if (!preserveDirect) {
      directBuyItem = null;
      resetCheckoutProjState();
    }
    if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
    var ov = document.getElementById('pbrmax-co-drawer-ov');
    var alreadyOpen = Boolean(ov && ov.classList.contains('open'));
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pbrmax-co-drawer-ov';
      ov.className = 'pco-ov';
      ov.addEventListener('click', function (e) { if (e.target === ov) closeDrawer(false, false); });
      ov.innerHTML = '<div class="pco-drawer' + (instant ? ' no-anim' : '') + '" id="pbrmax-co-drawer" role="dialog" aria-modal="true" aria-label="购物车与结算"></div>';
      document.body.appendChild(ov);
    } else {
      ov.classList.remove('closing');
    }
    var dr = ov.querySelector('.pco-drawer');
    if (instant) {
      if (dr) dr.classList.add('no-anim');
      ov.classList.add('open');
      void ov.offsetWidth;
      if (dr) dr.classList.remove('no-anim');
    } else if (!alreadyOpen) {
      if (dr) dr.classList.remove('no-anim');
      void ov.offsetWidth;
      ov.classList.add('open');
    }
    if (!silent) notifyDrawer(true);
    renderDrawer();
  }

  function buyNow(item, opts) {
    if (!item) return;
    if (item.priceTier === 'ip') { openIpInquiry(item); return; }
    var isAddProj = Boolean(opts && opts.additionalProject);
    var presetProj = String((opts && opts.presetProject) || '').trim();
    var createNew = Boolean(opts && opts.createNewProject);
    var crApi = window.PBRMAX_CREDITS;
    var crStNow = crApi && crApi.getState ? crApi.getState() : null;
    var isEntNow = Boolean(crStNow && crStNow.accountType === 'enterprise');
    if (isEntNow && crApi && crApi.canPurchaseInEnterprise && !crApi.canPurchaseInEnterprise()) {
      toast('当前账号未开启直接扣分采购权限，请加入购物车并导出清单发给管理员');
      return;
    }
    if (createNew) {
      if (isEntNow && crApi && crApi.canManageProjects && !crApi.canManageProjects()) {
        toast('仅企业空间管理员可新建商用项目');
        return;
      }
      openNewProjectModal({
        onCreated: function (res) {
          toast(res.existed ? ('已选择已有项目「' + res.project.name + '」') : ('已新增商用项目「' + res.project.name + '」'));
          buyNow(item, { additionalProject: isAddProj, presetProject: res.project.name });
        }
      });
      return;
    }
    resetCheckoutProjState();
    if (presetProj) checkoutSelectedProj = presetProj;
    directBuyItem = {
      id: item.id,
      name: item.name,
      image: item.image || '',
      typeZh: item.typeZh || '3D 模型',
      priceTier: item.priceTier || 'l2',
      fixedPrice: typeof item.fixedPrice === 'number' ? item.fixedPrice : null,
      noCertificate: Boolean(item.noCertificate),
      tierLabel: item.tierLabel || 'PBRMAX 扫描级',
      provenance: item.tier === 'gen' ? 'ai_assisted' : 'clean_ip',
      spec: item.spec || '8K PBR',
      isDailyFree: !!item.isDailyFree,
      _additionalProject: isAddProj,
      _presetProject: presetProj,
      _createNewProject: false
    };
    openCart(true);
  }

  function calcTotals(items, st) {
    var isEnt = st.accountType === 'enterprise';
    var subtotal = 0;
    var pricedItems = items.map(function (it) {
      var unit = typeof it.fixedPrice === 'number'
        ? it.fixedPrice
        : window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, st.accountType);
      if (it.isDailyFree && !isEnt && typeof it.fixedPrice !== 'number') unit = 0;
      subtotal += (unit || 0);
      return Object.assign({}, it, { unitPrice: unit || 0 });
    });
    return {items:pricedItems,finalTotal:subtotal};
  }

  function quoteKey(items, state) {
    return JSON.stringify([state.accountType,state.enterpriseProfile?.activeProject,state.balance,
      items.map(x=>[x.id,x.priceTier,x.unitPrice])]);
  }

  function renderDrawer() {
    var box = document.getElementById('pbrmax-co-drawer');
    if (!box || !window.PBRMAX_CREDITS) return;
    var st = window.PBRMAX_CREDITS.getState();
    var isEnt = st.accountType === 'enterprise';
    var crApi = window.PBRMAX_CREDITS;
    var canPurchase = !isEnt || !crApi.canPurchaseInEnterprise || crApi.canPurchaseInEnterprise();
    var canManageProj = !isEnt || !crApi.canManageProjects || crApi.canManageProjects();
    var canTopup = !isEnt || !crApi.canTopupOrInvoice || crApi.canTopupOrInvoice();
    var isDirect = Boolean(directBuyItem);
    var cart = isDirect ? [directBuyItem] : loadCart();
    var payItems = cart.filter(function (x) { return x.priceTier !== 'ip'; });
    var inqItems = cart.filter(function (x) { return x.priceTier === 'ip'; });
    if (isDirect) {
      cartTab = directBuyItem.priceTier === 'ip' ? 'inquiry' : 'pay';
    } else {
      if (cartTab === 'pay' && !payItems.length && inqItems.length) cartTab = 'inquiry';
      else if (cartTab === 'inquiry' && !inqItems.length && payItems.length) cartTab = 'pay';
    }
    var showTabs = !isDirect && inqItems.length > 0;
    var activeList = cartTab === 'inquiry' ? inqItems : payItems;
    var calc = calcTotals(payItems, st);

    var isAddProjDirect = Boolean(isDirect && directBuyItem && directBuyItem._additionalProject);
    var headerHtml = '<div class="pco-head">' +
      '<div style="font-size:16px;font-weight:600;color:var(--ui-text-1,#FFFFFF);display:flex;align-items:center;gap:8px">' + (isDirect ? (isAddProjDirect ? '为其他项目购买授权' : '确认结算') : '购物车') + (cart.length ? (' <span style="font-family:Geist Mono,monospace;font-size:13px;color:var(--ui-text-muted,rgba(255,255,255,0.50));font-weight:500">' + cart.length + '</span>') : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px">' +
        (!isDirect && activeList.length ? '<button type="button" class="pco-head-clear" id="pco-clear">清空</button>' : '') +
        '<button type="button" class="pco-head-x" id="pco-close" aria-label="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
    '</div>';

    var tabsHtml = showTabs
      ? '<div class="pco-tabs" role="tablist">' +
          '<button type="button" class="pco-tab' + (cartTab === 'pay' ? ' active' : '') + '" data-pco-tab="pay" role="tab">积分结算 <span class="pco-tab-cnt">' + payItems.length + '</span></button>' +
          '<button type="button" class="pco-tab' + (cartTab === 'inquiry' ? ' active' : '') + '" data-pco-tab="inquiry" role="tab">单独咨询 <span class="pco-tab-cnt">' + inqItems.length + '</span></button>' +
        '</div>'
      : '';

    function renderItemCard(it, isInq) {
      var imgSrc = healSampleImg(it.image || '');
      var thumb = imgSrc
        ? '<img src="' + imgSrc + '" alt="' + it.name + '" style="width:100%;height:100%;object-fit:contain;padding:3px;display:block" onerror="this.style.display=\'none\'"/>'
        : '<span style="color:#666;font-size:11px">3D</span>';
      var typeSub = isInq
        ? (it.typeZh || 'IP 典藏')
        : (it.noCertificate
          ? ((it.typeZh || '3D模型') + ' · 含 AI · 无电子授权书')
          : ((it.typeZh || '3D模型') + (it.isDailyFree && !isEnt ? ' · 限免' : '')));
      var priceTag = isInq
        ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">单独咨询</span>'
        : (it.unitPrice === 0 ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">' + (it.noCertificate ? '免费' : '限免') + '</span>' : ('<span class="pco-y">' + it.unitPrice + ' 积分</span>'));
      return '<div class="pco-item-card">' +
        '<div class="pco-row" style="gap:12px">' +
          '<div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">' +
            '<div style="width:48px;height:48px;border-radius:8px;background:var(--drawer-bg,#141414);overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center">' + thumb + '</div>' +
            '<div style="min-width:0;flex:1">' +
              '<div style="font-size:13.5px;font-weight:500;color:var(--ui-text-1,#FFFFFF);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + it.name + '</div>' +
              '<div style="font-size:11.5px;color:var(--ui-text-muted,rgba(255,255,255,0.50));margin-top:2px">' + typeSub + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0">' +
            priceTag +
            (!isDirect ? '<button type="button" class="pco-item-rm" data-pco-rm="' + it.id + '" title="移除" aria-label="移除">×</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var shortFall = Math.max(0, calc.finalTotal - st.balance);
    var remainBal = Math.max(0, st.balance - calc.finalTotal);
    var freeCnt = calc.items.filter(function (x) { return x.unitPrice === 0; }).length;
    var projFieldHtml = '';
    var needsEntProj = cartTab === 'pay' && isEnt && payItems.some(function (x) { return !x.noCertificate; });
    if (needsEntProj) {
      var certEligibleIds = payItems.filter(function (x) { return !x.noCertificate; }).map(function (x) { return x.id; });
      var allEntCerts = loadCerts(true);
      var activeProjs = loadEnterpriseProjects({ includeArchived: false });
      function projectHasConflict(projName) {
        return allEntCerts.find(function (c) {
          return c && c.projectName === projName && Array.isArray(c.items) && c.items.some(function (it) { return certEligibleIds.indexOf(it.id) !== -1; });
        });
      }
      var availProjs = activeProjs.filter(function (p) { return !projectHasConflict(p.name); });
      var noAvailForMember = !canManageProj && availProjs.length === 0;
      if (checkoutSelectedProj && (!activeProjs.some(function (p) { return p.name === checkoutSelectedProj; }) || projectHasConflict(checkoutSelectedProj))) {
        checkoutSelectedProj = '';
      }
      if (!checkoutSelectedProj && availProjs.length) {
        checkoutSelectedProj = availProjs[0].name;
      }
      var shieldSvg = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0"><defs><linearGradient id="pco-ent-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#55C9FF"/><stop offset="100%" stop-color="#1594E8"/></linearGradient></defs><path d="M12 2L4.2 5.4v5.7c0 5.1 3.3 9.8 7.8 10.9 4.5-1.1 7.8-5.8 7.8-10.9V5.4L12 2z" fill="url(#pco-ent-sh)"/></svg>';
      projFieldHtml = '<div class="pco-proj-card-box">' +
        '<div class="pco-proj-hd">' +
          '<span class="pco-proj-title">' + shieldSvg + (isAddProjDirect ? '购买授权归属项目' : '授权归属项目') + '<span style="color:#2FB1FF">*</span></span>' +
          (isAddProjDirect
            ? '<span style="font-size:11px;padding:2px 9px;border-radius:999px;background:rgba(47,177,255,0.12);color:#55C9FF;font-weight:500">跨项目购入</span>'
            : '<span style="font-size:11.5px;color:#848484">授权书将绑定此项目</span>') +
        '</div>' +
        '<div class="pco-proj-pills">' +
          activeProjs.map(function (p) {
            var conflict = Boolean(projectHasConflict(p.name));
            var isAct = checkoutSelectedProj === p.name;
            return '<button type="button" class="pco-proj-pill' + (isAct ? ' active' : '') + '" data-pco-pick-proj="' + escHtml(p.name) + '"' + (conflict ? ' disabled title="该项目已拥有当前资产授权"' : '') + '>' +
              escHtml(p.name) + (conflict ? ' · 已授权' : '') +
            '</button>';
          }).join('') +
          (canManageProj ? '<button type="button" class="pco-proj-pill add" id="pco-toggle-new-proj">＋ 新建项目</button>' : '') +
        '</div>' +
        (noAvailForMember
          ? '<div class="pco-proj-err" id="pco-proj-err">' + (activeProjs.length ? '当前资产在所有活跃项目中均已获得授权，如需为新项目购入请联系企业管理员新建项目。' : '当前暂无可选商用项目，请联系企业管理员新建项目后再采购。') + '</div>'
          : (checkoutProjErr ? '<div class="pco-proj-err" id="pco-proj-err">' + escHtml(checkoutProjErr) + '</div>' : '<div class="pco-proj-err" id="pco-proj-err" hidden></div>')) +
        '<div style="font-size:11px;color:#7C7C7C;line-height:1.45">签发后即锁定项目归属；若用于其他项目，需另行购买该项目的商用授权。</div>' +
      '</div>';
    }

    var bodyHtml = '';
    if (!cart.length) {
      bodyHtml = '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">购物车暂无资产</div>';
    } else if (cartTab === 'inquiry') {
      bodyHtml = inqItems.length
        ? '<div style="display:flex;flex-direction:column;gap:8px">' + inqItems.map(function (it) { return renderItemCard(it, true); }).join('') + '</div>'
        : '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">暂无待咨询资产</div>';
    } else if (calc.items.length) {
      var listHdHtml = '';
      var expBtnHtml = isEnt
        ? '<div class="pco-exp-wrap">' +
            '<button type="button" class="pco-list-exp" id="pco-export-quote" aria-haspopup="menu" aria-expanded="false">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>' +
              '<span>导出清单</span>' +
            '</button>' +
            '<div class="pco-exp-menu" id="pco-exp-menu" role="menu">' +
              '<button type="button" class="pco-exp-item" id="pco-exp-copy" role="menuitem">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
                '<span>复制 Markdown</span>' +
              '</button>' +
              '<button type="button" class="pco-exp-item" id="pco-exp-dl" role="menuitem">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>' +
                '<span>下载 .md 文件</span>' +
              '</button>' +
            '</div>' +
          '</div>'
        : '';
      if (needsEntProj) {
        var projDisplay = checkoutSelectedProj || '待选项目';
        listHdHtml = '<div class="pco-list-hd">' +
          '<div class="pco-list-hd-t">' +
            '<span class="pco-list-hd-dot"></span>' +
            '<span class="pco-list-hd-proj" id="pco-list-hd-proj">「' + escHtml(projDisplay) + '」</span>' +
            '<span style="flex-shrink:0">待购资产</span>' +
            '<span class="pco-list-hd-cnt">· ' + calc.items.length + ' 件</span>' +
          '</div>' +
          expBtnHtml +
        '</div>';
      } else if (isEnt) {
        listHdHtml = '<div class="pco-list-hd">' +
          '<div class="pco-list-hd-t"><span>待购资产</span><span class="pco-list-hd-cnt">· ' + calc.items.length + ' 件</span></div>' +
          expBtnHtml +
        '</div>';
      }
      bodyHtml = listHdHtml + '<div style="display:flex;flex-direction:column;gap:8px">' + calc.items.map(function (it) { return renderItemCard(it, false); }).join('') + '</div>';
    } else {
      bodyHtml = '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">暂无可直接积分结算的资产</div>';
    }

    var footHtml = '';
    if (cartTab === 'inquiry' && inqItems.length) {
      footHtml = '<div class="pco-foot">' +
        '<div style="display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:#A1A1A1">' +
          '<div class="pco-row"><span>待咨询资产</span><span style="font-family:Geist Mono,monospace;color:#FFFFFF">' + inqItems.length + ' 件</span></div>' +
          '<div style="font-size:11.5px;color:#7A7A7A">IP 重器不支持直接扣分支付，提交后商务按项目统一报价</div>' +
        '</div>' +
        '<button type="button" class="pco-btn primary pay-lg" id="pco-inq-now">提交项目咨询（' + inqItems.length + ' 件）</button>' +
      '</div>';
    } else if (cartTab === 'pay' && payItems.length) {
      if (isEnt && !canPurchase) {
        footHtml = '<div class="pco-foot">' +
          '<div style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#A1A1A1">' +
            '<div class="pco-row"><span>待结算资产（共 ' + payItems.length + ' 件）</span><span class="pco-y">' + calc.finalTotal.toLocaleString('en-US') + ' 积分</span></div>' +
            '<div style="font-size:11.5px;color:#8A8A8A;line-height:1.45">当前账号未开启直接扣分采购权限，请导出采购清单发给管理员结算。</div>' +
          '</div>' +
          '<button type="button" class="pco-btn primary pay-lg" id="pco-foot-exp-dl">导出采购清单（.md）</button>' +
          '<button type="button" class="pco-btn" id="pco-foot-exp-copy" style="width:100%;height:36px;justify-content:center">复制 Markdown 清单</button>' +
        '</div>';
      } else {
        footHtml = '<div class="pco-foot">' +
          '<div style="display:flex;flex-direction:column;gap:7px;font-size:12.5px;color:#8A8A8A">' +
            '<div class="pco-row"><span>当前余额</span><span style="font-family:Geist Mono,monospace;color:#B8B8B8">' + st.balance.toLocaleString('en-US') + ' 积分</span></div>' +
            '<div class="pco-row"><span>本次扣减（共 ' + payItems.length + ' 件' + (freeCnt ? (' · 含限免 ' + freeCnt + ' 件') : '') + '）</span><span class="pco-y">' + (calc.finalTotal > 0 ? ('-' + calc.finalTotal.toLocaleString('en-US')) : '0') + ' 积分</span></div>' +
            '<div class="pco-row" style="padding-top:4px;font-size:13.5px"><span style="color:#FFFFFF;font-weight:600">支付后余额</span><span style="font-family:Geist Mono,monospace;font-weight:600;color:' + (shortFall > 0 ? '#FE6E6E' : '#FFFFFF') + '">' + (shortFall > 0 ? ('还差 ' + shortFall.toLocaleString('en-US') + ' 积分') : (remainBal.toLocaleString('en-US') + ' 积分')) + '</span></div>' +
          '</div>' +
          (shortFall > 0
            ? (canTopup
                ? '<button type="button" class="pco-btn primary pay-lg" id="pco-go-topup">积分不足（还差 ' + shortFall.toLocaleString('en-US') + ' 积分），去充值</button>'
                : '<button type="button" class="pco-btn primary pay-lg" id="pco-foot-exp-dl">积分不足 · 导出清单联系管理员充值</button>')
            : '<button type="button" class="pco-btn primary pay-lg" id="pco-pay-now"' + (needsEntProj && !canManageProj && !checkoutSelectedProj ? ' disabled' : '') + '>' + (calc.finalTotal === 0 ? '免费领取' : ('确认支付 ' + calc.finalTotal.toLocaleString('en-US') + ' 积分')) + '</button>') +
        '</div>';
      }
    }

    box.innerHTML = headerHtml + tabsHtml + projFieldHtml + '<div class="pco-body">' + bodyHtml + '</div>' + footHtml;

    box.querySelector('#pco-close').onclick = function () { closeDrawer(false, false); };
    box.querySelectorAll('[data-pco-tab]').forEach(function (b) {
      b.onclick = function () {
        cartTab = b.getAttribute('data-pco-tab');
        renderDrawer();
      };
    });
    box.querySelectorAll('[data-pco-rm]').forEach(function (b) {
      b.onclick = function () { removeFromCart(b.getAttribute('data-pco-rm')); };
    });
    box.querySelectorAll('[data-pco-pick-proj]').forEach(function (b) {
      b.onclick = function () {
        if (b.disabled) return;
        checkoutSelectedProj = b.getAttribute('data-pco-pick-proj') || '';
        checkoutProjErr = '';
        renderDrawer();
      };
    });
    var toggleNewProjBtn = box.querySelector('#pco-toggle-new-proj');
    if (toggleNewProjBtn) {
      toggleNewProjBtn.onclick = function () {
        openNewProjectModal({
          onCreated: function (res) {
            checkoutSelectedProj = res.project.name;
            checkoutProjErr = '';
            renderDrawer();
            toast(res.existed ? ('已选择已有项目「' + res.project.name + '」') : ('已新增商用项目「' + res.project.name + '」'));
          }
        });
      };
    }
    var topupBtn = box.querySelector('#pco-go-topup');
    if (topupBtn) {
      topupBtn.onclick = function () {
        window.PBRMAX_CREDITS.openModal('topup');
      };
    }
    var footDlBtn = box.querySelector('#pco-foot-exp-dl');
    if (footDlBtn) {
      footDlBtn.onclick = function () {
        var md = buildProcurementMarkdown(payItems, inqItems, st, checkoutSelectedProj);
        var rawProj = String(checkoutSelectedProj || '待选项目').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 32);
        var fname = 'PBRMAX-采购清单-' + rawProj + '-' + dateCompactStr() + '.md';
        try {
          var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = fname;
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        } catch (_) {}
        toast('已导出 Markdown 企业采购清单');
      };
    }
    var footCopyBtn = box.querySelector('#pco-foot-exp-copy');
    if (footCopyBtn) {
      footCopyBtn.onclick = function () {
        var md = buildProcurementMarkdown(payItems, inqItems, st, checkoutSelectedProj);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(md).then(function () { toast('已复制 Markdown 采购清单'); }).catch(function () { toast('复制失败，请使用导出 .md 文件'); });
        } else {
          toast('已复制 Markdown 采购清单');
        }
      };
    }
    var clearBtn = box.querySelector('#pco-clear');
    if (clearBtn) {
      clearBtn.onclick = function () {
        if (showTabs) {
          var keep = cartTab === 'inquiry' ? payItems : inqItems;
          saveCart(keep);
        } else {
          saveCart([]);
        }
        renderDrawer();
      };
    }
    var inqBtn = box.querySelector('#pco-inq-now');
    if (inqBtn) {
      inqBtn.onclick = function () {
        closeDrawer(false, true);
        openIpInquiry(inqItems.slice(), true);
      };
    }

    var quoteBtn = box.querySelector('#pco-export-quote');
    var expMenu = box.querySelector('#pco-exp-menu');
    if (quoteBtn && expMenu) {
      var closeExpMenu = function () {
        expMenu.classList.remove('open');
        quoteBtn.setAttribute('aria-expanded', 'false');
      };
      quoteBtn.onclick = function (e) {
        e.stopPropagation();
        var willOpen = !expMenu.classList.contains('open');
        expMenu.classList.toggle('open', willOpen);
        quoteBtn.setAttribute('aria-expanded', String(willOpen));
      };
      box.addEventListener('click', function (e) {
        if (expMenu.classList.contains('open') && !e.target.closest('.pco-exp-wrap')) {
          closeExpMenu();
        }
      });
      var copyBtn = box.querySelector('#pco-exp-copy');
      if (copyBtn) {
        copyBtn.onclick = function () {
          var md = buildProcurementMarkdown(payItems, inqItems, st, checkoutSelectedProj);
          closeExpMenu();
          var done = function () { toast('已复制 Markdown 采购清单'); };
          var fallbackCopy = function () {
            try {
              var ta = document.createElement('textarea');
              ta.value = md;
              ta.style.position = 'fixed';
              ta.style.opacity = '0';
              document.body.appendChild(ta);
              ta.focus();
              ta.select();
              document.execCommand('copy');
              ta.remove();
              done();
            } catch (_) { toast('复制失败，请使用下载 .md 文件'); }
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(md).then(done).catch(fallbackCopy);
          } else {
            fallbackCopy();
          }
        };
      }
      var dlBtn = box.querySelector('#pco-exp-dl');
      if (dlBtn) {
        dlBtn.onclick = function () {
          var md = buildProcurementMarkdown(payItems, inqItems, st, checkoutSelectedProj);
          closeExpMenu();
          var rawProj = String(checkoutSelectedProj || '待选项目').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 32);
          var fname = 'PBRMAX-采购清单-' + rawProj + '-' + dateCompactStr() + '.md';
          try {
            var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = fname;
            a.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          } catch (_) {}
          toast('已导出 Markdown 企业采购清单');
        };
      }
    }

    var payBtn = box.querySelector('#pco-pay-now');
    if (payBtn) {
      const quoted=quoteKey(calc.items,st);
      payBtn.onclick = async function () {
        if(payBtn.disabled)return;
        payBtn.disabled=true;
        try {
          if(navigator.locks) await navigator.locks.request('pbrmax.checkout',commit);
          else commit();
        } catch (_) {
          toast('未能保存订单，请检查本地存储和积分明细');
        } finally { payBtn.disabled=false; }
      };
      function commit(){
        if(!payBtn.isConnected)return;
        const latest=window.PBRMAX_CREDITS.getState();
        if(latest.accountType!==st.accountType){
          closeDrawer(false, true);toast('空间已切换，请重新确认订单');return;
        }
        if(isEnt && window.PBRMAX_CREDITS.canPurchaseInEnterprise && !window.PBRMAX_CREDITS.canPurchaseInEnterprise()){
          renderDrawer();toast('当前账号未开启直接扣分采购权限，请导出清单联系管理员结算');return;
        }
        const cartNow=loadCart();
        const current=isDirect?[directBuyItem]:cartNow.filter(x=>x.priceTier!=='ip');
        if(!current.length || !current[0] || quoteKey(calcTotals(current,latest).items,latest)!==quoted){
          renderDrawer();toast('订单或余额已变更，请重新确认');return;
        }
        const owned=new Set(loadOwned().map(x=>x.id));
        if(!isAddProjDirect && current.some(x=>owned.has(x.id))){
          saveCart(cartNow.filter(x=>!owned.has(x.id)));
          closeDrawer(false, true);toast('已拥有该资产，无需重复购买');return;
        }
        var certEligibleNow = calc.items.filter(function (x) { return !x.noCertificate; });
        var chosenProj = '';
        if (isEnt && certEligibleNow.length) {
          chosenProj = String(checkoutSelectedProj || '').trim();
          if (!chosenProj) {
            var canNewProj = !window.PBRMAX_CREDITS || !window.PBRMAX_CREDITS.canManageProjects || window.PBRMAX_CREDITS.canManageProjects();
            checkoutProjErr = canNewProj
              ? '请选择或点击「＋ 新建项目」创建本次采购归属的商用项目'
              : '当前暂无可选商用项目，请联系企业管理员新建项目后再采购';
            renderDrawer();
            return;
          }
          var existingCerts = loadCerts(true);
          var dupItem = certEligibleNow.find(function (ci) {
            return existingCerts.some(function (c) {
              return c && c.projectName === chosenProj && Array.isArray(c.items) && c.items.some(function (x) { return x.id === ci.id; });
            });
          });
          if (dupItem) {
            checkoutProjErr = '项目「' + chosenProj + '」已拥有「' + dupItem.name + '」授权，请选择其他项目或新建项目';
            renderDrawer();
            return;
          }
        }
        // Roll back the local demo if a later storage write fails.
        const before=['pbrmax.credits.v2',ownedKey(),CERT_KEY,cartKey(),PROJ_KEY].map(k=>[k,localStorage.getItem(k)]);
        try {
          var spendTitle = isEnt
            ? ('企业采购：' + payItems[0].name + (payItems.length > 1 ? (' 等 ' + payItems.length + ' 件') : '') + (chosenProj ? ('（' + chosenProj + '）') : ''))
            : ('个人采购：' + payItems[0].name + (payItems.length > 1 ? (' 等 ' + payItems.length + ' 件') : ''));
          var ok = window.PBRMAX_CREDITS.spend(calc.finalTotal, spendTitle);
          if (!ok) return;

          var certEligible = certEligibleNow;
          var noCertItems = calc.items.filter(function (x) { return Boolean(x.noCertificate); });

          if (isEnt && certEligible.length) {
            addEnterpriseProject({ name: chosenProj, engine: '' }, { internal: true });
            var ep = latest.enterpriseProfile || {};
            var holderName = ep.company || '深空互动娱乐有限公司';
            var projectName = chosenProj;
            var certPaid = certEligible.reduce(function (s, x) { return s + (x.unitPrice || 0); }, 0);
            var cert = {
              id: 'PBRMAX-CIP-' + crypto.randomUUID().slice(0,12).toUpperCase(),
              issuedAt: nowStr(),
              issuedTs: Date.now(),
              projectEditCount: 0,
              projectLocked: false,
              licenseType: 'enterprise',
              provenance: 'clean_ip',
              holderName: holderName,
              contact: ep.creditCode || '已通过企业资质核验',
              projectName: projectName,
              purchasedBy: (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getCurrentMember) ? window.PBRMAX_CREDITS.getCurrentMember().name : '林蔚',
              items: certEligible.map(function (it) {
                return { id: it.id, name: it.name, image: it.image || '', priceTier: it.priceTier, paid: it.unitPrice, tierLabel: it.tierLabel };
              }),
              totalPaid: certPaid,
              hash: fakeHash(holderName + projectName + Date.now())
            };
            var certs = loadCerts(true);
            certs.unshift(cert);
            saveCerts(certs);
            recordOwnedItems(certEligible, cert);
          } else if (!isEnt && certEligible.length) {
            // 个人版无电子授权书，仅用于个人非商业项目
            recordOwnedItems(certEligible, { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
          }
          if (noCertItems.length) {
            // 含 AI 资产：按现状提供，不签发电子授权书
            recordOwnedItems(noCertItems, { id: '', issuedAt: nowStr(), licenseType: 'ai_as_is', projectName: '含 AI · 按现状使用（无电子授权书）' });
          }

          if (!isDirect) {
            // 仅清空已支付的积分项，保留待咨询的 IP 资产
            saveCart(cartNow.filter(x=>x.priceTier==='ip'));
          } else {
            var remaining = loadCart().filter(function (x) { return x.id !== directBuyItem.id; });
            saveCart(remaining);
          }
        } catch (error) {
          for(const [key,old] of before.reverse()){
            if(old===null)localStorage.removeItem(key);
            else localStorage.setItem(key,old);
          }
          window.PBRMAX_CREDITS.refresh();
          window.dispatchEvent(new CustomEvent('pbrmax:owned-changed'));
          emitProjectsChanged();
          throw error;
        }
        var boundProjToast = chosenProj;
        closeDrawer(false, true);
        var allNoCert = calc.items.every(function (x) { return Boolean(x.noCertificate); });
        toast(allNoCert
          ? ('已获取 ' + calc.items.length + ' 件含 AI 资产（按现状使用，不签发电子授权书），可在「我的资产」查看')
          : (isEnt
            ? ('已购入 ' + calc.items.length + ' 件资产，已绑定至项目「' + boundProjToast + '」并签发电子授权书')
            : ('已购入 ' + calc.items.length + ' 件资产（个人非商业用途），可在「我的资产」查看')));
      }
    }
  }

  function defaultBillingRegions(cert) {
    if (cert && cert.billing && cert.billing.regions) return cert.billing.regions;
    var holder = (cert && cert.holderName) || '深空互动娱乐有限公司';
    var tax = (cert && cert.contact) || '91310115MA1K48X92Q';
    return {
      CN: {
        label: '国内专票 (CN)',
        invoiceType: '增值税专用发票（数电专票）',
        taxIdLabel: '统一社会信用代码',
        taxId: tax,
        entity: holder,
        settlement: '企业积分预存核销 · 支持按月汇总开票'
      },
      US: {
        label: 'US Invoice',
        invoiceType: 'US Commercial Invoice (Digital Asset License)',
        taxIdLabel: 'US EIN / Tax ID',
        taxId: '88-4192034',
        entity: holder,
        settlement: 'Enterprise Credit Ledger · Net-0 Settlement'
      },
      EU: {
        label: 'EU VAT',
        invoiceType: 'EU B2B Commercial Invoice (Reverse Charge Art. 196)',
        taxIdLabel: 'EU VAT ID',
        taxId: 'DE319847261',
        entity: holder,
        settlement: '0% Reverse Charge · Enterprise Credit Ledger'
      },
      JP: {
        label: 'JP 適格請求書',
        invoiceType: '適格請求書（インボイス制度対応）',
        taxIdLabel: '登録番号 (T-Number)',
        taxId: 'T8010401129845',
        entity: holder,
        settlement: '法人クレジット精算 · 消費税込明細発行'
      }
    };
  }

  function resolveCertThumb(cert) {
    var first = (cert && cert.items && cert.items[0]) || null;
    if (first && first.image) return healSampleImg(first.image);
    var id = first && first.id;
    var nm = String((first && first.name) || '').trim();
    var owned = loadOwned('enterprise');
    var om = owned.find(function (x) { return x && ((id && x.id === id) || (nm && x.name === nm)); });
    if (om && om.image) return healSampleImg(om.image);
    var real = (window.PBRMAX_REAL_ASSETS || []);
    var rm = real.find(function (x) { return x && ((id && x.id === id) || (nm && x.title === nm)); });
    if (rm && rm.image) return healSampleImg(rm.image);
    return '';
  }

  function openCertificateModal(cert, justIssued) {
    ensureStyles();
    closeModal();
    var isEnt = cert.licenseType === 'enterprise';
    var isBom = cert.certScope === 'scene_bom' || Boolean(cert.bomSummary);
    var okSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0F7A55" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:3px"><path d="M5 13l4.5 4.5L19 7"/></svg>';
    var noSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#666666" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:3px"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    var shieldSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="ent-shd-cert-hd" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#55C9FF"/><stop offset="100%" stop-color="#1594E8"/></linearGradient></defs><path d="M12 2L20 5.2V11.3C20 16.3 16.58 20.5 12 22C7.42 20.5 4 16.3 4 11.3V5.2L12 2Z" fill="url(#ent-shd-cert-hd)"/></svg>';
    var assetNames = (cert.items || []).map(function (i) { return i.name; }).join('、');
    var firstImg = resolveCertThumb(cert);
    var bomSum = cert.bomSummary || null;
    var cleanCnt = bomSum ? bomSum.cleanScanCount : (cert.items || []).filter(function (i) { return i.provenance !== 'ai_fill'; }).length;
    var aiCnt = bomSum ? bomSum.aiFillCount : (cert.items || []).filter(function (i) { return i.provenance === 'ai_fill'; }).length;
    var totalCnt = bomSum ? bomSum.totalCount : (cert.items ? cert.items.length : 1);

    var titleTxt = justIssued
      ? '电子授权书已签发'
      : (isBom ? '场景级企业商用电子授权书' : (isEnt ? '企业商用电子授权书' : '个人非商业授权凭证'));
    var subTxt = isBom
      ? '单张整包签发 · 覆盖全场景资产明细'
      : (isEnt ? '按绑定项目商用交付 · 永久可查验下载' : '个人学习与作品集使用 · 永久可重新下载');

    var assetBandHtml = isBom
      ? '<div class="pco-bom-stats">' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">场景资产总计</div><div class="pco-bom-sv">' + totalCnt + ' 件</div><div class="pco-bom-ss">' + ((bomSum && bomSum.discountLabel) || '单张整包凭证') + '</div></div>' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">实扫资产</div><div class="pco-bom-sv" style="color:#0F7A55">' + cleanCnt + ' 件</div><div class="pco-bom-ss">' + ((bomSum && bomSum.cleanBreakdown) || 'PBRMAX 资产库') + '</div></div>' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">AI 补差</div><div class="pco-bom-sv">' + aiCnt + ' 件</div><div class="pco-bom-ss">独立标注便于合规披露</div></div>' +
        '</div>' +
        '<div class="pco-bom-list">' +
          '<div class="pco-bom-list-hd"><span>资产明细清单</span><span style="font-family:Geist Mono,monospace;font-size:11px;color:#666666;font-variant-numeric:tabular-nums">实付 ' + cert.totalPaid + ' 积分</span></div>' +
          '<div class="pco-bom-rows">' +
            (cert.items || []).map(function (item) {
              var isAiFill = item.provenance === 'ai_fill';
              return '<div class="pco-bom-row">' +
                '<div style="min-width:0"><div class="pco-bom-rname">' + escHtml(item.name) + '</div><div class="pco-bom-rid">ID: ' + escHtml(item.id) + '</div></div>' +
                '<div class="pco-bom-brand">' + escHtml(item.brand || (isAiFill ? '工坊补差' : 'PBRMAX 资产库')) + '</div>' +
                '<div><span class="pco-bom-tag ' + (isAiFill ? 'ai' : 'clean') + '">' + (isAiFill ? 'AI 补差' : '实扫资产') + '</span></div>' +
                '<div class="pco-bom-paid">' + (item.paid || 0) + ' 积分</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>'
      : '<div class="pco-cert-asset">' +
          '<div class="pco-dlg-thumb">' + (firstImg ? ('<img src="' + escHtml(firstImg) + '" alt="" onerror="this.style.display=\'none\'">') : '<span style="color:#8C8C8C;font-size:11px">3D</span>') + '</div>' +
          '<div class="pco-dlg-ameta">' +
            '<div style="font-size:15px;font-weight:700;color:#111111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtml(assetNames) + '</div>' +
            '<div class="pco-dlg-asub">共 ' + totalCnt + ' 件资产 · 实付 ' + cert.totalPaid + ' 积分 · ' + escHtml(cert.issuedAt) + '</div>' +
          '</div>' +
        '</div>';

    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-cert-dlg"' + (isBom ? ' style="max-width:680px"' : '') + '>' +
      '<div class="pco-dlg-hd" style="align-items:flex-start">' +
        '<div>' +
          (isEnt ? ('<div class="pco-cert-kicker">' + shieldSvg + '<span>PBRMAX · 商业授权凭证</span><span class="pco-cert-badge">已存证生效</span></div>') : '') +
          '<h3 class="pco-dlg-title" style="font-size:20px">' + titleTxt + '</h3>' +
          '<div style="font-size:12.5px;color:#666666;margin-top:4px">' + subTxt + '</div>' +
        '</div>' +
        '<button type="button" class="pco-dlg-x" id="pco-m-close" aria-label="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
      assetBandHtml +
      '<div class="pco-cert-grid">' +
        '<div class="pco-cert-f full"><span class="pco-cert-k">授权书编号</span><span class="pco-cert-v mono">' + escHtml(cert.id) + '</span></div>' +
        '<div class="pco-cert-f"><span class="pco-cert-k">被授权主体</span><span class="pco-cert-v">' + escHtml(cert.holderName) + '</span></div>' +
        '<div class="pco-cert-f"><span class="pco-cert-k">统一社会信用代码</span><span class="pco-cert-v mono">' + escHtml(cert.contact || '—') + '</span></div>' +
        '<div class="pco-cert-f"><span class="pco-cert-k">绑定项目</span><span class="pco-cert-v">' + escHtml(cert.projectName) + '</span></div>' +
        '<div class="pco-cert-f"><span class="pco-cert-k">签发时间</span><span class="pco-cert-v mono">' + escHtml(cert.issuedAt) + '</span></div>' +
        '<div class="pco-cert-f full"><span class="pco-cert-k">存证指纹</span><span class="pco-cert-v hash" title="' + escHtml(cert.hash) + '">' + escHtml(cert.hash) + '</span></div>' +
      '</div>' +
      '<div class="pco-cert-terms">' +
        '<div class="pco-cert-term">' + okSvg + '<span><strong style="color:#111111;font-weight:600">授权范围：</strong>允许在已绑定项目「' + escHtml(cert.projectName) + '」内的游戏、影视、广告、建筑及互动产品中商用交付与二次编辑。</span></div>' +
        '<div class="pco-cert-term">' + noSvg + '<span><strong style="color:#111111;font-weight:600">使用限制：</strong>禁止对原始资产及贴图进行二次转售、公开分发，或将本凭证用于未授权的其他商业项目。</span></div>' +
      '</div>' +
      '<div class="pco-cert-ft">' +
        '<button type="button" class="pco-dlp-cancel" id="pco-copy-id">复制编号</button>' +
        '<div class="pco-dlg-btns">' +
          (justIssued
            ? '<button type="button" class="pco-dlp-cancel" id="pco-go-certs">前往电子授权书</button>'
            : '<button type="button" class="pco-dlp-cancel" id="pco-m-close-ft">关闭</button>') +
          '<button type="button" class="pco-btn primary pco-dlg-sub" id="pco-dl-cert">下载电子授权书</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    notifyModal(true);

    ov.querySelector('#pco-m-close').onclick = closeModal;
    var closeFtBtn = ov.querySelector('#pco-m-close-ft');
    if (closeFtBtn) closeFtBtn.onclick = closeModal;
    var copyIdBtn = ov.querySelector('#pco-copy-id');
    if (copyIdBtn) copyIdBtn.onclick = function () {
      try { navigator.clipboard.writeText(cert.id); } catch (_) {}
      toast('已复制授权书编号：' + cert.id);
    };
    ov.querySelector('#pco-dl-cert').onclick = function () {
      var bomTableHtml = isBom
        ? '<table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:12px"><thead><tr style="border-bottom:1px solid #ddd;text-align:left"><th style="padding:6px 4px">编号</th><th style="padding:6px 4px">资产名称</th><th style="padding:6px 4px">来源</th><th style="padding:6px 4px">类别</th><th style="padding:6px 4px;text-align:right">积分</th></tr></thead><tbody>' +
          (cert.items || []).map(function (item) {
            var isAiFill = item.provenance === 'ai_fill';
            return '<tr style="border-bottom:1px solid #eee"><td style="padding:6px 4px;font-family:monospace">' + escHtml(item.id) + '</td><td style="padding:6px 4px">' + escHtml(item.name) + '</td><td style="padding:6px 4px">' + escHtml(item.brand || 'PBRMAX 资产库') + '</td><td style="padding:6px 4px">' + (isAiFill ? 'AI 补差' : '实扫资产') + '</td><td style="padding:6px 4px;text-align:right">' + (item.paid || 0) + '</td></tr>';
          }).join('') +
          '</tbody></table>'
        : '';
      var htmlDoc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + (isBom ? 'PBRMAX 场景级企业商用电子授权书' : 'PBRMAX 企业商用电子授权书') + ' - ' + escHtml(cert.id) + '<' + '/title>' +
        '<style>body{font-family:-apple-system,"PingFang SC",sans-serif;color:#111;max-width:740px;margin:48px auto;padding:0 24px;line-height:1.7}h1{font-size:22px;margin:0 0 6px}.sub{color:#666;font-size:13px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #e5e5e5}.box{background:#f7f7f7;border-radius:10px;padding:16px 20px;margin:16px 0;font-size:13px}.kv{display:flex;justify-content:space-between;gap:16px;padding:4px 0}<' + '/style><' + '/head><body>' +
        '<h1>' + (isBom ? 'PBRMAX 场景级企业商用电子授权书' : 'PBRMAX 企业商用电子授权书') + '</h1><div class="sub">授权书编号：' + escHtml(cert.id) + ' · 签发时间：' + escHtml(cert.issuedAt) + '</div>' +
        '<div class="box"><div class="kv"><span><strong>被授权主体</strong></span><span>' + escHtml(cert.holderName) + '</span></div><div class="kv"><span><strong>统一社会信用代码</strong></span><span style="font-family:monospace">' + escHtml(cert.contact || '—') + '</span></div><div class="kv"><span><strong>授权类型</strong></span><span>' + (isBom ? ('场景级商业授权（共 ' + totalCnt + ' 件）') : (isEnt ? '商业授权' : '个人非商业授权')) + '</span></div><div class="kv"><span><strong>绑定项目</strong></span><span>' + escHtml(cert.projectName) + '</span></div>' + (isBom ? bomTableHtml : ('<div class="kv"><span><strong>授权资产</strong></span><span>' + escHtml(assetNames) + '</span></div>')) + '</div>' +
        '<div class="box"><div><strong>授权范围：</strong>允许在已绑定项目「' + escHtml(cert.projectName) + '」内的游戏、影视、广告、建筑及互动产品中商用交付与二次编辑。</div><div style="margin-top:6px"><strong>使用限制：</strong>禁止对原始资产及贴图进行二次转售、公开分发，或将本凭证用于未授权的其他商业项目。</div></div>' +
        '<div class="box" style="word-break:break-all"><strong>存证指纹：</strong><span style="font-family:monospace;font-size:12px">' + escHtml(cert.hash) + '</span></div><' + '/body><' + '/html>';
      try {
        var blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (isBom ? 'PBRMAX-场景级商用授权书-' : 'PBRMAX-授权书-') + cert.id + '.html';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      } catch (_) {}
      toast('已下载电子授权书：' + cert.id);
    };
    var goCertsBtn = ov.querySelector('#pco-go-certs');
    if (goCertsBtn) goCertsBtn.onclick = function () {
      closeModal();
      try {
        window.parent.postMessage({ name: 'irise-prototype-export:navigate', data: { targetPage: 'dashboard', params: { tab: 'certs' } } }, '*');
      } catch (_) {}
    };
  }

  function openIpInquiry(assetOrList, fromCart) {
    ensureStyles();
    closeModal();
    var list = Array.isArray(assetOrList) ? assetOrList.filter(Boolean) : (assetOrList ? [assetOrList] : []);
    var summaryLabel = list.length > 1
      ? (list.slice(0, 2).map(function (x) { return x.name; }).join('、') + ' 等 ' + list.length + ' 件')
      : (list[0] ? list[0].name : '大型实扫重器');
    var st = window.PBRMAX_CREDITS ? window.PBRMAX_CREDITS.getState() : { accountType: 'personal', enterpriseProfile: {}, personalProfile: {} };
    var isEntSpace = st.accountType === 'enterprise';
    var firstItem = list[0] || {};
    var thumbSrc = healSampleImg(firstItem.image || '');
    var subMeta = list.length > 1
      ? ('共 ' + list.length + ' 件 IP 典藏 · ' + list.map(function (x) { return x.name; }).slice(0, 3).join('、'))
      : ([firstItem.id ? ('ID:' + firstItem.id) : '', firstItem.spec || '8K 16-bit 原始扫描 · 专属电子授权书'].filter(Boolean).join(' · '));
    var prefillCo = isEntSpace ? ((st.enterpriseProfile && st.enterpriseProfile.company) || '') : '';
    var prefillPhone = (st.personalProfile && st.personalProfile.phone) || '';
    var prefillProj = isEntSpace ? ((st.enterpriseProfile && st.enterpriseProfile.activeProject) || '') : '';
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'pco-ip-title');
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-dlg">' +
      '<div class="pco-dlg-hd">' +
        '<div>' +
          '<div class="pco-cert-kicker"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ent-shd-ip" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#55C9FF"/><stop offset="100%" stop-color="#1594E8"/></linearGradient></defs><path d="M12 2L4.2 5.4v5.7c0 5.1 3.3 9.8 7.8 10.9 4.5-1.1 7.8-5.8 7.8-10.9V5.4L12 2z" fill="url(#ent-shd-ip)"/></svg><span>PBRMAX · IP 商用签约咨询</span></div>' +
          '<h3 class="pco-dlg-title" id="pco-ip-title">IP 典藏 · 项目授权咨询</h3>' +
        '</div>' +
        '<button type="button" class="pco-dlg-x" id="pco-ip-close" aria-label="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
      '<div class="pco-dlg-asset">' +
        '<div class="pco-dlg-thumb">' + (thumbSrc ? ('<img src="' + escHtml(thumbSrc) + '" alt="" onerror="this.style.display=\'none\'" />') : '<span style="color:#666;font-size:11px">IP</span>') + '</div>' +
        '<div class="pco-dlg-ameta">' +
          '<div class="pco-dlg-aname">' + escHtml(summaryLabel) + '</div>' +
          '<div class="pco-dlg-asub">' + escHtml(subMeta) + '</div>' +
        '</div>' +
      '</div>' +
      '<p class="pco-dlg-desc">彩塑、佛像与整栋古建等 IP 级资产采用按项目单独签约授权，交付全精度原始扫描数据与专属电子授权书。</p>' +
      '<div class="pco-dlg-grid2">' +
        '<div class="pco-dlg-fld">' +
          '<div class="pco-dlg-lbl"><span>公司 / 工作室 *</span></div>' +
          '<input class="pco-in" id="pco-ip-co" placeholder="例如：深空互动娱乐" value="' + escHtml(prefillCo) + '" />' +
          '<div class="pco-np-err" id="pco-ip-co-err" hidden></div>' +
        '</div>' +
        '<div class="pco-dlg-fld">' +
          '<div class="pco-dlg-lbl"><span>联系方式 *</span><span class="opt">手机 / 微信</span></div>' +
          '<input class="pco-in" id="pco-ip-phone" placeholder="便于商务快速对接" value="' + escHtml(prefillPhone) + '" />' +
          '<div class="pco-np-err" id="pco-ip-phone-err" hidden></div>' +
        '</div>' +
      '</div>' +
      '<div class="pco-dlg-fld">' +
        '<div class="pco-dlg-lbl"><span>使用项目与周期</span><span class="opt">选填</span></div>' +
        '<input class="pco-in" id="pco-ip-proj" placeholder="例如：唐代雨后废墟 / 预计 2027 Q2 上线" value="' + escHtml(prefillProj) + '" />' +
      '</div>' +
      '<div class="pco-dlg-ft">' +
        '<span class="pco-dlg-hint">提交后 15 分钟内由专属商务对接报价</span>' +
        '<div class="pco-dlg-btns">' +
          '<button type="button" class="pco-dlg-cancel" id="pco-ip-cancel">取消</button>' +
          '<button type="button" class="pco-btn primary pco-dlg-sub" id="pco-ip-sub">提交咨询</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    notifyModal(true);
    var coIn = ov.querySelector('#pco-ip-co');
    var coErr = ov.querySelector('#pco-ip-co-err');
    var phIn = ov.querySelector('#pco-ip-phone');
    var phErr = ov.querySelector('#pco-ip-phone-err');
    var projIn = ov.querySelector('#pco-ip-proj');
    if (coIn) coIn.oninput = function () { if (coErr) { coErr.hidden = true; coErr.textContent = ''; } };
    if (phIn) phIn.oninput = function () { if (phErr) { phErr.hidden = true; phErr.textContent = ''; } };
    ov.querySelector('#pco-ip-close').onclick = closeModal;
    ov.querySelector('#pco-ip-cancel').onclick = closeModal;
    ov.querySelector('#pco-ip-sub').onclick = function () {
      var coVal = String((coIn && coIn.value) || '').trim();
      var phVal = String((phIn && phIn.value) || '').trim();
      var projVal = String((projIn && projIn.value) || '').trim();
      var firstBad = null;
      if (!coVal) {
        if (coErr) { coErr.textContent = '请填写公司或工作室名称'; coErr.hidden = false; }
        firstBad = firstBad || coIn;
      }
      if (!phVal) {
        if (phErr) { phErr.textContent = '请填写手机或微信号'; phErr.hidden = false; }
        firstBad = firstBad || phIn;
      }
      if (firstBad) { firstBad.focus(); return; }
      try {
        var inqRaw = localStorage.getItem('pbrmax.inquiries.v1');
        var inqList = inqRaw ? JSON.parse(inqRaw) : [];
        if (!Array.isArray(inqList)) inqList = [];
        inqList.unshift({
          id: 'inq-' + Date.now(),
          createdAt: nowStr(),
          accountType: st.accountType || 'personal',
          company: coVal,
          contact: phVal,
          project: projVal,
          items: list.map(function (x) { return { id: x.id, name: x.name }; })
        });
        localStorage.setItem('pbrmax.inquiries.v1', JSON.stringify(inqList.slice(0, 50)));
      } catch (_) {}
      if (fromCart && list.length) {
        var ids = list.map(function (x) { return x.id; });
        saveCart(loadCart().filter(function (x) { return ids.indexOf(x.id) === -1; }));
      }
      toast('已提交「' + summaryLabel + '」项目咨询，商务将在 15 分钟内对接报价');
      closeModal();
    };
  }

  function claimFreeAsset(asset, opts) {
    if (!asset || !asset.id) return false;
    var mode = activeAcct();
    if (isOwned(asset.id, mode)) return true;
    var isMarket = Boolean(opts && opts.isMarket);
    var isAi = Boolean(opts && opts.isAi);
    if (!isMarket && mode === 'personal') {
      window.PBRMAX_CREDITS.claimDailyFree(asset.id);
      recordOwnedItems([asset], { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
      toast('已免费领取「' + asset.name + '」（个人非商业用途），可在「我的资产」查看');
      return true;
    }
    var list = loadOwned(mode);
    var entry = {
      id: asset.id,
      name: asset.name || asset.title || asset.id,
      image: asset.image || '',
      priceTier: asset.priceTier || 'l2',
      tierLabel: isAi ? '社区市场 · 含 AI' : (asset.tierLabel || '社区原创'),
      spec: asset.spec || '8K PBR',
      typeZh: asset.typeZh || '3D 模型',
      certId: '',
      ownedAt: nowStr(),
      licenseType: isAi ? 'ai_as_is' : mode,
      projectName: mode === 'enterprise' ? (isAi ? '含 AI · 按现状使用' : '企业空间共享') : (isAi ? '含 AI · 按现状使用' : '个人非商业用途')
    };
    var idx = list.findIndex(function (x) { return x.id === asset.id; });
    if (idx >= 0) list[idx] = Object.assign({}, list[idx], entry);
    else list.unshift(entry);
    saveOwned(list, mode);
    toast(isAi
      ? ('已免费领取「' + asset.name + '」（含 AI · 按现状使用，不签发电子授权书）')
      : ('已免费领取「' + asset.name + '」，可在「我的资产」查看'));
    return true;
  }

  function claimDailyFreeAsset(asset) {
    if (!asset || activeAcct()!=='personal' || isOwned(asset.id)) return;
    return claimFreeAsset(asset, { isMarket: false, isAi: false });
  }

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'pbrmax-open-cart') openCart(false, Boolean(d.instant), Boolean(d.silent));
    else if (d.type === 'pbrmax-close-cart') closeDrawer(Boolean(d.silent), Boolean(d.instant));
    else if (d.type === 'pbrmax-set-account-type') {
      directBuyItem = null;
      setTimeout(function () {
        notifyCart(loadCart().length);
        renderDrawer();
      }, 40);
    }
  });

  function addBatchToCart(items) {
    if (!Array.isArray(items) || !items.length) return 0;
    var cart = loadCart();
    var added = 0;
    items.forEach(function (item) {
      if (!item || !item.id || item.priceTier === 'ip') return;
      if (isOwned(item.id)) return;
      if (cart.some(function (x) { return x.id === item.id; })) return;
      cart.push({
        id: item.id,
        name: item.name,
        image: item.image || '',
        typeZh: item.typeZh || '3D 模型',
        priceTier: item.priceTier || 'l2',
        tier: item.tier || 'scan',
        tierLabel: item.tierLabel || 'PBRMAX 扫描级',
        spec: item.spec || '8K PBR',
        isDailyFree: Boolean(item.isDailyFree),
        addedAt: Date.now()
      });
      added++;
    });
    if (added > 0) {
      saveCart(cart);
      notifyCart(cart.length);
      toast('已整包加入 ' + added + ' 件资产至购物车');
    } else {
      toast('该专题未拥有资产已全部在购物车中');
    }
    openCart();
    return added;
  }

  function claimDailyFreeBatch(assets) {
    if (!Array.isArray(assets) || !assets.length) return 0;
    var st = window.PBRMAX_CREDITS.getState();
    if (st.accountType === 'enterprise') {
      toast('今日限免仅面向个人账户，企业空间请按常规积分采购');
      return 0;
    }
    var toClaim = assets.filter(function (a) { return a && a.id && !isOwned(a.id); });
    if (!toClaim.length) {
      toast('本期今日限免资产已全部领取');
      return 0;
    }
    toClaim.forEach(function (a) { window.PBRMAX_CREDITS.claimDailyFree(a.id); });
    recordOwnedItems(toClaim, { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
    toast('已免费领取 ' + toClaim.length + ' 件限免资产（个人非商业用途），可在「我的资产」查看');
    return toClaim.length;
  }

  // Storage events only fire in other tabs. Invalidate stale checkout views there.
  window.addEventListener('storage',function(e){
    if(e.key===ownedKey()){
      window.dispatchEvent(new CustomEvent('pbrmax:owned-changed'));
      if(directBuyItem && !directBuyItem._additionalProject && isOwned(directBuyItem.id))closeDrawer(false, true);
    }
    if(e.key===cartKey() || e.key===ownedKey()){
      notifyCart(loadCart().length);
      renderDrawer();
    }
  });
  var lastSubscribedAcct = activeAcct();
  window.PBRMAX_CREDITS.subscribe(function(st){
    notifyCart(loadCart().length);
    try { window.dispatchEvent(new CustomEvent('pbrmax:cart-changed', { detail: { count: loadCart().length, accountType: st.accountType } })); } catch (_) {}
    if(st.accountType !== lastSubscribedAcct){
      lastSubscribedAcct = st.accountType;
      closeDrawer(false, true);
      closeModal();
    } else {
      renderDrawer();
    }
  });

  function issueSceneBomCertificate(bomOrder) {
    if (!bomOrder || !Array.isArray(bomOrder.items) || !bomOrder.items.length) return null;
    var items = bomOrder.items.map(function (it) {
      return {
        id: it.id || ('bom-' + Math.random().toString(36).slice(2, 8)),
        name: it.name || it.title || it.id,
        brand: it.brand || (it.provenance === 'ai_fill' ? '工坊补差' : 'PBRMAX 资产库'),
        provenance: it.provenance === 'ai_fill' ? 'ai_fill' : 'clean_scan',
        priceTier: it.priceTier || 'm',
        paid: Number(it.paid || 0),
        tierLabel: it.provenance === 'ai_fill' ? 'AI 补差' : 'CLEAN-IP 实扫'
      };
    });
    var cleanCount = bomOrder.cleanScanCount != null ? bomOrder.cleanScanCount : items.filter(function (x) { return x.provenance !== 'ai_fill'; }).length;
    var aiCount = bomOrder.aiFillCount != null ? bomOrder.aiFillCount : items.filter(function (x) { return x.provenance === 'ai_fill'; }).length;
    var totalCount = bomOrder.totalCount != null ? bomOrder.totalCount : (cleanCount + aiCount);
    var totalPaid = bomOrder.totalPaid != null ? bomOrder.totalPaid : items.reduce(function (s, x) { return s + (x.paid || 0); }, 0);
    var cert = {
      id: 'PBRMAX-BOM-' + new Date().getFullYear() + '-' + String(Math.floor(1000 + Math.random() * 9000)),
      certScope: 'scene_bom',
      issuedAt: nowStr(),
      licenseType: 'enterprise',
      provenance: aiCount > 0 ? 'scene_bom_mixed' : 'clean_ip',
      holderName: bomOrder.holderName || '深空互动娱乐有限公司',
      contact: bomOrder.contact || '91310115MA1K48X92Q',
      projectName: bomOrder.projectName || '企业场景项目 · UE5',
      bomSummary: {
        sceneTitle: bomOrder.sceneTitle || (bomOrder.projectName || '场景 BOM 整包订单'),
        totalCount: totalCount,
        cleanScanCount: cleanCount,
        cleanBreakdown: bomOrder.cleanBreakdown || ('PBRMAX 资产库 8K 实扫共 ' + cleanCount + ' 件'),
        aiFillCount: aiCount,
        discountLabel: bomOrder.discountLabel || '场景整包阶梯折'
      },
      billing: bomOrder.billing || { defaultRegion: 'CN', regions: defaultBillingRegions(bomOrder) },
      items: items,
      totalPaid: totalPaid,
      hash: fakeHash(String(Date.now()) + totalCount + totalPaid)
    };
    var certs = loadCerts(true);
    certs.unshift(cert);
    saveCerts(certs);
    return cert;
  }

  function openDownloadProjectPicker(opts) {
    ensureStyles();
    closeModal();
    var assets = Array.isArray(opts && opts.assets) ? opts.assets.filter(Boolean) : [];
    if (!assets.length) return;
    var first = assets[0];
    var isPush = Boolean(opts && opts.target);
    var preset = (opts && opts.preset) || {};
    var allProjs = loadEnterpriseProjects({ includeArchived: false });
    var allCerts = loadCerts(true);

    // Match each active project against the selected asset(s)
    var licensedList = [];
    var unlicensedList = [];
    var seenNames = {};
    allCerts.forEach(function (c) {
      var pn = String((c && c.projectName) || '').trim();
      if (!pn || seenNames[pn]) return;
      var covered = assets.filter(function (a) {
        return allCerts.some(function (cc) {
          return cc && cc.projectName === pn && Array.isArray(cc.items) && cc.items.some(function (x) { return x && x.id === a.id; });
        });
      });
      if (covered.length > 0) {
        seenNames[pn] = true;
        var certForFirst = allCerts.find(function (cc) {
          return cc && cc.projectName === pn && Array.isArray(cc.items) && cc.items.some(function (x) { return x && x.id === first.id; });
        }) || c;
        licensedList.push({
          projectName: pn,
          certId: certForFirst.id,
          holderName: certForFirst.holderName || '深空互动娱乐有限公司',
          coveredCount: covered.length,
          totalCount: assets.length,
          issuedAt: certForFirst.issuedAt || ''
        });
      }
    });
    allProjs.forEach(function (p) {
      if (!seenNames[p.name]) unlicensedList.push(p);
    });

    var fullLicensed = licensedList.filter(function (x) { return x.coveredCount === x.totalCount; });
    var selectedProj = (fullLicensed[0] || licensedList[0] || null);
    var selectedName = selectedProj ? selectedProj.projectName : '';
    var thumbSrc = healSampleImg(first.image || '');
    var titleTxt = assets.length > 1 ? ((first.name || first.title || first.id) + ' 等 ' + assets.length + ' 件') : (first.name || first.title || first.id);
    var subMeta = (isPush ? ('推送至 ' + opts.target) : '下载资产包') + (preset.res ? (' · ' + preset.res) : '') + (preset.fmt ? (' ' + preset.fmt) : '');

    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-dlg">' +
      '<div class="pco-dlg-hd">' +
        '<div>' +
          '<div class="pco-cert-kicker"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ent-shd-dlp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#55C9FF"/><stop offset="100%" stop-color="#1594E8"/></linearGradient></defs><path d="M12 2L4.2 5.4v5.7c0 5.1 3.3 9.8 7.8 10.9 4.5-1.1 7.8-5.8 7.8-10.9V5.4L12 2z" fill="url(#ent-shd-dlp)"/></svg><span>PBRMAX · 企业资产合规溯源</span></div>' +
          '<h3 class="pco-dlg-title">' + (isPush ? '选择本次推送归属项目' : '选择本次下载归属项目') + '</h3>' +
          '<div style="font-size:12.5px;color:#666666;margin-top:4px">企业商用资产按项目溯源，本次导出清单将写入所选项目电子授权书编号。</div>' +
        '</div>' +
        '<button type="button" class="pco-dlg-x" id="pco-dlp-close" aria-label="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
      '<div class="pco-dlg-asset">' +
        '<div class="pco-dlg-thumb">' + (thumbSrc ? ('<img src="' + escHtml(thumbSrc) + '" alt="" onerror="this.style.display=\'none\'">') : '<span style="color:#666;font-size:11px">3D</span>') + '</div>' +
        '<div class="pco-dlg-ameta">' +
          '<div class="pco-dlg-aname">' + escHtml(titleTxt) + '</div>' +
          '<div class="pco-dlg-asub">' + escHtml(subMeta) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="pco-dlp-sec">' +
        '<div class="pco-dlp-lbl"><span>已授权项目（可直接' + (isPush ? '推送' : '下载') + '）</span><span style="font-family:Geist Mono,monospace;font-size:11px">' + licensedList.length + '</span></div>' +
        (licensedList.length
          ? licensedList.map(function (lp) {
              var act = lp.projectName === selectedName;
              var partial = lp.coveredCount < lp.totalCount;
              return '<button type="button" class="pco-dlp-row is-pick' + (act ? ' active' : '') + '" data-dlp-pick="' + escHtml(lp.projectName) + '" role="radio" aria-checked="' + String(act) + '">' +
                '<div class="pco-dlp-l">' +
                  '<span class="pco-dlp-rad" aria-hidden="true"></span>' +
                  '<div style="min-width:0">' +
                    '<div class="pco-dlp-name">' + escHtml(lp.projectName) + '</div>' +
                    '<div class="pco-dlp-meta">' + escHtml(lp.certId) + (partial ? (' · 覆盖 ' + lp.coveredCount + '/' + lp.totalCount + ' 件') : '') + '</div>' +
                  '</div>' +
                '</div>' +
                '<span class="pco-dlp-tag">' + (partial ? '部分已授权' : '已授权') + '</span>' +
              '</button>';
            }).join('')
          : '<div style="padding:18px 14px;border-radius:12px;background:#F7F7F7;border:1px solid #E4E4E4;color:#666666;font-size:12.5px;text-align:center">当前暂无该资产的已授权项目电子授权书，请先在下方选择项目追加授权。</div>') +
      '</div>' +
      (unlicensedList.length
        ? '<div class="pco-dlp-sec">' +
            '<div class="pco-dlp-lbl"><span>企业其他项目（尚未获得授权）</span><span style="font-family:Geist Mono,monospace;font-size:11px">' + unlicensedList.length + '</span></div>' +
            unlicensedList.map(function (up) {
              return '<div class="pco-dlp-row">' +
                '<div class="pco-dlp-l">' +
                  '<div style="min-width:0">' +
                    '<div class="pco-dlp-name" style="color:#333333">' + escHtml(up.name) + '</div>' +
                    '<div class="pco-dlp-meta" style="font-family:inherit">未授权 · 跨项目使用需另行购买该项目商用授权</div>' +
                  '</div>' +
                '</div>' +
                '<button type="button" class="pco-dlp-addbtn" data-dlp-add="' + escHtml(up.name) + '">去购买授权 →</button>' +
              '</div>';
            }).join('') +
          '</div>'
        : '') +
      '<div class="pco-dlg-ft">' +
        ((!window.PBRMAX_CREDITS || !window.PBRMAX_CREDITS.canManageProjects || window.PBRMAX_CREDITS.canManageProjects())
          ? '<button type="button" class="pco-dlp-newlink" id="pco-dlp-new">＋ 为全新项目购买授权</button>'
          : '<span style="font-size:12px;color:#888888">如需新增商用项目，请联系管理员创建</span>') +
        '<div class="pco-dlg-btns">' +
          '<button type="button" class="pco-dlp-cancel" id="pco-dlp-cancel">取消</button>' +
          '<button type="button" class="pco-btn primary pco-dlg-sub" id="pco-dlp-confirm"' + (!selectedProj ? ' disabled' : '') + '>' + (isPush ? '确认推送' : '确认下载') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    notifyModal(true);

    ov.querySelector('#pco-dlp-close').onclick = closeModal;
    ov.querySelector('#pco-dlp-cancel').onclick = closeModal;
    ov.querySelectorAll('[data-dlp-pick]').forEach(function (btn) {
      btn.onclick = function () {
        selectedName = btn.getAttribute('data-dlp-pick') || '';
        selectedProj = licensedList.find(function (x) { return x.projectName === selectedName; }) || null;
        ov.querySelectorAll('[data-dlp-pick]').forEach(function (r) {
          var on = r.getAttribute('data-dlp-pick') === selectedName;
          r.classList.toggle('active', on);
          r.setAttribute('aria-checked', String(on));
        });
        var cf = ov.querySelector('#pco-dlp-confirm');
        if (cf) cf.disabled = !selectedProj;
      };
    });
    ov.querySelectorAll('[data-dlp-add]').forEach(function (btn) {
      btn.onclick = function () {
        var pn = btn.getAttribute('data-dlp-add') || '';
        closeModal();
        if (opts && typeof opts.onAddProject === 'function') opts.onAddProject(pn, false);
        else buyNow(first, { additionalProject: true, presetProject: pn });
      };
    });
    var dlpNewBtn = ov.querySelector('#pco-dlp-new');
    if (dlpNewBtn) dlpNewBtn.onclick = function () {
      closeModal();
      if (opts && typeof opts.onAddProject === 'function') opts.onAddProject('', true);
      else buyNow(first, { additionalProject: true, createNewProject: true });
    };
    ov.querySelector('#pco-dlp-confirm').onclick = function () {
      if (!selectedProj) return;
      recordDownloadLog({
        assetIds: assets.map(function (a) { return a.id; }),
        assetNames: assets.map(function (a) { return a.name || a.title || a.id; }),
        projectName: selectedProj.projectName,
        certId: selectedProj.certId,
        target: isPush ? opts.target : 'download'
      });
      var sel = Object.assign({}, selectedProj);
      closeModal();
      if (opts && typeof opts.onConfirm === 'function') opts.onConfirm(sel);
    };
  }

  function dateCompactStr() {
    var d = new Date();
    return String(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  }
  function resolveAbsImageUrl(src) {
    var s = String(src || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || /^data:/i.test(s)) return s;
    try {
      var base = (window.parent && window.parent.location && /^https?:\/\//i.test(window.parent.location.href))
        ? window.parent.location.href
        : window.location.href;
      return new URL(s, base).href;
    } catch (_) { return s; }
  }
  function escMdCell(s) {
    return String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
  }
  function yamlStr(s) {
    return JSON.stringify(String(s == null ? '' : s));
  }
  function buildProcurementMarkdown(payItems, inqItems, st, projName) {
    var items = Array.isArray(payItems) ? payItems : [];
    var inqs = Array.isArray(inqItems) ? inqItems : [];
    var entProf = (st && st.enterpriseProfile) || {};
    var company = entProf.company || '未认证企业';
    var creditCode = entProf.creditCode || '';
    var project = String(projName || '待选项目');
    var curMem = (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getCurrentMember) ? window.PBRMAX_CREDITS.getCurrentMember() : null;
    var curRoleLbl = (curMem && window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getRoleLabel) ? window.PBRMAX_CREDITS.getRoleLabel(curMem.role) : '成员';
    var submitterStr = curMem ? (curMem.name + '（' + curRoleLbl + '）') : '林蔚';
    var ts = nowStr();
    var entTotal = 0;
    var assetIds = [];
    var rows = items.map(function (it, idx) {
      var ep = typeof it.fixedPrice === 'number'
        ? it.fixedPrice
        : ((window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'enterprise')) || 0);
      entTotal += ep;
      assetIds.push(it.id);
      var absImg = resolveAbsImageUrl(it.image);
      var imgCell = absImg ? ('<img src="' + absImg + '" width="56" alt="' + escMdCell(it.name) + '" />') : '—';
      var nameCell = '[' + escMdCell(it.name) + '](https://pbrmax.cn/asset/' + encodeURIComponent(it.id) + ')';
      var specParts = [];
      if (it.typeZh) specParts.push(it.typeZh);
      if (it.spec) specParts.push(it.spec);
      var specCell = escMdCell(specParts.join(' · ') || '—');
      var provCell = (it.provenance === 'ai_assisted' || it.noCertificate) ? '含 AI 生成' : '纯实景扫描（无 AI）';
      var licCell = it.noCertificate ? '含 AI 统一单价（无电子授权书）' : '商业授权（含电子授权书）';
      return '| ' + (idx + 1) + ' | ' + imgCell + ' | ' + nameCell + ' | `' + escMdCell(it.id) + '` | ' + specCell + ' | ' + provCell + ' | ' + licCell + ' | ' + ep + ' 积分 |';
    });
    var fm = [
      '---',
      'schema: pbrmax.procurement.v1',
      'generated_at: ' + yamlStr(ts),
      'company: ' + yamlStr(company)
    ];
    if (creditCode) fm.push('credit_code: ' + yamlStr(creditCode));
    fm.push('submitted_by: ' + yamlStr(submitterStr));
    fm.push('project: ' + yamlStr(project));
    fm.push('item_count: ' + items.length);
    if (inqs.length) fm.push('inquiry_count: ' + inqs.length);
    fm.push('total_credits: ' + entTotal);
    if (st && typeof st.balance === 'number') fm.push('account_balance: ' + st.balance);
    fm.push('asset_ids:');
    assetIds.forEach(function (id) { fm.push('  - ' + yamlStr(id)); });
    fm.push('---');

    var md = fm.concat([
      '',
      '# PBRMAX 企业采购清单',
      '',
      '- **采购主体**：' + company + (creditCode ? ('（' + creditCode + '）') : ''),
      '- **提交成员**：' + submitterStr,
      '- **归属项目**：' + project + '（签发后锁定该项目商用归属）',
      '- **生成时间**：' + ts,
      '- **清单汇总**：共 **' + items.length + '** 件待购资产 · 所需积分合计 **' + entTotal + ' 积分**' + (inqs.length ? ('（另含 ' + inqs.length + ' 件待商务咨询资产）') : ''),
      '',
      '## 资产明细',
      '',
      '| # | 预览图 | 资产名称 | 资产 ID | 类型与规格 | 来源与合规 | 授权类型 | 单价 |',
      '| :-: | :-: | :--- | :--- | :--- | :--- | :--- | ---: |'
    ]).concat(rows).concat([
      '',
      '> **合计**：**' + entTotal + ' 积分**（商业授权均按单项目签发；若需用于其他项目，须另行追加授权）'
    ]);

    if (inqs.length) {
      md.push('');
      md.push('## 另含待商务咨询资产');
      md.push('');
      inqs.forEach(function (it) {
        md.push('- ' + it.name + '（`' + it.id + '`）— 需单独提交商务询价');
      });
    }

    md = md.concat([
      '',
      '## Agent / MCP 协作说明',
      '',
      '本清单可直接交由已接入 **PBRMAX MCP** 的 Agent 使用：',
      '- 资产 ID：' + assetIds.map(function (id) { return '`' + id + '`'; }).join('、'),
      '- 推荐流程：先调用 `preview_in_scene` 按真实物理尺寸在场景中代理占位确认，审批结算后再调用 `import_asset` 批量导入目标引擎。',
      ''
    ]);
    return md.join('\n');
  }

  window.PBRMAX_CHECKOUT = {
    getCart: loadCart,
    buildProcurementMarkdown: buildProcurementMarkdown,
    getOwnedItems: loadOwned,
    getEnterpriseProjects: loadEnterpriseProjects,
    addEnterpriseProject: addEnterpriseProject,
    openNewProjectModal: openNewProjectModal,
    setEnterpriseProjectStatus: setEnterpriseProjectStatus,
    getAssetCertificates: getAssetCertificates,
    getAssetLicensedProjects: getAssetLicensedProjects,
    getDownloadLogs: getDownloadLogs,
    recordDownloadLog: recordDownloadLog,
    openDownloadProjectPicker: openDownloadProjectPicker,
    issueSceneBomCertificate: issueSceneBomCertificate,
    isOwned: isOwned,
    addToCart: addToCart,
    addBatchToCart: addBatchToCart,
    removeFromCart: removeFromCart,
    openCart: openCart,
    closeDrawer: closeDrawer,
    buyNow: buyNow,
    openIpInquiry: openIpInquiry,
    getCertificates: loadCerts,
    openCertificateModal: openCertificateModal,
    claimFreeAsset: claimFreeAsset,
    claimDailyFreeAsset: claimDailyFreeAsset,
    claimDailyFreeBatch: claimDailyFreeBatch
  };

  setTimeout(function () { notifyCart(loadCart().length); }, 150);
})();
