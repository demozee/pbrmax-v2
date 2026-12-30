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
          { id: 'lg-e2', time: '昨天 14:22', title: '企业采购：雕花石灯塔（唐代雨后废墟）', delta: -100, bucket: 'bonus', expiry: '优先扣除活动赠送积分', balance: 11900 },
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
    w.ledger.forEach(function (entry) {
      if (entry && entry.id === 'lg-e2' && String(entry.title || '').indexOf('风化砂岩巨石') !== -1) {
        entry.title = '企业采购：雕花石灯塔（唐代雨后废墟）';
      }
    });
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
        activeProject: '唐代雨后废墟',
        projects: ['唐代雨后废墟', '赛博工业区'],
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
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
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

  function resolveMiniToastStyle(msg, tone) {
    var s = String(msg || '');
    var kind = tone || (
      /失败|错误|未能|无效|无法|异常|不足/.test(s) ? 'error' :
      /请先|重新确认|已变更|仅面向|无需重复|暂不支持|注意|警告/.test(s) ? 'warn' :
      /已切换|已筛选|已取消|从购物车移出|已移除|已撤销|已在购物车|已全部|已打开/.test(s) ? 'info' :
      'success'
    );
    var map = {
      success: { bg: '#33CD96', fg: '#000000' },
      info:    { bg: '#2FB1FF', fg: '#000000' },
      warn:    { bg: '#FBE94E', fg: '#363636' },
      error:   { bg: '#E35947', fg: '#F9F9F9' }
    };
    return map[kind] || map.success;
  }

  function navigateToMyAssets() {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'dashboard', params: {} } }, '*');
        return;
      }
    } catch (_) {}
    window.location.href = 'my_assets_v2.html';
  }

  function showMiniToast(msg, tone) {
    var t = document.getElementById('pbrmax-cr-toast');
    var topPx = (window.self === window.top) ? '68px' : '16px';
    if (!t) {
      t = document.createElement('div');
      t.id = 'pbrmax-cr-toast';
      t.style.cssText = 'position:fixed;top:' + topPx + ';left:50%;transform:translate(-50%,-14px);z-index:99999;max-width:min(560px,calc(100vw - 32px));padding:11px 22px;border-radius:8px;border:none;font-size:13.5px;font-weight:500;line-height:20px;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,0.45);pointer-events:none;opacity:0;transition:opacity 180ms ease,transform 220ms cubic-bezier(0.22,1,0.36,1);';
      t.addEventListener('mouseenter', function () { clearTimeout(t._tm); });
      t.addEventListener('mouseleave', function () {
        if (t._shown) {
          clearTimeout(t._tm);
          t._tm = setTimeout(hideToast, 1800);
        }
      });
      document.body.appendChild(t);
    }
    function hideToast() {
      t._shown = false;
      t.style.opacity = '0';
      t.style.transform = 'translate(-50%,-14px)';
      t.style.pointerEvents = 'none';
    }
    var pal = resolveMiniToastStyle(msg, tone);
    t.style.top = topPx;
    t.style.background = pal.bg;
    t.style.color = pal.fg;
    var text = String(msg || '');
    var hasLink = text.indexOf('我的资产') !== -1;
    t.innerHTML = '';
    if (hasLink) {
      var parts = text.split(/(「我的资产」|我的资产)/);
      parts.forEach(function (part) {
        if (part === '「我的资产」' || part === '我的资产') {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = part;
          btn.style.cssText = 'display:inline;margin:0 1px;padding:0;border:none;background:transparent;color:inherit;font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer;';
          btn.onclick = function (e) {
            e.stopPropagation();
            hideToast();
            navigateToMyAssets();
          };
          t.appendChild(btn);
        } else if (part) {
          t.appendChild(document.createTextNode(part));
        }
      });
    } else {
      t.textContent = text;
    }
    t._shown = true;
    t.style.pointerEvents = hasLink ? 'auto' : 'none';
    t.style.opacity = '1';
    t.style.transform = 'translate(-50%,0)';
    clearTimeout(t._tm);
    t._tm = setTimeout(hideToast, hasLink ? 4500 : 2600);
  }

  function getAssetPrice(priceTier, accountType) {
    var mode = accountType || loadState().accountType || 'personal';
    var tier = ASSET_PRICES[priceTier || 'm'] || ASSET_PRICES.m;
    if (tier.p === null) return null;
    return mode === 'enterprise' ? tier.e : tier.p;
  }

  function spend(amount, title) {
    var amt = Math.max(0, Math.round(Number(amount) || 0));
    var st = loadState();
    if (window.PBRMAX_STORE && st.accountType!==window.PBRMAX_STORE.space) return false;
    if (amt === 0) return true;
    if (st.balance < amt) {
      openModal('topup');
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

  function formatMoneyAmt(val) {
    var num = Number(val) || 0;
    return Number.isInteger(num)
      ? num.toLocaleString('en-US')
      : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function topup(amount, title, cnyPaid, bonusAmt, usdPaid) {
    var amt = Math.max(0, Math.round(Number(amount) || 0));
    var bonus = Math.max(0, Math.round(Number(bonusAmt) || 0));
    var principal = Math.max(0, amt - bonus);
    var st = loadState();
    st.purchasedCredits += principal;
    st.bonusCredits += bonus;
    st.balance = st.purchasedCredits + st.bonusCredits;
    var curLang = '';
    try { curLang = localStorage.getItem('pbrmax.lang.v1') || ''; } catch (_) {}
    var isIntlPaid = Boolean(usdPaid) || st.region === 'intl' || curLang === 'en' || curLang === 'ja';
    var paidLabel = usdPaid
      ? ('实付 $' + formatMoneyAmt(usdPaid) + ' USD')
      : (cnyPaid ? (isIntlPaid ? ('实付 $' + formatMoneyAmt(Math.round((Number(cnyPaid) / 7.2) * 100) / 100) + ' USD') : ('实付 ¥' + formatMoneyAmt(cnyPaid))) : '');
    var note = paidLabel
      ? (paidLabel + (bonus > 0 ? (' · 含赠 ' + bonus.toLocaleString('en-US') + ' 积分') : '') + ' · 永久有效 · 联系客服按实付开票')
      : '永久有效';
    var isRefund = !cnyPaid && !usdPaid && /退分|退款|返还/.test(String(title || ''));
    st.ledger.unshift({
      id: 'lg-' + Date.now(),
      time: nowLabel(),
      title: title || '购买积分充值包',
      delta: amt,
      cny: Number(cnyPaid) || 0, usd: Number(usdPaid) || 0,
      invoiced: false,
      bucket: 'purchased',
      expiry: isRefund ? '任务取消/失败退回 · 永久有效' : note,
      balance: st.balance
    });
    st.ledger = st.ledger.slice(0, 40);
    saveState(st);
    if (!isRefund) {
      showMiniToast('充值成功 · 到账 +' + amt.toLocaleString('en-US') + ' 积分（如需开票请联系工作人员按实付金额办理）');
    }
  }

  function requestInvoice(ledgerId) {
    var st = loadState();
    var row = st.ledger.find(function (r) { return r.id === ledgerId; });
    if (!row || !(row.cny || row.usd) || row.invoiced) return false;
    row.invoiced = true;
    saveState(st);
    return true;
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

  function openModal(tab) {
    if (window.parent !== window) {
      window.parent.postMessage({type:'pbrmax-open-credits-modal',tab:tab||'topup'},window.parent.location.origin);
    } else {
      location.href='pbrmax_points_quota_v2.html';
    }
  }

  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'pbrmax-open-credits-modal') {
      openModal(d.tab || 'topup');
    } else if (d.type === 'pbrmax-set-account-type') {
      if (e.source === window.parent) setAccountType(d.accountType);
    }
  });

  window.addEventListener('storage', function (e) {
    if (e.key === STORE_KEY) notifyAll();
  });


  window.PBRMAX_CREDITS = {
    ASSET_PRICES: ASSET_PRICES,
    AI_PRICES: AI_PRICES,
    getState: loadState,
    refresh: notifyAll,
    getAssetPrice: getAssetPrice,
    setAccountType: setAccountType,
    setRegion: setRegion,
    updatePersonalProfile: updatePersonalProfile,
    updateEnterpriseProfile: updateEnterpriseProfile,
    claimDailyFree: claimDailyFree,
    isDailyFreeClaimed: isDailyFreeClaimed,
    spend: spend,
    requestInvoice: requestInvoice,
    topup: topup,
    openModal: openModal,
    showToast: showMiniToast,
    subscribe: function (fn) { listeners.push(fn); }
  };

  function boot() { notifyAll(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
