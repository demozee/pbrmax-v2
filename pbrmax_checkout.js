/* PBRMAX V1 Global Cart, Painless License Verification & Certificate Issuer */
(function () {
  if (window.PBRMAX_CHECKOUT) return;
  var CART_PREFIX = 'pbrmax.cart.';
  var OWNED_PREFIX = 'pbrmax.owned.';
  var CERT_KEY = 'pbrmax.certs.v1';
  var directBuyItem = null;
  var cartTab = 'pay';

  function activeAcct() {
    if (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.getState) {
      return window.PBRMAX_CREDITS.getState().accountType === 'enterprise' ? 'enterprise' : 'personal';
    }
    try {
      var raw = JSON.parse(localStorage.getItem('pbrmax.credits.v2') || '{}');
      return raw.accountType === 'enterprise' ? 'enterprise' : 'personal';
    } catch (_) { return 'personal'; }
  }
  function cartKey(acct) { return CART_PREFIX + (acct || activeAcct()) + '.v1'; }
  function ownedKey(acct) { return OWNED_PREFIX + (acct || activeAcct()) + '.v1'; }

  var DEFAULT_OWNED = {
    personal: [
      { id: 'ast-013', name: '鲜切水蜜桃', image: 'assets/peach/Peach.jpg', priceTier: 's', tierLabel: 'PBRMAX 扫描级', spec: '4K PBR · 36.8K 面', typeZh: '3D模型', certId: '', ownedAt: '2026-12-09 11:05', licenseType: 'personal', projectName: '个人非商业用途' }
    ],
    enterprise: [
      { id: 'ast-004', name: '风化砂岩巨石', image: 'assets/rock/8bit_T_Rock_Albedo_1K.png', priceTier: 's', tierLabel: 'PBRMAX 扫描级', spec: '8K PBR · 13.8K 面', typeZh: '3D模型', certId: 'PBRMAX-CIP-2026-0041', ownedAt: '2026-12-08 14:22', licenseType: 'enterprise', projectName: '唐代雨后废墟 · UE5' }
    ]
  };

  var DEFAULT_CERTS = [
    {
      id: 'PBRMAX-BOM-2026-0108',
      certScope: 'scene_bom',
      issuedAt: '2026-12-28 10:15',
      licenseType: 'enterprise',
      provenance: 'scene_bom_mixed',
      holderName: '深空互动娱乐有限公司',
      contact: '91310115MA1K48X92Q',
      projectName: '宋代雨后禅意庭院 · UE5',
      bomSummary: {
        sceneTitle: '宋代雨后禅意庭院（46 件整包 BOM）',
        totalCount: 46,
        cleanScanCount: 38,
        cleanBreakdown: 'PBRMAX 资产库 8K 实扫 38 件（建筑 / 器物 / 植物 / 材质）',
        aiFillCount: 8,
        discountLabel: '场景整包阶梯折（较单购省 32%）'
      },
      billing: {
        defaultRegion: 'CN',
        regions: {
          CN: {
            label: '国内专票 (CN)',
            invoiceType: '增值税专用发票（数电专票）',
            taxIdLabel: '统一社会信用代码',
            taxId: '91310115MA1K48X92Q',
            entity: '深空互动娱乐有限公司',
            settlement: '企业积分预存核销 · 支持按月汇总开票'
          },
          US: {
            label: 'US Invoice',
            invoiceType: 'US Commercial Invoice (Digital Asset License)',
            taxIdLabel: 'US EIN / Tax ID',
            taxId: '88-4192034',
            entity: 'DeepSpace Interactive Studios Inc.',
            settlement: 'Enterprise Credit Ledger · Net-0 Settlement'
          },
          EU: {
            label: 'EU VAT',
            invoiceType: 'EU B2B Commercial Invoice (Reverse Charge Art. 196)',
            taxIdLabel: 'EU VAT ID',
            taxId: 'DE319847261',
            entity: 'DeepSpace Interactive GmbH',
            settlement: '0% Reverse Charge · Enterprise Credit Ledger'
          },
          JP: {
            label: 'JP 適格請求書',
            invoiceType: '適格請求書（インボイス制度対応）',
            taxIdLabel: '登録番号 (T-Number)',
            taxId: 'T8010401129845',
            entity: '株式会社ディープスペース・インタラクティブ',
            settlement: '法人クレジット精算 · 消費税込明細発行'
          }
        }
      },
      items: [
        { id: '9cxy8lxzgxj3', name: '宋式青石灯笼（主景）', brand: 'PBRMAX 资产库', provenance: 'clean_scan', priceTier: 'l', paid: 48, tierLabel: 'CLEAN-IP 实扫' },
        { id: 'ga3vtyx43qg8', name: '雨后青苔石阶与排水沟', brand: 'PBRMAX 资产库', provenance: 'clean_scan', priceTier: 'm', paid: 32, tierLabel: 'CLEAN-IP 实扫' },
        { id: '9s9f77r7w0kn', name: '庭院安息香与禅意灌木组', brand: 'PBRMAX 资产库', provenance: 'clean_scan', priceTier: 'm', paid: 36, tierLabel: 'CLEAN-IP 实扫' },
        { id: 'Rxon4xjbAsL6', name: '湿润枯竹叶与苔藓地表（12 件植物集群）', brand: 'PBRMAX 资产库', provenance: 'clean_scan', priceTier: 's', paid: 144, tierLabel: 'CLEAN-IP 实扫' },
        { id: 'ast-004', name: '风化砂岩庭石与叠山（24 件构筑集群）', brand: 'PBRMAX 资产库', provenance: 'clean_scan', priceTier: 'm', paid: 380, tierLabel: 'CLEAN-IP 实扫' },
        { id: 'bom-ai-001', name: '破损古檐滴水异形补件（×4）', brand: '工坊补差', provenance: 'ai_fill', priceTier: 'm', paid: 40, tierLabel: 'AI 补差' },
        { id: 'bom-ai-002', name: '定制禅院木格窗棂补件（×4）', brand: '工坊补差', provenance: 'ai_fill', priceTier: 'm', paid: 40, tierLabel: 'AI 补差' }
      ],
      totalPaid: 720,
      hash: '7f4a9d82c1e03b6594d2f8a1e7c04b3928f1a6d5c4e2b9a7f0e3d2c1b8a76541'
    },
    {
      id: 'PBRMAX-CIP-2026-0041',
      certScope: 'standard',
      issuedAt: '2026-12-08 14:22',
      licenseType: 'enterprise',
      provenance: 'clean_ip',
      holderName: '深空互动娱乐有限公司',
      contact: '91310115MA1K48X92Q',
      projectName: '唐代雨后废墟 · UE5',
      items: [{ id: 'ast-004', name: '风化砂岩巨石', priceTier: 's', paid: 100, tierLabel: 'PBRMAX 扫描级' }],
      totalPaid: 100,
      hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    }
  ];

  function healSampleImg(src) {
    if (!src || typeof src !== 'string') return src || '';
    if (/^pbrmax_asset_samples\/images\/.+\.(?:webp|jpe?g)$/i.test(src)) {
      return src.replace(/\.(?:webp|jpe?g)$/i, '.png');
    }
    return src;
  }
  function healItemList(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.map(function (it) {
      if (!it || !it.image) return it;
      var fixed = healSampleImg(it.image);
      return fixed !== it.image ? Object.assign({}, it, { image: fixed }) : it;
    });
  }

  function loadCart(acct) {
    try {
      var arr = JSON.parse(localStorage.getItem(cartKey(acct)) || '[]');
      return healItemList(arr);
    } catch (_) { return []; }
  }
  function saveCart(arr, acct) {
    localStorage.setItem(cartKey(acct), JSON.stringify(arr));
    notifyCart(arr.length);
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
        all = Array.isArray(arr) ? arr : DEFAULT_CERTS.slice();
        var hasBomSeed = all.some(function (c) { return c && (c.certScope === 'scene_bom' || c.id === 'PBRMAX-BOM-2026-0108'); });
        if (!hasBomSeed && DEFAULT_CERTS[0]) {
          all.unshift(DEFAULT_CERTS[0]);
          localStorage.setItem(CERT_KEY, JSON.stringify(all));
        } else if (DEFAULT_CERTS[0]) {
          var healed = false;
          all = all.map(function (c) {
            if (c && c.id === 'PBRMAX-BOM-2026-0108' && Array.isArray(c.items) && c.items.some(function (it) { return it && it.brand && it.brand !== 'PBRMAX 资产库' && it.brand !== '工坊补差'; })) {
              healed = true;
              return Object.assign({}, DEFAULT_CERTS[0], { projectName: c.projectName || DEFAULT_CERTS[0].projectName });
            }
            return c;
          });
          if (healed) localStorage.setItem(CERT_KEY, JSON.stringify(all));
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
      '.pco-ov.center{background:rgba(0,0,0,0.72);justify-content:center;align-items:center;padding:24px;}',
      '@keyframes pcoSlideIn{from{transform:translate3d(100%,0,0);}to{transform:translate3d(0,0,0);}}',
      '.pco-drawer{width:100%;max-width:460px;height:100%;background:#0F0F0F;border-left:1px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;box-shadow:none;transform:translate3d(0,0,0);will-change:transform;contain:layout paint;animation:pcoSlideIn 220ms cubic-bezier(0.22,1,0.36,1);}',
      '.pco-drawer.no-anim{animation:none !important;}',
      '.pco-head{padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-body{flex:1;overflow-y:auto;padding:8px 20px 18px;display:flex;flex-direction:column;gap:14px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.08) transparent;}',
      '.pco-body::-webkit-scrollbar,.pco-dlg::-webkit-scrollbar,.pco-modal::-webkit-scrollbar{width:4px;height:4px;}',
      '.pco-body::-webkit-scrollbar-track,.pco-dlg::-webkit-scrollbar-track,.pco-modal::-webkit-scrollbar-track{background:transparent;}',
      '.pco-body::-webkit-scrollbar-thumb,.pco-dlg::-webkit-scrollbar-thumb,.pco-modal::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.08);border-radius:999px;}',
      '.pco-foot{padding:18px 20px 20px;background:#0F0F0F;display:flex;flex-direction:column;gap:12px;}',
      '.pco-card{padding:12px 14px;border-radius:8px;border:1px solid #262626;background:#161616;}',
      '.pco-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-btn{height:36px;padding:0 14px;border-radius:8px;border:1px solid #363636;background:#262626;color:#FFFFFF;font-size:12.5px;font-weight:500;cursor:pointer;transition:background-color 120ms,border-color 120ms,color 120ms;}',
      '.pco-btn:hover{background:#363636;border-color:#484848;}',
      '@keyframes pcoPillSweep{0%{transform:translateX(-125%) skewX(-22deg);opacity:0}20%{opacity:.9}80%{opacity:.9}100%{transform:translateX(260%) skewX(-22deg);opacity:0}}',
      '.pco-btn.primary{position:relative;overflow:hidden;isolation:isolate;background:linear-gradient(96deg,#1B7F69 0%,#1A6EA8 100%);color:#FFFFFF;border:none;border-radius:999px;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,0.18),0 4px 14px rgba(10,32,46,0.34);transition:background 180ms,box-shadow 220ms,transform 180ms;}',
      '.pco-btn.primary::after{content:"";position:absolute;inset:-4px 0;width:44%;pointer-events:none;background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.22) 50%,transparent 100%);transform:translateX(-130%) skewX(-22deg);opacity:0;}',
      '.pco-btn.primary:hover{background:linear-gradient(96deg,#21947B 0%,#2080C0 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.26),0 8px 22px rgba(26,110,168,0.30);transform:translateY(-1px);}',
      '.pco-btn.primary:hover::after{animation:pcoPillSweep 0.78s cubic-bezier(.22,1,.36,1) forwards;}',
      '.pco-btn.pay-lg{height:42px;border-radius:999px;font-size:14px;font-weight:600;letter-spacing:0.01em;}',
      '.pco-btn.sm{height:28px;padding:0 10px;font-size:11.5px;}',
      '.pco-in{width:100%;height:40px;padding:0 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.10);background:#0E0E0E;color:#FFFFFF;font-size:13px;outline:none;transition:border-color 140ms ease;}',
      '.pco-in:focus{border-color:rgba(51,205,150,0.55);}',
      '.pco-in::placeholder{color:#5E5E5E;}',
      '.pco-dlg{width:100%;max-width:560px;max-height:min(90vh,760px);overflow-y:auto;border-radius:18px;border:1px solid rgba(255,255,255,0.10);background:#141414;box-shadow:0 28px 80px rgba(0,0,0,0.78);padding:24px 26px 22px;display:flex;flex-direction:column;gap:16px;}',
      '.pco-dlg>*{flex-shrink:0;}',
      '.pco-dlg-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;}',
      '.pco-dlg-title{margin:0;font-size:17px;font-weight:600;color:#FFFFFF;letter-spacing:-0.01em;}',
      '.pco-dlg-x{width:32px;height:32px;border-radius:999px;border:0;background:transparent;color:#9A9A9A;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-dlg-x:hover{background:rgba(255,255,255,0.08);color:#FFFFFF;}',
      '.pco-dlg-asset{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:12px;background:#1A1A1A;border:1px solid rgba(255,255,255,0.06);}',
      '.pco-dlg-thumb{width:48px;height:48px;border-radius:10px;overflow:hidden;background:#0E0E0E;flex-shrink:0;display:flex;align-items:center;justify-content:center;}',
      '.pco-dlg-thumb img{width:100%;height:100%;object-fit:contain;padding:3px;display:block;}',
      '.pco-dlg-ameta{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;}',
      '.pco-dlg-aname{font-size:14px;font-weight:600;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlg-asub{font-size:12px;color:#848484;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-dlg-desc{margin:-4px 0 0;font-size:12.5px;color:#969696;line-height:1.65;}',
      '.pco-dlg-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;}',
      '@media(max-width:540px){.pco-dlg-grid2{grid-template-columns:1fr;}}',
      '.pco-dlg-fld{display:flex;flex-direction:column;gap:7px;}',
      '.pco-dlg-lbl{font-size:12px;font-weight:600;color:#D0D0D0;display:flex;align-items:center;justify-content:space-between;}',
      '.pco-dlg-lbl span.opt{font-weight:400;color:#737373;font-size:11px;}',
      '.pco-dlg-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:4px;}',
      '.pco-dlg-hint{font-size:11.5px;color:#737373;}',
      '.pco-dlg-btns{display:flex;align-items:center;gap:10px;}',
      '.pco-dlg-cancel{height:38px;padding:0 16px;border-radius:999px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.10);color:#D0D0D0;font-size:13px;font-weight:500;cursor:pointer;transition:background 130ms,color 130ms;}',
      '.pco-dlg-cancel:hover{background:rgba(255,255,255,0.11);color:#FFFFFF;}',
      '.pco-dlg-sub{height:38px;padding:0 22px;border-radius:999px;font-size:13px;}',
      '.pco-tabs{display:flex;gap:6px;padding:0 20px 10px;}',
      '.pco-tab{flex:1;height:34px;border-radius:8px;border:0;background:#161616;color:#A1A1A1;font-size:12.5px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background 130ms,color 130ms;}',
      '.pco-tab:hover{background:#1E1E1E;color:#FFFFFF;}',
      '.pco-tab.active{background:#2C2C2C;color:#FFFFFF;font-weight:500;}',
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
      '.pco-bom-stat{padding:10px 12px;border-radius:10px;background:#1A1A1A;border:1px solid #2A2A2A;min-width:0;}',
      '.pco-bom-sk{font-size:11px;color:#848484;}',
      '.pco-bom-sv{font-family:"Geist Mono",ui-monospace,monospace;font-size:15px;font-weight:600;color:#FFFFFF;margin-top:3px;font-variant-numeric:tabular-nums;}',
      '.pco-bom-ss{font-size:11px;color:#8E8E8E;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.pco-bom-list{border-radius:12px;background:#161616;border:1px solid #262626;overflow:hidden;}',
      '.pco-bom-list-hd{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #242424;font-size:12px;font-weight:600;color:#B8B8B8;}',
      '.pco-bom-rows{max-height:190px;overflow-y:auto;}',
      '.pco-bom-row{display:grid;grid-template-columns:1fr 84px 96px 64px;gap:8px;align-items:center;padding:8px 14px;border-bottom:1px solid #202020;font-size:12px;color:#D4D4D4;}',
      '.pco-bom-row:last-child{border-bottom:0;}',
      '.pco-bom-rname{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#EFEFEF;}',
      '.pco-bom-rid{font-family:"Geist Mono",ui-monospace,monospace;font-size:10.5px;color:#787878;margin-top:1px;}',
      '.pco-bom-brand{font-size:11px;color:#9A9A9A;white-space:nowrap;}',
      '.pco-bom-tag{display:inline-flex;align-items:center;justify-content:center;height:20px;padding:0 7px;border-radius:6px;font-size:10.5px;font-weight:500;white-space:nowrap;}',
      '.pco-bom-tag.clean{background:#1F2B26;color:#33CD96;border:1px solid rgba(51,205,150,0.28);}',
      '.pco-bom-tag.ai{background:#242424;color:#D4D4D4;border:1px solid #363636;}',
      '.pco-bom-paid{font-family:"Geist Mono",ui-monospace,monospace;font-size:11.5px;color:#B8B8B8;text-align:right;font-variant-numeric:tabular-nums;}',
      '.pco-bill-sec{border-radius:12px;background:#161616;border:1px solid #262626;padding:12px 14px;display:flex;flex-direction:column;gap:10px;}',
      '.pco-bill-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
      '.pco-bill-tabs{display:inline-flex;gap:3px;padding:2px;border-radius:999px;background:#0F0F0F;border:1px solid #262626;}',
      '.pco-bill-tab{height:24px;padding:0 10px;border-radius:999px;border:0;background:transparent;color:#8E8E8E;font-size:11px;font-weight:500;cursor:pointer;transition:background-color 140ms ease,color 140ms ease;}',
      '.pco-bill-tab:hover{color:#FFFFFF;}',
      '.pco-bill-tab.active{background:#262626;color:#FFFFFF;}',
      '.pco-bill-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;font-size:12px;}',
      '.pco-bill-k{font-size:11px;color:#7C7C7C;}',
      '.pco-bill-v{color:#E4E4E4;margin-top:2px;font-variant-numeric:tabular-nums;word-break:break-all;}'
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

  function closeDrawer(silent) {
    directBuyItem = null;
    var el = document.getElementById('pbrmax-co-drawer-ov');
    if (el) el.remove();
    if (!silent) notifyDrawer(false);
  }

  function closeModal() {
    var el = document.getElementById('pbrmax-co-modal-ov');
    if (el) el.remove();
  }

  function openCart(preserveDirect, instant, silent) {
    ensureStyles();
    if (!preserveDirect) directBuyItem = null;
    var ov = document.getElementById('pbrmax-co-drawer-ov');
    var alreadyOpen = Boolean(ov);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pbrmax-co-drawer-ov';
      ov.className = 'pco-ov';
      ov.addEventListener('click', function (e) { if (e.target === ov) closeDrawer(); });
      ov.innerHTML = '<div class="pco-drawer' + (instant ? ' no-anim' : '') + '" id="pbrmax-co-drawer"></div>';
      document.body.appendChild(ov);
    } else {
      var dr = ov.querySelector('.pco-drawer');
      if (dr) dr.classList.toggle('no-anim', Boolean(instant || alreadyOpen));
    }
    if (!silent) notifyDrawer(true);
    renderDrawer();
  }

  function buyNow(item) {
    if (!item) return;
    if (item.priceTier === 'ip') { openIpInquiry(item); return; }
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
      isDailyFree: !!item.isDailyFree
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

    var headerHtml = '<div class="pco-head">' +
      '<div style="font-size:15px;font-weight:600;color:#FFFFFF">' + (isDirect ? '确认结算' : '购物车') + (cart.length ? (' <span style="font-family:Geist Mono,monospace;font-size:12.5px;color:#7A7A7A;font-weight:500">' + cart.length + '</span>') : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:8px">' +
        (!isDirect && activeList.length ? '<button type="button" id="pco-clear" style="height:28px;padding:0 10px;border-radius:6px;border:1px solid #363636;background:#161616;color:#C6C6C6;font-size:11.5px;cursor:pointer">清空</button>' : '') +
        '<button type="button" id="pco-close" aria-label="关闭" style="width:28px;height:28px;border-radius:6px;border:1px solid #363636;background:#161616;color:#C6C6C6;font-size:15px;cursor:pointer">×</button>' +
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
          ? ((it.typeZh || '3D模型') + ' · 含 AI · 无授权证书')
          : ((it.typeZh || '3D模型') + (it.isDailyFree && !isEnt ? ' · 限免' : '')));
      var priceTag = isInq
        ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">单独咨询</span>'
        : (it.unitPrice === 0 ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">' + (it.noCertificate ? '免费' : '限免') + '</span>' : ('<span class="pco-y">' + it.unitPrice + ' 积分</span>'));
      return '<div class="pco-card" style="padding:8px 10px;border:0;border-radius:10px">' +
        '<div class="pco-row" style="gap:12px">' +
          '<div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">' +
            '<div style="width:48px;height:48px;border-radius:8px;background:#0F0F0F;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center">' + thumb + '</div>' +
            '<div style="min-width:0;flex:1">' +
              '<div style="font-size:13.5px;font-weight:500;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + it.name + '</div>' +
              '<div style="font-size:11.5px;color:#8A8A8A;margin-top:2px">' + typeSub + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0">' +
            priceTag +
            (!isDirect ? '<button type="button" data-pco-rm="' + it.id + '" title="移除" aria-label="移除" style="width:26px;height:26px;border-radius:6px;color:#7A7A7A;font-size:15px;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:0;cursor:pointer">×</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var bodyHtml = '';
    if (!cart.length) {
      bodyHtml = '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">购物车暂无资产</div>';
    } else if (cartTab === 'inquiry') {
      bodyHtml = inqItems.length
        ? '<div style="display:flex;flex-direction:column;gap:8px">' + inqItems.map(function (it) { return renderItemCard(it, true); }).join('') + '</div>'
        : '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">暂无待咨询资产</div>';
    } else {
      bodyHtml = calc.items.length
        ? '<div style="display:flex;flex-direction:column;gap:8px">' + calc.items.map(function (it) { return renderItemCard(it, false); }).join('') + '</div>'
        : '<div style="padding:64px 16px;text-align:center;color:#7A7A7A;font-size:13px">暂无可直接积分结算的资产</div>';
    }

    var shortFall = Math.max(0, calc.finalTotal - st.balance);
    var remainBal = Math.max(0, st.balance - calc.finalTotal);
    var freeCnt = calc.items.filter(function (x) { return x.unitPrice === 0; }).length;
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
      footHtml = '<div class="pco-foot">' +
        '<div style="display:flex;flex-direction:column;gap:7px;font-size:12.5px;color:#A1A1A1">' +
          '<div class="pco-row"><span>当前余额</span><span style="font-family:Geist Mono,monospace;color:#C6C6C6">' + st.balance.toLocaleString('en-US') + ' 积分</span></div>' +
          '<div class="pco-row"><span>本次扣减（共 ' + payItems.length + ' 件' + (freeCnt ? (' · 含限免 ' + freeCnt + ' 件') : '') + '）</span><span class="pco-y">' + (calc.finalTotal > 0 ? ('-' + calc.finalTotal.toLocaleString('en-US')) : '0') + ' 积分</span></div>' +
          '<div class="pco-row"><span style="color:#FFFFFF;font-weight:500">支付后余额</span><span style="font-family:Geist Mono,monospace;font-weight:600;color:' + (shortFall > 0 ? '#FE6E6E' : '#FFFFFF') + '">' + (shortFall > 0 ? ('还差 ' + shortFall.toLocaleString('en-US') + ' 积分') : (remainBal.toLocaleString('en-US') + ' 积分')) + '</span></div>' +
        '</div>' +
        (shortFall > 0
          ? '<button type="button" class="pco-btn primary pay-lg" id="pco-go-topup">积分不足（还差 ' + shortFall.toLocaleString('en-US') + ' 积分），去充值</button>'
          : '<button type="button" class="pco-btn primary pay-lg" id="pco-pay-now">' + (calc.finalTotal === 0 ? '免费领取' : ('确认支付 ' + calc.finalTotal.toLocaleString('en-US') + ' 积分')) + '</button>') +
        (isEnt ? '<button type="button" class="pco-btn sm" id="pco-export-quote" style="width:100%">导出采购清单</button>' : '') +
      '</div>';
    }

    box.innerHTML = headerHtml + tabsHtml + '<div class="pco-body">' + bodyHtml + '</div>' + footHtml;

    box.querySelector('#pco-close').onclick = closeDrawer;
    box.querySelectorAll('[data-pco-tab]').forEach(function (b) {
      b.onclick = function () {
        cartTab = b.getAttribute('data-pco-tab');
        renderDrawer();
      };
    });
    box.querySelectorAll('[data-pco-rm]').forEach(function (b) {
      b.onclick = function () { removeFromCart(b.getAttribute('data-pco-rm')); };
    });
    var topupBtn = box.querySelector('#pco-go-topup');
    if (topupBtn) {
      topupBtn.onclick = function () {
        window.PBRMAX_CREDITS.openModal('topup');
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
        closeDrawer();
        openIpInquiry(inqItems.slice(), true);
      };
    }

    var quoteBtn = box.querySelector('#pco-export-quote');
    if (quoteBtn) {
      quoteBtn.onclick = function () {
        var entTotal = 0;
        var lines = payItems.map(function (it, idx) {
          var ep = typeof it.fixedPrice === 'number'
            ? it.fixedPrice
            : (window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'enterprise') || 0);
          entTotal += ep;
          return (idx + 1) + '. ' + it.name + (it.noCertificate ? ' — 含 AI 统一单价（无授权证书） ' : ' — 企业商用授权 ') + ep + ' 积分';
        });
        var content = 'PBRMAX 企业采购清单\n生成时间：' + nowStr() + '\n----------------------------------------\n' +
          lines.join('\n') + '\n----------------------------------------\n' +
          '所需积分合计：' + entTotal + ' 积分\n';
        try {
          var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'PBRMAX-企业采购清单-' + Date.now() + '.txt';
          a.click();
        } catch (_) {}
        toast('已导出企业采购清单');
      };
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
          closeDrawer();toast('空间已切换，请重新确认订单');return;
        }
        const cartNow=loadCart();
        const current=isDirect?[directBuyItem]:cartNow.filter(x=>x.priceTier!=='ip');
        if(!current.length || !current[0] || quoteKey(calcTotals(current,latest).items,latest)!==quoted){
          renderDrawer();toast('订单或余额已变更，请重新确认');return;
        }
        const owned=new Set(loadOwned().map(x=>x.id));
        if(current.some(x=>owned.has(x.id))){
          saveCart(cartNow.filter(x=>!owned.has(x.id)));
          closeDrawer();toast('已拥有该资产，无需重复购买');return;
        }
        // Roll back the local demo if a later storage write fails.
        const before=['pbrmax.credits.v2',ownedKey(),CERT_KEY,cartKey()].map(k=>[k,localStorage.getItem(k)]);
        try {
          var ok = window.PBRMAX_CREDITS.spend(calc.finalTotal, (isEnt ? '企业采购：' : '个人采购：') + payItems[0].name + (payItems.length > 1 ? (' 等 ' + payItems.length + ' 件') : ''));
          if (!ok) return;

          var certEligible = calc.items.filter(function (x) { return !x.noCertificate; });
          var noCertItems = calc.items.filter(function (x) { return Boolean(x.noCertificate); });

          if (isEnt && certEligible.length) {
            var ep = latest.enterpriseProfile || {};
            var holderName = ep.company || '深空互动娱乐有限公司';
            var projectName = ep.activeProject || '唐代雨后废墟 · UE5';
            var certPaid = certEligible.reduce(function (s, x) { return s + (x.unitPrice || 0); }, 0);
            var cert = {
              id: 'PBRMAX-CIP-' + crypto.randomUUID().slice(0,12).toUpperCase(),
              issuedAt: nowStr(),
              licenseType: 'enterprise',
              provenance: 'clean_ip',
              holderName: holderName,
              contact: ep.creditCode || '已通过企业资质核验',
              projectName: projectName,
              items: certEligible.map(function (it) {
                return { id: it.id, name: it.name, priceTier: it.priceTier, paid: it.unitPrice, tierLabel: it.tierLabel };
              }),
              totalPaid: certPaid,
              hash: fakeHash(holderName + projectName + Date.now())
            };
            var certs = loadCerts(true);
            certs.unshift(cert);
            saveCerts(certs);
            recordOwnedItems(certEligible, cert);
          } else if (!isEnt && certEligible.length) {
            // 个人版无授权证书，仅用于个人非商业项目
            recordOwnedItems(certEligible, { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
          }
          if (noCertItems.length) {
            // 含 AI 资产：按现状提供，不签发项目授权证书
            recordOwnedItems(noCertItems, { id: '', issuedAt: nowStr(), licenseType: 'ai_as_is', projectName: '含 AI · 按现状使用（无授权证书）' });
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
          throw error;
        }
        closeDrawer();
        var allNoCert = calc.items.every(function (x) { return Boolean(x.noCertificate); });
        toast(allNoCert
          ? ('已获取 ' + calc.items.length + ' 件含 AI 资产（按现状使用，不签发授权证书），可在「我的资产」查看')
          : (isEnt
            ? ('已购入 ' + calc.items.length + ' 件资产，合规授权资产可在「企业资产中心 · 授权证书」绑定项目并下载证书')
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

  function openCertificateModal(cert, justIssued) {
    ensureStyles();
    closeModal();
    var isEnt = cert.licenseType === 'enterprise';
    var isBom = cert.certScope === 'scene_bom' || Boolean(cert.bomSummary);
    var isClean = cert.provenance !== 'ai_assisted' && cert.provenance !== 'scene_bom_mixed';
    var okSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#33CD96" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px"><path d="M5 13l4 4L19 7"/></svg>';
    var noSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C97A7A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    var assetNames = (cert.items || []).map(function (i) { return i.name; }).join('、');
    var firstImg = (cert.items && cert.items[0] && cert.items[0].image) || '';
    var regions = defaultBillingRegions(cert);
    var activeRegion = (cert.billing && cert.billing.defaultRegion) || 'CN';
    var bomSum = cert.bomSummary || null;
    var cleanCnt = bomSum ? bomSum.cleanScanCount : (cert.items || []).filter(function (i) { return i.provenance !== 'ai_fill'; }).length;
    var aiCnt = bomSum ? bomSum.aiFillCount : (cert.items || []).filter(function (i) { return i.provenance === 'ai_fill'; }).length;
    var totalCnt = bomSum ? bomSum.totalCount : (cert.items ? cert.items.length : 1);

    var titleTxt = isBom
      ? (justIssued ? '整包结算成功 · 《场景级企业项目商用授权证书》已签发' : '《场景级企业项目商用授权证书》')
      : (justIssued ? '付款成功 · 电子授权书已签发' : (isEnt ? '企业商用电子授权书' : '个人非商业授权凭证'));
    var subTxt = isBom
      ? '单张整包签发 · 覆盖全场景 BOM 明细 · 严格区隔 CLEAN-IP 实扫与 AI 补差'
      : (isEnt ? '按项目商用交付 · 企业全员不限席位 · 永久可查验下载' : '个人学习与作品集使用 · 永久可重新下载');

    var bomBlockHtml = isBom
      ? '<div class="pco-bom-stats">' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">场景 BOM 总计</div><div class="pco-bom-sv">' + totalCnt + ' 件</div><div class="pco-bom-ss">' + ((bomSum && bomSum.discountLabel) || '单张整包凭证') + '</div></div>' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">CLEAN-IP 实扫</div><div class="pco-bom-sv" style="color:#33CD96">' + cleanCnt + ' 件</div><div class="pco-bom-ss">' + ((bomSum && bomSum.cleanBreakdown) || 'PBRMAX 资产库 8K 实扫') + '</div></div>' +
          '<div class="pco-bom-stat"><div class="pco-bom-sk">AI 补差（独立标注）</div><div class="pco-bom-sv">' + aiCnt + ' 件</div><div class="pco-bom-ss">不混同实扫血统 · 独立合规披露</div></div>' +
        '</div>' +
        '<div class="pco-bom-list">' +
          '<div class="pco-bom-list-hd"><span>场景 BOM 资产明细清单</span><span style="font-family:Geist Mono,monospace;font-size:11px;color:#848484;font-variant-numeric:tabular-nums">实付 ' + cert.totalPaid + ' 积分</span></div>' +
          '<div class="pco-bom-rows">' +
            (cert.items || []).map(function (item) {
              var isAiFill = item.provenance === 'ai_fill';
              return '<div class="pco-bom-row">' +
                '<div style="min-width:0"><div class="pco-bom-rname">' + item.name + '</div><div class="pco-bom-rid">ID: ' + item.id + '</div></div>' +
                '<div class="pco-bom-brand">' + (item.brand || (isAiFill ? '工坊补差' : 'PBRMAX 资产库')) + '</div>' +
                '<div><span class="pco-bom-tag ' + (isAiFill ? 'ai' : 'clean') + '">' + (isAiFill ? 'AI 补差' : 'CLEAN-IP 实扫') + '</span></div>' +
                '<div class="pco-bom-paid">' + (item.paid || 0) + ' 积分</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>'
      : '<div class="pco-dlg-asset">' +
          (firstImg ? '<div class="pco-dlg-thumb"><img src="' + firstImg + '" alt=""></div>' : '') +
          '<div class="pco-dlg-ameta">' +
            '<div class="pco-dlg-aname">' + assetNames + '</div>' +
            '<div class="pco-dlg-asub">共 ' + totalCnt + ' 件资产 · 实付 ' + cert.totalPaid + ' 积分 · ' + cert.issuedAt + '</div>' +
          '</div>' +
          '<span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;padding:4px 10px;border-radius:999px;background:#242424;font-size:11.5px;font-weight:500;color:#D4D4D4;white-space:nowrap">' +
            '<span style="width:6px;height:6px;border-radius:50%;background:' + (isClean ? '#33CD96' : '#C8B874') + '"></span>' + (isClean ? '实景扫描 · 非 AI 生成' : 'AI 辅助标注') +
          '</span>' +
        '</div>';

    var billingBlockHtml = isEnt
      ? '<div class="pco-bill-sec">' +
          '<div class="pco-bill-top">' +
            '<span style="font-size:12px;font-weight:600;color:#B8B8B8">财务票据与税务账单语义</span>' +
            '<div class="pco-bill-tabs" role="tablist" aria-label="选择票据地区">' +
              ['CN', 'US', 'EU', 'JP'].map(function (rk) {
                var rObj = regions[rk];
                return '<button type="button" class="pco-bill-tab' + (rk === activeRegion ? ' active' : '') + '" data-bill-reg="' + rk + '" role="tab" aria-selected="' + (rk === activeRegion) + '">' + (rObj ? rObj.label : rk) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="pco-bill-grid" id="pco-bill-grid"></div>' +
        '</div>'
      : '';

    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-dlg' + (isBom ? ' is-bom' : '') + '">' +
      '<div class="pco-dlg-hd">' +
        '<div>' +
          '<h3 class="pco-dlg-title">' + titleTxt + '</h3>' +
          '<div style="font-size:12.5px;color:#848484;margin-top:4px">' + subTxt + '</div>' +
        '</div>' +
        '<button type="button" class="pco-dlg-x" id="pco-m-close" aria-label="关闭"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
      '</div>' +
      bomBlockHtml +
      '<div style="border-radius:12px;background:#1A1A1A;border:1px solid #262626;overflow:hidden">' +
        '<div style="padding:14px 18px;display:flex;flex-direction:column;gap:9px">' +
          '<div style="font-size:12px;font-weight:600;color:#A6A6A6">核心授权权益</div>' +
          '<div style="display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5;color:#B4B4B4">' + okSvg + '<span><strong style="color:#FFFFFF">' + (isBom ? '单张整包项目商用交付' : (isEnt ? '项目商用交付' : '个人学习与作品集')) + '</strong> — ' + (isBom ? '本单张证书统一覆盖整套 Scene BOM 内全部资产，企业全员及外包协作成员均可在绑定项目内跨 UE5 / Blender / Unity 交付' : (isEnt ? '适用于已绑定项目的游戏、影视、广告、建筑与互动产品交付，支持全引擎二次修改' : '适用于个人学习与非商业作品集，支持全引擎自由编辑')) + '</span></div>' +
          '<div style="display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5;color:#B4B4B4">' + noSvg + '<span><strong style="color:#FFFFFF">血统隔离与使用限制</strong> — CLEAN-IP 实扫资产严禁二次分发转售及用于生成式 AI 模型训练（NoAI）；AI 补差件已单独列明便于发行平台披露</span></div>' +
        '</div>' +
      '</div>' +
      billingBlockHtml +
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:13px 16px;border-radius:12px;background:#161616;border:1px solid #262626">' +
        '<div style="min-width:0"><div style="font-size:11px;color:#7C7C7C">被授权主体</div><div style="font-size:12.5px;font-weight:500;color:#E4E4E4;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + cert.holderName + '</div></div>' +
        '<div style="min-width:0"><div style="font-size:11px;color:#7C7C7C">绑定项目</div><div style="font-size:12.5px;font-weight:500;color:#E4E4E4;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + cert.projectName + '</div></div>' +
        '<div style="min-width:0"><div style="font-size:11px;color:#7C7C7C">证书编号</div><div style="font-family:Geist Mono,monospace;font-size:12px;font-weight:500;color:#E4E4E4;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums">' + cert.id + '</div></div>' +
      '</div>' +
      '<div class="pco-dlg-ft">' +
        '<button type="button" class="pco-dlg-cancel" id="pco-dl-cert">下载电子授权书</button>' +
        '<div class="pco-dlg-btns">' +
          '<button type="button" class="pco-dlg-cancel" id="pco-go-certs">证书库</button>' +
          '<button type="button" class="pco-btn primary pco-dlg-sub" id="pco-go-assets">前往我的资产 →</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);

    function renderBillingRegion(rk) {
      activeRegion = rk;
      var rObj = regions[rk] || regions.CN;
      var grid = ov.querySelector('#pco-bill-grid');
      if (grid && rObj) {
        grid.innerHTML =
          '<div><div class="pco-bill-k">票据类型</div><div class="pco-bill-v">' + rObj.invoiceType + '</div></div>' +
          '<div><div class="pco-bill-k">' + rObj.taxIdLabel + '</div><div class="pco-bill-v" style="font-family:Geist Mono,monospace">' + rObj.taxId + '</div></div>' +
          '<div><div class="pco-bill-k">结算主体</div><div class="pco-bill-v">' + rObj.entity + '</div></div>' +
          '<div><div class="pco-bill-k">结算方式</div><div class="pco-bill-v">' + rObj.settlement + '</div></div>';
      }
      ov.querySelectorAll('[data-bill-reg]').forEach(function (btn) {
        var act = btn.getAttribute('data-bill-reg') === rk;
        btn.classList.toggle('active', act);
        btn.setAttribute('aria-selected', String(act));
      });
    }
    if (isEnt) {
      renderBillingRegion(activeRegion);
      ov.querySelectorAll('[data-bill-reg]').forEach(function (btn) {
        btn.onclick = function () { renderBillingRegion(btn.getAttribute('data-bill-reg')); };
      });
    }

    ov.querySelector('#pco-m-close').onclick = closeModal;
    ov.querySelector('#pco-dl-cert').onclick = function () {
      var curBill = regions[activeRegion] || regions.CN;
      var bomTableHtml = isBom
        ? '<table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:12px"><thead><tr style="border-bottom:1px solid #ddd;text-align:left"><th style="padding:6px 4px">编号</th><th style="padding:6px 4px">资产名称</th><th style="padding:6px 4px">来源</th><th style="padding:6px 4px">血统分类</th><th style="padding:6px 4px;text-align:right">积分</th></tr></thead><tbody>' +
          (cert.items || []).map(function (item) {
            var isAiFill = item.provenance === 'ai_fill';
            return '<tr style="border-bottom:1px solid #eee"><td style="padding:6px 4px;font-family:monospace">' + item.id + '</td><td style="padding:6px 4px">' + item.name + '</td><td style="padding:6px 4px">' + (item.brand || 'PBRMAX 资产库') + '</td><td style="padding:6px 4px">' + (isAiFill ? 'AI 补差' : 'CLEAN-IP 实扫') + '</td><td style="padding:6px 4px;text-align:right">' + (item.paid || 0) + '</td></tr>';
          }).join('') +
          '</tbody></table>'
        : '';
      var htmlDoc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + (isBom ? 'PBRMAX 场景级企业项目商用授权证书' : 'PBRMAX 正式授权书') + ' - ' + cert.id + '<' + '/title>' +
        '<style>body{font-family:-apple-system,"PingFang SC",sans-serif;color:#111;max-width:740px;margin:48px auto;padding:0 24px;line-height:1.7}h1{font-size:22px;margin:0 0 6px}.sub{color:#666;font-size:13px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #e5e5e5}.box{background:#f7f7f7;border-radius:10px;padding:16px 20px;margin:16px 0;font-size:13px}<' + '/style><' + '/head><body>' +
        '<h1>' + (isBom ? 'PBRMAX 场景级企业项目商用授权证书' : 'PBRMAX 正版商用授权书') + '</h1><div class="sub">证书编号：' + cert.id + ' · 签发时间：' + cert.issuedAt + '</div>' +
        '<div class="box"><div><strong>被授权主体：</strong>' + cert.holderName + '（' + cert.contact + '）</div><div><strong>授权类型：</strong>' + (isBom ? ('场景 BOM 整包企业商用授权（共 ' + totalCnt + ' 件：CLEAN-IP 实扫 ' + cleanCnt + ' 件 / AI 补差 ' + aiCnt + ' 件）') : (isEnt ? '企业商用授权（企业全员不限席位）' : '个人非商业授权')) + '</div><div><strong>绑定项目：</strong>' + cert.projectName + '</div>' + (isBom ? bomTableHtml : ('<div><strong>授权资产：</strong>' + assetNames + '</div><div><strong>内容来源：</strong>' + (isClean ? '实景扫描 / 人工原创（非 AI 生成）' : 'AI 辅助生成商用授权') + '</div>')) + '</div>' +
        (isEnt && curBill ? '<div class="box"><div><strong>财务票据语义（' + curBill.label + '）：</strong>' + curBill.invoiceType + '</div><div><strong>' + curBill.taxIdLabel + '：</strong>' + curBill.taxId + '</div><div><strong>结算主体：</strong>' + curBill.entity + '</div><div><strong>结算方式：</strong>' + curBill.settlement + '</div></div>' : '') +
        '<div class="box"><strong>核验指纹：</strong>' + cert.hash + '</div><' + '/body><' + '/html>';
      try {
        var blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (isBom ? 'PBRMAX-场景级商用授权证书-' : 'PBRMAX-授权书-') + cert.id + '.html';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      } catch (_) {}
      toast('已下载电子授权书：' + cert.id);
    };
    var goAssetsBtn = ov.querySelector('#pco-go-assets');
    if (goAssetsBtn) goAssetsBtn.onclick = function () {
      closeModal();
      try {
        window.parent.postMessage({ name: 'irise-prototype-export:navigate', data: { targetPage: 'dashboard', params: {} } }, '*');
      } catch (_) {}
    };
    ov.querySelector('#pco-go-certs').onclick = function () {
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
    var st = window.PBRMAX_CREDITS ? window.PBRMAX_CREDITS.getState() : { enterpriseProfile: {}, personalProfile: {} };
    var firstItem = list[0] || {};
    var thumbSrc = healSampleImg(firstItem.image || '');
    var subMeta = list.length > 1
      ? ('共 ' + list.length + ' 件 IP 典藏 · ' + list.map(function (x) { return x.name; }).slice(0, 3).join('、'))
      : ([firstItem.id ? ('ID:' + firstItem.id) : '', firstItem.spec || '8K 16-bit 原始扫描 · 专属合规证书'].filter(Boolean).join(' · '));
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-dlg">' +
      '<div class="pco-dlg-hd">' +
        '<h3 class="pco-dlg-title">IP 典藏 · 项目授权咨询</h3>' +
        '<button type="button" class="pco-dlg-x" id="pco-ip-close" aria-label="关闭"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6L18 18M18 6L6 18"/></svg></button>' +
      '</div>' +
      '<div class="pco-dlg-asset">' +
        '<div class="pco-dlg-thumb">' + (thumbSrc ? ('<img src="' + thumbSrc + '" alt="" onerror="this.style.display=\'none\'" />') : '<span style="color:#666;font-size:11px">IP</span>') + '</div>' +
        '<div class="pco-dlg-ameta">' +
          '<div class="pco-dlg-aname">' + summaryLabel + '</div>' +
          '<div class="pco-dlg-asub">' + subMeta + '</div>' +
        '</div>' +
      '</div>' +
      '<p class="pco-dlg-desc">彩塑、佛像与整栋古建等 IP 级资产采用按项目单独签约授权，交付全精度原始扫描数据与专属合规证书。</p>' +
      '<div class="pco-dlg-grid2">' +
        '<div class="pco-dlg-fld">' +
          '<div class="pco-dlg-lbl"><span>公司 / 工作室</span></div>' +
          '<input class="pco-in" id="pco-ip-co" placeholder="例如：深空互动娱乐" value="' + ((st.enterpriseProfile && st.enterpriseProfile.company) || '') + '" />' +
        '</div>' +
        '<div class="pco-dlg-fld">' +
          '<div class="pco-dlg-lbl"><span>联系方式</span><span class="opt">手机 / 微信</span></div>' +
          '<input class="pco-in" id="pco-ip-phone" placeholder="便于商务快速对接" value="' + ((st.personalProfile && st.personalProfile.phone) || '') + '" />' +
        '</div>' +
      '</div>' +
      '<div class="pco-dlg-fld">' +
        '<div class="pco-dlg-lbl"><span>使用项目与周期</span><span class="opt">选填</span></div>' +
        '<input class="pco-in" id="pco-ip-proj" placeholder="例如：唐代雨后废墟 · UE5 / 预计 2027 Q2 上线" value="' + ((st.enterpriseProfile && st.enterpriseProfile.activeProject) || '') + '" />' +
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
    ov.querySelector('#pco-ip-close').onclick = closeModal;
    ov.querySelector('#pco-ip-cancel').onclick = closeModal;
    ov.querySelector('#pco-ip-sub').onclick = function () {
      if (fromCart && list.length) {
        var ids = list.map(function (x) { return x.id; });
        saveCart(loadCart().filter(function (x) { return ids.indexOf(x.id) === -1; }));
      }
      toast('已提交「' + summaryLabel + '」项目咨询，商务将在 15 分钟内对接报价');
      closeModal();
    };
  }

  function claimDailyFreeAsset(asset) {
    if (!asset || activeAcct()!=='personal' || isOwned(asset.id)) return;
    window.PBRMAX_CREDITS.claimDailyFree(asset.id);
    recordOwnedItems([asset], { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
    toast('已免费领取「' + asset.name + '」（个人非商业用途），可在「我的资产」查看');
  }

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'pbrmax-open-cart') openCart(false, Boolean(d.instant), Boolean(d.silent));
    else if (d.type === 'pbrmax-close-cart') closeDrawer(Boolean(d.silent));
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

  function updateCertificateProject(certId, projectName) {
    if (activeAcct() !== 'enterprise' || !certId || !projectName || !projectName.trim()) return null;
    var certs = loadCerts(true);
    var target = certs.find(function (c) { return c.id === certId; });
    if (!target) return null;
    target.projectName = projectName.trim();
    saveCerts(certs);
    const assets=loadOwned('enterprise');
    for(const asset of assets)if(asset.certId===certId)asset.projectName=target.projectName;
    saveOwned(assets,'enterprise');
    toast('已更新授权项目为「' + target.projectName + '」');
    return target;
  }

  // Storage events only fire in other tabs. Invalidate stale checkout views there.
  window.addEventListener('storage',function(e){
    if(e.key===ownedKey()){
      window.dispatchEvent(new CustomEvent('pbrmax:owned-changed'));
      if(directBuyItem && isOwned(directBuyItem.id))closeDrawer();
    }
    if(e.key===cartKey() || e.key===ownedKey())renderDrawer();
  });
  window.PBRMAX_CREDITS.subscribe(function(st){
    if(st.accountType!==window.PBRMAX_STORE.space){closeDrawer();closeModal();}
    else renderDrawer();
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

  window.PBRMAX_CHECKOUT = {
    getCart: loadCart,
    getOwnedItems: loadOwned,
    updateCertificateProject: updateCertificateProject,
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
    claimDailyFreeAsset: claimDailyFreeAsset,
    claimDailyFreeBatch: claimDailyFreeBatch
  };

  setTimeout(function () { notifyCart(loadCart().length); }, 150);
})();
