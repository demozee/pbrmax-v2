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

  var ROLE_LABELS = { admin: '管理员', member: '成员' };

  function defaultEnterpriseWorkspace() {
    return {
      seatLimit: 5,
      currentMemberId: 'mem-adm0',
      inviteLinkToken: 'ENT-DSK-9F4A2C',
      inviteRequireApproval: false,
      members: [
        { id: 'mem-adm0', name: '林蔚', account: '138****8821', email: 'linwei@deepspace.studio', role: 'admin', joinedAt: '2026-10-12' },
        { id: 'mem-adm1', name: '苏明轩', account: '139****4206', email: 'sumingxuan@deepspace.studio', role: 'admin', joinedAt: '2026-10-18' },
        { id: 'mem-m1', name: '陈默', account: '137****9053', email: 'chenmo@deepspace.studio', role: 'member', joinedAt: '2026-11-04' }
      ],
      pendingRequests: [
        { id: 'req-demo-1', name: '周予安', account: '136****7189', note: '场景美术组 · 负责唐代雨后废墟地编', submittedAt: '今天 10:42', source: 'credit_code_conflict' }
      ]
    };
  }

  function defaultWallets() {
    return {
      personal: {
        purchasedCredits: 1000,
        bonusCredits: 90,
        ledger: [
          { id: 'lg-p2', time: '昨天 18:05', title: '个人资产采购：鲜切水蜜桃（3D 小件）', delta: -10, bucket: 'bonus', expiry: '优先扣除活动赠送积分', balance: 1090, operator: '林蔚' },
          { id: 'lg-p1', time: '昨天 16:20', title: '购买积分充值包（常用包 ¥1,000 · 赠 +100 积分）', delta: 1100, cny: 1000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥1,000 · 含赠 100 · 永久有效 · 可开票', balance: 1100, operator: '林蔚' }
        ]
      },
      enterprise: {
        purchasedCredits: 10000,
        bonusCredits: 1900,
        ledger: [
          { id: 'lg-e2', time: '昨天 14:22', title: '企业采购：雕花石灯塔（唐代雨后废墟）', delta: -100, bucket: 'bonus', expiry: '优先扣除活动赠送积分', balance: 11900, operator: '林蔚' },
          { id: 'lg-e1', time: '前天 11:10', title: '企业积分充值包（项目包 ¥10,000 · 赠 +2,000 积分）', delta: 12000, cny: 10000, invoiced: false, bucket: 'purchased', expiry: '实付 ¥10,000 · 含赠 2,000 · 永久有效 · 可开票', balance: 12000, operator: '苏明轩' }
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
    var entOwner = (st.enterpriseWorkspace && Array.isArray(st.enterpriseWorkspace.members))
      ? (st.enterpriseWorkspace.members.find(function (m) { return m && (m.role === 'admin' || m.role === 'owner'); }) || st.enterpriseWorkspace.members[0])
      : null;
    var defaultEntOp = (entOwner && entOwner.name) || '林蔚';
    w.ledger.forEach(function (entry) {
      if (!entry) return;
      if (entry.id === 'lg-e2' && String(entry.title || '').indexOf('风化砂岩巨石') !== -1) {
        entry.title = '企业采购：雕花石灯塔（唐代雨后废墟）';
      }
      if (!entry.operator) {
        if (entry.id === 'lg-e1') entry.operator = '苏明轩';
        else if (mode === 'enterprise') entry.operator = defaultEntOp;
        else entry.operator = (st.personalProfile && st.personalProfile.name) || '林蔚';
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
        projects: ['唐代雨后废墟', '仙侠新项目'],
        contractTier: 'none',
        contractDiscount: 1.0
      },
      enterpriseWorkspace: defaultEnterpriseWorkspace(),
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
      if (!p.enterpriseWorkspace || typeof p.enterpriseWorkspace !== 'object') {
        p.enterpriseWorkspace = defaultEnterpriseWorkspace();
      } else {
        var dws = defaultEnterpriseWorkspace();
        if (!Array.isArray(p.enterpriseWorkspace.members) || !p.enterpriseWorkspace.members.length) p.enterpriseWorkspace.members = dws.members;
        p.enterpriseWorkspace.members.forEach(function (m) {
          if (m && m.role === 'owner') m.role = 'admin';
          if (m && m.role !== 'admin' && m.role !== 'member') m.role = 'member';
        });
        if (!Array.isArray(p.enterpriseWorkspace.pendingRequests)) p.enterpriseWorkspace.pendingRequests = dws.pendingRequests;
        if (typeof p.enterpriseWorkspace.seatLimit !== 'number' || p.enterpriseWorkspace.seatLimit < 1) p.enterpriseWorkspace.seatLimit = 5;
        if (!p.enterpriseWorkspace.inviteLinkToken) p.enterpriseWorkspace.inviteLinkToken = dws.inviteLinkToken;
        if (typeof p.enterpriseWorkspace.inviteRequireApproval !== 'boolean') p.enterpriseWorkspace.inviteRequireApproval = false;
        if (!p.enterpriseWorkspace.currentMemberId || !p.enterpriseWorkspace.members.some(function (m) { return m && m.id === p.enterpriseWorkspace.currentMemberId; })) {
          var adm = p.enterpriseWorkspace.members.find(function (m) { return m && m.role === 'admin'; }) || p.enterpriseWorkspace.members[0];
          p.enterpriseWorkspace.currentMemberId = adm ? adm.id : 'mem-adm0';
        }
      }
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

  function getCurrentMemberFromState(st) {
    var ws = (st && st.enterpriseWorkspace) || defaultEnterpriseWorkspace();
    var list = Array.isArray(ws.members) ? ws.members : [];
    var hit = list.find(function (m) { return m && m.id === ws.currentMemberId; }) ||
      list.find(function (m) { return m && m.role === 'admin'; }) ||
      list[0] || { id: 'mem-adm0', name: '林蔚', account: '138****8821', role: 'admin', joinedAt: '2026-10-12' };
    if (hit.role === 'owner') hit.role = 'admin';
    return hit;
  }

  function activeOperatorName(st) {
    if (st && st.accountType === 'enterprise') {
      return getCurrentMemberFromState(st).name || '林蔚';
    }
    return (st && st.personalProfile && st.personalProfile.name) || '林蔚';
  }

  var listeners = [];
  function notifyAll() {
    var st = loadState();
    var ws = st.enterpriseWorkspace || defaultEnterpriseWorkspace();
    var curMem = getCurrentMemberFromState(st);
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
          userName: st.personalProfile ? st.personalProfile.name : '林蔚',
          memberRole: curMem.role || 'admin',
          memberName: curMem.name || '林蔚',
          memberId: curMem.id || 'mem-adm0',
          pendingJoinCount: Array.isArray(ws.pendingRequests) ? ws.pendingRequests.length : 0,
          memberCount: Array.isArray(ws.members) ? ws.members.length : 1,
          seatLimit: ws.seatLimit || 5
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
      balance: st.balance,
      operator: activeOperatorName(st)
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
    var isRefund = !cnyPaid && !usdPaid && /退分|退款|返还/.test(String(title || ''));
    if (!isRefund && st.accountType === 'enterprise' && !canTopupOrInvoice()) {
      showMiniToast('企业积分充值与开票仅限管理员操作');
      return false;
    }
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
    st.ledger.unshift({
      id: 'lg-' + Date.now(),
      time: nowLabel(),
      title: title || '购买积分充值包',
      delta: amt,
      cny: Number(cnyPaid) || 0, usd: Number(usdPaid) || 0,
      invoiced: false,
      bucket: 'purchased',
      expiry: isRefund ? '任务取消/失败退回 · 永久有效' : note,
      balance: st.balance,
      operator: activeOperatorName(st)
    });
    st.ledger = st.ledger.slice(0, 40);
    saveState(st);
    if (!isRefund) {
      showMiniToast('充值成功 · 到账 +' + amt.toLocaleString('en-US') + ' 积分（如需开票请联系工作人员按实付金额办理）');
    }
  }

  function requestInvoice(ledgerId) {
    var st = loadState();
    if (st.accountType === 'enterprise' && !canTopupOrInvoice()) return false;
    var row = st.ledger.find(function (r) { return r.id === ledgerId; });
    if (!row || !(row.cny || row.usd) || row.invoiced) return false;
    row.invoiced = true;
    saveState(st);
    return true;
  }

  function getWorkspace() {
    return loadState().enterpriseWorkspace || defaultEnterpriseWorkspace();
  }

  function getCurrentMember() {
    return getCurrentMemberFromState(loadState());
  }

  function getCurrentRole() {
    var r = getCurrentMember().role || 'admin';
    return r === 'owner' ? 'admin' : r;
  }

  function getRoleLabel(role) {
    if (role === 'owner') return ROLE_LABELS.admin;
    return ROLE_LABELS[role] || '成员';
  }

  function canManageMembers() {
    return getCurrentRole() === 'admin';
  }

  function canManageProjects() {
    return getCurrentRole() === 'admin';
  }

  function canTopupOrInvoice() {
    return getCurrentRole() === 'admin';
  }

  function canPurchaseInEnterprise() {
    // 2-layer model: all enterprise members (admin & member) can purchase & download
    return true;
  }

  function setCurrentMember(memberId) {
    var st = loadState();
    var ws = st.enterpriseWorkspace;
    var hit = ws.members.find(function (m) { return m && m.id === memberId; });
    if (!hit) return null;
    ws.currentMemberId = hit.id;
    saveState(st);
    return hit;
  }

  function countAdmins(ws) {
    return (ws && Array.isArray(ws.members) ? ws.members : []).filter(function (m) { return m && (m.role === 'admin' || m.role === 'owner'); }).length;
  }

  function updateMemberAccess(memberId, patch) {
    var st = loadState();
    var actor = getCurrentMemberFromState(st);
    if (actor.role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
    var ws = st.enterpriseWorkspace;
    var tgt = ws.members.find(function (m) { return m && m.id === memberId; });
    if (!tgt) return { ok: false, reason: 'INVALID' };
    var nextRole = (patch && (patch.role === 'admin' || patch.role === 'member')) ? patch.role : tgt.role;
    if ((tgt.role === 'admin' || tgt.role === 'owner') && nextRole === 'member' && countAdmins(ws) <= 1) {
      return { ok: false, reason: 'LAST_ADMIN' };
    }
    tgt.role = nextRole;
    saveState(st);
    return { ok: true, member: tgt };
  }

  function setInviteRequireApproval(enabled) {
    var st = loadState();
    var role = getCurrentMemberFromState(st).role;
    if (role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
    st.enterpriseWorkspace.inviteRequireApproval = Boolean(enabled);
    saveState(st);
    return { ok: true, inviteRequireApproval: st.enterpriseWorkspace.inviteRequireApproval };
  }

  function inviteMember(input) {
    var st = loadState();
    var role = getCurrentMemberFromState(st).role;
    if (role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
    var ws = st.enterpriseWorkspace;
    if (ws.members.length >= (ws.seatLimit || 5)) return { ok: false, reason: 'SEAT_LIMIT', seatLimit: ws.seatLimit || 5 };
    var name = String((input && input.name) || '').trim();
    var account = String((input && input.account) || '').trim();
    var newRole = (input && input.role === 'admin') ? 'admin' : 'member';
    if (!name || !account) return { ok: false, reason: 'INVALID' };
    var masked = /^1\d{10}$/.test(account) ? (account.slice(0, 3) + '****' + account.slice(7)) : account;
    var dup = ws.members.some(function (m) {
      return m && (String(m.account || '').toLowerCase() === masked.toLowerCase() || String(m.account || '').toLowerCase() === account.toLowerCase() || (m.email && m.email.toLowerCase() === account.toLowerCase()));
    });
    if (dup) return { ok: false, reason: 'DUPLICATE' };
    var mem = {
      id: 'mem-' + Date.now(),
      name: name,
      account: masked,
      email: account.indexOf('@') !== -1 ? account : '',
      role: newRole,
      joinedAt: todayStr(),
      invitedBy: getCurrentMemberFromState(st).name
    };
    ws.members.push(mem);
    saveState(st);
    return { ok: true, member: mem };
  }

  function updateMemberRole(memberId, newRole) {
    return updateMemberAccess(memberId, { role: newRole });
  }

  function revokeEnterpriseMcpKeysForMember(member) {
    var revoked = 0;
    if (!member) return 0;
    try {
      var raw = localStorage.getItem('pbrmax.mcp.v2');
      if (!raw) return 0;
      var db = JSON.parse(raw);
      if (db && db.enterprise && Array.isArray(db.enterprise.tokens)) {
        db.enterprise.tokens.forEach(function (t) {
          if (!t || t.status !== 'active') return;
          if ((t.createdById && t.createdById === member.id) || (t.createdBy && t.createdBy === member.name)) {
            t.status = 'paused';
            t.revokedReason = '成员已移出自动停用';
            revoked++;
          }
        });
        if (revoked > 0) {
          localStorage.setItem('pbrmax.mcp.v2', JSON.stringify(db));
        }
      }
    } catch (_) {}
    return revoked;
  }

  function removeMember(memberId) {
    var st = loadState();
    var ws = st.enterpriseWorkspace;
    var actor = getCurrentMemberFromState(st);
    if (actor.role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
    var idx = ws.members.findIndex(function (m) { return m && m.id === memberId; });
    if (idx === -1) return { ok: false, reason: 'NOT_FOUND' };
    var tgt = ws.members[idx];
    if (tgt.id === actor.id) return { ok: false, reason: 'USE_LEAVE' };
    if ((tgt.role === 'admin' || tgt.role === 'owner') && countAdmins(ws) <= 1) {
      return { ok: false, reason: 'LAST_ADMIN' };
    }
    ws.members.splice(idx, 1);
    try { localStorage.removeItem('pbrmax.cart.enterprise.' + tgt.id + '.v1'); } catch (_) {}
    var revokedKeys = revokeEnterpriseMcpKeysForMember(tgt);
    saveState(st);
    return { ok: true, member: tgt, revokedKeys: revokedKeys };
  }

  function leaveWorkspace() {
    var st = loadState();
    var ws = st.enterpriseWorkspace;
    var actor = getCurrentMemberFromState(st);
    if (!actor) return { ok: false, reason: 'NOT_FOUND' };
    if ((actor.role === 'admin' || actor.role === 'owner') && countAdmins(ws) <= 1) {
      return { ok: false, reason: 'LAST_ADMIN' };
    }
    ws.members = ws.members.filter(function (m) { return m && m.id !== actor.id; });
    try { localStorage.removeItem('pbrmax.cart.enterprise.' + actor.id + '.v1'); } catch (_) {}
    var revokedKeys = revokeEnterpriseMcpKeysForMember(actor);
    var fallbackAdmin = ws.members.find(function (m) { return m && m.role === 'admin'; }) || ws.members[0];
    if (fallbackAdmin) ws.currentMemberId = fallbackAdmin.id;
    st.accountType = 'personal';
    syncActiveWallet(st);
    saveState(st);
    try {
      var certRaw = localStorage.getItem('pbrmax.enterprise.cert.v1');
      var certObj = certRaw ? JSON.parse(certRaw) : {};
      localStorage.setItem('pbrmax.enterprise.cert.v1', JSON.stringify(Object.assign({}, certObj, { status: 'unverified', entityName: '' })));
    } catch (_) {}
    return { ok: true, member: actor, revokedKeys: revokedKeys };
  }

  function addJoinRequest(input) {
    var st = loadState();
    var ws = st.enterpriseWorkspace;
    var name = String((input && input.name) || '新申请成员').trim();
    var account = String((input && input.account) || '135****0000').trim();
    var note = String((input && input.note) || '申请加入企业空间').trim();
    var source = String((input && input.source) || 'credit_code_conflict');
    var exists = ws.pendingRequests.some(function (r) { return r && r.account === account && r.name === name; });
    if (exists) return { ok: true, duplicate: true };
    var req = {
      id: 'req-' + Date.now(),
      name: name,
      account: account,
      note: note,
      submittedAt: nowLabel(),
      source: source
    };
    ws.pendingRequests.unshift(req);
    saveState(st);
    return { ok: true, request: req };
  }

  function handleJoinRequest(reqId, approve) {
    var st = loadState();
    var ws = st.enterpriseWorkspace;
    var actor = getCurrentMemberFromState(st);
    if (actor.role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
    var idx = ws.pendingRequests.findIndex(function (r) { return r && r.id === reqId; });
    if (idx === -1) return { ok: false, reason: 'NOT_FOUND' };
    var req = ws.pendingRequests[idx];
    if (approve && ws.members.length >= (ws.seatLimit || 5)) {
      return { ok: false, reason: 'SEAT_LIMIT', seatLimit: ws.seatLimit || 5 };
    }
    ws.pendingRequests.splice(idx, 1);
    var added = null;
    if (approve) {
      added = {
        id: 'mem-' + Date.now(),
        name: req.name,
        account: req.account,
        email: req.account && req.account.indexOf('@') !== -1 ? req.account : '',
        role: 'member',
        joinedAt: todayStr(),
        invitedBy: actor.name
      };
      ws.members.push(added);
    }
    saveState(st);
    return { ok: true, approved: Boolean(approve), member: added, request: req };
  }

  function resetInviteLink() {
    var st = loadState();
    var actor = getCurrentMemberFromState(st);
    if (actor.role !== 'admin') return null;
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var code = '';
    for (var i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    st.enterpriseWorkspace.inviteLinkToken = 'ENT-DSK-' + code;
    saveState(st);
    return st.enterpriseWorkspace.inviteLinkToken;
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
    getWorkspace: getWorkspace,
    getCurrentMember: getCurrentMember,
    getCurrentRole: getCurrentRole,
    getRoleLabel: getRoleLabel,
    canManageMembers: canManageMembers,
    canManageProjects: canManageProjects,
    canTopupOrInvoice: canTopupOrInvoice,
    canPurchaseInEnterprise: canPurchaseInEnterprise,
    setCurrentMember: setCurrentMember,
    setInviteRequireApproval: setInviteRequireApproval,
    inviteMember: inviteMember,
    updateMemberRole: updateMemberRole,
    updateMemberAccess: updateMemberAccess,
    removeMember: removeMember,
    leaveWorkspace: leaveWorkspace,
    addJoinRequest: addJoinRequest,
    handleJoinRequest: handleJoinRequest,
    resetInviteLink: resetInviteLink,
    openModal: openModal,
    showToast: showMiniToast,
    subscribe: function (fn) { listeners.push(fn); }
  };

  function boot() { notifyAll(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
