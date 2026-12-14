/* PBRMAX V1 Commercial Engine: 1 积分 = ¥1, Unified Wallet, Dual Identity & Enterprise Annual Plans */
(function () {
  if (window.PBRMAX_CREDITS) return;
  var STORE_KEY = 'pbrmax.credits.v2';

  var ASSET_PRICES = {
    texture: { p: 5, e: 20, label: '材质 / 贴花' },
    l1: { p: 50, e: 200, label: 'L1 小件' },
    l2: { p: 150, e: 600, label: 'L2 标准件' },
    ip: { p: null, e: null, label: 'IP 重器 · 项目咨询' }
  };

  var AI_PRICES = {
    fourView: 13,
    modelStd: 5,
    modelRefine: 20
  };

  var TOPUPS = [
    { id: 'pack-100', cny: 100, credits: 100, bonusPct: 0, tag: '随用随充 · ¥1.00 / 积分' },
    { id: 'pack-500', cny: 500, credits: 525, bonusPct: 5, tag: '多送 5% · 约 ¥0.95 / 积分' },
    { id: 'pack-2000', cny: 2000, credits: 2200, bonusPct: 10, tag: '热门 · 多送 10% · ¥0.91 / 积分', hot: true },
    { id: 'pack-10000', cny: 10000, credits: 12000, bonusPct: 20, tag: '团队/对公 · 多送 20% · ¥0.83 / 积分' }
  ];

  var ENTERPRISE_PLANS = [
    {
      id: 'ent-team',
      name: '成长型工作室 / 中小企业',
      badge: '灵活定制',
      priceLabel: '联系商务定制',
      projects: '按项目授权 · 公司全员不限席位',
      credits: 25000,
      perks: [
        '公司全员不限席位共享企业积分池与已购资产',
        '每件资产签发《企业项目级正版商用授权证书》',
        '已购资产永久可下载，支持对公合同与增值税专票'
      ]
    },
    {
      id: 'ent-aaa',
      name: '大型游戏 / 影视企业年框',
      badge: '推荐 · 专属对接',
      featured: true,
      priceLabel: '一对一商务洽谈',
      projects: '支持多项目扩展 · 专属商务服务',
      credits: 160000,
      perks: [
        '专属商务按年度采购体量定制积分池与折扣方案',
        '覆盖 8K 实扫资产、AI 创作与 IP 重器优先议价',
        '专属客户经理对接，支持季度对账与灵活加购'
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
        purchasedCredits: 1850,
        bonusCredits: 150,
        ledger: [
          { id: 'lg-p3', time: '今天 09:30', title: '每日登录赠送积分（当日优先使用）', delta: 150, bucket: 'bonus', expiry: '当日 24:00 清零', balance: 2000 },
          { id: 'lg-p2', time: '昨天 18:05', title: '个人资产采购：风化砂岩巨石 等 2 件', delta: -350, bucket: 'purchased', expiry: '扣除充值/永久积分', balance: 1850 },
          { id: 'lg-p1', time: '昨天 16:20', title: '购买积分充值包（¥2,000 档，多送 10%）', delta: 2200, cny: 2000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥2,000 · 永久有效 · 支持开票', balance: 2200 }
        ]
      },
      enterprise: {
        purchasedCredits: 11400,
        bonusCredits: 0,
        ledger: [
          { id: 'lg-e2', time: '昨天 14:22', title: '企业项目采购：唐代雨后废墟 · UE5（风化砂岩巨石）', delta: -600, bucket: 'purchased', expiry: '扣除企业积分池', balance: 11400 },
          { id: 'lg-e1', time: '前天 11:10', title: '企业积分充值包（¥10,000 档，多送 20%）', delta: 12000, cny: 10000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥10,000 · 永久有效 · 支持开票', balance: 12000 }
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
    var tier = ASSET_PRICES[priceTier || 'l2'] || ASSET_PRICES.l2;
    if (tier.p === null) return null;
    return mode === 'enterprise' ? tier.e : tier.p;
  }

  function getVolumeDiscount(count) {
    if (count >= 100) return 0.6;
    if (count >= 30) return 0.7;
    if (count >= 10) return 0.8;
    if (count >= 5) return 0.9;
    if (count >= 3) return 0.95;
    return 1.0;
  }

  function getNextVolumeTier(count) {
    var tiers = [
      { min: 3, rate: 0.95, label: '95 折' },
      { min: 5, rate: 0.9, label: '9 折' },
      { min: 10, rate: 0.8, label: '8 折' },
      { min: 30, rate: 0.7, label: '7 折' },
      { min: 100, rate: 0.6, label: '6 折' }
    ];
    for (var i = 0; i < tiers.length; i++) {
      if (count < tiers[i].min) {
        return { needed: tiers[i].min - count, min: tiers[i].min, rate: tiers[i].rate, label: tiers[i].label };
      }
    }
    return null;
  }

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

  function topup(amount, title, cnyPaid) {
    var amt = Math.max(0, Math.round(Number(amount) || 0));
    var st = loadState();
    st.purchasedCredits += amt;
    st.balance = st.purchasedCredits + st.bonusCredits;
    st.ledger.unshift({
      id: 'lg-' + Date.now(),
      time: nowLabel(),
      title: title || '购买积分充值包',
      delta: amt,
      cny: Number(cnyPaid) || 0,
      invoiced: false,
      bucket: 'purchased',
      expiry: cnyPaid ? ('实付 ¥' + Number(cnyPaid).toLocaleString('en-US') + ' · 永久有效 · 可开票') : '永久有效',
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

  function ensureStyles() {
    if (document.getElementById('pbrmax-cr-styles')) return;
    var s = document.createElement('style');
    s.id = 'pbrmax-cr-styles';
    s.textContent = [
      '.pcr-overlay{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,0.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:"PingFang SC","Geist","Microsoft YaHei",system-ui,sans-serif;}',
      '.pcr-dialog{width:100%;max-width:960px;height:min(640px,86vh);display:flex;flex-direction:column;overflow:hidden;border-radius:12px;border:1px solid #363636;background:#0F0F0F;color:#FFFFFF;box-shadow:0 30px 90px rgba(0,0,0,0.88);}',
      '.pcr-head{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:16px 22px;border-bottom:1px solid #262626;background:#0F0F0F;z-index:2;gap:12px;flex-wrap:wrap;}',
      '.pcr-tabs{display:inline-flex;gap:3px;padding:3px;border-radius:8px;border:1px solid #262626;background:#161616;}',
      '.pcr-tab{height:28px;padding:0 12px;border-radius:6px;font-size:12.5px;color:#C6C6C6;background:none;border:none;cursor:pointer;transition:all 140ms;}',
      '.pcr-tab.active{background:#FFFFFF;color:#000000;font-weight:600;}',
      '.pcr-close{width:30px;height:30px;border-radius:6px;border:1px solid #363636;background:#161616;color:#C6C6C6;cursor:pointer;font-size:16px;}',
      '.pcr-close:hover{color:#FFFFFF;border-color:#484848;}',
      '.pcr-body{flex:1;min-height:0;overflow-y:auto;padding:20px 22px 24px;}',
      '.pcr-fgrid{display:grid;grid-template-columns:126px 1fr;gap:12px 16px;align-items:center;}',
      '.pcr-flbl{font-size:12.5px;color:#C6C6C6;}',
      '.pcr-flbl span{color:#7A7A7A;margin-left:3px;}',
      '.pcr-upload{width:76px;height:76px;border-radius:6px;border:1px dashed #363636;background:#080808;color:#C6C6C6;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;font-size:11px;transition:border-color 120ms;}',
      '.pcr-upload:hover{border-color:#FFFFFF;color:#FFFFFF;}',
      '.pcr-radio-row{display:inline-flex;align-items:center;gap:18px;font-size:12.5px;color:#C6C6C6;}',
      '.pcr-radio{display:inline-flex;align-items:center;gap:6px;cursor:pointer;background:none;border:none;color:inherit;padding:0;font-size:12.5px;}',
      '.pcr-rdot{width:14px;height:14px;border-radius:50%;border:1px solid #484848;display:inline-flex;align-items:center;justify-content:center;}',
      '.pcr-radio.active .pcr-rdot{border-color:#FFFFFF;background:#FFFFFF;}',
      '.pcr-radio.active .pcr-rdot::after{content:"";width:5px;height:5px;border-radius:50%;background:#000000;}',
      '.pcr-radio.active{color:#FFFFFF;font-weight:500;}',
      '.pcr-note{padding:11px 14px;border-radius:8px;border:1px solid #262626;background:#161616;font-size:12px;color:#C6C6C6;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}',
      '.pcr-packs4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}',
      '.pcr-pack{border-radius:10px;border:1px solid #262626;background:#161616;padding:18px 16px;display:flex;flex-direction:column;gap:10px;}',
      '.pcr-pack.hot{border-color:#484848;background:#1B1B1B;}',
      '.pcr-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;}',
      '.pcr-plan{border-radius:10px;border:1px solid #262626;background:#161616;padding:18px;display:flex;flex-direction:column;gap:12px;}',
      '.pcr-plan.featured{border-color:#484848;background:#1B1B1B;}',
      '.pcr-price{font-family:"Geist Mono",ui-monospace,monospace;font-size:26px;font-weight:600;color:#FAE319;line-height:1.15;}',
      '.pcr-price span{font-size:12px;color:#7A7A7A;font-weight:400;margin-left:4px;font-family:inherit;}',
      '.pcr-perks{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px;flex:1;font-size:12px;color:#C6C6C6;line-height:1.5;}',
      '.pcr-btn{height:34px;border-radius:6px;border:1px solid #363636;background:#262626;color:#FFFFFF;font-size:12.5px;font-weight:500;cursor:pointer;transition:all 140ms;padding:0 12px;}',
      '.pcr-btn:hover{background:#363636;border-color:#484848;}',
      '.pcr-btn.primary{background:#FFFFFF;color:#000000;border-color:#FFFFFF;font-weight:600;}',
      '.pcr-btn.primary:hover{background:#EFEFEF;}',
      '.pcr-ledger{border:1px solid #262626;border-radius:8px;overflow:hidden;background:#161616;}',
      '.pcr-lrow{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #262626;font-size:12.5px;gap:12px;}',
      '.pcr-lrow:last-child{border-bottom:none;}',
      '.pcr-in{width:100%;height:34px;padding:0 10px;border-radius:6px;border:1px solid #363636;background:#0F0F0F;color:#FFFFFF;font-size:12.5px;outline:none;}',
      '.pcr-in:focus{border-color:#FFFFFF;}',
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
        '<div><strong style="color:#FFFFFF">积分充值与报销开票：</strong> 充值积分<strong style="color:#FFFFFF">永久有效不清零</strong> · 财务报销发票统一按<strong style="color:#FFFFFF">积分包充值记录</strong>开具（单次资产扣分不单独开票）</div>' +
        '<div style="font-family:Geist Mono,monospace;font-size:12px;color:#C6C6C6">永久积分 <span style="color:#FAE319;font-weight:600">' + st.purchasedCredits.toLocaleString('en-US') + '</span> · 赠送积分 <span style="color:#FAE319;font-weight:600">' + st.bonusCredits.toLocaleString('en-US') + '</span></div>' +
      '</div>';
      bodyHtml += '<div class="pcr-packs4">';
      TOPUPS.forEach(function (pk) {
        bodyHtml += '<div class="pcr-pack' + (pk.hot ? ' hot' : '') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px">' +
            '<span style="font-size:11.5px;color:#C6C6C6">' + (pk.bonusPct ? ('多送 ' + pk.bonusPct + '%') : '标准档') + '</span>' +
            (pk.hot ? '<span style="font-size:10px;padding:1px 7px;border-radius:4px;background:#FFFFFF;color:#000000;font-weight:600">推荐</span>' : '') +
          '</div>' +
          '<div class="pcr-price">' + pk.credits.toLocaleString('en-US') + '<span>积分</span></div>' +
          '<div style="font-size:12px;color:#7A7A7A;flex:1">' + pk.tag + '</div>' +
          '<button type="button" class="pcr-btn ' + (pk.hot ? 'primary' : '') + '" data-pcr-buy="' + pk.id + '">立即充值 <span style="font-family:Geist Mono,monospace">¥' + pk.cny.toLocaleString('en-US') + '</span></button>' +
        '</div>';
      });
      bodyHtml += '</div>';
      bodyHtml += '<div style="margin-top:16px;padding:12px 14px;border-radius:8px;border:1px solid #262626;background:#161616;font-size:12px;color:#C6C6C6;line-height:1.7">' +
        '<strong style="color:#FFFFFF">资产与 AI 积分标准：</strong> 贴图材质 个人 <span style="color:#FAE319;font-family:Geist Mono,monospace">5</span> / 企业 <span style="color:#FAE319;font-family:Geist Mono,monospace">20</span> 积分 · L1 小件 <span style="color:#FAE319;font-family:Geist Mono,monospace">50</span> / <span style="color:#FAE319;font-family:Geist Mono,monospace">200</span> 积分 · L2 标准件 <span style="color:#FAE319;font-family:Geist Mono,monospace">150</span> / <span style="color:#FAE319;font-family:Geist Mono,monospace">600</span> 积分 · AI 四视图 <span style="color:#FAE319;font-family:Geist Mono,monospace">13</span> 积分（重生成首次免费） · 标准生模 <span style="color:#FAE319;font-family:Geist Mono,monospace">5</span> 积分 · 精修生模 <span style="color:#FAE319;font-family:Geist Mono,monospace">20</span> 积分。<br/>' +
        '个人单笔订单满件自动享阶梯折扣：3–4 件 95 折 · 5–9 件 9 折 · 10–29 件 8 折 · 30–99 件 7 折 · 100 件以上 6 折。' +
      '</div>';
    } else if (modalTab === 'enterprise') {
      bodyHtml += '<div class="pcr-note">' +
        '<div><strong style="color:#FFFFFF">企业年框与商务咨询：</strong> 不限公司席位 · 按项目签发《企业项目授权证书》 · 也可不签年框直接按企业标价自助充值采购</div>' +
        '<button type="button" class="pcr-btn" id="pcr-switch-ent" style="height:28px;font-size:12px">' + (st.accountType === 'enterprise' ? '当前为企业视角' : '切换为企业账号体验') + '</button>' +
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
          '<button type="button" class="pcr-btn ' + (p.featured ? 'primary' : '') + '" data-pcr-ent="' + p.id + '">预约商务咨询 →</button>' +
        '</div>';
      });
      bodyHtml += '</div>';
    } else {
      bodyHtml += '<div class="pcr-note">' +
        '<div><strong style="color:#FFFFFF">分账与开票规则：</strong> 优先扣减限时赠送积分，再扣永久积分；<strong style="color:#FFFFFF">报销发票仅针对「积分包充值记录」开具</strong>，单次资产扣分不单独开票。</div>' +
        '<div style="font-family:Geist Mono,monospace;font-size:12px">永久 <span style="color:#FAE319;font-weight:600">' + st.purchasedCredits.toLocaleString('en-US') + '</span> ｜ 赠送 <span style="color:#FAE319;font-weight:600">' + st.bonusCredits.toLocaleString('en-US') + '</span></div>' +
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
            '<button type="button" class="pcr-tab' + (modalTab === 'enterprise' ? ' active' : '') + '" data-pcr-tab="enterprise">企业年框咨询</button>' +
            '<button type="button" class="pcr-tab' + (modalTab === 'ledger' ? ' active' : '') + '" data-pcr-tab="ledger">积分分账明细</button>' +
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
        topup(pk.credits, '购买积分充值包（¥' + pk.cny.toLocaleString('en-US') + ' 档' + (pk.bonusPct ? ('，多送 ' + pk.bonusPct + '%') : '') + '）', pk.cny);
        modalTab = 'ledger';
        renderModal();
      };
    });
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
