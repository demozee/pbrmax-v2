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
      id: 'PBRMAX-CIP-2026-0041',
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
    if (/^pbrmax_asset_samples\/images\/.+\.jpe?g$/i.test(src)) {
      return src.replace(/\.jpe?g$/i, '.webp');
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
      '.pco-ov{position:fixed;inset:0;z-index:99985;background:rgba(0,0,0,0.58);display:flex;justify-content:flex-end;font-family:"PingFang SC","Geist","Microsoft YaHei",system-ui,sans-serif;color:#FFFFFF;}',
      '.pco-ov.center{justify-content:center;align-items:center;padding:20px;}',
      '@keyframes pcoSlideIn{from{transform:translateX(100%);}to{transform:translateX(0);}}',
      '.pco-drawer{width:100%;max-width:460px;height:100%;background:#0F0F0F;display:flex;flex-direction:column;box-shadow:-20px 0 60px rgba(0,0,0,0.85);animation:pcoSlideIn 220ms cubic-bezier(0.22,1,0.36,1);}',
      '.pco-drawer.no-anim{animation:none !important;}',
      '.pco-head{padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-body{flex:1;overflow-y:auto;padding:8px 20px 18px;display:flex;flex-direction:column;gap:14px;}',
      '.pco-foot{padding:18px 20px 20px;background:#0F0F0F;display:flex;flex-direction:column;gap:12px;}',
      '.pco-card{padding:12px 14px;border-radius:8px;border:1px solid #262626;background:#161616;}',
      '.pco-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.pco-btn{height:36px;padding:0 14px;border-radius:6px;border:1px solid #363636;background:#262626;color:#FFFFFF;font-size:12.5px;font-weight:500;cursor:pointer;transition:all 120ms;}',
      '.pco-btn:hover{background:#363636;border-color:#484848;}',
      '@keyframes pcoPillSweep{0%{transform:translateX(-125%) skewX(-22deg);opacity:0}20%{opacity:.9}80%{opacity:.9}100%{transform:translateX(260%) skewX(-22deg);opacity:0}}',
      '.pco-btn.primary{position:relative;overflow:hidden;isolation:isolate;background:#F4F5F7;color:#080A0C;border:none;border-radius:999px;font-weight:600;transition:background 180ms,box-shadow 220ms,transform 180ms;}',
      '.pco-btn.primary::after{content:"";position:absolute;inset:-4px 0;width:46%;pointer-events:none;background:linear-gradient(90deg,transparent 0%,rgba(51,205,150,0.36) 35%,rgba(47,177,255,0.42) 65%,transparent 100%);transform:translateX(-130%) skewX(-22deg);opacity:0;}',
      '.pco-btn.primary:hover{background:#FFFFFF;box-shadow:0 8px 24px rgba(47,177,255,0.22),0 0 0 1px rgba(51,205,150,0.28);transform:translateY(-1px);}',
      '.pco-btn.primary:hover::after{animation:pcoPillSweep 0.78s cubic-bezier(.22,1,.36,1) forwards;}',
      '.pco-btn.pay-lg{height:48px;border-radius:999px;font-size:14.5px;font-weight:600;letter-spacing:0.01em;}',
      '.pco-btn.sm{height:28px;padding:0 10px;font-size:11.5px;}',
      '.pco-in{width:100%;height:34px;padding:0 10px;border-radius:6px;border:1px solid #363636;background:#0F0F0F;color:#FFFFFF;font-size:12.5px;outline:none;}',
      '.pco-in:focus{border-color:#FFFFFF;}',
      '.pco-tabs{display:flex;gap:6px;padding:0 20px 10px;}',
      '.pco-tab{flex:1;height:34px;border-radius:8px;border:0;background:#161616;color:#A1A1A1;font-size:12.5px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background 130ms,color 130ms;}',
      '.pco-tab:hover{background:#1E1E1E;color:#FFFFFF;}',
      '.pco-tab.active{background:#FFFFFF;color:#000000;font-weight:600;}',
      '.pco-tab-cnt{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;opacity:0.72;}',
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

  function openCart(preserveDirect, instant) {
    ensureStyles();
    if (!preserveDirect) directBuyItem = null;
    var oldOv = document.getElementById('pbrmax-co-drawer-ov');
    var alreadyOpen = Boolean(oldOv);
    if (oldOv) oldOv.remove();
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-drawer-ov';
    ov.className = 'pco-ov';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeDrawer(); });
    ov.innerHTML = '<div class="pco-drawer' + ((instant || alreadyOpen) ? ' no-anim' : '') + '" id="pbrmax-co-drawer"></div>';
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
      var typeSub = isInq ? (it.typeZh || 'IP 典藏') : ((it.typeZh || '3D模型') + (it.isDailyFree && !isEnt ? ' · 限免' : ''));
      var priceTag = isInq
        ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">单独咨询</span>'
        : (it.unitPrice === 0 ? '<span style="font-size:12px;color:#A1A1A1;font-weight:500">限免</span>' : ('<span class="pco-y">' + it.unitPrice + ' 积分</span>'));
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
          var ep = window.PBRMAX_CREDITS.getAssetPrice(it.priceTier, 'enterprise') || 0;
          entTotal += ep;
          return (idx + 1) + '. ' + it.name + ' — 企业商用授权 ' + ep + ' 积分';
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

          if (isEnt) {
            var ep = latest.enterpriseProfile || {};
            var holderName = ep.company || '深空互动娱乐有限公司';
            var projectName = ep.activeProject || '唐代雨后废墟 · UE5';
            var hasAi = payItems.some(function (x) { return x.provenance === 'ai_assisted'; });
            var cert = {
              id: 'PBRMAX-CIP-' + crypto.randomUUID().slice(0,12).toUpperCase(),
              issuedAt: nowStr(),
              licenseType: 'enterprise',
              provenance: hasAi ? 'ai_assisted' : 'clean_ip',
              holderName: holderName,
              contact: ep.creditCode || '已通过企业资质核验',
              projectName: projectName,
              items: calc.items.map(function (it) {
                return { id: it.id, name: it.name, priceTier: it.priceTier, paid: it.unitPrice, tierLabel: it.tierLabel };
              }),
              totalPaid: calc.finalTotal,
              hash: fakeHash(holderName + projectName + Date.now())
            };
            var certs = loadCerts(true);
            certs.unshift(cert);
            saveCerts(certs);
            recordOwnedItems(calc.items, cert);
          } else {
            // 个人版无授权证书，仅用于个人非商业项目
            recordOwnedItems(calc.items, { id: '', issuedAt: nowStr(), licenseType: 'personal', projectName: '个人非商业用途' });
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
        toast(isEnt
          ? ('已购入 ' + calc.items.length + ' 件企业资产，可在「企业资产中心 · 授权证书」绑定项目并下载证书')
          : ('已购入 ' + calc.items.length + ' 件资产（个人非商业用途），可在「我的资产」查看'));
      }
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
              '<div style="font-size:17px;font-weight:600;margin-top:3px">企业商用正版授权证书</div>' +
            '</div>' +
            '<span style="font-size:11px;padding:3px 9px;border-radius:4px;border:1px solid #484848;background:#262626;color:#FFFFFF;font-weight:600">' + (isClean ? 'CLEAN-IP · 0% GenAI' : 'AI 辅助生成授权') + '</span>' +
          '</div>' +
          '<div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">被授权主体</span><span style="color:#FFFFFF;font-weight:500">' + cert.holderName + '（' + cert.contact + '）</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">授权项目</span><span style="color:#FFFFFF">' + cert.projectName + ' · 企业全员不限席位</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">授权资产</span><span style="color:#C6C6C6">' + cert.items.map(function (i) { return i.name + '（' + i.tierLabel + '）'; }).join('、') + '</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">签发时间</span><span style="font-family:Geist Mono,monospace;color:#C6C6C6">' + cert.issuedAt + '</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">消耗积分</span><span class="pco-y">' + cert.totalPaid + ' 积分</span></div>' +
            '<div class="pco-cert-kv"><span style="color:#7A7A7A">溯源验真哈希</span><span style="font-family:Geist Mono,monospace;font-size:11px;color:#7A7A7A;word-break:break-all">' + cert.hash + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="pco-btn primary" id="pco-go-assets" style="flex:1">前往「我的资产」查看与管理 →</button>' +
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

  function openIpInquiry(assetOrList, fromCart) {
    ensureStyles();
    closeModal();
    var list = Array.isArray(assetOrList) ? assetOrList.filter(Boolean) : (assetOrList ? [assetOrList] : []);
    var summaryLabel = list.length > 1
      ? (list.slice(0, 2).map(function (x) { return x.name; }).join('、') + ' 等 ' + list.length + ' 件')
      : (list[0] ? list[0].name : '大型实扫重器');
    var st = window.PBRMAX_CREDITS ? window.PBRMAX_CREDITS.getState() : { enterpriseProfile: {}, personalProfile: {} };
    var ov = document.createElement('div');
    ov.id = 'pbrmax-co-modal-ov';
    ov.className = 'pco-ov center';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.innerHTML = '<div class="pco-modal" style="max-width:500px">' +
      '<div class="pco-head">' +
        '<div><div style="font-size:15px;font-weight:600">IP 重器 · 项目授权咨询</div><div style="font-size:11.5px;color:#7A7A7A;margin-top:2px">' + summaryLabel + '</div></div>' +
        '<button type="button" class="pco-btn sm" id="pco-ip-close">×</button>' +
      '</div>' +
      '<div style="padding:18px 20px;display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:12px;color:#C6C6C6;line-height:1.6">彩塑、佛像、整栋古建筑等 IP 级重器采用按项目单独签约授权，提供全精度原始扫描数据与专属合规证书。</div>' +
        (list.length > 1 ? ('<div style="padding:10px 12px;border-radius:8px;background:#161616;font-size:12px;color:#E5E5E5;line-height:1.6">已选清单（' + list.length + ' 件）：' + list.map(function (x) { return x.name; }).join('、') + '</div>') : '') +
        '<input class="pco-in" id="pco-ip-co" placeholder="公司名称 / 工作室" value="' + ((st.enterpriseProfile && st.enterpriseProfile.company) || '') + '" />' +
        '<input class="pco-in" id="pco-ip-proj" placeholder="使用项目名称与上线周期" value="' + ((st.enterpriseProfile && st.enterpriseProfile.activeProject) || '') + '" />' +
        '<input class="pco-in" id="pco-ip-phone" placeholder="联系手机号 / 微信" value="' + ((st.personalProfile && st.personalProfile.phone) || '') + '" />' +
        '<button type="button" class="pco-btn primary pay-lg" id="pco-ip-sub" style="margin-top:4px">提交项目授权咨询</button>' +
      '</div>' +
    '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#pco-ip-close').onclick = closeModal;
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
    if (d.type === 'pbrmax-open-cart') openCart(false, Boolean(d.instant));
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

  window.PBRMAX_CHECKOUT = {
    getCart: loadCart,
    getOwnedItems: loadOwned,
    updateCertificateProject: updateCertificateProject,
    isOwned: isOwned,
    addToCart: addToCart,
    addBatchToCart: addBatchToCart,
    removeFromCart: removeFromCart,
    openCart: openCart,
    buyNow: buyNow,
    openIpInquiry: openIpInquiry,
    getCertificates: loadCerts,
    openCertificateModal: openCertificateModal,
    claimDailyFreeAsset: claimDailyFreeAsset,
    claimDailyFreeBatch: claimDailyFreeBatch
  };

  setTimeout(function () { notifyCart(loadCart().length); }, 150);
})();
