/* PBRMAX My Assets Grid for Dashboard (WP-44) */
(function () {
  if (window.__PBRMAX_MY_ASSETS_MOUNTED) return;
  window.__PBRMAX_MY_ASSETS_MOUNTED = true;

  var activeTab = 'all';

  function navTo(pageId, params) {
    try {
      window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: pageId, params: params || {} } }, '*');
    } catch (_) {}
  }

  function ensureStyles() {
    if (document.getElementById('px-ma-style')) return;
    var s = document.createElement('style');
    s.id = 'px-ma-style';
    s.textContent = [
      '.px-ma-sec{max-width:1200px;margin:24px auto 8px;padding:20px 24px;border-radius:14px;border:1px solid #1F1F24;background:#111114;color:#EDEDED;font-family:"Geist","PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
      '.px-ma-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;}',
      '.px-ma-tabs{display:flex;gap:6px;flex-wrap:wrap;}',
      '.px-ma-tab{height:28px;padding:0 11px;border-radius:999px;border:1px solid #26262C;background:#16161B;color:#A1A1AA;font-size:12px;cursor:pointer;}',
      '.px-ma-tab.active{border-color:rgba(232,194,122,0.55);background:rgba(232,194,122,0.12);color:#E8C27A;}',
      '.px-ma-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}',
      '@media(max-width:860px){.px-ma-grid{grid-template-columns:repeat(2,1fr);}}',
      '.px-ma-card{border-radius:10px;border:1px solid #222228;background:#0C0C0F;overflow:hidden;cursor:pointer;transition:border-color 140ms;}',
      '.px-ma-card:hover{border-color:#3E3E4A;}',
      '.px-ma-thumb{height:124px;background:radial-gradient(circle at 50% 42%,#21212A,#0A0A0D);display:flex;align-items:center;justify-content:center;position:relative;}',
      '.px-ma-orb{width:64px;height:64px;border-radius:50%;box-shadow:inset -10px -10px 20px rgba(0,0,0,0.65),0 10px 24px rgba(0,0,0,0.65);}',
      '.px-ma-badge{position:absolute;top:8px;left:8px;font-size:10px;padding:2px 7px;border-radius:999px;background:rgba(10,10,14,0.78);border:1px solid #2E2E36;color:#C7D7F2;}',
      '.px-ma-badge.scan{border-color:rgba(232,194,122,0.48);color:#E8C27A;}',
      '.px-ma-badge.refining{border-color:rgba(74,222,128,0.45);color:#4ADE80;}',
      '.px-ma-info{padding:10px 11px;display:flex;align-items:center;justify-content:space-between;gap:6px;}',
      '.px-ma-nm{font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    ].join('');
    document.head.appendChild(s);
  }

  function stageText(st) {
    if (st === 'scan') return '扫描级';
    if (st === 'ai3d') return 'AI 生成';
    if (st === 'refining') return '精修中';
    if (st === 'making3d') return '生成中';
    return '概念图';
  }

  function renderInto(host) {
    if (!window.PBRMAX_STORE) return;
    var items = window.PBRMAX_STORE.list({ owner: 'me', stage: activeTab });
    var tabs = [
      ['all', '全部'],
      ['concept', '概念图'],
      ['ai3d', 'AI 生成'],
      ['refining', '精修中'],
      ['scan', '扫描级']
    ];
    host.innerHTML =
      '<div class="px-ma-hd">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:600">我的资产</div>' +
          '<div style="font-size:12px;color:#8A8A94;margin-top:2px">你在「发现」中生成的概念图、AI 3D 与精修资产都会保存在这里</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div class="px-ma-tabs">' + tabs.map(function (t) {
            return '<button type="button" class="px-ma-tab' + (activeTab === t[0] ? ' active' : '') + '" data-ma-tab="' + t[0] + '">' + t[1] + '</button>';
          }).join('') + '</div>' +
          '<button type="button" class="px-ma-tab" id="px-ma-adv" style="color:#EDEDED">打开高级调整 →</button>' +
        '</div>' +
      '</div>' +
      (items.length ? '<div class="px-ma-grid">' + items.map(function (it) {
        var pal = it.palette || ['#A6A096', '#4A4640', '#181715'];
        return '<div class="px-ma-card" data-ma-id="' + it.id + '">' +
          '<div class="px-ma-thumb">' +
            (it.image ? '<img src="' + it.image + '" style="width:100%;height:100%;object-fit:cover"/>'
                      : '<div class="px-ma-orb" style="background:radial-gradient(circle at 35% 30%,' + pal[0] + ',' + pal[1] + ' 60%,' + pal[2] + ')"></div>') +
            '<span class="px-ma-badge ' + it.stage + '">' + stageText(it.stage) + '</span>' +
          '</div>' +
          '<div class="px-ma-info"><span class="px-ma-nm">' + it.title + '</span><span style="font-size:11px;color:#737373">查看 ↗</span></div>' +
        '</div>';
      }).join('') + '</div>' : '<div style="padding:28px 16px;text-align:center;border:1px dashed #26262E;border-radius:10px;color:#8A8A94;font-size:13px">暂无该状态的资产 — 去「发现」搜一个想要的资产开始创作吧。<button type="button" id="px-ma-go-disc" style="margin-left:10px;color:#E8C27A;text-decoration:underline;background:none;border:none;cursor:pointer">前往发现 →</button></div>');

    host.querySelectorAll('[data-ma-tab]').forEach(function (b) {
      b.onclick = function () { activeTab = b.getAttribute('data-ma-tab'); renderInto(host); };
    });
    host.querySelectorAll('[data-ma-id]').forEach(function (c) {
      c.onclick = function () { navTo('discover', { assetId: c.getAttribute('data-ma-id') }); };
    });
    var adv = host.querySelector('#px-ma-adv');
    if (adv) adv.onclick = function () { navTo('generate'); };
    var gd = host.querySelector('#px-ma-go-disc');
    if (gd) gd.onclick = function () { navTo('discover'); };
  }

  function mount() {
    ensureStyles();
    if (document.getElementById('px-my-assets-root')) return;
    var main = document.querySelector('main') || document.body;
    var sec = document.createElement('section');
    sec.id = 'px-my-assets-root';
    sec.className = 'px-ma-sec';
    if (main.firstChild) main.insertBefore(sec, main.firstChild);
    else main.appendChild(sec);
    renderInto(sec);
    if (window.PBRMAX_STORE) {
      window.PBRMAX_STORE.subscribe(function () { renderInto(sec); });
    }
  }

  function boot() {
    setTimeout(mount, 250);
    setTimeout(mount, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
