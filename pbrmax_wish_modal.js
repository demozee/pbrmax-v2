/* PBRMAX Dual-Track Wish Refinement Modal (共建许愿 vs 私有独享 + 3D Click-to-Pin Annotations) */
(function () {
  if (window.PBRMAX_WISH) return;

  var COMPLEXITY = {
    S: { label: 'S · 轻量道具', sla: '24h 交付', co: 300, priv: 1800, desc: '单一器物/石块/简结构' },
    M: { label: 'M · 标准资产', sla: '24–48h 交付', co: 450, priv: 2800, desc: '石雕/工业件/多材质复合' },
    L: { label: 'L · 复杂主角', sla: '48–72h 交付', co: 700, priv: 4500, desc: '高精细雕刻/多部件结构' }
  };

  var st = {
    name: '未命名资产',
    size: 'M',
    track: 'co', // 'co' (共建许愿 -> 扫描级入库 + 15%分红) | 'private' (私有独享)
    pins: [
      { id: 1, x: 46, y: 34, note: '边缘增加锐利风化断茬细节，强化法线微结构' },
      { id: 2, x: 62, y: 66, note: '底部拓扑修正为干净四边面（Quad），适配 UE5 Nanite' }
    ],
    submitted: false,
    lastOrder: null
  };

  function ensureStyles() {
    if (document.getElementById('pbrmax-wish-styles')) return;
    var s = document.createElement('style');
    s.id = 'pbrmax-wish-styles';
    s.textContent = [
      '.pw-ov{position:fixed;inset:0;z-index:99980;background:rgba(0,0,0,0.78);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:"Geist","PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
      '.pw-dlg{width:100%;max-width:960px;max-height:90vh;overflow:auto;border-radius:16px;border:1px solid #2A2A32;background:#0C0C10;color:#EDEDED;box-shadow:0 34px 96px rgba(0,0,0,0.88);}',
      '.pw-hd{display:flex;align-items:center;justify-content:space-between;padding:16px 22px;border-bottom:1px solid #1E1E24;}',
      '.pw-body{display:grid;grid-template-columns:1.05fr 1fr;gap:0;}',
      '@media(max-width:860px){.pw-body{grid-template-columns:1fr;}}',
      '.pw-left{padding:18px 20px;border-right:1px solid #1E1E24;display:flex;flex-direction:column;gap:12px;}',
      '.pw-stage{position:relative;height:290px;border-radius:12px;border:1px solid #26262E;background:radial-gradient(circle at 50% 42%,#21212A 0%,#0B0B0F 80%);overflow:hidden;cursor:crosshair;user-select:none;}',
      '.pw-orb{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:176px;height:176px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#D5CFC2 0%,#7F7A6F 52%,#22211F 100%);box-shadow:inset -16px -18px 34px rgba(0,0,0,0.72),0 24px 48px rgba(0,0,0,0.75);pointer-events:none;}',
      '.pw-grid{position:absolute;inset:0;opacity:0.32;background-image:linear-gradient(rgba(255,255,255,0.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.06) 1px,transparent 1px);background-size:24px 24px;pointer-events:none;}',
      '.pw-pin{position:absolute;transform:translate(-50%,-50%);width:24px;height:24px;border-radius:50%;background:#E8C27A;color:#0A0A0C;font-family:"Geist Mono",monospace;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 4px rgba(232,194,122,0.25),0 6px 14px rgba(0,0,0,0.65);pointer-events:none;}',
      '.pw-pin-list{display:flex;flex-direction:column;gap:7px;max-height:165px;overflow:auto;}',
      '.pw-pin-row{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:8px;border:1px solid #23232A;background:#131318;}',
      '.pw-pin-in{flex:1;background:transparent;border:none;color:#EDEDED;font-size:12px;outline:none;}',
      '.pw-right{padding:18px 22px;display:flex;flex-direction:column;gap:14px;}',
      '.pw-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}',
      '.pw-seg-btn{padding:9px 8px;border-radius:9px;border:1px solid #24242C;background:#131318;text-align:left;cursor:pointer;color:#A1A1AA;transition:all 130ms;}',
      '.pw-seg-btn.active{border-color:rgba(232,194,122,0.55);background:rgba(232,194,122,0.09);color:#EDEDED;}',
      '.pw-track{padding:14px 15px;border-radius:11px;border:1px solid #26262F;background:#121217;cursor:pointer;display:flex;flex-direction:column;gap:6px;transition:all 140ms;text-align:left;}',
      '.pw-track.active{border-color:rgba(232,194,122,0.65);background:linear-gradient(180deg,rgba(232,194,122,0.09) 0%,#121217 100%);}',
      '.pw-track.priv.active{border-color:rgba(199,215,242,0.58);background:linear-gradient(180deg,rgba(199,215,242,0.08) 0%,#121217 100%);}',
      '.pw-btn-p{height:40px;border-radius:9px;background:#E8C27A;color:#0A0A0C;border:none;font-size:13.5px;font-weight:600;cursor:pointer;width:100%;transition:filter 140ms;}',
      '.pw-btn-p:hover{filter:brightness(1.08);}',
      '.pw-btn-s{height:36px;border-radius:9px;background:#17171E;color:#EDEDED;border:1px solid #2C2C35;font-size:12.5px;cursor:pointer;padding:0 14px;}'
    ].join('');
    document.head.appendChild(s);
  }

  function close() {
    var el = document.getElementById('pbrmax-wish-ov');
    if (el) el.remove();
  }

  function calcCost(track, size) {
    var base = COMPLEXITY[size][track === 'co' ? 'co' : 'priv'];
    var disc = window.PBRMAX_CREDITS ? window.PBRMAX_CREDITS.getWishDiscount() : 0.8;
    return { base: base, final: Math.round(base * disc), disc: disc };
  }

  function render() {
    var ov = document.getElementById('pbrmax-wish-ov');
    if (!ov) return;
    var coPrice = calcCost('co', st.size);
    var privPrice = calcCost('private', st.size);
    var curPrice = st.track === 'co' ? coPrice : privPrice;
    var discTxt = curPrice.disc < 1 ? ('已享会员 ' + Math.round(curPrice.disc * 10) + ' 折') : '标准价';

    if (st.submitted && st.lastOrder) {
      ov.innerHTML = '<div class="pw-dlg" style="max-width:560px">' +
        '<div class="pw-hd">' +
          '<span style="font-size:15px;font-weight:600">✦ 许愿精修工单已派发给 PBRMAX 模型师</span>' +
          '<button type="button" class="pw-btn-s" style="height:28px;padding:0 10px" data-pw-close="1">✕</button>' +
        '</div>' +
        '<div style="padding:22px 24px;display:flex;flex-direction:column;gap:16px">' +
          '<div style="padding:14px 16px;border-radius:11px;border:1px solid rgba(232,194,122,0.38);background:rgba(232,194,122,0.07)">' +
            '<div style="font-size:14px;font-weight:600;color:#EDEDED">「' + st.lastOrder.name + '」已进入人工二次精修队列</div>' +
            '<div style="font-size:12px;color:#A1A1AA;margin-top:4px">模式：' + st.lastOrder.modeLabel + ' · 复杂度：' + st.size + ' 级 · 已扣二次精修积分：<strong style="color:#E8C27A">⚡ ' + st.lastOrder.cost + '</strong></div>' +
            '<div style="font-size:12px;color:#A1A1AA;margin-top:3px">目标评级：<strong style="color:#E8C27A">● 扫描级 (8K Delighted PBR + Quad 拓扑)</strong> · 预计交付：' + COMPLEXITY[st.size].sla + '</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11.5px">' +
            '<div style="padding:9px 10px;border-radius:8px;border:1px solid #2A2A32;background:#16161C;color:#EDEDED">1. 批注与原模已归档 ✓</div>' +
            '<div style="padding:9px 10px;border-radius:8px;border:1px solid rgba(232,194,122,0.45);background:rgba(232,194,122,0.08);color:#E8C27A">2. 模型师接单精修中…</div>' +
            '<div style="padding:9px 10px;border-radius:8px;border:1px solid #1F1F26;background:#111116;color:#73737D">3. 验收下载' + (st.track === 'co' ? '并上架扫描级' : '（私有归档）') + '</div>' +
          '</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px">' +
            '<button type="button" class="pw-btn-s" data-pw-close="1">留在工坊</button>' +
            '<button type="button" class="pw-btn-p" style="width:auto;padding:0 18px" data-pw-studio="1">前往创作者工作室查看工单 →</button>' +
          '</div>' +
        '</div>' +
      '</div>';
      ov.querySelectorAll('[data-pw-close]').forEach(function (b) { b.onclick = close; });
      var goBtn = ov.querySelector('[data-pw-studio]');
      if (goBtn) goBtn.onclick = function () {
        close();
        try { window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'creator_studio', params: {} } }, '*'); } catch (_) {}
      };
      return;
    }

    ov.innerHTML = '<div class="pw-dlg" role="dialog" aria-modal="true">' +
      '<div class="pw-hd">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:600;display:flex;align-items:center;gap:8px"><span style="color:#E8C27A">✦</span><span>许愿定制 · PBRMAX 模型师人工二次精修</span></div>' +
          '<div style="font-size:12px;color:#8A8A94;margin-top:2px">基于当前 AI 初模（' + st.name + '）进行手工重拓扑、微表面雕刻与 8K 扫描级贴图精修</div>' +
        '</div>' +
        '<button type="button" class="pw-btn-s" style="height:28px;padding:0 10px" data-pw-close="1">✕</button>' +
      '</div>' +
      '<div class="pw-body">' +
        '<div class="pw-left">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:#A1A1AA">' +
            '<span>在下方 3D 视口直接点击模型表面插钉批注修改意见</span>' +
            '<span style="font-family:Geist Mono,monospace;color:#E8C27A">' + st.pins.length + ' 处批注</span>' +
          '</div>' +
          '<div class="pw-stage" id="pw-stage">' +
            '<div class="pw-grid"></div>' +
            '<div class="pw-orb"></div>' +
            st.pins.map(function (p, i) {
              return '<div class="pw-pin" style="left:' + p.x + '%;top:' + p.y + '%">' + (i + 1) + '</div>';
            }).join('') +
            '<div style="position:absolute;left:10px;bottom:8px;font-family:Geist Mono,monospace;font-size:10px;color:#8A8A96;background:rgba(10,10,14,0.75);padding:2px 7px;border-radius:5px;border:1px solid #24242C">点击任意位置新增 #批注点 · 交付含 8K PBR + Quad + 全套 LOD</div>' +
          '</div>' +
          '<div class="pw-pin-list">' +
            st.pins.map(function (p, i) {
              return '<div class="pw-pin-row">' +
                '<span style="width:20px;height:20px;border-radius:50%;background:rgba(232,194,122,0.16);color:#E8C27A;font-family:Geist Mono,monospace;font-size:10.5px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">' + (i + 1) + '</span>' +
                '<input class="pw-pin-in" data-pin-idx="' + i + '" value="' + p.note.replace(/"/g, '&quot;') + '" placeholder="描述该位置的精修要求…" />' +
                '<button type="button" data-pin-del="' + i + '" style="background:none;border:none;color:#6C6C76;cursor:pointer;font-size:13px">×</button>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="pw-right">' +
          '<div>' +
            '<div style="font-size:11.5px;color:#8A8A94;font-family:Geist Mono,monospace;margin-bottom:7px">1. 精修复杂度评估（决定模型师工时与 SLA）</div>' +
            '<div class="pw-seg">' +
              ['S', 'M', 'L'].map(function (sz) {
                var c = COMPLEXITY[sz];
                return '<button type="button" class="pw-seg-btn' + (st.size === sz ? ' active' : '') + '" data-pw-sz="' + sz + '">' +
                  '<div style="font-size:12px;font-weight:600">' + c.label + '</div>' +
                  '<div style="font-size:10.5px;color:#7D7D87;margin-top:2px">' + c.sla + '</div>' +
                '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:9px">' +
            '<div style="font-size:11.5px;color:#8A8A94;font-family:Geist Mono,monospace">2. 选择许愿精修双轨模式（' + discTxt + '）</div>' +
            '<button type="button" class="pw-track' + (st.track === 'co' ? ' active' : '') + '" data-pw-track="co">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;width:100%">' +
                '<span style="font-size:13.5px;font-weight:600;color:#EDEDED">' + (st.track === 'co' ? '◉' : '○') + ' 共建许愿 · 升级全站扫描级 <span style="font-size:10.5px;color:#E8C27A;margin-left:4px">省 80% 推荐</span></span>' +
                '<span style="font-family:Geist Mono,monospace;font-size:14px;font-weight:600;color:#E8C27A">⚡ ' + coPrice.final + ' 积分</span>' +
              '</div>' +
              '<div style="font-size:12px;color:#A1A1AA;line-height:1.55">精修验收后你享 8K 扫描级永久下载，同时该资产同步上架商城定级为 <strong style="color:#E8C27A">扫描级</strong>（120–180 积分/次），你作为许愿发起人享后续全网销售 <strong style="color:#4ADE80">15% 永久分红</strong>。</div>' +
            '</button>' +
            '<button type="button" class="pw-track priv' + (st.track === 'private' ? ' active' : '') + '" data-pw-track="private">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;width:100%">' +
                '<span style="font-size:13.5px;font-weight:600;color:#EDEDED">' + (st.track === 'private' ? '◉' : '○') + ' 私有独享定制 · B 端商业保密</span>' +
                '<span style="font-family:Geist Mono,monospace;font-size:14px;font-weight:600;color:#C7D7F2">⚡ ' + privPrice.final + ' 积分</span>' +
              '</div>' +
              '<div style="font-size:12px;color:#A1A1AA;line-height:1.55">版权 100% 归属你或所在工作室，永不公开上架图谱与资产库；含模型师 1v1 在线批注与 2 次免费返修。</div>' +
            '</button>' +
          '</div>' +
          '<div style="margin-top:auto;padding-top:6px;display:flex;flex-direction:column;gap:8px">' +
            '<button type="button" class="pw-btn-p" id="pw-submit">确认支付 ⚡ ' + curPrice.final + ' 二次精修积分并派单 →</button>' +
            '<div style="font-size:11px;color:#73737D;text-align:center">交付规格：8K Albedo(Delighted) · Normal · Roughness · AO · Quad 规范拓扑 · FBX/GLB</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

    ov.querySelectorAll('[data-pw-close]').forEach(function (b) { b.onclick = close; });
    ov.querySelectorAll('[data-pw-sz]').forEach(function (b) { b.onclick = function () { st.size = b.getAttribute('data-pw-sz'); render(); }; });
    ov.querySelectorAll('[data-pw-track]').forEach(function (b) { b.onclick = function () { st.track = b.getAttribute('data-pw-track'); render(); }; });
    ov.querySelectorAll('[data-pin-idx]').forEach(function (inp) {
      inp.oninput = function () { st.pins[Number(inp.getAttribute('data-pin-idx'))].note = inp.value; };
    });
    ov.querySelectorAll('[data-pin-del]').forEach(function (b) {
      b.onclick = function () { st.pins.splice(Number(b.getAttribute('data-pin-del')), 1); render(); };
    });
    var stage = ov.querySelector('#pw-stage');
    if (stage) {
      stage.onclick = function (e) {
        var r = stage.getBoundingClientRect();
        var x = Math.max(8, Math.min(92, Math.round(((e.clientX - r.left) / r.width) * 100)));
        var y = Math.max(10, Math.min(88, Math.round(((e.clientY - r.top) / r.height) * 100)));
        st.pins.push({ id: Date.now(), x: x, y: y, note: '此处增强扫描级微表面质感与结构收口' });
        render();
      };
    }
    var subBtn = ov.querySelector('#pw-submit');
    if (subBtn) {
      subBtn.onclick = function () {
        var modeLabel = st.track === 'co' ? '共建许愿（上架扫描级）' : '私有独享定制';
        if (window.PBRMAX_CREDITS && !window.PBRMAX_CREDITS.spend(curPrice.final, '工坊 · 许愿精修「' + st.name + '」(' + modeLabel + ')')) return;
        // Sync Wish Refinement order into Creator Studio reviews queue
        try {
          var key = 'pbrmax.studio.reviews.v1';
          var prev = JSON.parse(localStorage.getItem(key) || '[]');
          var order = {
            id: 'wish-' + Date.now(),
            name: '[许愿精修·' + (st.track === 'co' ? '扫描级共建' : '私有独享') + '] ' + st.name,
            category: '许愿精修 · ' + st.size + '级',
            tier: 'scan',
            status: 'pending',
            submittedAt: '刚刚',
            price: st.track === 'co' ? 15 : 0,
            notes: st.pins.map(function (p, i) { return '#' + (i + 1) + ' ' + p.note; }).join('；')
          };
          localStorage.setItem(key, JSON.stringify([order].concat(Array.isArray(prev) ? prev : [])));
        } catch (_) {}
        st.submitted = true;
        st.lastOrder = { name: st.name, modeLabel: modeLabel, cost: curPrice.final };
        render();
      };
    }
  }

  function open(opts) {
    ensureStyles();
    st.name = (opts && opts.name) || '当前工坊 3D 资产';
    st.submitted = false;
    st.lastOrder = null;
    var ov = document.getElementById('pbrmax-wish-ov');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pbrmax-wish-ov';
      ov.className = 'pw-ov';
      ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
      document.body.appendChild(ov);
    }
    render();
  }

  window.addEventListener('pbrmax:open-wish', function (e) {
    var d = e.detail || {};
    open({ name: (d.result && d.result.name) || d.name || '当前工坊 3D 模型' });
  });

  window.PBRMAX_WISH = { open: open, close: close };
})();
