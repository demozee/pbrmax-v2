(function () {
  'use strict';

  // ========================
  // 1. PBRMAX Scan-Grade Asset Catalog
  // ========================
  const ASSETS = [
    {
      id: 'carrara-column',
      name: '卡拉拉大理石柱础',
      category: '建筑构件',
      tier: '扫描级',
      tierClass: 'tier-scan',
      poly: '52.4K tris',
      res: '8K PBR',
      shape: 'column',
      color: [0.85, 0.82, 0.77],
      accent: [0.56, 0.55, 0.54],
      rough: 0.34,
      moss: 0.04,
      swatch: 'linear-gradient(135deg, #dcd7cd 0%, #8f8c86 100%)',
      keywords: ['大理石', '柱础', '石柱', '柱子', '古典', '建筑']
    },
    {
      id: 'moss-bluestone',
      name: '青苔风化青石砖',
      category: '石材',
      tier: '扫描级',
      tierClass: 'tier-scan',
      poly: '38.6K tris',
      res: '4K PBR',
      shape: 'stoneBlock',
      color: [0.39, 0.42, 0.40],
      accent: [0.22, 0.28, 0.21],
      rough: 0.84,
      moss: 0.82,
      swatch: 'linear-gradient(135deg, #566355 0%, #2d3c2b 100%)',
      keywords: ['青苔', '苔藓', '青石', '石砖', '潮湿', '做旧', '风化']
    },
    {
      id: 'gothic-arch',
      name: '哥特浮雕拱顶石',
      category: '建筑构件',
      tier: '扫描级',
      tierClass: 'tier-scan',
      poly: '64.1K tris',
      res: '8K PBR',
      shape: 'archRelief',
      color: [0.58, 0.55, 0.50],
      accent: [0.34, 0.31, 0.28],
      rough: 0.74,
      moss: 0.22,
      swatch: 'linear-gradient(135deg, #968e82 0%, #4b453e 100%)',
      keywords: ['哥特', '浮雕', '拱门', '雕花', '古建筑', '底座']
    },
    {
      id: 'volcanic-basalt',
      name: '柱状玄武岩断层',
      category: '自然表面',
      tier: '扫描级',
      tierClass: 'tier-scan',
      poly: '46.8K tris',
      res: '4K PBR',
      shape: 'basalt',
      color: [0.24, 0.25, 0.27],
      accent: [0.13, 0.14, 0.16],
      rough: 0.78,
      moss: 0.12,
      swatch: 'linear-gradient(135deg, #43464b 0%, #1d1f23 100%)',
      keywords: ['玄武岩', '火山', '黑石', '岩柱', '暗黑', '粗糙']
    },
    {
      id: 'weathered-sandstone',
      name: '红砂岩风化岩块',
      category: '石材',
      tier: '社区级',
      tierClass: 'tier-community',
      poly: '41.2K tris',
      res: '4K PBR',
      shape: 'boulder',
      color: [0.70, 0.50, 0.36],
      accent: [0.46, 0.30, 0.20],
      rough: 0.88,
      moss: 0.05,
      swatch: 'linear-gradient(135deg, #b8835e 0%, #6d472f 100%)',
      keywords: ['砂岩', '沙漠', '红岩', '风化', '岩石', '石块']
    },
    {
      id: 'forest-boulder',
      name: '林地湿润苔藓巨石',
      category: '自然表面',
      tier: '扫描级',
      tierClass: 'tier-scan',
      poly: '55.0K tris',
      res: '8K PBR',
      shape: 'boulder',
      color: [0.34, 0.37, 0.33],
      accent: [0.20, 0.29, 0.18],
      rough: 0.68,
      moss: 0.92,
      swatch: 'linear-gradient(135deg, #4f6349 0%, #273324 100%)',
      keywords: ['巨石', '林地', '自然', '森林', '青苔', '湿润']
    }
  ];

  const REF_IMG_PRESETS = [
    { id: 'ref-gothic', name: '古建石柱参考.jpg', swatch: 'linear-gradient(135deg, #7f7769, #2f332c)' },
    { id: 'ref-moss', name: '遗迹苔藓石阶.png', swatch: 'linear-gradient(135deg, #485e43, #232922)' },
    { id: 'ref-sand', name: '敦煌风化砂岩.jpg', swatch: 'linear-gradient(135deg, #b27e57, #563925)' }
  ];

  const STARTER_PROMPTS = [
    {
      tag: '@ 引用扫描资产混合',
      text: '用 @卡拉拉大理石柱础 的几何造型，融合 @青苔风化青石砖 的扫描材质，增强顶部青苔覆盖感',
      attachments: [{ type: 'asset', id: 'carrara-column' }, { type: 'asset', id: 'moss-bluestone' }],
      geoWeight: 72,
      texWeight: 68
    },
    {
      tag: '纯文字 · Agent 自动检索库',
      text: '帮我做一个带苔藓侵蚀效果的哥特式风化石柱，表面偏粗糙，适合写实遗迹场景',
      attachments: [],
      geoWeight: 65,
      texWeight: 75
    },
    {
      tag: '参考图 + 扫描材质迁移',
      text: '参考这张遗迹石雕构图，结合红砂岩风化质感，生成一个建筑残件底座',
      attachments: [{ type: 'refimg', id: 'ref-sand', name: '敦煌风化砂岩.jpg', swatch: REF_IMG_PRESETS[2].swatch }],
      geoWeight: 60,
      texWeight: 78
    }
  ];

  // ========================
  // 2. Application State
  // ========================
  const state = {
    page: 'workshop', // 'workshop' | 'discover'
    hasStarted: false,
    mode: 'agent',    // 'agent' | 'canvas'
    quotaUsed: 38,
    quotaTotal: 50,
    heroAttachments: [],
    chatAttachments: [],
    messages: [],
    history: [],
    activeHistoryId: null,
    workflow: {
      assetA: ASSETS[0],
      assetB: ASSETS[1],
      geoWeight: 70, // % of Asset A geometry
      texWeight: 65, // % of Asset B material
      category: '建筑构件',
      resultName: '青苔风化大理石柱础',
      status: 'ready' // 'ready' | 'generating' | 'done'
    },
    // Node positions in canvas
    nodes: {
      assetA: { x: 36, y: 14 },
      assetB: { x: 36, y: 162 },
      param: { x: 304, y: 78 },
      generate: { x: 572, y: 92 },
      output: { x: 834, y: 82 }
    },
    pan: { x: 20, y: 10 },
    zoom: 1,
    selectedNode: null,
    pickerContext: null, // 'hero' | 'chat' | 'swapA' | 'swapB'
    refimgContext: null, // 'hero' | 'chat'
    selectedFormat: 'GLB'
  };

  let viewport3d = null;
  let toastTimer = null;

  // ========================
  // 3. DOM Helpers
  // ========================
  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function getAssetById(id) {
    return ASSETS.find((a) => a.id === id) || ASSETS[0];
  }

  // ========================
  // 4. Page & Mode Navigation
  // ========================
  function switchPage(page) {
    state.page = page;
    $('page-workshop').hidden = page !== 'workshop';
    $('page-discover').hidden = page !== 'discover';
    $('tab-workshop').classList.toggle('active', page === 'workshop');
    $('tab-discover').classList.toggle('active', page === 'discover');
    $('workshop-mode-bar').hidden = !(page === 'workshop' && state.hasStarted);
    $('btn-new-session').hidden = !(page === 'workshop' && state.hasStarted);
  }

  function switchWorkshopMode(mode) {
    state.mode = mode;
    $('agent-pane').hidden = mode !== 'agent';
    $('canvas-pane').hidden = mode !== 'canvas';
    $('btn-mode-agent').classList.toggle('active', mode === 'agent');
    $('btn-mode-canvas').classList.toggle('active', mode === 'canvas');
    $('btn-mode-agent').setAttribute('aria-selected', mode === 'agent');
    $('btn-mode-canvas').setAttribute('aria-selected', mode === 'canvas');
    if (mode === 'canvas') {
      renderNodeCanvas();
    }
  }

  function enterSplitWorkspace() {
    if (state.hasStarted) return;
    state.hasStarted = true;
    $('welcome-view').hidden = true;
    $('split-workspace').hidden = false;
    $('workshop-mode-bar').hidden = false;
    $('btn-new-session').hidden = false;

    if (!viewport3d) {
      viewport3d = new window.PBRViewport3D($('webgl-canvas'));
    }
    syncViewport3D();
    switchWorkshopMode('agent');
  }

  function resetSession() {
    state.hasStarted = false;
    state.messages = [];
    state.heroAttachments = [];
    state.chatAttachments = [];
    $('hero-input').value = '';
    $('chat-input').value = '';
    renderAttachments('hero');
    renderAttachments('chat');
    $('welcome-view').hidden = false;
    $('split-workspace').hidden = true;
    $('workshop-mode-bar').hidden = true;
    $('btn-new-session').hidden = true;
    $('chat-messages').innerHTML = '';
    showToast('已开启新的工坊会话');
  }

  // ========================
  // 5. Attachments & Pickers
  // ========================
  function renderAttachments(target) {
    const list = target === 'hero' ? state.heroAttachments : state.chatAttachments;
    const container = $(target === 'hero' ? 'hero-attachments' : 'chat-attachments');
    container.innerHTML = '';
    list.forEach((item, idx) => {
      const chip = document.createElement('span');
      chip.className = 'attach-chip' + (item.type === 'asset' ? ' is-scan' : '');
      const asset = item.type === 'asset' ? getAssetById(item.id) : null;
      const swatch = asset ? asset.swatch : item.swatch;
      const label = asset ? `@${asset.name}` : item.name;
      chip.innerHTML = `
        <span class="attach-swatch" style="background:${swatch}"></span>
        <span>${label}</span>
        <button class="attach-remove" type="button" aria-label="移除">×</button>
      `;
      chip.querySelector('.attach-remove').addEventListener('click', () => {
        list.splice(idx, 1);
        renderAttachments(target);
      });
      container.appendChild(chip);
    });
  }

  function openAssetPicker(context) {
    state.pickerContext = context;
    const titleMap = {
      hero: '引用 PBRMAX 扫描库资产（作为对话参考）',
      chat: '引用 PBRMAX 扫描库资产（作为迭代参考）',
      swapA: '替换几何参考资产（资产 A）',
      swapB: '替换材质参考资产（资产 B）'
    };
    $('picker-title').textContent = titleMap[context] || '选择扫描库资产';
    $('picker-search').value = '';
    $('picker-cats').querySelectorAll('.filter-pill').forEach((b, i) => b.classList.toggle('active', i === 0));
    renderPickerList('', 'all');
    $('asset-picker-modal').hidden = false;
    setTimeout(() => $('picker-search').focus(), 40);
  }

  function closeAssetPicker() {
    $('asset-picker-modal').hidden = true;
    state.pickerContext = null;
  }

  function renderPickerList(query, cat) {
    const q = query.trim().toLowerCase();
    const list = ASSETS.filter((a) => {
      const matchCat = cat === 'all' || a.category === cat;
      const matchQ = !q || a.name.toLowerCase().includes(q) || a.category.includes(q) || a.keywords.some((k) => k.includes(q));
      return matchCat && matchQ;
    });

    const container = $('picker-list');
    container.innerHTML = '';
    list.forEach((asset) => {
      const btn = document.createElement('button');
      btn.className = 'picker-item';
      btn.type = 'button';
      btn.innerHTML = `
        <span class="rag-swatch" style="background:${asset.swatch}"></span>
        <div class="rag-info">
          <div class="rag-name">${asset.name}</div>
          <div class="rag-role">${asset.category} · ${asset.poly} · ${asset.res}</div>
        </div>
        <span class="tier-badge ${asset.tierClass}">${asset.tier}</span>
      `;
      btn.addEventListener('click', () => handlePickAsset(asset));
      container.appendChild(btn);
    });
  }

  function handlePickAsset(asset) {
    const ctx = state.pickerContext;
    closeAssetPicker();
    if (ctx === 'hero' || ctx === 'chat') {
      const list = ctx === 'hero' ? state.heroAttachments : state.chatAttachments;
      if (!list.some((x) => x.type === 'asset' && x.id === asset.id)) {
        list.push({ type: 'asset', id: asset.id });
        renderAttachments(ctx);
      }
      const input = $(ctx === 'hero' ? 'hero-input' : 'chat-input');
      // Remove trailing '@' if user typed '@' to trigger picker
      if (input.value.endsWith('@')) {
        input.value = input.value.slice(0, -1);
      }
      input.focus();
    } else if (ctx === 'swapA') {
      state.workflow.assetA = asset;
      runGeneration('节点/资产替换：几何基底更新为「' + asset.name + '」', true);
    } else if (ctx === 'swapB') {
      state.workflow.assetB = asset;
      runGeneration('节点/资产替换：材质基底更新为「' + asset.name + '」', true);
    }
  }

  function openRefImgModal(context) {
    state.refimgContext = context;
    const container = $('refimg-presets');
    container.innerHTML = '';
    REF_IMG_PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'refimg-preset-btn';
      btn.innerHTML = `
        <span class="rag-swatch" style="width:52px;height:52px;background:${p.swatch}"></span>
        <span>${p.name}</span>
      `;
      btn.addEventListener('click', () => {
        const list = context === 'hero' ? state.heroAttachments : state.chatAttachments;
        list.push({ type: 'refimg', id: p.id, name: p.name, swatch: p.swatch });
        renderAttachments(context);
        $('refimg-modal').hidden = true;
      });
      container.appendChild(btn);
    });
    $('refimg-modal').hidden = false;
  }

  // ========================
  // 6. Agent Intelligence (3D RAG + Intent Parsing)
  // ========================
  function matchAssetsFromPrompt(text, attachments, isFollowUp) {
    const attachedAssets = attachments.filter((a) => a.type === 'asset').map((a) => getAssetById(a.id));
    let assetA = isFollowUp ? state.workflow.assetA : null;
    let assetB = isFollowUp ? state.workflow.assetB : null;
    let geoW = isFollowUp ? state.workflow.geoWeight : 68;
    let texW = isFollowUp ? state.workflow.texWeight : 66;

    // 1. Explicit attached assets take priority
    if (attachedAssets.length >= 2) {
      assetA = attachedAssets[0];
      assetB = attachedAssets[1];
    } else if (attachedAssets.length === 1) {
      if (isFollowUp) {
        if (/造型|几何|结构|柱|形/.test(text)) assetA = attachedAssets[0];
        else assetB = attachedAssets[0];
      } else {
        assetA = attachedAssets[0];
      }
    }

    // 2. Keyword RAG matching from PBRMAX scan library
    const scored = ASSETS.map((a) => {
      let score = 0;
      a.keywords.forEach((k) => { if (text.includes(k)) score += 2; });
      if (text.includes(a.name.slice(0, 3))) score += 3;
      return { asset: a, score };
    }).sort((x, y) => y.score - x.score);

    if (!assetA) {
      assetA = (scored[0].score > 0 ? scored[0].asset : ASSETS[2]); // default gothic arch or matched
    }
    if (!assetB) {
      const candidate = scored.find((s) => s.score > 0 && s.asset.id !== assetA.id);
      assetB = candidate ? candidate.asset : (assetA.id === ASSETS[1].id ? ASSETS[3] : ASSETS[1]);
    }

    // 3. Parse weight instructions in text (e.g. "80%", "更粗糙", "提高青苔")
    const pctMatch = text.match(/(\d{1,3})\s*%/);
    if (pctMatch) {
      const val = Math.max(10, Math.min(95, parseInt(pctMatch[1], 10)));
      if (/几何|造型|结构/.test(text)) geoW = val;
      else texW = val;
    } else {
      if (/更多青苔|增强.*青苔|做旧|风化|粗糙/.test(text)) texW = Math.min(90, texW + 15);
      if (/保留.*造型|强化.*结构/.test(text)) geoW = Math.min(90, geoW + 12);
    }

    const shortB = assetB.name.slice(0, 4);
    const shortA = assetA.name.slice(-4);
    return {
      assetA,
      assetB,
      geoWeight: geoW,
      texWeight: texW,
      category: assetA.category,
      resultName: `${shortB} · ${shortA}`
    };
  }

  function handleSendPrompt(source, overrideRecipe) {
    const input = $(source === 'hero' ? 'hero-input' : 'chat-input');
    const text = input.value.trim();
    const attachments = source === 'hero' ? [...state.heroAttachments] : [...state.chatAttachments];

    if (!text && attachments.length === 0) {
      showToast('请输入创作描述，或先 @ 引用扫描库资产');
      return;
    }

    const isFollowUp = state.hasStarted;
    enterSplitWorkspace();

    // Record user message
    state.messages.push({
      role: 'user',
      text: text || '请基于我引用的扫描资产进行混合生成',
      attachments
    });

    // Clear composer
    input.value = '';
    if (source === 'hero') {
      state.heroAttachments = [];
      renderAttachments('hero');
    } else {
      state.chatAttachments = [];
      renderAttachments('chat');
    }

    // Match ground-truth assets & update workflow recipe
    const matched = overrideRecipe || matchAssetsFromPrompt(text, attachments, isFollowUp);
    Object.assign(state.workflow, matched);

    renderChatMessages();
    runGeneration(null, false, isFollowUp);
  }

  function runGeneration(systemNote, fromCanvasOrSwap, isFollowUp) {
    state.workflow.status = 'generating';
    const overlay = $('vp-generating');
    const fill = $('vp-gen-fill');
    const pctEl = $('vp-gen-pct');
    const titleEl = $('vp-gen-title');

    overlay.hidden = false;
    let progress = 0;
    const stages = [
      '正在从扫描库加载 Ground-Truth PBR 贴图…',
      'MorphAny3D 几何与纹理解耦混合中…',
      '烘焙 4K Normal / Roughness / AO 通道…'
    ];

    const timer = setInterval(() => {
      progress += 14 + Math.random() * 12;
      if (progress >= 100) {
        progress = 100;
        clearInterval(timer);
        fill.style.width = '100%';
        pctEl.textContent = '100%';

        setTimeout(() => {
          overlay.hidden = true;
          state.workflow.status = 'done';
          state.quotaUsed = Math.min(state.quotaTotal, state.quotaUsed + 1);
          $('quota-text').textContent = `${state.quotaUsed} / ${state.quotaTotal}`;

          // Update 3D model
          syncViewport3D();

          // Push to history
          const histItem = {
            id: 'h-' + Date.now(),
            name: state.workflow.resultName,
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
            assetA: state.workflow.assetA,
            assetB: state.workflow.assetB,
            geoWeight: state.workflow.geoWeight,
            texWeight: state.workflow.texWeight
          };
          state.history.unshift(histItem);
          state.activeHistoryId = histItem.id;

          if (fromCanvasOrSwap && systemNote) {
            state.messages.push({ role: 'system', text: systemNote });
          } else {
            state.messages.push({
              role: 'agent',
              text: isFollowUp
                ? `已按你的要求微调工作流参数并重新生成。当前几何保留 ${state.workflow.geoWeight}%「${state.workflow.assetA.name}」，表面融合 ${state.workflow.texWeight}%「${state.workflow.assetB.name}」的扫描级 PBR 通道。你可以在上方视口切换 Normal / Roughness 通道检查细节。`
                : `已从 PBRMAX 扫描库为你匹配地面真值资产并完成混合生成。上方 3D 视口已实时渲染结果，可拖拽旋转或切换 PBR 通道检验材质精度；如需更精细控制，可随时展开底层节点画布。`,
              assetA: state.workflow.assetA,
              assetB: state.workflow.assetB,
              geoWeight: state.workflow.geoWeight,
              texWeight: state.workflow.texWeight
            });
          }

          renderChatMessages();
          renderAgentRail();
          renderHistoryList();
          if (state.mode === 'canvas') renderNodeCanvas();
        }, 180);
      } else {
        const idx = progress < 35 ? 0 : progress < 72 ? 1 : 2;
        titleEl.textContent = stages[idx];
        fill.style.width = `${Math.round(progress)}%`;
        pctEl.textContent = `${Math.round(progress)}%`;
      }
    }, 110);
  }

  function syncViewport3D() {
    if (!viewport3d) return;
    const { assetA, assetB, geoWeight, texWeight, resultName } = state.workflow;
    viewport3d.updateRecipe({
      shapeA: assetA.shape,
      shapeB: assetB.shape,
      geoWeight: geoWeight / 100,
      texWeight: texWeight / 100,
      colorA: assetA.color,
      accentA: assetA.accent,
      roughA: assetA.rough,
      mossA: assetA.moss,
      colorB: assetB.color,
      accentB: assetB.accent,
      roughB: assetB.rough,
      mossB: assetB.moss
    });
    $('vp-model-name').textContent = resultName;
    $('vp-model-stats').textContent = `${assetA.poly} · 4K PBR`;
  }

  // ========================
  // 7. Render Chat & Right Rail
  // ========================
  function renderChatMessages() {
    const container = $('chat-messages');
    container.innerHTML = '';

    state.messages.forEach((m) => {
      if (m.role === 'system') {
        const sys = document.createElement('div');
        sys.className = 'msg-system';
        sys.textContent = m.text;
        container.appendChild(sys);
        return;
      }

      if (m.role === 'user') {
        const div = document.createElement('div');
        div.className = 'msg msg-user';
        let chipsHtml = '';
        if (m.attachments && m.attachments.length) {
          chipsHtml = '<div class="msg-chips-row">' + m.attachments.map((att) => {
            const asset = att.type === 'asset' ? getAssetById(att.id) : null;
            const sw = asset ? asset.swatch : att.swatch;
            const lb = asset ? `@${asset.name}` : att.name;
            return `<span class="attach-chip ${asset ? 'is-scan' : ''}"><span class="attach-swatch" style="background:${sw}"></span><span>${lb}</span></span>`;
          }).join('') + '</div>';
        }
        div.innerHTML = `<div class="msg-bubble-user">${chipsHtml}<div>${m.text}</div></div>`;
        container.appendChild(div);
        return;
      }

      if (m.role === 'agent') {
        const div = document.createElement('div');
        div.className = 'msg msg-agent';
        div.innerHTML = `
          <div class="msg-agent-head">
            <span class="agent-dot"></span>
            <span>PBRMAX Agent</span>
          </div>
          <div class="msg-agent-body">
            <div class="msg-agent-text">${m.text}</div>
            <div class="rag-cards">
              <div class="rag-card">
                <span class="rag-swatch" style="background:${m.assetA.swatch}"></span>
                <div class="rag-info">
                  <div class="rag-role">几何基底 · 资产 A</div>
                  <div class="rag-name">${m.assetA.name}</div>
                  <div class="rag-meta">${m.assetA.tier} · ${m.assetA.res}</div>
                </div>
                <button class="rag-swap-btn" data-swap="swapA" type="button">替换</button>
              </div>
              <div class="rag-card">
                <span class="rag-swatch" style="background:${m.assetB.swatch}"></span>
                <div class="rag-info">
                  <div class="rag-role">材质基底 · 资产 B</div>
                  <div class="rag-name">${m.assetB.name}</div>
                  <div class="rag-meta">${m.assetB.tier} · ${m.assetB.res}</div>
                </div>
                <button class="rag-swap-btn" data-swap="swapB" type="button">替换</button>
              </div>
            </div>
            <div class="wf-summary-bar">
              <div class="wf-summary-left">
                <span class="mono">WORKFLOW · 5 节点</span>
                <span>几何 ${m.geoWeight}% / 纹理 ${m.texWeight}%</span>
              </div>
              <button class="wf-open-btn" type="button">在节点画布中精调 →</button>
            </div>
          </div>
        `;
        div.querySelectorAll('.rag-swap-btn').forEach((btn) => {
          btn.addEventListener('click', () => openAssetPicker(btn.dataset.swap));
        });
        div.querySelector('.wf-open-btn').addEventListener('click', () => switchWorkshopMode('canvas'));
        container.appendChild(div);
      }
    });

    container.scrollTop = container.scrollHeight;
  }

  function renderAgentRail() {
    const { assetA, assetB, geoWeight, texWeight } = state.workflow;
    $('rail-recipe').innerHTML = `
      <div class="recipe-item">
        <div class="recipe-label"><span>几何基底 (A)</span><span class="mono">${geoWeight}%</span></div>
        <div class="recipe-asset-row">
          <span class="attach-swatch" style="width:24px;height:24px;background:${assetA.swatch}"></span>
          <div style="flex:1;min-width:0">
            <div class="rag-name">${assetA.name}</div>
            <div class="rag-role">${assetA.tier} · ${assetA.category}</div>
          </div>
        </div>
        <div class="recipe-bar-row">
          <div class="recipe-track"><div class="recipe-fill" style="width:${geoWeight}%"></div></div>
        </div>
      </div>

      <div class="recipe-item">
        <div class="recipe-label"><span>材质基底 (B)</span><span class="mono">${texWeight}%</span></div>
        <div class="recipe-asset-row">
          <span class="attach-swatch" style="width:24px;height:24px;background:${assetB.swatch}"></span>
          <div style="flex:1;min-width:0">
            <div class="rag-name">${assetB.name}</div>
            <div class="rag-role">${assetB.tier} · ${assetB.res}</div>
          </div>
        </div>
        <div class="recipe-bar-row">
          <div class="recipe-track"><div class="recipe-fill cool" style="width:${texWeight}%"></div></div>
        </div>
      </div>

      <div class="recipe-item">
        <div class="recipe-label"><span>继承 PBR 通道</span><span class="mono">4K</span></div>
        <div class="node-pbr-tags">
          <span class="pbr-tag">Albedo</span>
          <span class="pbr-tag">Roughness</span>
          <span class="pbr-tag">Normal</span>
          <span class="pbr-tag">AO</span>
        </div>
      </div>
    `;
  }

  // ========================
  // 8. Node Workflow Canvas (Interactive)
  // ========================
  function renderNodeCanvas() {
    const world = $('node-world');
    world.style.transform = `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom})`;
    $('canvas-zoom-label').textContent = `${Math.round(state.zoom * 100)}%`;

    const layer = $('node-layer');
    layer.innerHTML = '';

    const { assetA, assetB, geoWeight, texWeight, resultName } = state.workflow;

    const defs = [
      {
        id: 'assetA',
        title: '资产节点 A · 几何',
        dot: 'asset',
        ports: ['out'],
        body: `
          <div class="node-asset-preview">
            <span class="node-swatch" style="background:${assetA.swatch}"></span>
            <div style="min-width:0">
              <div class="node-asset-name">${assetA.name}</div>
              <div class="rag-meta">${assetA.tier} · ${assetA.res}</div>
            </div>
          </div>
          <div class="node-pbr-tags"><span class="pbr-tag">Mesh</span><span class="pbr-tag">Normal</span><span class="pbr-tag">AO</span></div>
          <button class="btn-secondary btn-sm btn-block" data-action="swapA" type="button">更换资产 A</button>
        `
      },
      {
        id: 'assetB',
        title: '资产节点 B · 材质',
        dot: 'asset',
        ports: ['out'],
        body: `
          <div class="node-asset-preview">
            <span class="node-swatch" style="background:${assetB.swatch}"></span>
            <div style="min-width:0">
              <div class="node-asset-name">${assetB.name}</div>
              <div class="rag-meta">${assetB.tier} · ${assetB.res}</div>
            </div>
          </div>
          <div class="node-pbr-tags"><span class="pbr-tag">Albedo</span><span class="pbr-tag">Roughness</span><span class="pbr-tag">Normal</span></div>
          <button class="btn-secondary btn-sm btn-block" data-action="swapB" type="button">更换资产 B</button>
        `
      },
      {
        id: 'param',
        title: 'MorphAny3D 参数',
        dot: 'param',
        ports: ['in', 'out'],
        body: `
          <div class="node-slider-row">
            <div class="node-slider-head"><span>几何权重 (A)</span><span class="mono" id="lbl-geo">${geoWeight}%</span></div>
            <input type="range" class="node-range" id="slider-geo" min="10" max="95" value="${geoWeight}" />
          </div>
          <div class="node-slider-row">
            <div class="node-slider-head"><span>纹理权重 (B)</span><span class="mono" id="lbl-tex">${texWeight}%</span></div>
            <input type="range" class="node-range" id="slider-tex" min="10" max="95" value="${texWeight}" />
          </div>
          <div class="rag-role">品类约束：${state.workflow.category}</div>
        `
      },
      {
        id: 'generate',
        title: '生成节点',
        dot: 'gen',
        ports: ['in', 'out'],
        body: `
          <div class="rag-role">状态：<span style="color:var(--success)">已完成 · 同步视口</span></div>
          <button class="btn-primary btn-sm btn-block" id="btn-node-regen" type="button">重新生成</button>
        `
      },
      {
        id: 'output',
        title: '输出节点 · 实时视口',
        dot: 'out',
        ports: ['in'],
        body: `
          <div class="node-asset-name">${resultName}</div>
          <div class="rag-role">已连通上方 3D 视口</div>
          <div style="display:flex;gap:6px">
            <button class="btn-secondary btn-sm" style="flex:1" id="btn-node-export" type="button">对比/下载</button>
          </div>
        `
      }
    ];

    defs.forEach((d) => {
      const pos = state.nodes[d.id];
      const card = document.createElement('div');
      card.className = 'node-card' + (state.selectedNode === d.id ? ' selected' : '');
      card.dataset.nodeId = d.id;
      card.style.left = `${pos.x}px`;
      card.style.top = `${pos.y}px`;
      card.innerHTML = `
        ${d.ports.includes('in') ? '<span class="node-port in"></span>' : ''}
        ${d.ports.includes('out') ? '<span class="node-port out"></span>' : ''}
        <div class="node-head">
          <span class="node-head-title"><span class="node-dot ${d.dot}"></span>${d.title}</span>
        </div>
        <div class="node-body">${d.body}</div>
      `;

      // Drag node by header
      const head = card.querySelector('.node-head');
      head.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        state.selectedNode = d.id;
        layer.querySelectorAll('.node-card').forEach((c) => c.classList.toggle('selected', c.dataset.nodeId === d.id));
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = pos.x;
        const origY = pos.y;
        const onMove = (ev) => {
          pos.x = origX + (ev.clientX - startX) / state.zoom;
          pos.y = origY + (ev.clientY - startY) / state.zoom;
          card.style.left = `${pos.x}px`;
          card.style.top = `${pos.y}px`;
          drawNodeWires();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      layer.appendChild(card);
    });

    // Bind node controls
    layer.querySelector('[data-action="swapA"]').addEventListener('click', () => openAssetPicker('swapA'));
    layer.querySelector('[data-action="swapB"]').addEventListener('click', () => openAssetPicker('swapB'));

    const sliderGeo = $('slider-geo');
    const sliderTex = $('slider-tex');
    sliderGeo.addEventListener('input', () => {
      state.workflow.geoWeight = parseInt(sliderGeo.value, 10);
      $('lbl-geo').textContent = `${state.workflow.geoWeight}%`;
      syncViewport3D();
      renderAgentRail();
    });
    sliderTex.addEventListener('input', () => {
      state.workflow.texWeight = parseInt(sliderTex.value, 10);
      $('lbl-tex').textContent = `${state.workflow.texWeight}%`;
      syncViewport3D();
      renderAgentRail();
    });

    $('btn-node-regen').addEventListener('click', () => {
      runGeneration(`节点画布微调完成：几何 ${state.workflow.geoWeight}% / 纹理 ${state.workflow.texWeight}%`, true);
    });
    $('btn-node-export').addEventListener('click', openResultModal);

    drawNodeWires();
  }

  function drawNodeWires() {
    const svg = $('node-wires');
    const links = [
      ['assetA', 'param'],
      ['assetB', 'param'],
      ['param', 'generate'],
      ['generate', 'output']
    ];
    const layer = $('node-layer');
    svg.innerHTML = '';

    links.forEach(([fromId, toId]) => {
      const elA = layer.querySelector(`[data-node-id="${fromId}"]`);
      const elB = layer.querySelector(`[data-node-id="${toId}"]`);
      if (!elA || !elB) return;
      const x1 = state.nodes[fromId].x + elA.offsetWidth;
      const y1 = state.nodes[fromId].y + elA.offsetHeight / 2;
      const x2 = state.nodes[toId].x;
      const y2 = state.nodes[toId].y + elB.offsetHeight / 2;
      const dx = Math.max(48, Math.abs(x2 - x1) * 0.45);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'rgba(237, 237, 237, 0.34)');
      path.setAttribute('stroke-width', '1.6');
      svg.appendChild(path);
    });
  }

  function renderHistoryList() {
    const list = $('history-list');
    list.innerHTML = '';
    state.history.forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item' + (h.id === state.activeHistoryId ? ' active' : '');
      btn.innerHTML = `
        <span class="attach-swatch" style="width:30px;height:30px;background:${h.assetB.swatch}"></span>
        <div style="min-width:0;flex:1">
          <div class="rag-name">${h.name}</div>
          <div class="rag-role">${h.time} · 几何 ${h.geoWeight}% / 纹理 ${h.texWeight}%</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.activeHistoryId = h.id;
        Object.assign(state.workflow, {
          assetA: h.assetA,
          assetB: h.assetB,
          geoWeight: h.geoWeight,
          texWeight: h.texWeight,
          resultName: h.name
        });
        syncViewport3D();
        renderAgentRail();
        renderNodeCanvas();
        renderHistoryList();
        showToast(`已恢复历史版本：${h.name}`);
      });
      list.appendChild(btn);
    });
  }

  // ========================
  // 9. Discover Page (资产库)
  // ========================
  function renderDiscover(cat) {
    const grid = $('discover-grid');
    grid.innerHTML = '';
    ASSETS.filter((a) => cat === 'all' || a.category === cat).forEach((asset) => {
      const card = document.createElement('div');
      card.className = 'asset-card';
      card.innerHTML = `
        <div class="asset-card-thumb" style="background:radial-gradient(circle at 50% 45%, #1c1c1c, #0f0f0f)">
          <span class="tier-badge ${asset.tierClass}">${asset.tier}</span>
          <div class="asset-orb" style="background:${asset.swatch}"></div>
        </div>
        <div class="asset-card-body">
          <div class="asset-card-name">${asset.name}</div>
          <div class="asset-card-meta">
            <span>${asset.category}</span>
            <span class="mono">${asset.poly} · ${asset.res}</span>
          </div>
          <button class="btn-secondary btn-sm btn-block" type="button">发给工坊 Agent →</button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => {
        const target = state.hasStarted ? 'chat' : 'hero';
        const list = target === 'hero' ? state.heroAttachments : state.chatAttachments;
        if (!list.some((x) => x.type === 'asset' && x.id === asset.id)) {
          list.push({ type: 'asset', id: asset.id });
          renderAttachments(target);
        }
        switchPage('workshop');
        if (state.hasStarted) switchWorkshopMode('agent');
        $(target === 'hero' ? 'hero-input' : 'chat-input').focus();
        showToast(`已将「${asset.name}」带入工坊 Agent`);
      });
      grid.appendChild(card);
    });
  }

  // ========================
  // 10. Fullscreen Result Modal
  // ========================
  function openResultModal() {
    const { assetA, assetB, geoWeight, texWeight, resultName } = state.workflow;
    $('result-model-title').textContent = resultName;
    $('result-compare-cards').innerHTML = `
      <div class="compare-card">
        <div class="rag-role">源资产 A · 几何参考 (${geoWeight}%)</div>
        <div class="compare-visual">
          <div class="asset-orb" style="width:110px;height:110px;background:${assetA.swatch}"></div>
        </div>
        <div class="asset-card-name">${assetA.name}</div>
        <div class="asset-card-meta"><span>${assetA.tier}</span><span class="mono">${assetA.res}</span></div>
      </div>
      <div class="compare-card is-result">
        <div class="rag-meta">MorphAny3D 混合生成结果</div>
        <div class="compare-visual">
          <div class="asset-orb" style="width:132px;height:132px;background:${assetB.swatch};box-shadow:0 0 0 2px rgba(232,194,122,0.4), inset -16px -16px 28px rgba(0,0,0,0.65), 0 18px 36px rgba(0,0,0,0.7)"></div>
        </div>
        <div class="asset-card-name">${resultName}</div>
        <div class="asset-card-meta"><span>已继承 4 通道扫描精度</span><span class="mono">4K PBR · ${state.selectedFormat}</span></div>
      </div>
      <div class="compare-card">
        <div class="rag-role">源资产 B · 材质参考 (${texWeight}%)</div>
        <div class="compare-visual">
          <div class="asset-orb" style="width:110px;height:110px;background:${assetB.swatch}"></div>
        </div>
        <div class="asset-card-name">${assetB.name}</div>
        <div class="asset-card-meta"><span>${assetB.tier}</span><span class="mono">${assetB.res}</span></div>
      </div>
    `;
    $('result-modal').hidden = false;
  }

  // ========================
  // 11. Bootstrap & Events
  // ========================
  function init() {
    // Starter prompts
    const starterGrid = $('starter-grid');
    STARTER_PROMPTS.forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'starter-card';
      btn.innerHTML = `<span class="starter-tag">${s.tag}</span><span class="starter-text">${s.text}</span>`;
      btn.addEventListener('click', () => {
        $('hero-input').value = s.text;
        state.heroAttachments = [...s.attachments];
        renderAttachments('hero');
        handleSendPrompt('hero');
      });
      starterGrid.appendChild(btn);
    });

    // Top Nav
    $('tab-workshop').addEventListener('click', () => switchPage('workshop'));
    $('tab-discover').addEventListener('click', () => switchPage('discover'));
    $('btn-brand-home').addEventListener('click', (e) => { e.preventDefault(); switchPage('workshop'); });
    $('btn-mode-agent').addEventListener('click', () => switchWorkshopMode('agent'));
    $('btn-mode-canvas').addEventListener('click', () => switchWorkshopMode('canvas'));
    $('btn-new-session').addEventListener('click', resetSession);

    // Hero Composer
    $('hero-btn-mention').addEventListener('click', () => openAssetPicker('hero'));
    $('hero-btn-refimg').addEventListener('click', () => openRefImgModal('hero'));
    $('hero-btn-send').addEventListener('click', () => handleSendPrompt('hero'));
    $('hero-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendPrompt('hero');
      }
    });
    $('hero-input').addEventListener('input', (e) => {
      if (e.target.value.endsWith('@')) openAssetPicker('hero');
    });

    // Chat Composer
    $('chat-btn-mention').addEventListener('click', () => openAssetPicker('chat'));
    $('chat-btn-refimg').addEventListener('click', () => openRefImgModal('chat'));
    $('chat-btn-send').addEventListener('click', () => handleSendPrompt('chat'));
    $('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSendPrompt('chat');
      }
    });
    $('chat-input').addEventListener('input', (e) => {
      if (e.target.value.endsWith('@')) openAssetPicker('chat');
    });

    // Right rail actions
    $('rail-open-canvas').addEventListener('click', () => switchWorkshopMode('canvas'));
    $('rail-btn-export').addEventListener('click', openResultModal);

    // Viewport controls
    document.querySelectorAll('[data-hdri]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-hdri]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (viewport3d) viewport3d.setHdri(btn.dataset.hdri);
      });
    });

    document.querySelectorAll('[data-channel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-channel]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (viewport3d) viewport3d.setChannel(btn.dataset.channel);
      });
    });

    $('btn-toggle-grid').addEventListener('click', (e) => {
      const on = e.currentTarget.classList.toggle('active');
      if (viewport3d) viewport3d.showGrid = on;
    });
    $('btn-toggle-wire').addEventListener('click', (e) => {
      const on = e.currentTarget.classList.toggle('active');
      if (viewport3d) viewport3d.wireframe = on;
    });
    $('btn-fullscreen-result').addEventListener('click', openResultModal);

    // Draggable Split Handle
    const handle = $('split-handle');
    const vpPane = $('viewport-pane');
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const totalH = $('split-workspace').clientHeight;
      const startY = e.clientY;
      const startH = vpPane.clientHeight;
      const onMove = (ev) => {
        const nextH = Math.max(200, Math.min(totalH - 200, startH + (ev.clientY - startY)));
        vpPane.style.height = `${nextH}px`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    // Canvas panning & presets
    const stage = $('node-stage');
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.node-card')) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = state.pan.x;
      const origY = state.pan.y;
      const onMove = (ev) => {
        state.pan.x = origX + (ev.clientX - startX);
        state.pan.y = origY + (ev.clientY - startY);
        $('node-world').style.transform = `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom})`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    $('cbar-preset-morph').addEventListener('click', () => {
      state.workflow.geoWeight = 55;
      state.workflow.texWeight = 55;
      renderNodeCanvas();
      syncViewport3D();
      showToast('已应用预置模板：形变混合 (55% / 55%)');
    });
    $('cbar-preset-mat').addEventListener('click', () => {
      state.workflow.geoWeight = 88;
      state.workflow.texWeight = 85;
      renderNodeCanvas();
      syncViewport3D();
      showToast('已应用预置模板：材质迁移 (保留 88% 几何)');
    });
    $('cbar-preset-weather').addEventListener('click', () => {
      state.workflow.assetB = ASSETS[1];
      state.workflow.texWeight = 82;
      renderNodeCanvas();
      syncViewport3D();
      showToast('已应用预置模板：风化青苔做旧');
    });
    $('cbar-fit-view').addEventListener('click', () => {
      state.pan = { x: 24, y: 16 };
      state.zoom = 1;
      renderNodeCanvas();
    });
    $('cbar-toggle-history').addEventListener('click', () => {
      $('canvas-history').hidden = !$('canvas-history').hidden;
    });
    $('btn-close-history').addEventListener('click', () => {
      $('canvas-history').hidden = true;
    });

    // Asset Picker Modal
    $('picker-close').addEventListener('click', closeAssetPicker);
    $('asset-picker-modal').addEventListener('click', (e) => {
      if (e.target === $('asset-picker-modal')) closeAssetPicker();
    });
    $('picker-search').addEventListener('input', () => {
      const activeCat = $('picker-cats').querySelector('.active')?.dataset.cat || 'all';
      renderPickerList($('picker-search').value, activeCat);
    });
    $('picker-cats').querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('picker-cats').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderPickerList($('picker-search').value, btn.dataset.cat);
      });
    });

    // Ref Image Modal
    $('refimg-close').addEventListener('click', () => { $('refimg-modal').hidden = true; });
    $('refimg-modal').addEventListener('click', (e) => {
      if (e.target === $('refimg-modal')) $('refimg-modal').hidden = true;
    });
    $('refimg-file-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ctx = state.refimgContext || 'hero';
      const list = ctx === 'hero' ? state.heroAttachments : state.chatAttachments;
      list.push({ type: 'refimg', id: 'upload-' + Date.now(), name: file.name, swatch: 'linear-gradient(135deg, #666, #222)' });
      renderAttachments(ctx);
      $('refimg-modal').hidden = true;
    });

    // Discover filters
    $('discover-filters').querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('discover-filters').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderDiscover(btn.dataset.cat);
      });
    });
    renderDiscover('all');

    // Result Modal
    $('btn-close-result').addEventListener('click', () => { $('result-modal').hidden = true; });
    $('format-select').querySelectorAll('.fmt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('format-select').querySelectorAll('.fmt-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.selectedFormat = btn.dataset.fmt;
        openResultModal();
      });
    });
    $('btn-download-result').addEventListener('click', () => {
      showToast(`已开始下载 ${state.workflow.resultName}.${state.selectedFormat.toLowerCase()} (4K PBR)`);
    });
    $('btn-publish-result').addEventListener('click', () => {
      showToast('已以「生成级」资产提交至资产市场审核');
      $('result-modal').hidden = true;
    });
  }

  init();
})();
