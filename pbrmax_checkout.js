/* PBRMAX V1 Global Cart, Painless License Verification & Certificate Issuer */
(function () {
  if (window.PBRMAX_CHECKOUT) return;
  var CART_PREFIX = 'pbrmax.cart.';
  var OWNED_PREFIX = 'pbrmax.owned.';
  var CERT_KEY = 'pbrmax.certs.v1';
  var directBuyItem = null;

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
      { id: 'ast-013', name: '鲜切水蜜桃', image: 'assets/peach/turntable/frame_00.jpg', priceTier: 'l1', tierLabel: 'PBRMAX 扫描级', spec: '4K PBR · 36.8K 面', typeZh: '3D 模型', certId: 'PBRMAX-PER-2026-0038', ownedAt: '2026-12-09 11:05', licenseType: 'personal', projectName: '个人项目授权（1 席位）' }
    ],
    enterprise: [
      { id: 'ast-004', name: '风化砂岩巨石', image: 'assets/rock/8bit_T_Rock_Albedo_1K.png', priceTier: 'l2', tierLabel: 'PBRMAX 扫描级', spec: '8K PBR · 13.8K 面', typeZh: '3D 模型', certId: 'PBRMAX-CIP-2026-0041', ownedAt: '2026-12-08 14:22', licenseType: 'enterprise', projectName: '唐代雨后废墟 · UE5' }
    ]
  };

  var DEFAULT_CERTS = [
    {
      id: 'PBRMAX-CIP-2026-0041',
      issuedAt: '2026-12-08 14:22',
      licenseType: 'enterprise',
      provenance: 'clean_ip',
      holderName: '深空互动娱乐有限公司',
      contact: '91310115MA1K48X92Q',
      projectName: '唐代雨后废墟 · UE5',
      items: [{ id: 'ast-004', name: '风化砂岩巨石', priceTier: 'l2', paid: 600, tierLabel: 'PBRMAX 扫描级' }],
      totalPaid: 600,
      hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    },
    {
      id: 'PBRMAX-PER-2026-0038',
      issuedAt: '2026-12-09 11:05',
      licenseType: 'personal',
      provenance: 'clean_ip',
      holderName: '林蔚',
      contact: '138****8821',
      projectName: '个人项目授权（1 席位）',
      items: [{ id: 'ast-013', name: '鲜切水蜜桃', priceTier: 'l1', paid: 50, tierLabel: 'PBRMAX 扫描级' }],
      totalPaid: 50,
      hash: '7c9e6679742540de944be07fc1f90ae7c2d08f4e2a1f88e334a092a31c908b12'
    }
  ];

  function loadCart(acct) {
    try {
      var arr = JSON.parse(localStorage.getItem(cartKey(acct)) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }
  function saveCart(arr, acct) {
    try { localStorage.setItem(cartKey(acct), JSON.stringify(arr)); } catch (_) {}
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
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return (DEFAULT_OWNED[mode] || []).slice(); }
  }
  function saveOwned(arr, acct) {
    var mode = acct || activeAcct();
    try { localStorage.setItem(ownedKey(mode), JSON.stringify(arr)); } catch (_) {}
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
      }
    } catch (_) { all = DEFAULT_CERTS.slice(); }
    if (includeAll) return all;
    var mode = activeAcct();
    return all.filter(function (c) { return (c.licenseType || 'personal') === mode; });
  }
  function saveCerts(arr) {
    try { localStorage.setItem(CERT_KEY, JSON.stringify(arr)); } catch (_) {}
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
    if (!item || !item.id) return false;
    if (item.priceTier === 'ip') {
      openIpInquiry(item);
      return false;
    }
    var cart = loadCart();
    if (cart.some(function (x) { return x.id === item.id; })) {
      toast('「' + item.name + '」已在购物车中');
      return false;
    }
    cart.push({
      id: item.id,
      name: item.name,
      image: item.image || '',
      typeZh: item.typeZh || '3D 模型',
      priceTier: item.priceTier || 'l2',
      tierLabel: item.tierLabel || 'PBRMAX 扫描级',
      provenance: item.tier === 'gen' ? 'ai_assisted' : 'clean_ip',
      spec: item.spec || '8K PBR',
      isDailyFree: !!item.isDailyFree
    });
    saveCart(cart);
    toast('已加入购物车：' + item.name + '（共 ' + cart.length + ' 件）');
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
      '.pco-ov{position:fixed;inset:0;z-index:99985;background:rgba(0,0,0,0.58);display:flex;justify-content:flex-end;font-family:"PingFang SC","Geist","Microsoft YaHei",system-ui,sans-serif;color:#FFFFFF;}',
      '.pco-ov.center{justify-content:center;align-items:center;padding:20px;}',
      '@keyframes pcoSlideIn{from{transform:translateX(100%);}to{transform:translateX(0);}}',
      '.pco-drawer{width:100%;max-width:460px;height:100%;background:#0F0F0F;border-left:1px solid #262626;display:flex;flex-direction:column;box-shadow:-20px 0 60px rgba(0,0,0,0.85);animation:pcoSlideIn 220ms cubic-bezier(0.22,1,0.36,1);}',
      '.pco-head{padding:16px 20px;border-bottom:1px solid #262626;display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-body{flex:1;overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:14px;}',
      '.pco-foot{padding:16px 20px;border-top:1px solid #262626;background:#0F0F0F;display:flex;flex-direction:column;gap:10px;}',
      '.pco-card{padding:12px 14px;border-radius:8px;border:1px solid #262626;background:#161616;}',
      '.pco-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-btn{height:36px;padding:0 14px;border-radius:6px;border:1px solid #363636;background:#262626;color:#FFFFFF;font-size:12.5px;font-weight:500;cursor:pointer;transition:all 120ms;}',
      '.pco-btn:hover{background:#363636;border-color:#484848;}',
      '.pco-btn.primary{background:#FFFFFF;color:#000000;border-color:#FFFFFF;font-weight:600;}',
      '.pco-btn.primary:hover{background:#EFEFEF;}',
      '.pco-btn.sm{height:28px;padding:0 10px;font-size:11.5px;}',
      '.pco-in{width:100%;height:34px;padding:0 10px;border-radius:6px;border:1px solid #363636;background:#0F0F0F;color:#FFFFFF;font-size:12.5px;outline:none;}',
      '.pco-in:focus{border-color:#FFFFFF;}',
      '.pco-seg{display:inline-flex;padding:2px;border-radius:6px;background:#0F0F0F;border:1px solid #262626;gap:2px;}',
      '.pco-seg button{height:24px;padding:0 10px;border-radius:4px;font-size:11.5px;color:#C6C6C6;border:none;background:none;cursor:pointer;}',
      '.pco-seg button.active{background:#FFFFFF;color:#000000;font-weight:600;}',
      '.pco-y{color:#FAE319;font-family:"Geist Mono",ui-monospace,monospace;font-weight:600;}',
      '.pco-modal{width:100%;max-width:600px;max-height:90vh;overflow:auto;border-radius:12px;border:1px solid #363636;background:#0F0F0F;box-shadow:0 30px 90px rgba(0,0,0,0.9);}',
      '.pco-cert-box{padding:20px;border-radius:8px;border:1px solid #363636;background:#161616;display:flex;flex-direction:column;gap:12px;}',
      '.pco-cert-kv{display:grid;grid-template-columns:110px 1fr;gap:8px;font-size:12px;padding:7px 0;border-bottom:1px solid #262626;}',
      '.pco-cert-kv:last-child{border-bottom:none;}'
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

  function closeDrawer() {
    directBuyItem = null;
    var el = document.getElementById('pbrmax-co-drawer-ov');
    if (el) el.remove();
    notifyDrawer(false);
  }

  function closeModal() {
    var el = document.getElementById('pbrmax-co-modal-ov');
    if (el) el.remove();
  }

  function openCart(preserveDirect) {
    ensureStyles();
    if (!preserveDirect) directBuyItem = null;
    var oldOv = document.getElementById('pbrmax-co-drawer-ov');
    if (oldOv) oldOv.remove();
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-drawer-ov';
    ov.className = 'pco-ov';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeDrawer(); });
    ov.innerHTML = '<div class="pco-drawer" id="pbrmax-co-drawer"></div>';
    document.body.appendChild(ov);
    notifyDrawer(true);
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
      var unit = window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, st.accountType);
      if (it.isDailyFree && !isEnt) unit = 0;
      subtotal += (unit || 0);
      return Object.assign({}, it, { unitPrice: unit || 0 });
    });
    var rate = isEnt ? 1.0 : window.PBRMAX_CREDITS.getVolumeDiscount(items.length);
    var finalTotal = Math.round(subtotal * rate);
    var saved = subtotal - finalTotal;
    return { items: pricedItems, subtotal: subtotal, rate: rate, finalTotal: finalTotal, saved: saved };
  }

  function renderDrawer() {
    var box = document.getElementById('pbrmax-co-drawer');
    if (!box || !window.PBRMAX_CREDITS) return;
    var st = window.PBRMAX_CREDITS.getState();
    var isEnt = st.accountType === 'enterprise';
    var isDirect = Boolean(directBuyItem);
    var cart = isDirect ? [directBuyItem] : loadCart();
    var calc = calcTotals(cart, st);
    var nextTier = (!isEnt && !isDirect) ? window.PBRMAX_CREDITS.getNextVolumeTier(cart.length) : null;

    var headerHtml = '<div class="pco-head">' +
      '<div>' +
        '<div style="font-size:15px;font-weight:600">' + (isDirect ? (isEnt ? '企业单品快速结算' : '个人单品快速结算') : (isEnt ? '企业采购清单与结算' : '采购清单与结算')) + '</div>' +
        '<div style="font-size:11.5px;color:#7A7A7A;margin-top:2px">' + (isDirect ? '仅结算当前单品，不影响购物车内其他待选资产' : (isEnt ? '企业商用授权 · 仅扣减积分（按充值包开票）' : '个人项目授权 · 仅扣减积分（按充值包开票）')) + '</div>' +
      '</div>' +
      '<button type="button" class="pco-btn sm" id="pco-close">×</button>' +
    '</div>';

    var bodyHtml = '';
    if (!cart.length) {
      bodyHtml = '<div style="padding:48px 16px;text-align:center;color:#7A7A7A;font-size:13px">' +
        '<div style="font-size:15px;color:#C6C6C6;margin-bottom:8px">购物车暂无资产</div>' +
        '<div>' + (isEnt
          ? '在资产库挑选 3D 模型或贴图材质加入企业采购清单，结算时绑定授权项目并自动签发《企业项目合规证书》。'
          : '在资产库挑选 3D 模型或贴图材质加入清单，满 3 件起自动享阶梯折扣（最高 6 折）。') + '</div>' +
      '</div>';
    } else {
      if (!isEnt) {
        var tierBar = nextTier
          ? ('当前 ' + cart.length + ' 件' + (calc.rate < 1 ? ('（已享 ' + Math.round(calc.rate * 100) + ' 折）') : '') + '，再加 <strong style="color:#FFFFFF">' + nextTier.needed + ' 件</strong> 即可享 <span class="pco-y">' + nextTier.label + '</span>')
          : ('已达最高件数阶梯 <span class="pco-y">6 折</span>');
        bodyHtml += '<div class="pco-card" style="font-size:12px;color:#C6C6C6">' +
          '<div class="pco-row"><span>个人件数阶梯折</span><span style="font-size:11px;color:#7A7A7A">3件95折 · 5件9折 · 10件8折 · 30件7折</span></div>' +
          '<div style="margin-top:6px">' + tierBar + '</div>' +
        '</div>';
      } else {
        bodyHtml += '<div class="pco-card" style="font-size:12px;color:#C6C6C6;line-height:1.55">' +
          '<div class="pco-row"><strong style="color:#FFFFFF">企业商用授权模式</strong><button type="button" class="pco-btn sm" id="pco-open-ent-plans">企业年框咨询 →</button></div>' +
          '<div style="margin-top:4px;color:#7A7A7A">公司全员不限席位共享 · 购买必选授权项目 · 自动签发法务级《企业项目合规证书》</div>' +
        '</div>';
      }

      // Items list
      bodyHtml += '<div style="display:flex;flex-direction:column;gap:8px">' + calc.items.map(function (it) {
        return '<div class="pco-card" style="padding:10px 12px">' +
          '<div class="pco-row">' +
            '<div style="min-width:0">' +
              '<div style="font-size:13px;font-weight:500;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + it.name + ' <span style="font-family:Geist Mono,monospace;font-size:10.5px;color:#7A7A7A;font-weight:400">' + it.id + '</span></div>' +
              '<div style="font-size:11px;color:#7A7A7A;margin-top:2px">' + it.tierLabel + ' · ' + (window.PBRMAX_CREDITS.ASSET_PRICES[it.priceTier] ? window.PBRMAX_CREDITS.ASSET_PRICES[it.priceTier].label : 'L2 标准件') + (it.isDailyFree && !isEnt ? ' · 每日限免' : '') + '</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0">' +
              '<span class="pco-y">' + (it.unitPrice === 0 ? '限免 0 积分' : (it.unitPrice + ' 积分')) + '</span>' +
              (!isDirect ? '<button type="button" class="pco-btn sm" data-pco-rm="' + it.id + '" title="移除">移除</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';

      // Embedded Painless Verification Form ("授权证书抬头")
      if (!isEnt) {
        var isIntl = st.region === 'intl';
        bodyHtml += '<div class="pco-card" style="display:flex;flex-direction:column;gap:9px">' +
          '<div class="pco-row">' +
            '<strong style="font-size:12.5px;color:#FFFFFF">《个人正版授权书》抬头信息</strong>' +
            '<div class="pco-seg">' +
              '<button type="button" class="' + (!isIntl ? 'active' : '') + '" data-pco-reg="cn">国内版</button>' +
              '<button type="button" class="' + (isIntl ? 'active' : '') + '" data-pco-reg="intl">国际版</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:11.5px;color:#7A7A7A;line-height:1.5">付款后即刻签发具有法律效力的个人电子授权书（限个人或 ≤5 人且年营收 ＜100 万团队，1 席位）。</div>' +
          '<input class="pco-in" id="pco-p-name" placeholder="真实姓名（将印制在授权证书抬头）" value="' + (st.personalProfile.name || '') + '" />' +
          (isIntl
            ? '<input class="pco-in" id="pco-p-contact" type="email" placeholder="接收电子授权书的邮箱（Email）" value="' + (st.personalProfile.email || '') + '" />'
            : '<input class="pco-in" id="pco-p-contact" type="tel" placeholder="绑定手机号（用于电子授权书核验与下载）" value="' + (st.personalProfile.phone || '') + '" />') +
        '</div>';
      } else {
        var ep = st.enterpriseProfile || {};
        var projs = Array.isArray(ep.projects) && ep.projects.length ? ep.projects : ['唐代雨后废墟 · UE5'];
        bodyHtml += '<div class="pco-card" style="display:flex;flex-direction:column;gap:9px">' +
          '<div class="pco-row">' +
            '<strong style="font-size:12.5px;color:#FFFFFF">《企业项目合规证书》主体与项目</strong>' +
            '<span style="font-size:11px;padding:2px 7px;border-radius:4px;border:1px solid ' + (ep.verified ? '#484848' : '#363636') + ';color:' + (ep.verified ? '#FFFFFF' : '#C6C6C6') + '">' + (ep.verified ? '✓ 企业已核验' : '待验证企业') + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px">' +
            '<input class="pco-in" id="pco-e-co" placeholder="公司全称（需企业资质核验）" value="' + (ep.company || '') + '" />' +
            '<button type="button" class="pco-btn sm" id="pco-e-verify" style="flex-shrink:0;height:34px">' + (ep.verified ? '已验证' : '核验企业') + '</button>' +
          '</div>' +
          '<div style="display:flex;gap:6px">' +
            '<select class="pco-in" id="pco-e-proj">' +
              projs.map(function (p) { return '<option value="' + p + '"' + (p === ep.activeProject ? ' selected' : '') + '>' + p + '</option>'; }).join('') +
            '</select>' +
            '<button type="button" class="pco-btn sm" id="pco-e-add-proj" style="flex-shrink:0;height:34px">+ 新项目</button>' +
          '</div>' +
          '<div style="font-size:11px;color:#7A7A7A">企业授权绑定至所选项目，同一资产用于新项目需另行授权；已购资产永久可下载。</div>' +
        '</div>';
      }
    }

    var shortFall = Math.max(0, calc.finalTotal - st.balance);
    var footHtml = '';
    if (cart.length) {
      footHtml = '<div class="pco-foot">' +
        '<div style="display:flex;flex-direction:column;gap:5px;font-size:12px;color:#C6C6C6">' +
          '<div class="pco-row"><span>资产小计（' + cart.length + ' 件）</span><span style="font-family:Geist Mono,monospace">' + calc.subtotal.toLocaleString('en-US') + ' 积分</span></div>' +
          (calc.saved > 0 ? '<div class="pco-row"><span>个人阶梯折扣（' + Math.round(calc.rate * 100) + ' 折）</span><span class="pco-y">-' + calc.saved.toLocaleString('en-US') + ' 积分</span></div>' : '') +
          '<div class="pco-row"><span>本次扣减（可用 ' + st.balance.toLocaleString('en-US') + ' 积分）</span><span class="pco-y">' + calc.finalTotal.toLocaleString('en-US') + ' 积分</span></div>' +
          '<div style="font-size:11px;color:#7A7A7A">资产采购仅扣减积分，不单独开具发票；报销发票请按积分包充值记录申请。</div>' +
        '</div>' +
        (shortFall > 0
          ? '<button type="button" class="pco-btn primary" id="pco-go-topup">积分不足（还差 ' + shortFall + ' 积分），立即充值积分包</button>'
          : '<button type="button" class="pco-btn primary" id="pco-pay-now">确认扣减 ' + calc.finalTotal.toLocaleString('en-US') + ' 积分并签发授权证书</button>') +
        '<div style="display:flex;gap:8px">' +
          (isEnt ? '<button type="button" class="pco-btn sm" id="pco-export-quote" style="flex:1">导出企业采购报价单</button>' : '') +
          (!isDirect ? '<button type="button" class="pco-btn sm" id="pco-clear"' + (!isEnt ? ' style="flex:1"' : '') + '>清空清单</button>' : '') +
        '</div>' +
      '</div>';
    }

    box.innerHTML = headerHtml + '<div class="pco-body">' + bodyHtml + '</div>' + footHtml;

    box.querySelector('#pco-close').onclick = closeDrawer;
    box.querySelectorAll('[data-pco-reg]').forEach(function (b) {
      b.onclick = function () {
        window.PBRMAX_CREDITS.setRegion(b.getAttribute('data-pco-reg'));
        renderDrawer();
      };
    });
    box.querySelectorAll('[data-pco-rm]').forEach(function (b) {
      b.onclick = function () { removeFromCart(b.getAttribute('data-pco-rm')); };
    });
    var entPlanBtn = box.querySelector('#pco-open-ent-plans');
    if (entPlanBtn) entPlanBtn.onclick = function () { window.PBRMAX_CREDITS.openModal('enterprise'); };

    var verBtn = box.querySelector('#pco-e-verify');
    if (verBtn) {
      verBtn.onclick = function () {
        if (window.PBRMAX_CREDITS && window.PBRMAX_CREDITS.openEnterpriseVerify) {
          window.PBRMAX_CREDITS.openEnterpriseVerify();
        }
      };
    }
    var addProjBtn = box.querySelector('#pco-e-add-proj');
    if (addProjBtn) {
      addProjBtn.onclick = function () {
        var np = window.prompt('输入新登记的授权项目名称（如：明代古建街区 · UE5）');
        if (!np || !np.trim()) return;
        var ep = window.PBRMAX_CREDITS.getState().enterpriseProfile;
        var list = (ep.projects || []).slice();
        if (list.indexOf(np.trim()) === -1) list.unshift(np.trim());
        window.PBRMAX_CREDITS.updateEnterpriseProfile({ projects: list, activeProject: np.trim() });
        renderDrawer();
      };
    }
    var topupBtn = box.querySelector('#pco-go-topup');
    if (topupBtn) {
      topupBtn.onclick = function () {
        window.PBRMAX_CREDITS.openModal('topup', '当前订单需要 ' + calc.finalTotal + ' 积分，充值后永久有效，最高多送 20%');
      };
    }
    var clearBtn = box.querySelector('#pco-clear');
    if (clearBtn) clearBtn.onclick = function () { saveCart([]); renderDrawer(); };

    var quoteBtn = box.querySelector('#pco-export-quote');
    if (quoteBtn) {
      quoteBtn.onclick = function () {
        var entTotal = 0;
        var lines = cart.map(function (it, idx) {
          var ep = window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'enterprise') || 0;
          entTotal += ep;
          return (idx + 1) + '. ' + it.name + '（' + it.tierLabel + '） — 企业商用授权 ' + ep + ' 积分';
        });
        var content = 'PBRMAX 企业采购积分清单\n生成时间：' + nowStr() + '\n----------------------------------------\n' +
          lines.join('\n') + '\n----------------------------------------\n' +
          '所需积分合计：' + entTotal + ' 积分\n' +
          '开票与报销说明：单次资产采购仅扣减积分，不单独开具发票；企业采购积分充值包或签署年框时，统一按实付现金开具增值税发票用于财务报销。\n' +
          '企业年框权益：如项目采购体量较大，可预约 PBRMAX 商务团队获取专属年度框架与对公合同。\n' +
          '授权说明：不限企业席位，绑定授权项目，全套签发 Clean-IP《企业商用合规证书》。\n';
        try {
          var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'PBRMAX-企业采购报价单-' + Date.now() + '.txt';
          a.click();
        } catch (_) {}
        toast('已导出《企业采购报价单》，可直接发给采购/主美审批');
      };
    }

    var payBtn = box.querySelector('#pco-pay-now');
    if (payBtn) {
      payBtn.onclick = function () {
        var holderName = '';
        var contact = '';
        var projectName = '';
        if (!isEnt) {
          holderName = (box.querySelector('#pco-p-name').value || '').trim();
          contact = (box.querySelector('#pco-p-contact').value || '').trim();
          if (!holderName || !contact) {
            toast(st.region === 'intl' ? '请填写真实姓名与邮箱以签发授权书' : '请填写真实姓名与手机号以签发授权书');
            return;
          }
          var patch = { name: holderName, verified: true };
          if (st.region === 'intl') patch.email = contact; else patch.phone = contact;
          window.PBRMAX_CREDITS.updatePersonalProfile(patch);
          projectName = '个人项目授权（1 席位）';
        } else {
          holderName = (box.querySelector('#pco-e-co').value || '').trim();
          projectName = box.querySelector('#pco-e-proj').value || '未命名项目';
          if (!holderName) { toast('请填写并核验公司全称'); return; }
          window.PBRMAX_CREDITS.updateEnterpriseProfile({ company: holderName, verified: true, activeProject: projectName });
          contact = st.enterpriseProfile.creditCode || '已通过企业资质核验';
        }
        var ok = window.PBRMAX_CREDITS.spend(calc.finalTotal, (isEnt ? '企业项目采购：' : '个人资产采购：') + cart[0].name + (cart.length > 1 ? (' 等 ' + cart.length + ' 件') : ''));
        if (!ok) return;

        var hasAi = cart.some(function (x) { return x.provenance === 'ai_assisted'; });
        var cert = {
          id: (isEnt ? 'PBRMAX-CIP-' : 'PBRMAX-PER-') + '2026-' + String(Math.floor(1000 + Math.random() * 9000)),
          issuedAt: nowStr(),
          licenseType: isEnt ? 'enterprise' : 'personal',
          provenance: hasAi ? 'ai_assisted' : 'clean_ip',
          holderName: holderName,
          contact: contact,
          projectName: projectName,
          items: calc.items.map(function (it) {
            return { id: it.id, name: it.name, priceTier: it.priceTier, paid: Math.round(it.unitPrice * calc.rate), tierLabel: it.tierLabel };
          }),
          totalPaid: calc.finalTotal,
          hash: fakeHash(holderName + projectName + Date.now())
        };
        var certs = loadCerts(true);
        certs.unshift(cert);
        saveCerts(certs);
        recordOwnedItems(calc.items, cert);
        if (!isDirect) saveCart([]);
        else {
          var remaining = loadCart().filter(function (x) { return x.id !== directBuyItem.id; });
          saveCart(remaining);
        }
        closeDrawer();
        openCertificateModal(cert, true);
      };
    }
  }

  function openCertificateModal(cert, justIssued) {
    ensureStyles();
    closeModal();
    var isEnt = cert.licenseType === 'enterprise';
    var isClean = cert.provenance !== 'ai_assisted';
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-modal">' +
      '<div class="pco-head">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:600">' + (justIssued ? '✓ 付款成功 · 授权证书已即时签发' : 'PBRMAX 正版商用授权证书') + '</div>' +
          '<div style="font-size:11.5px;color:#7A7A7A;margin-top:2px">证书编号 ' + cert.id + ' · 永久可查验与下载</div>' +
        '</div>' +
        '<button type="button" class="pco-btn sm" id="pco-m-close">×</button>' +
      '</div>' +
      '<div style="padding:20px;display:flex;flex-direction:column;gap:14px">' +
        '<div class="pco-cert-box">' +
          '<div class="pco-row">' +
            '<div>' +
              '<div style="font-size:11px;color:#7A7A7A;letter-spacing:0.06em">PBRMAX OFFICIAL COMMERCIAL LICENSE</div>' +
              '<div style="font-size:17px;font-weight:600;margin-top:3px">' + (isEnt ? '企业商用正版授权证书' : '个人项目正版电子授权书') + '</div>' +
            '</div>' +
            '<span style="font-size:11px;padding:3px 9px;border-radius:4px;border:1px solid #484848;background:#262626;color:#FFFFFF;font-weight:600">' + (isClean ? 'CLEAN-IP · 0% GenAI' : 'AI 辅助生成授权') + '</span>' +
          '</div>' +
          '<div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">被授权主体</span><span style="color:#FFFFFF;font-weight:500">' + cert.holderName + '（' + cert.contact + '）</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">授权范围</span><span style="color:#FFFFFF">' + cert.projectName + (isEnt ? ' · 企业全员不限席位' : ' · 限个人或 ≤5 人且年收 ＜100 万团队') + '</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">授权资产</span><span style="color:#C6C6C6">' + cert.items.map(function (i) { return i.name + '（' + i.tierLabel + '）'; }).join('、') + '</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">签发时间</span><span style="font-family:Geist Mono,monospace;color:#C6C6C6">' + cert.issuedAt + '</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">消耗积分</span><span class="pco-y">' + cert.totalPaid + ' 积分</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">溯源验真哈希</span><span style="font-family:Geist Mono,monospace;font-size:11px;color:#7A7A7A;word-break:break-all">' + cert.hash + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="pco-btn primary" id="pco-go-assets" style="flex:1">前往「我的资产」下载与管理 →</button>' +
          '<button type="button" class="pco-btn" id="pco-dl-cert">下载证书</button>' +
          '<button type="button" class="pco-btn" id="pco-go-certs">查看证书库</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#pco-m-close').onclick = closeModal;
    ov.querySelector('#pco-dl-cert').onclick = function () {
      var txt = 'PBRMAX 正版商用授权证书\n证书编号：' + cert.id + '\n类型：' + (isEnt ? '企业商用授权' : '个人项目授权') +
        '\n合规属性：' + (isClean ? 'CLEAN-IP（0% GenAI 实扫/原创溯源）' : 'AI 辅助生成商用授权') +
        '\n被授权主体：' + cert.holderName + '（' + cert.contact + '）\n授权范围：' + cert.projectName +
        '\n资产清单：' + cert.items.map(function (i) { return i.name; }).join('、') +
        '\n签发时间：' + cert.issuedAt + '\n验真 SHA-256：' + cert.hash + '\n';
      try {
        var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = cert.id + '.txt';
        a.click();
      } catch (_) {}
      toast('已下载授权证书：' + cert.id);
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

  function openIpInquiry(asset) {
    ensureStyles();
    closeModal();
    var st = window.PBRMAX_CREDITS ? window.PBRMAX_CREDITS.getState() : { enterpriseProfile: {}, personalProfile: {} };
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-modal" style="max-width:500px">' +
      '<div class="pco-head">' +
        '<div><div style="font-size:15px;font-weight:600">IP 重器 · 项目授权咨询</div><div style="font-size:11.5px;color:#7A7A7A;margin-top:2px">' + (asset ? asset.name : '大型实扫重器') + ' · 不进入常规积分价目表</div></div>' +
        '<button type="button" class="pco-btn sm" id="pco-ip-close">×</button>' +
      '</div>' +
      '<div style="padding:18px 20px;display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:12px;color:#C6C6C6;line-height:1.6">彩塑、佛像、整栋古建筑等 IP 级重器采用按项目单独签约授权，提供全精度原始扫描数据与专属合规证书。</div>' +
        '<input class="pco-in" id="pco-ip-co" placeholder="公司名称 / 工作室" value="' + ((st.enterpriseProfile && st.enterpriseProfile.company) || '') + '" />' +
        '<input class="pco-in" id="pco-ip-proj" placeholder="使用项目名称与上线周期" value="' + ((st.enterpriseProfile && st.enterpriseProfile.activeProject) || '') + '" />' +
        '<input class="pco-in" id="pco-ip-phone" placeholder="联系手机号 / 微信" value="' + ((st.personalProfile && st.personalProfile.phone) || '') + '" />' +
        '<button type="button" class="pco-btn primary" id="pco-ip-sub" style="margin-top:4px">提交 IP 项目授权咨询</button>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#pco-ip-close').onclick = closeModal;
    ov.querySelector('#pco-ip-sub').onclick = function () {
      toast('已提交「' + (asset ? asset.name : 'IP 重器') + '」项目咨询，商务将在 15 分钟内对接报价');
      closeModal();
    };
  }

  function upgradeCertificate(certId) {
    var certs = loadCerts(true);
    var target = certs.find(function (c) { return c.id === certId; });
    if (!target || target.licenseType === 'enterprise') return;
    var diff = 0;
    target.items.forEach(function (it) {
      var entP = window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'enterprise') || 200;
      var perP = it.paid || (window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'personal') || 50);
      diff += Math.max(0, entP - perP);
    });
    var st = window.PBRMAX_CREDITS.getState();
    var ok = window.PBRMAX_CREDITS.spend(diff, '个人升级企业商用授权补差价：' + target.items[0].name);
    if (!ok) return;
    target.licenseType = 'enterprise';
    target.holderName = st.enterpriseProfile.company || '深空互动娱乐有限公司';
    target.contact = st.enterpriseProfile.creditCode || '已通过企业资质核验';
    target.projectName = st.enterpriseProfile.activeProject || '唐代雨后废墟 · UE5';
    target.totalPaid = (target.totalPaid || 0) + diff;
    target.id = target.id.replace('PBRMAX-PER-', 'PBRMAX-CIP-');
    target.issuedAt = nowStr();
    saveCerts(certs);
    recordOwnedItems(target.items, target);
    openCertificateModal(target, true);
    return target;
  }

  function claimDailyFreeAsset(asset) {
    if (!asset) return;
    var st = window.PBRMAX_CREDITS.getState();
    window.PBRMAX_CREDITS.claimDailyFree(asset.id);
    var cert = {
      id: 'PBRMAX-FREE-2026-' + String(Math.floor(1000 + Math.random() * 9000)),
      issuedAt: nowStr(),
      licenseType: 'personal',
      provenance: 'clean_ip',
      holderName: (st.personalProfile && st.personalProfile.name) || '林蔚',
      contact: (st.personalProfile && st.personalProfile.phone) || '138****8821',
      projectName: '每日限免 · 个人项目授权（企业可补差价升级）',
      items: [{ id: asset.id, name: asset.name, image: asset.image || '', priceTier: asset.priceTier || 'l1', paid: 0, tierLabel: asset.tierLabel || 'PBRMAX 扫描级' }],
      totalPaid: 0,
      hash: fakeHash(asset.id + Date.now())
    };
    var certs = loadCerts(true);
    certs.unshift(cert);
    saveCerts(certs);
    recordOwnedItems([asset], cert);
    openCertificateModal(cert, true);
  }

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'pbrmax-open-cart') openCart();
    else if (d.type === 'pbrmax-close-cart') closeDrawer();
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
    var cert = {
      id: 'PBRMAX-FREE-2026-' + String(Math.floor(1000 + Math.random() * 9000)),
      issuedAt: nowStr(),
      licenseType: 'personal',
      provenance: 'clean_ip',
      holderName: (st.personalProfile && st.personalProfile.name) || '林蔚',
      contact: (st.personalProfile && st.personalProfile.phone) || '138****8821',
      projectName: '今日限免合集 · 个人项目授权（共 ' + toClaim.length + ' 件）',
      items: toClaim.map(function (a) {
        return { id: a.id, name: a.name, image: a.image || '', priceTier: a.priceTier || 'l1', paid: 0, tierLabel: a.tierLabel || 'PBRMAX 扫描级' };
      }),
      totalPaid: 0,
      hash: fakeHash('batch-free-' + Date.now())
    };
    var certs = loadCerts(true);
    certs.unshift(cert);
    saveCerts(certs);
    recordOwnedItems(toClaim, cert);
    openCertificateModal(cert, true);
    return toClaim.length;
  }

  window.PBRMAX_CHECKOUT = {
    getCart: loadCart,
    getOwnedItems: loadOwned,
    isOwned: isOwned,
    addToCart: addToCart,
    addBatchToCart: addBatchToCart,
    removeFromCart: removeFromCart,
    openCart: openCart,
    buyNow: buyNow,
    openIpInquiry: openIpInquiry,
    getCertificates: loadCerts,
    openCertificateModal: openCertificateModal,
    upgradeCertificate: upgradeCertificate,
    claimDailyFreeAsset: claimDailyFreeAsset,
    claimDailyFreeBatch: claimDailyFreeBatch
  };

  setTimeout(function () { notifyCart(loadCart().length); }, 150);
})();
