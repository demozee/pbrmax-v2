/* PBRMAX V1 Commercial Engine: 1 积分 = ¥1, Unified Wallet, Dual Identity & Enterprise Annual Plans */
(function () {
  if (window.PBRMAX_CREDITS) return;
  var STORE_KEY = 'pbrmax.credits.v2';

  var ASSET_PRICES = {
    texture: { p: 5,  e: 50,  label: '材质 / 贴花' },
    s:       { p: 10, e: 100, label: '3D 小件 / 小道具' },
    m:       { p: 20, e: 200, label: '3D 标准件' },
    l:       { p: 30, e: 300, label: '3D 大件' },
    xl:      { p: 40, e: 400, label: '3D 特大件' },
    presale: { p: 50, e: 500, label: '北魏佛像预售' },
    ip:      { p: null, e: null, label: 'IP 重器 · 单独咨询' },
    // Legacy tier aliases (backward-compatible with existing localStorage)
    l1:      { p: 10, e: 100, label: '3D 小件 / 小道具' },
    l2:      { p: 20, e: 200, label: '3D 标准件' }
  };

  var AI_PRICES = {
    fourView: 13,
    modelStd: 5,
    modelRefine: 20
  };

  var TOPUPS = [
    { id: 'pack-100',   name: '体验包',   cny: 100,   baseCredits: 100,   bonusCredits: 5,    credits: 105,   bonusPct: 5,  disc: '约 9.5 折' },
    { id: 'pack-1000',  name: '常用包',   cny: 1000,  baseCredits: 1000,  bonusCredits: 100,  credits: 1100,  bonusPct: 10, disc: '约 9.1 折', hot: true },
    { id: 'pack-5000',  name: '工作室包', cny: 5000,  baseCredits: 5000,  bonusCredits: 750,  credits: 5750,  bonusPct: 15, disc: '约 8.7 折' },
    { id: 'pack-10000', name: '项目包',   cny: 10000, baseCredits: 10000, bonusCredits: 2000, credits: 12000, bonusPct: 20, disc: '约 8.3 折' }
  ];

  function calcCustomTier(cny) {
    var v = Math.max(0, Math.floor(Number(cny) || 0));
    var pct = 0;
    if (v >= 10000) pct = 20;
    else if (v >= 5000) pct = 15;
    else if (v >= 1000) pct = 10;
    else if (v >= 100) pct = 5;
    var bonus = Math.floor(v * pct / 100);
    return { cny: v, pct: pct, bonus: bonus, total: v + bonus };
  }

  var ENTERPRISE_PLANS = [
    {
      id: 'ent-custom-lic',
      name: '企业定制授权',
      badge: '单项目 / 多项目年框',
      featured: true,
      priceLabel: '联系销售团队定制',
      projects: '按项目数量与资产规模灵活定制 · 不外露报价',
      credits: 25000,
      perks: [
        '支持单项目或多项目年度框架授权，按项目数量与资产规模灵活定制',
        '支持合同预付、对公结算与增值税专用发票，签发《企业项目商用授权证书》',
        '专属客户经理跟进增购与 IP 重器议价',
        '支持联合开发、定制数字扫描方案与专属数字资产库'
      ]
    },
    {
      id: 'ent-custom-scan',
      name: '定制扫描服务',
      badge: '8K 实地采集 · NDA 隔离',
      featured: false,
      priceLabel: '联系销售团队定制',
      projects: '按项目需求评估周期与方案 · 不外露报价',
      credits: 12000,
      perks: [
        '提供高精度实地扫描与全套 8K PBR 资产制作',
        '支持联合制作双方共享版权降本，定制扫描返赠平台积分用于站内采购',
        '签署保密协议（NDA）严格隔离未公开素材',
        '按团队引擎与美术管线规范标准化交付'
      ]
    }
  ];

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function nowLabel() {
    var d = new Date();
    return '今天 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function defaultWallets() {
    return {
      personal: {
        purchasedCredits: 1000,
        bonusCredits: 90,
        ledger: [
          { id: 'lg-p2', time: '昨天 18:05', title: '个人资产采购：鲜切水蜜桃（3D 小件）', delta: -10, bucket: 'bonus', expiry: '优先扣除活动赠送积分', balance: 1090 },
          { id: 'lg-p1', time: '昨天 16:20', title: '购买积分充值包（常用包 ¥1,000 · 赠 +100 积分）', delta: 1100, cny: 1000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥1,000 · 含赠 100 · 永久有效 · 可开票', balance: 1100 }
        ]
      },
      enterprise: {
        purchasedCredits: 10000,
        bonusCredits: 1900,
        ledger: [
          { id: 'lg-e2', time: '昨天 14:22', title: '企业项目采购：唐代雨后废墟 · UE5（风化砂岩巨石）', delta: -100, bucket: 'bonus', expiry: '优先扣除活动赠送积分', balance: 11900 },
          { id: 'lg-e1', time: '前天 11:10', title: '企业积分充值包（项目包 ¥10,000 · 赠 +2,000 积分）', delta: 12000, cny: 10000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥10,000 · 含赠 2,000 · 永久有效 · 可开票', balance: 12000 }
        ]
      }
    };
  }

  function syncActiveWallet(st) {
    var mode = st.accountType === 'enterprise' ? 'enterprise' : 'personal';
    if (!st.wallets || !st.wallets.personal || !st.wallets.enterprise) {
      var dw = defaultWallets();
      st.wallets = st.wallets || {};
      if (!st.wallets.personal) st.wallets.personal = dw.personal;
      if (!st.wallets.enterprise) st.wallets.enterprise = dw.enterprise;
    }
    var w = st.wallets[mode];
    w.purchasedCredits = Number(w.purchasedCredits) || 0;
    w.bonusCredits = Number(w.bonusCredits) || 0;
    if (!Array.isArray(w.ledger)) w.ledger = [];
    st.purchasedCredits = w.purchasedCredits;
    st.bonusCredits = w.bonusCredits;
    st.balance = w.purchasedCredits + w.bonusCredits;
    st.ledger = w.ledger;
    return w;
  }

  function defaultState() {
    var w = defaultWallets();
    return {
      schemaVersion: 3,
      accountType: 'personal', // 'personal' | 'enterprise'
      region: 'cn',            // 'cn' (姓名+手机) | 'intl' (姓名+邮箱)
      wallets: w,
      purchasedCredits: w.personal.purchasedCredits,
      bonusCredits: w.personal.bonusCredits,
      balance: w.personal.purchasedCredits + w.personal.bonusCredits,
      personalProfile: {
        name: '林蔚',
        phone: '13800138821',
        email: 'linwei@studio.dev',
        verified: false
      },
      enterpriseProfile: {
        company: '深空互动娱乐有限公司',
        creditCode: '91310115MA1K48X92Q',
        verified: true,
        activeProject: '唐代雨后废墟 · UE5',
        projects: ['唐代雨后废墟 · UE5', '赛博工业区 · Blender'],
        contractTier: 'none',
        contractDiscount: 1.0
      },
      dailyFreeDate: todayStr(),
      dailyFreeClaimed: [],
      freeRegenUsed: {},
      ledger: w.personal.ledger
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        var init = defaultState();
        localStorage.setItem(STORE_KEY, JSON.stringify(init));
        return init;
      }
      var p = JSON.parse(raw);
      if (typeof p.purchasedCredits !== 'number') return defaultState();
      if (!p.accountType) p.accountType = 'personal';
      if (!p.region) p.region = 'cn';
      if (!p.personalProfile) p.personalProfile = defaultState().personalProfile;
      if (!p.enterpriseProfile) p.enterpriseProfile = defaultState().enterpriseProfile;
      if (!p.wallets || p.schemaVersion !== 3) {
        var dw = defaultWallets();
        p.wallets = dw;
        p.schemaVersion = 3;
      }
      syncActiveWallet(p);
      // Migrate legacy expiring bonus copy to permanent validity copy cleanly
      ['personal', 'enterprise'].forEach(function (k) {
        if (p.wallets && p.wallets[k] && Array.isArray(p.wallets[k].ledger)) {
          p.wallets[k].ledger.forEach(function (row) {
            if (row && row.expiry === '当日 24:00 清零') row.expiry = '永久有效 · 优先抵扣';
            if (row && typeof row.title === 'string' && row.title.indexOf('每日登录赠送') !== -1) row.title = '活动赠送积分（永久有效 · 消费优先抵扣）';
          });
        }
      });
      if (p.dailyFreeDate !== todayStr()) {
        p.dailyFreeDate = todayStr();
        p.dailyFreeClaimed = [];
      }
      if (!Array.isArray(p.dailyFreeClaimed)) p.dailyFreeClaimed = [];
      if (!p.freeRegenUsed || typeof p.freeRegenUsed !== 'object') p.freeRegenUsed = {};
      return p;
    } catch (_) {
      return defaultState();
    }
  }

  function saveState(st) {
    var mode = st.accountType === 'enterprise' ? 'enterprise' : 'personal';
    if (!st.wallets) st.wallets = defaultWallets();
    st.wallets[mode] = {
      purchasedCredits: Number(st.purchasedCredits) || 0,
      bonusCredits: Number(st.bonusCredits) || 0,
      ledger: Array.isArray(st.ledger) ? st.ledger : []
    };
    st.balance = st.wallets[mode].purchasedCredits + st.wallets[mode].bonusCredits;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (_) {}
    notifyAll();
  }

  var listeners = [];
  function notifyAll() {
    var st = loadState();
    document.querySelectorAll('[data-pbrmax-credit-val]').forEach(function (el) {
      el.textContent = st.balance.toLocaleString('en-US');
    });
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'pbrmax-credits-updated',
          balance: st.balance,
          accountType: st.accountType,
          company: st.enterpriseProfile ? st.enterpriseProfile.company : '',
          userName: st.personalProfile ? st.personalProfile.name : '林蔚'
        }, '*');
      }
    } catch (_) {}
    listeners.forEach(function (fn) { try { fn(st); } catch (_) {} });
  }

  function showMiniToast(msg) {
    var t = document.getElementById('pbrmax-cr-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'pbrmax-cr-toast';
      t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:99999;padding:9px 16px;border-radius:8px;background:#161616;border:1px solid #484848;color:#FFFFFF;font-size:12.5px;box-shadow:0 16px 40px rgba(0,0,0,0.75);pointer-events:none;opacity:0;transition:opacity 180ms;white-space:nowrap;';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.style.opacity = '0'; }, 2600);
  }

  function getAssetPrice(priceTier, accountType) {
    var st = loadState();
    var mode = accountType || st.accountType || 'personal';
    var tier = ASSET_PRICES[priceTier || 'm'] || ASSET_PRICES.m;
    if (tier.p === null) return null;
    return mode === 'enterprise' ? tier.e : tier.p;
  }

  // 2026-12-17 final commercial policy: no stacked cart volume discount (savings unified in recharge bonus)
  function getVolumeDiscount() { return 1.0; }
  function getNextVolumeTier() { return null; }

  function spend(amount, title) {
    var amt = Math.max(0, Math.round(Number(amount) || 0));
    var st = loadState();
    if (amt === 0) return true;
    if (st.balance < amt) {
      openModal('topup', '积分余额不足（需要 ' + amt + ' 积分，当前剩余 ' + st.balance + ' 积分）');
      return false;
    }
    var fromBonus = Math.min(st.bonusCredits, amt);
    var fromPurchased = amt - fromBonus;
    st.bonusCredits -= fromBonus;
    st.purchasedCredits -= fromPurchased;
    st.balance = st.purchasedCredits + st.bonusCredits;
    var bucketNote = fromBonus > 0 && fromPurchased > 0
      ? ('优先扣赠送 ' + fromBonus + ' + 充值 ' + fromPurchased)
      : (fromBonus > 0 ? '扣除赠送积分' : '扣除充值/永久积分');
    st.ledger.unshift({
      id: 'lg-' + Date.now(),
      time: nowLabel(),
      title: title,
      delta: -amt,
      bucket: fromBonus > 0 && fromPurchased === 0 ? 'bonus' : 'purchased',
      expiry: bucketNote,
      balance: st.balance
    });
    st.ledger = st.ledger.slice(0, 40);
    saveState(st);
    return true;
  }

  function topup(amount, title, cnyPaid, bonusAmt) {
    var amt = Math.max(0, Math.round(Number(amount) || 0));
    var bonus = Math.max(0, Math.round(Number(bonusAmt) || 0));
    var principal = Math.max(0, amt - bonus);
    var st = loadState();
    st.purchasedCredits += principal;
    st.bonusCredits += bonus;
    st.balance = st.purchasedCredits + st.bonusCredits;
    var note = cnyPaid
      ? ('实付 ¥' + Number(cnyPaid).toLocaleString('en-US') + (bonus > 0 ? (' · 含赠 ' + bonus.toLocaleString('en-US') + ' 积分') : '') + ' · 永久有效 · 可开票')
      : '永久有效';
    st.ledger.unshift({
      id: 'lg-' + Date.now(),
      time: nowLabel(),
      title: title || '购买积分充值包',
      delta: amt,
      cny: Number(cnyPaid) || 0,
      invoiced: false,
      bucket: 'purchased',
      expiry: note,
      balance: st.balance
    });
    st.ledger = st.ledger.slice(0, 40);
    saveState(st);
    showMiniToast('已到账 +' + amt.toLocaleString('en-US') + ' 积分（可在明细中按充值记录申请开票）');
  }

  function requestInvoice(ledgerId) {
    var st = loadState();
    var row = st.ledger.find(function (r) { return r.id === ledgerId; });
    if (!row || !row.cny) return;
    row.invoiced = true;
    saveState(st);
    showMiniToast('已提交开票申请（¥' + row.cny.toLocaleString('en-US') + '），电子发票将发送至您的邮箱');
    renderModal();
  }

  function setAccountType(type) {
    var st = loadState();
    st.accountType = type === 'enterprise' ? 'enterprise' : 'personal';
    syncActiveWallet(st);
    saveState(st);
    showMiniToast(st.accountType === 'enterprise'
      ? ('已切换至企业工作空间 · ' + st.enterpriseProfile.company)
      : '已切换至个人工作空间 · 个人授权价');
  }

  function updatePersonalProfile(patch) {
    var st = loadState();
    st.personalProfile = Object.assign({}, st.personalProfile, patch || {});
    saveState(st);
  }

  function updateEnterpriseProfile(patch) {
    var st = loadState();
    st.enterpriseProfile = Object.assign({}, st.enterpriseProfile, patch || {});
    saveState(st);
  }

  function setRegion(reg) {
    var st = loadState();
    st.region = reg === 'intl' ? 'intl' : 'cn';
    saveState(st);
  }

  function claimDailyFree(assetId) {
    var st = loadState();
    if (st.dailyFreeClaimed.indexOf(assetId) === -1) {
      st.dailyFreeClaimed.push(assetId);
      saveState(st);
    }
    return true;
  }

  function isDailyFreeClaimed(assetId) {
    var st = loadState();
    return st.dailyFreeClaimed.indexOf(assetId) !== -1;
  }

  var modalTab = 'topup';
  var modalBanner = '';
  var inquiryPlan = null;
  var entVerifyMethod = 'phone'; // 'phone' | 'email'
  var entLicenseName = '';
  var entCodeSentAt = 0;

  var customCnyVal = '';

  function ensureStyles() {
    if (document.getElementById('pbrmax-cr-styles')) return;
    var s = document.createElement('style');
    s.id = 'pbrmax-cr-styles';
    s.textContent = [
      '.pcr-overlay{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,0.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:"PingFang SC","Geist","Microsoft YaHei",system-ui,sans-serif;}',
      '.pcr-dialog{width:100%;max-width:980px;height:min(660px,88vh);display:flex;flex-direction:column;overflow:hidden;border-radius:12px;border:1px solid #2A3039;background:#0E0F10;color:#F5F5F5;box-shadow:0 30px 90px rgba(0,0,0,0.88);}',
      '.pcr-head{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:15px 22px;border-bottom:1px solid #2A3039;background:#0E0F10;z-index:2;gap:12px;flex-wrap:wrap;}',
      '.pcr-tabs{display:inline-flex;gap:4px;padding:3px;border-radius:8px;border:1px solid #2A3039;background:#151719;}',
      '.pcr-tab{height:28px;padding:0 12px;border-radius:6px;font-size:12.5px;color:#ABAEB4;background:none;border:none;cursor:pointer;transition:all 140ms;position:relative;}',
      '.pcr-tab:hover{color:#F5F5F5;}',
      '.pcr-tab.active{background:#23272F;color:#FFFFFF;font-weight:600;}',
      '.pcr-tab.active::after{content:"";position:absolute;left:10px;right:10px;bottom:0;height:2px;border-radius:2px;background:linear-gradient(90deg,#00ABFF,#00CE89);}',
      '.pcr-close{width:30px;height:30px;border-radius:6px;border:1px solid #2A3039;background:#151719;color:#ABAEB4;cursor:pointer;font-size:16px;}',
      '.pcr-close:hover{color:#FFFFFF;border-color:#494E56;}',
      '.pcr-body{flex:1;min-height:0;overflow-y:auto;padding:18px 22px 24px;}',
      '.pcr-fgrid{display:grid;grid-template-columns:126px 1fr;gap:12px 16px;align-items:center;}',
      '.pcr-flbl{font-size:12.5px;color:#C4C5D9;}',
      '.pcr-flbl span{color:#777C84;margin-left:3px;}',
      '.pcr-upload{width:76px;height:76px;border-radius:6px;border:1px dashed #494E56;background:#0E0F10;color:#C4C5D9;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;font-size:11px;transition:border-color 120ms;}',
      '.pcr-upload:hover{border-color:#FFFFFF;color:#FFFFFF;}',
      '.pcr-radio-row{display:inline-flex;align-items:center;gap:18px;font-size:12.5px;color:#C4C5D9;}',
      '.pcr-radio{display:inline-flex;align-items:center;gap:6px;cursor:pointer;background:none;border:none;color:inherit;padding:0;font-size:12.5px;}',
      '.pcr-rdot{width:14px;height:14px;border-radius:50%;border:1px solid #494E56;display:inline-flex;align-items:center;justify-content:center;}',
      '.pcr-radio.active .pcr-rdot{border-color:#FFFFFF;background:#FFFFFF;}',
      '.pcr-radio.active .pcr-rdot::after{content:"";width:5px;height:5px;border-radius:50%;background:#070808;}',
      '.pcr-radio.active{color:#FFFFFF;font-weight:500;}',
      '.pcr-note{padding:11px 14px;border-radius:8px;border:1px solid #2A3039;background:#151719;font-size:12px;color:#C4C5D9;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}',
      '.pcr-packs4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;}',
      '.pcr-pack{border-radius:12px;border:1px solid #2A3039;background:linear-gradient(205.75deg,#2B313B,#1D2025);padding:18px 16px 16px;display:flex;flex-direction:column;gap:12px;transition:border-color 150ms,transform 150ms;}',
      '.pcr-pack:hover{border-color:#494E56;transform:translateY(-1px);}',
      '.pcr-pack.hot{border-color:rgba(0,171,255,0.58);box-shadow:0 0 0 1px rgba(0,206,137,0.18),0 14px 32px rgba(0,0,0,0.45);}',
      '.pcr-pk-top{display:flex;align-items:center;justify-content:space-between;gap:6px;}',
      '.pcr-pk-name{font-size:13px;font-weight:600;color:#F5F5F5;display:inline-flex;align-items:center;gap:6px;}',
      '.pcr-pk-rec{font-size:10px;padding:1px 6px;border-radius:4px;background:linear-gradient(90deg,#00ABFF,#00CE89);color:#070808;font-weight:700;}',
      '.pcr-pk-bonus{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:rgba(250,227,25,0.12);border:1px solid rgba(250,227,25,0.35);color:#FAE319;white-space:nowrap;}',
      '.pcr-pk-cr{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-variant-numeric:tabular-nums;}',
      '.pcr-price{font-family:"Geist Mono",ui-monospace,monospace;font-size:26px;font-weight:700;color:#FAE319;line-height:1.1;letter-spacing:-0.02em;}',
      '.pcr-price-unit{font-size:12px;color:#ABAEB4;font-weight:400;}',
      '.pcr-strike{font-family:"Geist Mono",ui-monospace,monospace;font-size:12.5px;color:#777C84;text-decoration:line-through;}',
      '.pcr-pk-div{height:1px;background:#39414C;opacity:0.75;}',
      '.pcr-pk-cny-row{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-variant-numeric:tabular-nums;}',
      '.pcr-pk-cny{font-family:"Geist Mono",ui-monospace,monospace;font-size:18px;font-weight:600;color:#FFFFFF;}',
      '.pcr-pk-sub{font-size:11px;color:#ABAEB4;}',
      '.pcr-pk-cta{width:100%;height:36px;border-radius:49px;border:none;background:#F5F5F5;color:#070808;font-size:12.5px;font-weight:600;cursor:pointer;transition:background 130ms,transform 130ms;}',
      '.pcr-pk-cta:hover{background:#FFFFFF;}',
      '.pcr-custom{margin-top:14px;border-radius:12px;border:1px solid #2A3039;background:linear-gradient(205.75deg,#2B313B,#1D2025);padding:16px 18px;display:flex;flex-direction:column;gap:10px;}',
      '.pcr-custom-row{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;}',
      '.pcr-custom-inwrap{flex:1;min-width:220px;max-width:340px;height:38px;padding:0 12px;border-radius:8px;border:1px solid #39414C;background:#0E0F10;display:flex;align-items:center;gap:8px;transition:border-color 140ms;}',
      '.pcr-custom-inwrap:focus-within{border-color:#00ABFF;}',
      '.pcr-custom-in{flex:1;min-width:0;border:none;outline:none;background:transparent;color:#FFFFFF;font-family:"Geist Mono",ui-monospace,monospace;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;}',
      '.pcr-custom-in::placeholder{color:#777C84;font-weight:400;font-size:12.5px;}',
      '.pcr-upsell{display:none;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:8px;border:1px solid rgba(250,227,25,0.28);background:rgba(14,15,16,0.72);font-size:12px;color:#C4C5D9;}',
      '.pcr-upsell.show{display:flex;}',
      '.pcr-upsell-btn{border:none;background:none;color:#FAE319;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;padding:0;}',
      '.pcr-upsell-btn:hover{text-decoration:underline;}',
      '.pcr-notes-foot{margin-top:14px;padding:12px 14px;border-radius:8px;border:1px solid #2A3039;background:#151719;font-size:11.5px;color:#ABAEB4;line-height:1.75;}',
      '.pcr-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;}',
      '.pcr-plan{border-radius:12px;border:1px solid #2A3039;background:linear-gradient(213.69deg,#2B313B,#1D2025);padding:18px;display:flex;flex-direction:column;gap:12px;}',
      '.pcr-plan.featured{border-color:rgba(0,171,255,0.55);}',
      '.pcr-perks{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px;flex:1;font-size:12px;color:#C4C5D9;line-height:1.5;}',
      '.pcr-btn{height:34px;border-radius:49px;border:1px solid #494E56;background:#23272F;color:#F5F5F5;font-size:12.5px;font-weight:500;cursor:pointer;transition:all 140ms;padding:0 14px;}',
      '.pcr-btn:hover{background:#2F3540;border-color:#687382;}',
      '.pcr-btn.primary{background:#F5F5F5;color:#070808;border-color:#F5F5F5;font-weight:600;}',
      '.pcr-btn.primary:hover{background:#FFFFFF;}',
      '.pcr-ledger{border:1px solid #2A3039;border-radius:10px;overflow:hidden;background:#151719;}',
      '.pcr-lrow{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #2A3039;font-size:12.5px;gap:12px;}',
      '.pcr-lrow:last-child{border-bottom:none;}',
      '.pcr-in{width:100%;height:34px;padding:0 10px;border-radius:6px;border:1px solid #39414C;background:#0E0F10;color:#FFFFFF;font-size:12.5px;outline:none;}',
      '.pcr-in:focus{border-color:#00ABFF;}',
      '@media (max-width:860px){.pcr-packs4{grid-template-columns:1fr 1fr;}.pcr-grid2{grid-template-columns:1fr;}}'
    ].join('');
    document.head.appendChild(s);
  }

  function closeModal() {
    var el = document.getElementById('pbrmax-cr-overlay');
    if (el) el.remove();
    modalBanner = '';
    inquiryPlan = null;
  }

  function renderModal() {
    var ov = document.getElementById('pbrmax-cr-overlay');
    if (!ov) return;
    var st = loadState();
    var bodyHtml = '';

    if (inquiryPlan) {
      var ep = st.enterpriseProfile || {};
      var pp = st.personalProfile || {};
      var isPhone = entVerifyMethod !== 'email';
      var secLeft = Math.max(0, 60 - Math.floor((Date.now() - entCodeSentAt) / 1000));
      bodyHtml = '<div style="max-width:680px;margin:0 auto;padding:18px 20px;border:1px solid #262626;border-radius:10px;background:#161616;display:flex;flex-direction:column;gap:14px">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
          '<div>' +
            '<div style="font-size:15px;font-weight:600">企业认证与年框商务预约 · ' + inquiryPlan.name + '</div>' +
            '<div style="font-size:11.5px;color:#7A7A7A;margin-top:2px">完成企业主体认证后即可按项目签发《企业项目授权证书》，专属商务同步对接定制方案</div>' +
          '</div>' +
          '<button type="button" class="pcr-btn" id="pcr-inq-back" style="height:28px;font-size:12px;flex-shrink:0">← 返回</button>' +
        '</div>' +
        '<div class="pcr-fgrid">' +
          '<label class="pcr-flbl">授权名称<span>*</span></label>' +
          '<input class="pcr-in" id="pcr-inq-co" placeholder="请输入您需要授权的对象名称（公司全称）" value="' + (ep.company || '') + '" />' +
          '<label class="pcr-flbl">组织机构代码<span>*</span></label>' +
          '<input class="pcr-in" id="pcr-inq-code" placeholder="请输入您企业的唯一识别码" value="' + (ep.creditCode || '') + '" />' +
          '<label class="pcr-flbl">营业执照<span>*</span></label>' +
          '<div style="display:flex;align-items:center;gap:12px">' +
            '<label class="pcr-upload" for="pcr-inq-file">' +
              '<span style="font-size:18px;line-height:1">' + (entLicenseName ? '✓' : '+') + '</span>' +
              '<span>' + (entLicenseName ? '已上传' : '上传执照') + '</span>' +
            '</label>' +
            '<input id="pcr-inq-file" type="file" accept="image/*,.pdf" style="display:none" />' +
            '<span style="font-size:11.5px;color:#7A7A7A" id="pcr-inq-fname">' + (entLicenseName || '支持 JPG / PNG / PDF，用于企业主体与证书核验') + '</span>' +
          '</div>' +
          '<label class="pcr-flbl">拟授权项目名</label>' +
          '<input class="pcr-in" id="pcr-inq-proj" placeholder="如：唐代雨后废墟 · UE5（可选，可后续登记）" value="' + (ep.activeProject || '') + '" />' +
        '</div>' +
        '<div style="height:1px;background:#262626;margin:2px 0"></div>' +
        '<div style="font-size:13px;font-weight:600;color:#FFFFFF">联系人信息</div>' +
        '<div class="pcr-fgrid">' +
          '<label class="pcr-flbl">姓名<span>*</span></label>' +
          '<input class="pcr-in" id="pcr-inq-cname" placeholder="请输入联系人姓名" value="' + (pp.name || '') + '" />' +
          '<label class="pcr-flbl">验证方式<span>*</span></label>' +
          '<div class="pcr-radio-row">' +
            '<button type="button" class="pcr-radio' + (isPhone ? ' active' : '') + '" data-pcr-vm="phone"><span class="pcr-rdot"></span><span>手机号</span></button>' +
            '<button type="button" class="pcr-radio' + (!isPhone ? ' active' : '') + '" data-pcr-vm="email"><span class="pcr-rdot"></span><span>邮箱</span></button>' +
          '</div>' +
          '<label class="pcr-flbl">' + (isPhone ? '手机号' : '邮箱') + '<span>*</span></label>' +
          (isPhone
            ? '<div style="display:grid;grid-template-columns:86px 1fr;gap:8px"><input class="pcr-in" value="+86" readonly style="text-align:center;color:#C6C6C6" /><input class="pcr-in" id="pcr-inq-contact" placeholder="请输入 手机号" value="' + (pp.phone || '') + '" /></div>'
            : '<input class="pcr-in" id="pcr-inq-contact" type="email" placeholder="请输入 企业邮箱" value="' + (pp.email || '') + '" />') +
          '<label class="pcr-flbl">验证码<span>*</span></label>' +
          '<div style="display:grid;grid-template-columns:1fr 116px;gap:8px">' +
            '<input class="pcr-in" id="pcr-inq-vcode" placeholder="请输入 验证码" value="884210" />' +
            '<button type="button" class="pcr-btn" id="pcr-send-code" style="height:34px;font-size:12px">' + (secLeft > 0 ? (secLeft + 's 后重发') : '发送验证码') + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;margin-top:4px">' +
          '<button type="button" class="pcr-btn primary" id="pcr-inq-submit" style="flex:1">提交企业认证并预约商务</button>' +
          '<button type="button" class="pcr-btn" id="pcr-inq-demo" title="演示模式：模拟认证与签约到账">演示：模拟已签约到账</button>' +
        '</div>' +
      '</div>';
    } else if (modalTab === 'topup') {
      bodyHtml += '<div class="pcr-note">' +
        '<div><strong style="color:#FFFFFF">1 积分 = ¥1 · 永久有效不清零：</strong> 充值本金与活动赠分均永久有效，消费优先扣赠分；发票按实付充值记录开具</div>' +
        '<div style="display:flex;align-items:center;gap:12px">' +
          '<span style="font-family:Geist Mono,monospace;font-size:12px;color:#ABAEB4">本金 <span style="color:#FAE319;font-weight:600">' + st.purchasedCredits.toLocaleString('en-US') + '</span> · 活动赠分 <span style="color:#FAE319;font-weight:600">' + st.bonusCredits.toLocaleString('en-US') + '</span></span>' +
          '<a href="pbrmax_points_quota_v2.html" target="_blank" rel="noopener" style="font-size:11.5px;color:#C4C5D9;text-decoration:none;border:1px solid #39414C;padding:2px 8px;border-radius:999px">独立报价页 ↗</a>' +
        '</div>' +
      '</div>';
      bodyHtml += '<div class="pcr-packs4">';
      TOPUPS.forEach(function (pk) {
        bodyHtml += '<div class="pcr-pack' + (pk.hot ? ' hot' : '') + '">' +
          '<div class="pcr-pk-top">' +
            '<span class="pcr-pk-name">' + pk.name + (pk.hot ? '<span class="pcr-pk-rec">推荐</span>' : '') + '</span>' +
            '<span class="pcr-pk-bonus">+' + pk.bonusPct + '% · 赠 ' + pk.bonusCredits.toLocaleString('en-US') + '</span>' +
          '</div>' +
          '<div class="pcr-pk-cr">' +
            '<span class="pcr-price">' + pk.credits.toLocaleString('en-US') + '</span>' +
            '<span class="pcr-price-unit">积分</span>' +
            '<span class="pcr-strike">' + pk.baseCredits.toLocaleString('en-US') + '</span>' +
          '</div>' +
          '<div class="pcr-pk-div"></div>' +
          '<div class="pcr-pk-cny-row">' +
            '<span class="pcr-pk-cny">¥' + pk.cny.toLocaleString('en-US') + '</span>' +
            '<span class="pcr-pk-sub">' + pk.disc + ' · 可开票</span>' +
          '</div>' +
          '<button type="button" class="pcr-pk-cta" data-pcr-buy="' + pk.id + '">立即购买 ¥' + pk.cny.toLocaleString('en-US') + '</button>' +
        '</div>';
      });
      bodyHtml += '</div>';

      // Full-width Custom Amount Card (Plan A: ¥10–¥50,000 integer + tiered bonus up to +20%, floor)
      var cCalc = calcCustomTier(customCnyVal);
      bodyHtml += '<div class="pcr-custom">' +
        '<div class="pcr-custom-row">' +
          '<div style="min-width:210px">' +
            '<div style="font-size:13.5px;font-weight:600;color:#F5F5F5">自定义金额（按区间同享加赠）</div>' +
            '<div style="font-size:11.5px;color:#ABAEB4;margin-top:3px">¥10–¥50,000 整数 · 满百 +5% / 满千 +10% / 满五千 +15% / 满万 +20% 封顶</div>' +
          '</div>' +
          '<div class="pcr-custom-inwrap">' +
            '<span style="font-family:Geist Mono,monospace;color:#ABAEB4;font-size:14px">¥</span>' +
            '<input id="pcr-custom-in" class="pcr-custom-in" type="text" inputmode="numeric" maxlength="5" placeholder="输入 10–50000 整数" autocomplete="off" value="' + (customCnyVal || '') + '" />' +
            '<span id="pcr-custom-eq" style="font-family:Geist Mono,monospace;font-size:12px;color:#FAE319;white-space:nowrap">' + (cCalc.cny > 0 ? ('实到 ' + cCalc.total.toLocaleString('en-US') + (cCalc.bonus > 0 ? (' (含赠+' + cCalc.bonus.toLocaleString('en-US') + ')') : ' 积分')) : '= 0 积分') + '</span>' +
          '</div>' +
          '<button type="button" class="pcr-pk-cta" id="pcr-custom-buy" style="width:auto;min-width:128px;padding:0 18px">立即购买</button>' +
        '</div>' +
        '<div class="pcr-upsell" id="pcr-upsell">' +
          '<span id="pcr-upsell-txt"></span>' +
          '<button type="button" class="pcr-upsell-btn" id="pcr-upsell-go">一键改选该档位 →</button>' +
        '</div>' +
      '</div>';

      bodyHtml += '<div class="pcr-notes-foot">' +
        '<div>· 充值本金积分与活动赠送积分均永久有效不清零；已购资产永久可下载。</div>' +
        '<div>· 消费时优先消耗活动赠送积分，再消耗本金积分；财务发票统一按充值实付记录申请开具增值税电子发票。</div>' +
        '<div>· 积分属虚拟数字商品，一经充值不支持退款或提现；购物车不叠加阶梯折扣（优惠统一收口于充值加赠）。</div>' +
      '</div>';
    } else if (modalTab === 'enterprise') {
      bodyHtml += '<div class="pcr-note">' +
        '<div><strong style="color:#FFFFFF">企业 / 工作室方案：</strong> 企业商用授权单价为个人授权 10×，也可联系销售团队按项目或实地扫描需求定制专属方案</div>' +
        '<button type="button" class="pcr-btn" id="pcr-switch-ent" style="height:28px;font-size:12px">' + (st.accountType === 'enterprise' ? '当前为企业空间' : '切换至企业空间') + '</button>' +
      '</div>';
      bodyHtml += '<div class="pcr-grid2">';
      ENTERPRISE_PLANS.forEach(function (p) {
        bodyHtml += '<div class="pcr-plan' + (p.featured ? ' featured' : '') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px">' +
            '<span style="font-size:15px;font-weight:600;color:#FFFFFF">' + p.name + '</span>' +
            '<span style="font-size:10.5px;padding:2px 8px;border-radius:4px;border:1px solid #363636;color:#C6C6C6">' + p.badge + '</span>' +
          '</div>' +
          '<div style="font-size:18px;font-weight:600;color:#FFFFFF;line-height:1.25">' + p.priceLabel + '</div>' +
          '<div style="font-size:12px;color:#7A7A7A">' + p.projects + '</div>' +
          '<ul class="pcr-perks">' + p.perks.map(function (k) { return '<li>· ' + k + '</li>'; }).join('') + '</ul>' +
          '<button type="button" class="pcr-btn ' + (p.featured ? 'primary' : '') + '" data-pcr-ent="' + p.id + '">联系销售团队 →</button>' +
        '</div>';
      });
      bodyHtml += '</div>';
    } else {
      bodyHtml += '<div class="pcr-note">' +
        '<div><strong style="color:#FFFFFF">分账与开票规则：</strong> 本金与活动赠分均<strong style="color:#FFFFFF">永久有效不清零</strong>，消费优先消耗活动赠分；<strong style="color:#FFFFFF">发票统一按充值实付记录开具</strong>。</div>' +
        '<div style="font-family:Geist Mono,monospace;font-size:12px">本金 <span style="color:#FAE319;font-weight:600">' + st.purchasedCredits.toLocaleString('en-US') + '</span> ｜ 活动赠分 <span style="color:#FAE319;font-weight:600">' + st.bonusCredits.toLocaleString('en-US') + '</span></div>' +
      '</div>';
      bodyHtml += '<div class="pcr-ledger">' + (st.ledger.length ? st.ledger.map(function (row) {
        var pos = row.delta >= 0;
        var invBtn = row.cny > 0
          ? (row.invoiced
            ? '<span style="font-size:11px;padding:3px 9px;border-radius:5px;border:1px solid #363636;color:#7A7A7A;white-space:nowrap">已申请开票</span>'
            : '<button type="button" class="pcr-btn" data-pcr-inv="' + row.id + '" style="height:26px;font-size:11.5px;white-space:nowrap">申请开票（¥' + row.cny.toLocaleString('en-US') + '）</button>')
          : '';
        return '<div class="pcr-lrow">' +
          '<div style="min-width:0"><div style="color:#FFFFFF">' + row.title + '</div><div style="font-size:11px;color:#7A7A7A;margin-top:2px">' + row.time + ' · ' + (row.expiry || '永久有效') + '</div></div>' +
          '<div style="display:flex;align-items:center;gap:12px;flex-shrink:0">' +
            invBtn +
            '<div style="text-align:right;font-family:Geist Mono,monospace;min-width:68px">' +
              '<div style="font-weight:600;color:#FAE319">' + (pos ? '+' : '') + row.delta.toLocaleString('en-US') + ' 积分</div>' +
              '<div style="font-size:10.5px;color:#7A7A7A">余 ' + row.balance.toLocaleString('en-US') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('') : '<div class="pcr-lrow" style="color:#7A7A7A">暂无积分记录</div>') + '</div>';
    }

    var bannerHtml = modalBanner ? '<div style="margin-bottom:14px;padding:10px 14px;border-radius:8px;border:1px solid #484848;background:#161616;font-size:12.5px;color:#FAE319">' + modalBanner + '</div>' : '';

    ov.innerHTML = '<div class="pcr-dialog" role="dialog" aria-modal="true">' +
      '<div class="pcr-head">' +
        '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' +
          '<span style="font-size:15px;font-weight:600">积分与企业方案</span>' +
          '<div class="pcr-tabs">' +
            '<button type="button" class="pcr-tab' + (modalTab === 'topup' ? ' active' : '') + '" data-pcr-tab="topup">积分充值包</button>' +
            '<button type="button" class="pcr-tab' + (modalTab === 'enterprise' ? ' active' : '') + '" data-pcr-tab="enterprise">企业 / 工作室方案</button>' +
            '<button type="button" class="pcr-tab' + (modalTab === 'ledger' ? ' active' : '') + '" data-pcr-tab="ledger">积分明细与开票</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<span style="font-family:Geist Mono,monospace;font-size:12.5px;color:#FAE319;font-weight:600">' + st.balance.toLocaleString('en-US') + '</span>' +
          '<button type="button" class="pcr-close" data-pcr-close="1" aria-label="关闭">×</button>' +
        '</div>' +
      '</div>' +
      '<div class="pcr-body">' + bannerHtml + bodyHtml + '</div>' +
    '</div>';

    ov.querySelectorAll('[data-pcr-close]').forEach(function (b) { b.onclick = closeModal; });
    ov.querySelectorAll('[data-pcr-tab]').forEach(function (b) {
      b.onclick = function () { inquiryPlan = null; modalTab = b.getAttribute('data-pcr-tab'); renderModal(); };
    });
    ov.querySelectorAll('[data-pcr-buy]').forEach(function (b) {
      b.onclick = function () {
        var pk = TOPUPS.find(function (x) { return x.id === b.getAttribute('data-pcr-buy'); });
        if (!pk) return;
        topup(pk.credits, '购买积分充值包（' + pk.name + ' ¥' + pk.cny.toLocaleString('en-US') + ' · 赠 +' + pk.bonusCredits.toLocaleString('en-US') + ' 积分）', pk.cny, pk.bonusCredits);
        modalTab = 'ledger';
        renderModal();
      };
    });
    var cin = ov.querySelector('#pcr-custom-in');
    var ceq = ov.querySelector('#pcr-custom-eq');
    var cbuy = ov.querySelector('#pcr-custom-buy');
    var upsell = ov.querySelector('#pcr-upsell');
    var upsellTxt = ov.querySelector('#pcr-upsell-txt');
    var upsellGo = ov.querySelector('#pcr-upsell-go');
    var upsellPack = null;
    function syncCustomUi() {
      if (!cin) return;
      var digits = cin.value.replace(/\D+/g, '');
      if (cin.value !== digits) cin.value = digits;
      customCnyVal = digits;
      var v = parseInt(digits, 10) || 0;
      var cc = calcCustomTier(v);
      if (ceq) {
        if (v <= 0) ceq.textContent = '= 0 积分';
        else if (v > 50000) ceq.textContent = '上限 ¥50,000';
        else ceq.textContent = '实到 ' + cc.total.toLocaleString('en-US') + (cc.bonus > 0 ? (' (含赠+' + cc.bonus.toLocaleString('en-US') + ' · +' + cc.pct + '%)') : ' 积分');
      }
      upsellPack = null;
      if (v >= 80 && v < 100) upsellPack = TOPUPS[0];
      else if (v >= 800 && v < 1000) upsellPack = TOPUPS[1];
      else if (v >= 4200 && v < 5000) upsellPack = TOPUPS[2];
      else if (v >= 8500 && v < 10000) upsellPack = TOPUPS[3];
      if (upsell && upsellTxt) {
        if (upsellPack) {
          var diff = upsellPack.cny - v;
          var extraBonus = Math.max(0, upsellPack.bonusCredits - cc.bonus);
          upsellTxt.innerHTML = '再加 <strong style="color:#FFFFFF">¥' + diff.toLocaleString('en-US') + '</strong> 选 <strong style="color:#FFFFFF">¥' + upsellPack.cny.toLocaleString('en-US') + ' ' + upsellPack.name + '</strong>，可升档至 <strong style="color:#FAE319">+' + upsellPack.bonusPct + '%</strong>（共赠 ' + upsellPack.bonusCredits.toLocaleString('en-US') + ' 积分，多得 +' + extraBonus.toLocaleString('en-US') + ' 赠分）';
          upsell.classList.add('show');
        } else {
          upsell.classList.remove('show');
        }
      }
    }
    if (cin) {
      cin.addEventListener('input', syncCustomUi);
      syncCustomUi();
    }
    if (upsellGo) {
      upsellGo.onclick = function () {
        if (!upsellPack) return;
        topup(upsellPack.credits, '购买积分充值包（' + upsellPack.name + ' ¥' + upsellPack.cny.toLocaleString('en-US') + ' · 赠 +' + upsellPack.bonusCredits.toLocaleString('en-US') + ' 积分）', upsellPack.cny, upsellPack.bonusCredits);
        customCnyVal = '';
        modalTab = 'ledger';
        renderModal();
      };
    }
    if (cbuy && cin) {
      cbuy.onclick = function () {
        var v = Math.floor(Number(cin.value) || 0);
        if (v < 10 || v > 50000) {
          showMiniToast('请输入 ¥10 – ¥50,000 之间的正整数金额');
          cin.focus();
          return;
        }
        var cc = calcCustomTier(v);
        var label = cc.bonus > 0
          ? ('自定义金额充值（¥' + v.toLocaleString('en-US') + ' · +' + cc.pct + '% 赠 +' + cc.bonus.toLocaleString('en-US') + ' 积分）')
          : ('自定义金额充值（¥' + v.toLocaleString('en-US') + ' · 1:1 到账）');
        topup(cc.total, label, v, cc.bonus);
        customCnyVal = '';
        modalTab = 'ledger';
        renderModal();
      };
    }
    ov.querySelectorAll('[data-pcr-inv]').forEach(function (b) {
      b.onclick = function () { requestInvoice(b.getAttribute('data-pcr-inv')); };
    });
    ov.querySelectorAll('[data-pcr-ent]').forEach(function (b) {
      b.onclick = function () {
        inquiryPlan = ENTERPRISE_PLANS.find(function (x) { return x.id === b.getAttribute('data-pcr-ent'); }) || null;
        renderModal();
      };
    });
    var swEnt = ov.querySelector('#pcr-switch-ent');
    if (swEnt) {
      swEnt.onclick = function () {
        setAccountType('enterprise');
        renderModal();
      };
    }
    var backBtn = ov.querySelector('#pcr-inq-back');
    if (backBtn) backBtn.onclick = function () { inquiryPlan = null; renderModal(); };
    ov.querySelectorAll('[data-pcr-vm]').forEach(function (b) {
      b.onclick = function () { entVerifyMethod = b.getAttribute('data-pcr-vm'); renderModal(); };
    });
    var fileIn = ov.querySelector('#pcr-inq-file');
    if (fileIn) {
      fileIn.onchange = function () {
        if (fileIn.files && fileIn.files[0]) {
          entLicenseName = fileIn.files[0].name;
          renderModal();
        }
      };
    }
    var sendCodeBtn = ov.querySelector('#pcr-send-code');
    if (sendCodeBtn) {
      sendCodeBtn.onclick = function () {
        entCodeSentAt = Date.now();
        showMiniToast(entVerifyMethod === 'email' ? '验证码已发送至企业邮箱' : '验证码已发送至联系人手机号');
        renderModal();
      };
    }
    var subBtn = ov.querySelector('#pcr-inq-submit');
    if (subBtn) {
      subBtn.onclick = function () {
        var co = (ov.querySelector('#pcr-inq-co').value || '').trim();
        var code = (ov.querySelector('#pcr-inq-code').value || '').trim();
        var pr = (ov.querySelector('#pcr-inq-proj').value || '').trim();
        var cname = (ov.querySelector('#pcr-inq-cname').value || '').trim();
        var contact = (ov.querySelector('#pcr-inq-contact').value || '').trim();
        var vcode = (ov.querySelector('#pcr-inq-vcode').value || '').trim();
        if (!co || !code || !cname || !contact || !vcode) {
          showMiniToast('请完整填写授权名称、组织机构代码、联系人与验证码');
          return;
        }
        updateEnterpriseProfile({
          company: co,
          creditCode: code,
          verified: true,
          activeProject: pr || st.enterpriseProfile.activeProject
        });
        showMiniToast('企业认证信息已提交（' + co + '），专属商务将在 15 分钟内联系');
        inquiryPlan = null;
        closeModal();
      };
    }
    var demoBtn = ov.querySelector('#pcr-inq-demo');
    if (demoBtn) {
      demoBtn.onclick = function () {
        var p = inquiryPlan;
        setAccountType('enterprise');
        updateEnterpriseProfile({ verified: true, contractTier: p.id });
        topup(p.credits, '企业年框签约到账（' + p.name + '）');
        inquiryPlan = null;
        modalTab = 'ledger';
        renderModal();
      };
    }
  }

  function openEnterpriseVerify() {
    ensureStyles();
    modalTab = 'enterprise';
    modalBanner = '';
    inquiryPlan = { id: 'ent-verify', name: '企业主体资质认证', credits: 25000 };
    var ov = document.getElementById('pbrmax-cr-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pbrmax-cr-overlay';
      ov.className = 'pcr-overlay';
      ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
      document.body.appendChild(ov);
    }
    renderModal();
  }

  function openModal(tab, banner) {
    ensureStyles();
    if (tab === 'plans') tab = 'topup';
    modalTab = tab || 'topup';
    modalBanner = banner || '';
    inquiryPlan = null;
    var ov = document.getElementById('pbrmax-cr-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pbrmax-cr-overlay';
      ov.className = 'pcr-overlay';
      ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
      document.body.appendChild(ov);
    }
    renderModal();
  }

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'pbrmax-open-credits-modal') {
      openModal(d.tab || 'topup', d.banner || '');
    } else if (d.type === 'pbrmax-set-account-type') {
      setAccountType(d.accountType);
    }
  });

  window.addEventListener('storage', function (e) {
    if (e.key === STORE_KEY) notifyAll();
  });
  window.addEventListener('focus', notifyAll);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) notifyAll(); });

  window.PBRMAX_CREDITS = {
    ASSET_PRICES: ASSET_PRICES,
    AI_PRICES: AI_PRICES,
    TOPUPS: TOPUPS,
    ENTERPRISE_PLANS: ENTERPRISE_PLANS,
    getState: loadState,
    getAssetPrice: getAssetPrice,
    getVolumeDiscount: getVolumeDiscount,
    getNextVolumeTier: getNextVolumeTier,
    setAccountType: setAccountType,
    setRegion: setRegion,
    updatePersonalProfile: updatePersonalProfile,
    updateEnterpriseProfile: updateEnterpriseProfile,
    claimDailyFree: claimDailyFree,
    isDailyFreeClaimed: isDailyFreeClaimed,
    spend: spend,
    topup: topup,
    openModal: openModal,
    openEnterpriseVerify: openEnterpriseVerify,
    closeModal: closeModal,
    showToast: showMiniToast,
    subscribe: function (fn) { listeners.push(fn); }
  };

  function boot() { notifyAll(); setTimeout(notifyAll, 300); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
