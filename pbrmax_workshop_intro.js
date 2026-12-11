/* PBRMAX Workshop Top Feature-to-Canvas Bar (Figma Feature Intro -> Live Canvas Pattern) */
(function () {
  if (window.__PBRMAX_WS_INTRO_MOUNTED) return;
  window.__PBRMAX_WS_INTRO_MOUNTED = true;

  function mount() {
    if (document.getElementById('px-ws-intro')) return;
    var header = document.querySelector('header');
    if (!header || !header.parentNode) return;

    var st = document.createElement('style');
    st.textContent = [
      '.px-wsi{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:12px 24px;background:#0F0F0F;border-bottom:1px solid #262626;color:#FFFFFF;font-family:"PingFang SC","Geist",system-ui,sans-serif;}',
      '.px-wsi.min{padding:6px 24px;background:#0F0F0F;}',
      '.px-wsi-l{display:flex;align-items:center;gap:14px;}',
      '.px-wsi-tag{font-family:"Geist Mono",monospace;font-size:10px;font-weight:600;padding:2px 7px;border-radius:4px;background:#262626;border:1px solid #363636;color:#EFEFEF;letter-spacing:0.06em;}',
      '.px-wsi-h{font-size:15px;font-weight:700;letter-spacing:-0.01em;}',
      '.px-wsi-r{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.px-wsi-pill{height:28px;padding:0 11px;border-radius:6px;border:1px solid #363636;background:#161616;color:#C6C6C6;font-size:12px;cursor:pointer;transition:all 130ms;}',
      '.px-wsi-pill:hover{border-color:#484848;color:#FFFFFF;background:#262626;}',
      '.px-wsi-pill.hi{background:#FFFFFF;border-color:#FFFFFF;color:#000000;font-weight:600;}',
      '.px-wsi-tog{height:26px;padding:0 8px;border-radius:5px;border:1px solid #363636;background:transparent;color:#7A7A7A;font-size:11.5px;cursor:pointer;}',
      '.px-wsi-tog:hover{color:#FFFFFF;border-color:#484848;}'
    ].join('');
    document.head.appendChild(st);

    var bar = document.createElement('div');
    bar.id = 'px-ws-intro';
    bar.className = 'px-wsi';
    var collapsed = false;

    function render() {
      if (collapsed) {
        bar.className = 'px-wsi min';
        bar.innerHTML =
          '<div class="px-wsi-l"><span class="px-wsi-tag">NODE STUDIO</span><span style="font-size:12.5px;color:#ADB1B8">工坊 · 三段式节点画布</span></div>' +
          '<button type="button" class="px-wsi-tog" id="px-wsi-toggle">展开预设 ▾</button>';
      } else {
        bar.className = 'px-wsi';
        bar.innerHTML =
          '<div class="px-wsi-l">' +
            '<span class="px-wsi-tag">NODE STUDIO</span>' +
            '<span class="px-wsi-h">工坊 · 节点创作</span>' +
            '<span style="font-size:12px;color:#ADB1B8">多资产混合 · 本地参考图生成 · 8K 四通道直出</span>' +
          '</div>' +
          '<div class="px-wsi-r">' +
            '<button type="button" class="px-wsi-pill" data-preset="blend">双扫描资产融合</button>' +
            '<button type="button" class="px-wsi-pill" data-preset="img">单图生成 3D</button>' +
            '<button type="button" class="px-wsi-pill" data-preset="mat">材质迁移</button>' +
            '<button type="button" class="px-wsi-tog" id="px-wsi-toggle" title="收起">▴</button>' +
          '</div>';
      }
      var tog = bar.querySelector('#px-wsi-toggle');
      if (tog) tog.onclick = function () { collapsed = !collapsed; render(); };
      var go = bar.querySelector('#px-wsi-go');
      if (go) go.onclick = function () { collapsed = true; render(); };
      bar.querySelectorAll('[data-preset]').forEach(function (b) {
        b.onclick = function () {
          collapsed = true;
          render();
          // Trigger existing canvas generate or show subtle feedback
          var t = document.createElement('div');
          t.textContent = '已载入「' + b.textContent + '」画布预设';
          t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:99999;padding:8px 14px;border-radius:8px;background:#161616;border:1px solid #484848;color:#FFFFFF;font-size:12.5px;';
          document.body.appendChild(t);
          setTimeout(function () { t.remove(); }, 2000);
        };
      });
    }

    render();
    header.parentNode.insertBefore(bar, header.nextSibling);
  }

  setTimeout(mount, 300);
  setTimeout(mount, 950);
})();
