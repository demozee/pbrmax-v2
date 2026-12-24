#!/usr/bin/env python3
"""
Builds a merged 5-page PBRMAX prototype HTML that:
1. 100% preserves original home, discover, dashboard, creator_studio pages
   (only updating top nav label '工作流画布' -> '工坊').
2. Preserves the exact original generate page's visual style, header,
   ViewportArea, NodeCanvas, LeftToolbar, RightPanel, AssetPicker, and SEEDS catalog.
3. Replaces 'Quick Mode' with the new 'Agent 对话' experience as the default entry
   of 工坊:
   - Clean initial Agent welcome state with @ scan-library search, reference image,
     and starter prompts.
   - After first conversation turn: seamlessly enters the exact original top-3D /
     bottom-workspace split-screen, where the bottom half toggles cleanly between
     'Agent 对话' and '节点画布' with 1:1 synchronized workflow state.
"""
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = (ROOT / "source_original.html")
OUT = (ROOT / "pbrmax-workshop-merged.html")

CREATOR_PROGRAM_HTML = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>创作者计划 · PBRMAX</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style>
:root {
  --bg: #000000; --surface: #0F0F0F; --elevated: #161616; --hover: #262626;
  --b-sub: #262626; --b-def: #363636; --b-str: #484848;
  --t1: #FFFFFF; --t2: #C6C6C6; --t3: #7A7A7A;
  --amber: #EFEFEF; --cool: #C6C6C6; --gen: #C6C6C6; --green: #EFEFEF;
  --sans: "PingFang SC", "Geist", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
  --mono: "Geist Mono", ui-monospace, "SF Mono", Menlo, monospace;
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--t1); font-family: var(--sans); font-size: 14px; line-height: 1.65; -webkit-font-smoothing: antialiased; }
button { font: inherit; color: inherit; background: none; border: none; cursor: pointer; }
a { color: inherit; text-decoration: none; }
.mono { font-family: var(--mono); }

/* Top Nav */
.nav {
  position: sticky; top: 0; z-index: 30; height: 56px; padding: 0 24px;
  background: rgba(10,10,10,0.84); backdrop-filter: blur(12px);
    display: flex; align-items: center; justify-content: space-between;
}
.nav-left { display: flex; align-items: center; gap: 28px; height: 100%; }
.brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; letter-spacing: 0.04em; }
.tabs { display: flex; align-items: center; gap: 22px; height: 100%; }
.tab {
  position: relative; height: 100%; display: inline-flex; align-items: center;
  font-size: 13.5px; font-weight: 500; color: var(--t2); transition: color 140ms;
}
.tab:hover, .tab.active { color: var(--t1); }
.tab.active::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--amber); }
.nav-right { display: flex; align-items: center; gap: 10px; }
.btn-p {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 18px; border-radius: 6px;
  background: #FFFFFF; color: #000000; font-size: 13px; font-weight: 600; transition: background 140ms;
}
.btn-p:hover { background: #EFEFEF; }
.btn-s {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; padding: 0 14px; border-radius: 8px;
  background: var(--elevated); border: 1px solid var(--b-def); color: var(--t1); font-size: 13px; font-weight: 500; transition: all 140ms;
}
.btn-s:hover { background: var(--hover); border-color: var(--b-str); }
.btn-sm { height: 32px; padding: 0 12px; font-size: 12.5px; }

/* Container */
.wrap { max-width: 1140px; margin: 0 auto; padding: 0 24px; }

/* Hero */
.hero {
  position: relative; overflow: hidden; padding: 84px 0 72px;
  background: radial-gradient(ellipse 68% 58% at 50% 24%, rgba(232,194,122,0.09) 0%, #101010 55%, #0A0A0A 100%);
  }
.hero-floor-wrap {
  position: absolute; left: 0; right: 0; bottom: 0; height: 48%;
  pointer-events: none; overflow: hidden; perspective: 520px; z-index: 0;
}
.hero-floor {
  position: absolute; left: -60%; right: -60%; top: 0; bottom: 0;
  background-image: linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px);
  background-size: 32px 32px; transform: rotateX(58deg); transform-origin: 50% 100%;
  mask-image: linear-gradient(to bottom, transparent 0%, black 55%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 55%);
}
.hero-inner { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; text-align: center; }
.kicker {
  display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 999px;
  border: 1px solid rgba(232,194,122,0.32); background: rgba(232,194,122,0.08);
  font-size: 12px; color: var(--amber); margin-bottom: 20px;
}
.hero h1 {
  margin: 0; font-size: 42px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.18; max-width: 920px;
}
.hero-sub {
  margin: 18px 0 30px; font-size: 16px; color: var(--t2); max-width: 640px; line-height: 1.7;
}
.hero-ctas { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: center; }
.stats-grid {
  margin-top: 52px; width: 100%; display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;
}
.stat-card {
  padding: 18px 16px; border-radius: 12px; background: rgba(17,17,17,0.85);
  text-align: left;
}
.stat-val { font-family: var(--mono); font-size: 24px; font-weight: 600; color: var(--t1); }
.stat-val.amber { color: var(--amber); }
.stat-lbl { font-size: 12px; color: var(--t3); margin-top: 4px; }

/* Sections */
.sec { padding: 72px 0; }
.sec-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 32px; flex-wrap: wrap; }
.sec-kicker { font-family: var(--mono); font-size: 11.5px; color: var(--amber); letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 6px; }
.sec-title { margin: 0; font-size: 26px; font-weight: 600; letter-spacing: -0.02em; }
.sec-sub { margin: 6px 0 0; font-size: 14px; color: var(--t2); max-width: 560px; }

.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }

.card {
  border-radius: 12px; background: var(--surface); padding: 22px;
  display: flex; flex-direction: column; gap: 10px;
}
.card-num { font-family: var(--mono); font-size: 12px; color: var(--amber); }
.card-h { margin: 0; font-size: 16px; font-weight: 600; color: var(--t1); }
.card-p { margin: 0; font-size: 13.5px; color: var(--t2); line-height: 1.65; }

/* Tier Cards */
.tier-card {
  border-radius: 12px; background: var(--surface); padding: 24px;
  display: flex; flex-direction: column; gap: 14px; position: relative;
}
.tier-card.featured {
  background: linear-gradient(180deg, rgba(232,194,122,0.07) 0%, #111111 45%);
  box-shadow: 0 18px 44px -24px rgba(232,194,122,0.25);
}
.tier-top { display: flex; align-items: center; justify-content: space-between; }
.tier-pill { font-size: 12px; font-weight: 500; padding: 3px 10px; border-radius: 999px; }
.tier-pill.scan { background: rgba(232,194,122,0.14); color: var(--amber); border: 1px solid rgba(232,194,122,0.35); }
.tier-pill.comm { background: rgba(157,184,217,0.14); color: #9DB8D9; border: 1px solid rgba(157,184,217,0.32); }
.tier-pill.gen { background: rgba(185,166,224,0.14); color: var(--gen); border: 1px solid rgba(185,166,224,0.32); }
.tier-rate { font-family: var(--mono); font-size: 30px; font-weight: 600; color: var(--t1); line-height: 1.1; }
.tier-rate span { font-size: 13px; color: var(--t3); font-weight: 400; font-family: var(--sans); margin-left: 6px; }
.tier-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; flex: 1; }
.tier-list li { font-size: 13px; color: var(--t2); display: flex; gap: 8px; align-items: flex-start; }
.tier-list li::before { content: "✓"; color: var(--amber); font-size: 12px; margin-top: 2px; }
.perk-strip {
  margin-top: 16px; padding: 14px 18px; border-radius: 12px; background: var(--elevated);
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; font-size: 13px; color: var(--t2);
}

/* Showcase Works */
.work-card {
  border-radius: 12px; background: var(--surface); overflow: hidden;
  display: flex; flex-direction: column; text-align: left; transition: border-color 150ms, transform 150ms;
}
.work-card:hover { transform: translateY(-2px); }
.work-thumb {
  height: 152px; position: relative; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 45%, #1E1E1E, #0D0D0D);
}
.work-orb {
  width: 82px; height: 82px; border-radius: 50%;
  box-shadow: inset -12px -12px 24px rgba(0,0,0,0.65), inset 7px 7px 16px rgba(255,255,255,0.14), 0 12px 24px rgba(0,0,0,0.6);
}
.work-badge { position: absolute; top: 10px; left: 10px; }
.work-body { padding: 14px; display: flex; flex-direction: column; gap: 6px; }
.work-name { font-size: 14px; font-weight: 500; color: var(--t1); }
.work-meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--t3); }

/* Spotlights */
.spot-card {
  border-radius: 12px; background: var(--elevated); padding: 20px;
  display: flex; flex-direction: column; gap: 12px;
}
.spot-quote { margin: 0; font-size: 13.5px; color: var(--t1); line-height: 1.65; }
.spot-foot { display: flex; align-items: center; gap: 10px; padding-top: 10px; }
.spot-av {
  width: 34px; height: 34px; border-radius: 50%; background: #222;   display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; color: var(--amber);
}

/* Steps */
.step-card {
  border-radius: 12px; background: var(--surface); padding: 20px;
  display: flex; flex-direction: column; gap: 8px;
}

/* FAQ */
.faq-list { display: flex; flex-direction: column; gap: 8px; max-width: 820px; }
.faq-item { border-radius: 12px; background: var(--surface); overflow: hidden; }
.faq-q {
  width: 100%; padding: 15px 18px; display: flex; align-items: center; justify-content: space-between;
  font-size: 14px; font-weight: 500; color: var(--t1); text-align: left;
}
.faq-a { padding: 0 18px 16px; font-size: 13.5px; color: var(--t2); line-height: 1.65; display: none; }
.faq-item.open .faq-a { display: block; }

/* Bottom CTA */
.cta-box {
  margin: 56px 0 72px; padding: 40px 32px; border-radius: 12px;
    background: radial-gradient(ellipse 70% 90% at 85% 20%, rgba(232,194,122,0.12), #121212 65%);
  display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap;
}

@media (max-width: 960px) {
  .stats-grid, .grid-4 { grid-template-columns: repeat(2, 1fr); }
  .grid-3 { grid-template-columns: 1fr; }
  .hero h1 { font-size: 32px; }
}
</style>
</head>
<body>
  <header class="nav">
    <div class="nav-left">
      <button type="button" class="brand" onclick="navTo('discover')">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M9 1.5 15.5 5.25v7.5L9 16.5 2.5 12.75v-7.5L9 1.5Z" fill="none" stroke="#EDEDED" stroke-width="1.3"></path>
          <path d="M9 9 15.5 5.25M9 9v7.5M9 9 2.5 5.25" stroke="#E8C27A" stroke-width="1.3"></path>
        </svg>
        <span>PBRMAX</span>
      </button>
      <nav class="tabs" aria-label="主导航">
        <button type="button" class="tab" onclick="navTo('discover')">资产库</button>
        <button type="button" class="tab" onclick="navTo('atlas')">图谱</button>
        <button type="button" class="tab" onclick="navTo('generate')">工坊</button>
        <button type="button" class="tab" onclick="navTo('dashboard')">我的资产</button>
      </nav>
    </div>
    <div class="nav-right">
      <button type="button" class="btn-s btn-sm" onclick="navTo('creator_studio')">进入创作者工作室 →</button>
    </div>
  </header>

  <!-- 1. Hero -->
  <section class="hero">
    <div class="hero-floor-wrap" aria-hidden="true"><div class="hero-floor"></div></div>
    <div class="wrap hero-inner">
      <div class="kicker">● PBRMAX CREATOR PROGRAM · 创作者社区</div>
      <h1>让真实扫描资产，成为 AI 时代的材质标准</h1>
      <p class="hero-sub">
        面向材质艺术家、光度扫描团队与 3D 模型师。在 PBRMAX，你的高精 4 通道 PBR 作品不仅直面全球游戏、影视与数字孪生买家，更作为地面真值持续创造复利收益。
      </p>
      <div class="hero-ctas">
        <button type="button" class="btn-p" onclick="navTo('creator_studio')">立即入驻 · 进入工作室 →</button>
        <a href="#incentives" class="btn-s">查看激励与分成规则</a>
      </div>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-val amber">60–70%</div>
          <div class="stat-lbl">扫描级认证最高销售分成</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">1,200+</div>
          <div class="stat-lbl">已入驻材质艺术家与扫描团队</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">8K PBR</div>
          <div class="stat-lbl">Albedo / Roughness / Normal / AO 标准</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">15 日</div>
          <div class="stat-lbl">每月固定周期极速结算提现</div>
        </div>
      </div>
    </div>
  </section>

  <!-- 2. Community Positioning -->
  <section class="sec">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <div class="sec-kicker">COMMUNITY · 社区定位</div>
          <h2 class="sec-title">专为写实 3D 与高精 PBR 打造的创作者社区</h2>
          <p class="sec-sub">拒绝泛品类低质堆砌，我们聚焦石材、建筑构件与自然表面，让每一张法线与粗糙度贴图都被专业眼光认可。</p>
        </div>
      </div>
      <div class="grid-3">
        <div class="card">
          <div class="card-num">01 / GROUND TRUTH</div>
          <h3 class="card-h">真实扫描的品质共识</h3>
          <p class="card-p">相比纯合成 AI 贴图，PBRMAX 坚持以真实光度扫描与高精度手工制作为核心基准，所有上架作品均提供 4 通道实时检视，好作品一眼可见。</p>
        </div>
        <div class="card">
          <div class="card-num">02 / DATA FLYWHEEL</div>
          <h3 class="card-h">AI 时代的持续贡献激励</h3>
          <p class="card-p">通过扫描级与原创资产认证的作品，在获得单次授权积分净分成（按月等值现金结算）之外，还可选择授权加入训练数据飞轮，按调用权重获取额外永久积分激励。</p>
        </div>
        <div class="card">
          <div class="card-num">03 / CURATION</div>
          <h3 class="card-h">首页专题策展与精准流量</h3>
          <p class="card-p">资产库首页常设「斑驳巷陌」「古寺彩塑」「今日限免」等精选专题，优质创作者作品直接获得首屏曝光，精准触达游戏、影视与数字孪生采购方。</p>
        </div>
      </div>
    </div>
  </section>

  <!-- 3. Incentives & Tier Matrix -->
  <section class="sec" id="incentives">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <div class="sec-kicker">INCENTIVES · 激励体系</div>
          <h2 class="sec-title">透明的三层贡献等级与分成机制</h2>
          <p class="sec-sub">精度越高、分成越高、平台扶持越强——每一档标准公开透明，上架审核即完成定档。</p>
        </div>
      </div>
      <div class="grid-3">
        <div class="tier-card featured">
          <div class="tier-top">
            <span class="tier-pill scan">● PBRMAX 扫描级 · Scan-grade</span>
            <span class="mono" style="font-size:11px;color:var(--amber)">主力推荐</span>
          </div>
          <div class="tier-rate">60–70%<span>单次授权净分成</span></div>
          <ul class="tier-list">
            <li>高权重进入 PBRMAX 训练集，享额外数据激励</li>
            <li>赠送 1,000 永久创作积分与工坊优先算力通道</li>
            <li>资产库首页专题优先置顶与认证创作者徽章</li>
            <li>直通企业级项目采购池与重器 IP 定制合作</li>
          </ul>
          <button type="button" class="btn-p" onclick="navTo('creator_studio')">申请扫描级认证 →</button>
        </div>

        <div class="tier-card">
          <div class="tier-top">
            <span class="tier-pill comm">● 原创资产 · Original</span>
            <span class="mono" style="font-size:11px;color:var(--t3)">精修 / 写实</span>
          </div>
          <div class="tier-rate">40–50%<span>单次授权净分成</span></div>
          <ul class="tier-list">
            <li>4 通道 PBR 完整且拓扑规范即可通过人工质检</li>
            <li>中权重参与社区精选合集与搜索加权推荐</li>
            <li>每月新星创作者冷启动流量补贴与算力券</li>
            <li>支持个人项目授权 / 企业商用授权双轨净分成</li>
          </ul>
          <button type="button" class="btn-s" onclick="navTo('creator_studio')">上传原创作品</button>
        </div>

        <div class="tier-card">
          <div class="tier-top">
            <span class="tier-pill gen">● AI 生成 · AI Generated</span>
            <span class="mono" style="font-size:11px;color:var(--t3)">工坊直出</span>
          </div>
          <div class="tier-rate">自定定价<span>零门槛快速冷启动</span></div>
          <ul class="tier-list">
            <li>在 PBRMAX 工坊混合生成的模型可一键提交质检</li>
            <li>不进入训练集，保留创作者独立定价权</li>
            <li>与创作者工作室审核进度实时打通追踪</li>
            <li>快速积累店铺作品与下载口碑</li>
          </ul>
          <button type="button" class="btn-s" onclick="navTo('generate')">前往工坊创作</button>
        </div>
      </div>

      <div class="perk-strip">
        <div><strong style="color:var(--t1)">额外激励：</strong>首月入驻上传满 3 件通过审核的 PBRMAX 扫描级 / 原创资产，即赠 <strong style="color:var(--amber)">500 永久创作积分（永久有效不清零）</strong> 及首页专题推荐位。</div>
        <button type="button" class="btn-s btn-sm" onclick="navTo('creator_studio')">立即参与 →</button>
      </div>
    </div>
  </section>

  <!-- 4. Featured Works & Spotlights -->
  <section class="sec">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <div class="sec-kicker">SHOWCASE · 社区标杆作品</div>
          <h2 class="sec-title">来自认证创作者的代表作</h2>
          <p class="sec-sub">点击任意作品，立即在资产库中打开 3D 视口检验 4 通道 PBR 细节。</p>
        </div>
        <button type="button" class="btn-s btn-sm" onclick="navTo('discover')">浏览全部扫描资产 →</button>
      </div>

      <div class="grid-4" style="margin-bottom:24px">
        <button type="button" class="work-card" onclick="openAsset('ast-001')">
          <div class="work-thumb">
            <span class="tier-pill scan work-badge">● 扫描级</span>
            <div class="work-orb" style="background:linear-gradient(135deg,#e2ddd4,#8d8982)"></div>
          </div>
          <div class="work-body">
            <div class="work-name">卡拉拉大理石柱础</div>
            <div class="work-meta"><span>PBRMAX 扫描实验室</span><span class="mono">8K · 12.4K 下载</span></div>
          </div>
        </button>

        <button type="button" class="work-card" onclick="openAsset('ast-008')">
          <div class="work-thumb">
            <span class="tier-pill scan work-badge">● 扫描级</span>
            <div class="work-orb" style="background:linear-gradient(135deg,#cac2b2,#6b6457)"></div>
          </div>
          <div class="work-body">
            <div class="work-name">石灰岩科林斯柱头</div>
            <div class="work-meta"><span>山石扫描工坊</span><span class="mono">8K · 9.1K 下载</span></div>
          </div>
        </button>

        <button type="button" class="work-card" onclick="openAsset('ast-013')">
          <div class="work-thumb">
            <span class="tier-pill scan work-badge">● 扫描级</span>
            <div class="work-orb" style="background:linear-gradient(135deg,#5a7052,#243121)"></div>
          </div>
          <div class="work-body">
            <div class="work-name">苔藓覆盖岩石</div>
            <div class="work-meta"><span>林蔚 · 材质艺术家</span><span class="mono">8K · 15.2K 下载</span></div>
          </div>
        </button>

        <button type="button" class="work-card" onclick="openAsset('ast-007')">
          <div class="work-thumb">
            <span class="tier-pill scan work-badge">● 扫描级</span>
            <div class="work-orb" style="background:linear-gradient(135deg,#8d6952,#3c2f28)"></div>
          </div>
          <div class="work-body">
            <div class="work-name">明清青砖墙段</div>
            <div class="work-meta"><span>古建数字档案组</span><span class="mono">8K · 7.8K 下载</span></div>
          </div>
        </button>
      </div>

      <div class="grid-3">
        <div class="spot-card">
          <p class="spot-quote">“以前我们扫描的古建石雕只能在硬盘里吃灰，放到 PBRMAX 上获得扫描级认证后，单月分成稳定超过 2 万元，还对接上了两家文旅数字孪生团队。”</p>
          <div class="spot-foot">
            <div class="spot-av">山</div>
            <div>
              <div style="font-size:13px;font-weight:500">山石扫描工坊</div>
              <div style="font-size:11.5px;color:var(--t3)">扫描级认证团队 · 已上架 34 件古建资产</div>
            </div>
          </div>
        </div>

        <div class="spot-card">
          <p class="spot-quote">“PBRMAX 的 4 通道检视让真正懂 PBR 的买家一眼看出我们的粗糙度和法线细节，不再跟粗糙低价模型打价格战。”</p>
          <div class="spot-foot">
            <div class="spot-av">林</div>
            <div>
              <div style="font-size:13px;font-weight:500">林蔚</div>
              <div style="font-size:11.5px;color:var(--t3)">独立材质艺术家 · 累计收益 ¥24,860</div>
            </div>
          </div>
        </div>

        <div class="spot-card">
          <p class="spot-quote">“把自己的扫描母材上传后，还能顺手在工坊里混合出变体组，一个项目周期的素材产出效率翻了三倍。”</p>
          <div class="spot-foot">
            <div class="spot-av">陈</div>
            <div>
              <div style="font-size:13px;font-weight:500">陈一舟</div>
              <div style="font-size:11.5px;color:var(--t3)">环境美术指导 · 社区级创作者</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 5. Onboarding Steps -->
  <section class="sec">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <div class="sec-kicker">ONBOARDING · 极简入驻</div>
          <h2 class="sec-title">3 步开启你的资产变现</h2>
        </div>
      </div>
      <div class="grid-3">
        <div class="step-card">
          <div class="card-num">STEP 01</div>
          <h3 class="card-h">上传模型与 4 通道 PBR</h3>
          <p class="card-p">在创作者工作室拖入 FBX / OBJ / GLB 模型及 Albedo、Roughness、Normal、AO 贴图，填写品类与授权定价。</p>
        </div>
        <div class="step-card">
          <div class="card-num">STEP 02</div>
          <h3 class="card-h">1–3 个工作日质检评级</h3>
          <p class="card-p">平台完成拓扑、UV 与贴图通道完整性核验，按标准评定「PBRMAX 扫描级 / 原创资产 / AI 生成」，审核进度全程透明可查。</p>
        </div>
        <div class="step-card">
          <div class="card-num">STEP 03</div>
          <h3 class="card-h">上架曝光与持续分成</h3>
          <p class="card-p">资产进入资产库与精选专题，每笔下载授权自动入账，每月 15 日支持随时提现至银行卡或支付宝。</p>
        </div>
      </div>
    </div>
  </section>

  <!-- 6. FAQ + CTA -->
  <section class="sec" style="border-bottom:none;padding-bottom:16px">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <div class="sec-kicker">FAQ · 常见问题</div>
          <h2 class="sec-title">入驻前你可能关心的问题</h2>
        </div>
      </div>
      <div class="faq-list">
        <div class="faq-item open">
          <button type="button" class="faq-q" onclick="this.parentElement.classList.toggle('open')">
            <span>上传后资产版权归谁？是否要求独家？</span><span class="mono">+</span>
          </button>
          <div class="faq-a">资产著作权始终归创作者本人所有，PBRMAX 不强制要求独家；选择独家或扫描级高权重授权可享最高 70% 分成比例。</div>
        </div>
        <div class="faq-item">
          <button type="button" class="faq-q" onclick="this.parentElement.classList.toggle('open')">
            <span>扫描级认证需要满足什么技术标准？</span><span class="mono">+</span>
          </button>
          <div class="faq-a">需提供基于光度扫描或实景采集的 4K–8K 无缝或单件资产，四通道（Albedo / Roughness / Normal / AO）齐全，去环境光干净且无明显 UV 拉伸。</div>
        </div>
        <div class="faq-item">
          <button type="button" class="faq-q" onclick="this.parentElement.classList.toggle('open')">
            <span>分成怎么结算？提现有门槛吗？</span><span class="mono">+</span>
          </button>
          <div class="faq-a">每笔销售实时计入创作者工作室收益明细，满 ¥100 即可申请提现，每月 15 日统一打款，不收取额外平台手续费。</div>
        </div>
        <div class="faq-item">
          <button type="button" class="faq-q" onclick="this.parentElement.classList.toggle('open')">
            <span>我没有专业扫描设备，也能加入吗？</span><span class="mono">+</span>
          </button>
          <div class="faq-a">完全可以。手工精修写实材质可申请「社区级」（40–50% 分成），在 PBRMAX 工坊混合生成的作品也可一键提交「生成级」审核上架。</div>
        </div>
      </div>

      <div class="cta-box">
        <div>
          <h2 style="margin:0;font-size:24px;font-weight:600">准备好加入 PBRMAX 创作者社区了吗？</h2>
          <p style="margin:6px 0 0;font-size:14px;color:var(--t2)">立即进入创作者工作室，上传你的第一件高精 PBR 资产，开启持续收益。</p>
        </div>
        <button type="button" class="btn-p" onclick="navTo('creator_studio')">进入创作者工作室 →</button>
      </div>
    </div>
  </section>

<script>
function navTo(pageId, params) {
  try {
    window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: pageId, params: params || {} } }, '*');
  } catch (_) {}
}
function openAsset(assetId) {
  navTo('discover', { assetId: assetId });
}
</script>
</body>
</html>"""

DISCOVER_STYLE_CSS = """<style id="pbrmax-discover-hub-styles">
.dh-nav {
  padding: 14px 16px 12px;
  border-bottom: 1px solid #1F1F1F;
  display: flex; flex-direction: column; gap: 14px;
}
.dh-group-title {
  font-size: 11px; color: #737373; letter-spacing: 0.04em; margin-bottom: 6px; padding: 0 8px;
}
.dh-nav-list { display: flex; flex-direction: column; gap: 2px; }
.dh-nav-item {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 7px 9px; border-radius: 7px; font-size: 13px; color: #A1A1A1; text-align: left;
  transition: all 140ms ease;
}
.dh-nav-item:hover { background: #161616; color: #EDEDED; }
.dh-nav-item.active { background: #1A1A1A; color: #EDEDED; font-weight: 500; box-shadow: inset 0 0 0 1px #2A2A2A; }
.dh-nav-left { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.dh-nav-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
.dh-nav-count { font-family: var(--font-family-mono); font-size: 11px; color: #666666; }
.dh-creator-card {
  width: 100%; padding: 10px 11px; border-radius: 9px; border: 1px solid #242424;
  background: linear-gradient(135deg, rgba(232,194,122,0.08) 0%, #121212 72%);
  text-align: left; display: flex; flex-direction: column; gap: 4px; transition: border-color 140ms;
}
.dh-creator-card:hover { border-color: rgba(232,194,122,0.42); }
.dh-creator-title { font-size: 12.5px; font-weight: 500; color: #E8C27A; display: flex; justify-content: space-between; }
.dh-creator-sub { font-size: 11px; color: #8A8A8A; line-height: 1.45; }

/* Editorial Hero + Scene Topic Strip */
.dh-editorial {
  display: grid; grid-template-columns: 1.45fr 1fr 1fr 1fr; gap: 12px;
  margin-top: 16px; margin-bottom: 6px;
}
.dh-hero-card {
  position: relative; overflow: hidden; border-radius: 12px;
  border: 1px solid #262626; padding: 18px 20px; min-height: 176px;
  background: radial-gradient(ellipse 80% 90% at 88% 20%, rgba(232,194,122,0.11) 0%, #121212 62%, #0E0E0E 100%);
  display: flex; flex-direction: column; justify-content: space-between;
}
.dh-hero-kicker {
  display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: #E8C27A;
}
.dh-hero-title {
  margin: 6px 0 4px; font-size: 20px; font-weight: 600; letter-spacing: -0.02em; color: #EDEDED; line-height: 1.25;
}
.dh-hero-desc {
  margin: 0; font-size: 12.5px; color: #9A9A9A; line-height: 1.5; max-width: 340px;
}
.dh-hero-actions { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.dh-btn-cta {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px; border-radius: 7px;
  background: #EDEDED; color: #0A0A0A; font-size: 12.5px; font-weight: 500; transition: background 140ms;
}
.dh-btn-cta:hover { background: #FFFFFF; }
.dh-btn-sub {
  display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 11px; border-radius: 7px;
  border: 1px solid #2A2A2A; background: #161616; color: #D4D4D4; font-size: 12px; transition: all 140ms;
}
.dh-btn-sub:hover { border-color: #3A3A3A; background: #1E1E1E; }

.dh-topic-card {
  position: relative; overflow: hidden; border-radius: 12px;
  border: 1px solid #1F1F1F; background: #111111; padding: 14px; min-height: 176px;
  display: flex; flex-direction: column; justify-content: space-between; text-align: left;
  transition: border-color 150ms ease, transform 150ms ease;
}
.dh-topic-card:hover { border-color: #3A3A3A; transform: translateY(-1px); }
.dh-topic-orb {
  position: absolute; right: -14px; top: -12px; width: 92px; height: 92px; border-radius: 50%;
  opacity: 0.9; pointer-events: none;
  box-shadow: inset -12px -12px 24px rgba(0,0,0,0.7), inset 6px 6px 14px rgba(255,255,255,0.14);
}
.dh-topic-tag {
  position: relative; z-index: 1; font-size: 11px; color: #E8C27A; font-family: var(--font-family-mono);
}
.dh-topic-info { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 4px; }
.dh-topic-name { font-size: 15px; font-weight: 600; color: #EDEDED; }
.dh-topic-desc { font-size: 12px; color: #8A8A8A; line-height: 1.45; }
.dh-topic-foot {
  position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between;
  font-size: 11.5px; color: #737373; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.05);
}

/* Active Topic Header */
.dh-topic-banner {
  margin-top: 16px; margin-bottom: 4px; padding: 16px 20px; border-radius: 12px;
  border: 1px solid #2A2A2A; background: #121212;
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
}
.dh-topic-banner-left { display: flex; flex-direction: column; gap: 4px; }
.dh-topic-banner-title { font-size: 18px; font-weight: 600; color: #EDEDED; display: flex; align-items: center; gap: 10px; }
.dh-topic-banner-desc { font-size: 13px; color: #A1A1A1; }
@media (max-width: 1180px) {
  .dh-editorial { grid-template-columns: 1fr 1fr; }
}
</style>"""

DISCOVER_HUB_JS = r"""
/* === PBRMAX FAB-STYLE MERGED DISCOVER + HOME HUB === */
var DISCOVER_TOPICS = [
    {
        id: 'heritage',
        tag: '8K SCAN · 专题',
        name: '古建石雕遗迹',
        desc: '卡拉拉柱础、科林斯柱头、明清青砖与石雕构件',
        swatch: 'linear-gradient(135deg, #dcd7cd 0%, #8a8376 60%, #3a3630 100%)',
        ids: ['ast-001', 'ast-007', 'ast-008', 'ast-010', 'ast-011']
    },
    {
        id: 'nature',
        tag: 'NATURAL · 专题',
        name: '写实自然与苔藓地表',
        desc: '林地苔藓岩石、火山玄武岩、河床与古松树皮',
        swatch: 'linear-gradient(135deg, #5d7354 0%, #34442f 58%, #1a2218 100%)',
        ids: ['ast-013', 'ast-014', 'ast-015', 'ast-016', 'ast-017', 'ast-003']
    },
    {
        id: 'modern',
        tag: 'ARCH · 专题',
        name: '现代建筑与工业石材',
        desc: '清水混凝土墙板、手工凿面花岗岩与风化踏步',
        swatch: 'linear-gradient(135deg, #989b9e 0%, #57595c 58%, #262729 100%)',
        ids: ['ast-002', 'ast-005', 'ast-009', 'ast-012', 'ast-019']
    }
];

function DiscoverExploreNav(props) {
    var quickView = props.quickView,
        activeTopic = props.activeTopic,
        onSelectView = props.onSelectView,
        onSelectTopic = props.onSelectTopic,
        onGoCreator = props.onGoCreator;

    var scanCount = ASSETS.filter(function(a) { return a.tier === 'scan'; }).length;
    var freeCount = ASSETS.filter(function(a) { return a.price === 0; }).length;

    return /*#__PURE__*/ jsxDEV("div", {
        className: "dh-nav",
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                children: [
                    /*#__PURE__*/ jsxDEV("div", { className: "dh-group-title", children: "探索" }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "dh-nav-list",
                        children: [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onSelectView('all'); },
                                className: "dh-nav-item" + (quickView === 'all' && !activeTopic ? " active" : ""),
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-left", children: [/*#__PURE__*/ jsxDEV("span", { className: "dh-nav-dot", style: { background: '#EDEDED' } }, void 0, false), /*#__PURE__*/ jsxDEV("span", { children: "全部资产" }, void 0, false)] }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-count", children: ASSETS.length }, void 0, false)
                                ]
                            }, "all", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onSelectView('scan'); },
                                className: "dh-nav-item" + (quickView === 'scan' && !activeTopic ? " active" : ""),
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-left", children: [/*#__PURE__*/ jsxDEV("span", { className: "dh-nav-dot", style: { background: '#E8C27A' } }, void 0, false), /*#__PURE__*/ jsxDEV("span", { children: "扫描级精选" }, void 0, false)] }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-count", children: scanCount }, void 0, false)
                                ]
                            }, "scan", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onSelectView('free'); },
                                className: "dh-nav-item" + (quickView === 'free' && !activeTopic ? " active" : ""),
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-left", children: [/*#__PURE__*/ jsxDEV("span", { className: "dh-nav-dot", style: { background: '#4ADE80' } }, void 0, false), /*#__PURE__*/ jsxDEV("span", { children: "免费资产" }, void 0, false)] }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-count", children: freeCount }, void 0, false)
                                ]
                            }, "free", true)
                        ]
                    }, void 0, true)
                ]
            }, "explore", true),
            /*#__PURE__*/ jsxDEV("div", {
                children: [
                    /*#__PURE__*/ jsxDEV("div", { className: "dh-group-title", children: "专题合集" }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "dh-nav-list",
                        children: DISCOVER_TOPICS.map(function(tp) {
                            return /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onSelectTopic(tp.id); },
                                className: "dh-nav-item" + (activeTopic === tp.id ? " active" : ""),
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-left", children: [/*#__PURE__*/ jsxDEV("span", { className: "dh-nav-dot", style: { background: '#C7D7F2' } }, void 0, false), /*#__PURE__*/ jsxDEV("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: tp.name }, void 0, false)] }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("span", { className: "dh-nav-count", children: tp.ids.length }, void 0, false)
                                ]
                            }, tp.id, true);
                        })
                    }, void 0, false)
                ]
            }, "topics", true),
            /*#__PURE__*/ jsxDEV("button", {
                type: "button",
                onClick: onGoCreator,
                className: "dh-creator-card",
                children: [
                    /*#__PURE__*/ jsxDEV("div", { className: "dh-creator-title", children: [/*#__PURE__*/ jsxDEV("span", { children: "创作者计划" }, void 0, false), /*#__PURE__*/ jsxDEV("span", { children: "→" }, void 0, false)] }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", { className: "dh-creator-sub", children: "上传扫描级 PBR 资产，最高享 70% 销售分成" }, void 0, false)
                ]
            }, "creator", true)
        ]
    }, void 0, true);
}

function DiscoverEditorialStrip(props) {
    var activeTopic = props.activeTopic,
        onSelectTopic = props.onSelectTopic,
        onClearTopic = props.onClearTopic,
        onGoWorkshop = props.onGoWorkshop,
        onSelectScan = props.onSelectScan;

    if (activeTopic) {
        var tp = DISCOVER_TOPICS.find(function(x) { return x.id === activeTopic; });
        if (!tp) return null;
        return /*#__PURE__*/ jsxDEV("div", {
            className: "dh-topic-banner",
            children: [
                /*#__PURE__*/ jsxDEV("div", {
                    className: "dh-topic-banner-left",
                    children: [
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "dh-topic-banner-title",
                            children: [
                                /*#__PURE__*/ jsxDEV("span", { children: tp.name }, void 0, false),
                                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11, fontFamily: 'var(--font-family-mono)', padding: '2px 8px', borderRadius: 999, background: 'rgba(232,194,122,0.12)', color: '#E8C27A' }, children: tp.ids.length + " 件精选资产" }, void 0, false)
                            ]
                        }, void 0, true),
                        /*#__PURE__*/ jsxDEV("div", { className: "dh-topic-banner-desc", children: tp.desc }, void 0, false)
                    ]
                }, void 0, true),
                /*#__PURE__*/ jsxDEV("div", {
                    style: { display: 'flex', alignItems: 'center', gap: 8 },
                    children: [
                        /*#__PURE__*/ jsxDEV("button", { type: "button", onClick: onClearTopic, className: "dh-btn-sub", children: "← 返回全部资产" }, void 0, false),
                        /*#__PURE__*/ jsxDEV("button", { type: "button", onClick: onGoWorkshop, className: "dh-btn-cta", children: "在工坊混合创作 →" }, void 0, false)
                    ]
                }, void 0, true)
            ]
        }, void 0, true);
    }

    return /*#__PURE__*/ jsxDEV("section", {
        className: "dh-editorial",
        "aria-label": "精选专题与工坊入口",
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                className: "dh-hero-card",
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "dh-hero-kicker",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { width: 6, height: 6, borderRadius: '50%', background: '#E8C27A' } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "扫描级 · AI PBR资产平台" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("h1", { className: "dh-hero-title", children: "浏览真实扫描资产，在工坊混合创作" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("p", { className: "dh-hero-desc", children: "8K 光度扫描 4 通道 PBR 贴图作为地面真值，开箱即用或一键发给工坊生成专属模型。" }, void 0, false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "dh-hero-actions",
                        children: [
                            /*#__PURE__*/ jsxDEV("button", { type: "button", onClick: onGoWorkshop, className: "dh-btn-cta", children: "进入工坊创作 →" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("button", { type: "button", onClick: onSelectScan, className: "dh-btn-sub", children: "只看扫描级" }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, "hero", true),
            DISCOVER_TOPICS.map(function(tp) {
                return /*#__PURE__*/ jsxDEV("button", {
                    type: "button",
                    onClick: function() { onSelectTopic(tp.id); },
                    className: "dh-topic-card",
                    children: [
                        /*#__PURE__*/ jsxDEV("div", { className: "dh-topic-orb", style: { background: tp.swatch } }, void 0, false),
                        /*#__PURE__*/ jsxDEV("div", { className: "dh-topic-tag", children: tp.tag }, void 0, false),
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "dh-topic-info",
                            children: [
                                /*#__PURE__*/ jsxDEV("div", { className: "dh-topic-name", children: tp.name }, void 0, false),
                                /*#__PURE__*/ jsxDEV("div", { className: "dh-topic-desc", children: tp.desc }, void 0, false)
                            ]
                        }, void 0, true),
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "dh-topic-foot",
                            children: [
                                /*#__PURE__*/ jsxDEV("span", { children: tp.ids.length + " 件资产" }, void 0, false),
                                /*#__PURE__*/ jsxDEV("span", { style: { color: '#EDEDED' }, children: "浏览专题 ↗" }, void 0, false)
                            ]
                        }, void 0, true)
                    ]
                }, tp.id, true);
            })
        ]
    }, void 0, true);
}
/* === END PBRMAX FAB-STYLE DISCOVER HUB === */
"""

AGENT_STYLE_CSS = """<style id="pbrmax-agent-styles">
.ag-welcome {
  position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center;
  overflow-y: auto; overflow-x: hidden; padding: 36px 24px 48px;
  background: var(--viewport-field, radial-gradient(ellipse 70% 60% at 50% 45%, #1A1A1A 0%, #111111 55%, #0C0C0C 100%));
}
.ag-welcome-floor-wrap {
  position: absolute; left: 0; right: 0; bottom: 0; height: 42%;
  pointer-events: none; overflow: hidden; perspective: 520px; z-index: 0;
}
.ag-welcome-floor {
  position: absolute; left: -60%; right: -60%; top: 0; bottom: 0;
  background-image: var(--viewport-floor-grid, linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px));
  background-size: var(--grid-size, 32px) var(--grid-size, 32px);
  background-position: center top;
  transform: rotateX(58deg);
  transform-origin: 50% 100%;
  mask-image: linear-gradient(to bottom, transparent 0%, black 55%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 55%);
}
.ag-welcome-inner { position: relative; z-index: 1; width: 100%; max-width: 780px; display: flex; flex-direction: column; align-items: stretch; }
.ag-hero-head {
  display: flex; align-items: center; gap: 12px; margin-bottom: 22px; padding-left: 2px;
}
.ag-title { margin: 0; font-size: 28px; font-weight: 600; letter-spacing: -0.025em; color: #EDEDED; }
.ag-composer-shell {
  width: 100%; border-radius: 12px; border: 1px solid #242424; background: #101010;
  box-shadow: 0 16px 40px -20px rgba(0,0,0,0.75); overflow: hidden;
  transition: border-color 150ms ease;
}
.ag-composer-shell:focus-within { border-color: #3A3A3A; }
.ag-composer-top {
  background: #151515; border-radius: 12px;
  padding: 16px 18px 12px;
}
.ag-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.ag-chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px 2px 4px; border-radius: 6px;
  border: 1px solid #2A2A2A; background: #1A1A1A; color: #EDEDED; font-size: 12px;
}
.ag-chip.is-asset { border-color: rgba(232,194,122,0.35); background: rgba(232,194,122,0.08); }
.ag-chip-sw { width: 14px; height: 14px; border-radius: 3px; display: inline-block; flex-shrink: 0; }
.ag-chip-x { color: #737373; margin-left: 2px; font-size: 14px; line-height: 1; }
.ag-chip-x:hover { color: #EDEDED; }
.ag-textarea {
  width: 100%; resize: none; background: transparent; border: none; outline: none;
  color: #EDEDED; font-size: 14.5px; line-height: 1.6;
}
.ag-textarea::placeholder { color: #666666; }
.ag-composer-bar {
  display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 10px;
}
.ag-send-circle {
  width: 32px; height: 32px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: #2A2A2A; color: #EDEDED; transition: all 140ms ease;
}
.ag-send-circle.ready { background: #EDEDED; color: #0A0A0A; }
.ag-send-circle:hover { background: #FFFFFF; color: #0A0A0A; }
.ag-composer-strip {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 9px 14px; background: #101010; flex-wrap: wrap;
}
.ag-strip-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ag-strip-pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 7px;
  font-size: 12px; color: #A1A1A1; transition: all 140ms ease;
}
.ag-strip-pill:hover { background: #1A1A1A; color: #EDEDED; }
.ag-strip-meta { font-size: 11.5px; color: #5C5C5C; font-family: var(--font-family-mono); }
.ag-tool-btn {
  display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border-radius: 999px;
  border: 1px solid #2A2A2A; background: #1A1A1A; color: #A1A1A1; font-size: 12px; transition: all 140ms;
}
.ag-tool-btn:hover { border-color: #3A3A3A; color: #EDEDED; background: #222222; }
.ag-dot { width: 6px; height: 6px; border-radius: 50%; background: #E8C27A; display: inline-block; flex-shrink: 0; }
.ag-cards-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 18px;
}
.ag-new-card {
  border-radius: 12px; background: #141414;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  min-height: 176px; color: #A1A1A1; font-size: 13px; transition: all 150ms ease;
}
.ag-new-card:hover { background: #191919; color: #EDEDED; }
.ag-proj-card {
  border-radius: 12px; background: #141414; padding: 8px;
  display: flex; flex-direction: column; gap: 8px; text-align: left; transition: all 150ms ease;
}
.ag-proj-card:hover { background: #191919; }
.ag-proj-thumb {
  height: 92px; border-radius: 9px; position: relative; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 42%, #222222 0%, #0E0E0E 100%);
}
.ag-proj-orb {
  width: 54px; height: 54px; border-radius: 50%;
  box-shadow: inset -9px -9px 18px rgba(0,0,0,0.65), inset 5px 5px 12px rgba(255,255,255,0.14), 0 8px 18px rgba(0,0,0,0.6);
}
.ag-proj-meta { display: flex; align-items: center; justify-content: space-between; padding: 0 2px; font-size: 11.5px; }
.ag-proj-name { color: #D4D4D4; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-proj-res { color: #666666; font-family: var(--font-family-mono); font-size: 10.5px; flex-shrink: 0; }
.ag-proj-pill {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 5px 8px; border-radius: 7px; background: #1C1C1C;
  font-size: 11.5px; color: #A1A1A1;
}
.ag-proj-pill-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-cards-foot {
  display: flex; justify-content: flex-end; margin-top: 10px; padding-right: 2px;
}
.ag-foot-link { font-size: 12px; color: #737373; transition: color 140ms; }
.ag-foot-link:hover { color: #EDEDED; }

/* Split-screen bottom Agent Pane */
.ag-split-pane { display: flex; flex: 1; min-height: 0; min-width: 0; overflow: hidden; background: #0A0A0A; }
.ag-thread-col { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.ag-messages {
  flex: 1; min-height: 0; overflow-y: auto; padding: 14px 20px;
  display: flex; flex-direction: column; gap: 12px;
}
.ag-msg-user { align-self: flex-end; max-width: 72%; }
.ag-bubble-user {
  display: flex; flex-direction: column; gap: 6px; padding: 8px 12px;
  border-radius: 10px 10px 3px 10px; background: #161616; color: #EDEDED; font-size: 13.5px;
}
.ag-msg-agent { align-self: flex-start; width: 100%; max-width: 780px; display: flex; flex-direction: column; gap: 6px; }
.ag-agent-head { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #A1A1A1; }
.ag-agent-body {
  display: flex; flex-direction: column; gap: 10px; padding: 12px 14px;
  border-radius: 3px 10px 10px 10px; background: #111111;
}
.ag-agent-text { font-size: 13.5px; color: #EDEDED; line-height: 1.6; }
.ag-rag-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.ag-rag-card {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px;
  background: #161616;
}
.ag-rag-sw { width: 32px; height: 32px; border-radius: 5px; flex-shrink: 0; }
.ag-rag-info { flex: 1; min-width: 0; }
.ag-rag-role { font-size: 11px; color: #737373; }
.ag-rag-name { font-size: 12.5px; font-weight: 500; color: #EDEDED; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-rag-meta { font-size: 11px; }
.ag-swap-btn {
  flex-shrink: 0; padding: 4px 9px; border-radius: 5px; border: 1px solid #2A2A2A;
  font-size: 11.5px; color: #A1A1A1; transition: all 140ms;
}
.ag-swap-btn:hover { border-color: #3A3A3A; background: #1C1C1C; color: #EDEDED; }
.ag-wf-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 7px 10px; border-radius: 7px;
  background: rgba(199,215,242,0.06); color: #C7D7F2; font-size: 12px;
}
.ag-wf-btn {
  padding: 3px 10px; border-radius: 5px; background: rgba(199,215,242,0.14); color: #C7D7F2;
  font-size: 12px; font-weight: 500; transition: background 140ms;
}
.ag-wf-btn:hover { background: rgba(199,215,242,0.24); }
.ag-inline-wrap { flex-shrink: 0; background: #0A0A0A; padding: 10px 20px; }
.ag-inline-box {
  border-radius: 8px; border: 1px solid #2A2A2A; background: #111111; padding: 6px 8px;
}
.ag-inline-box:focus-within { border-color: #3A3A3A; }
.ag-inline-row { display: flex; align-items: center; gap: 8px; }
.ag-inline-input {
  flex: 1; min-width: 0; background: transparent; border: none; outline: none; font-size: 13.5px; color: #EDEDED;
}
.ag-inline-input::placeholder { color: #737373; }
.ag-rail {
  width: 276px; flex-shrink: 0; display: flex; flex-direction: column; gap: 10px;
  overflow-y: auto; background: #111111; padding: 14px 16px;
}
.ag-rail-head { display: flex; align-items: center; justify-content: space-between; }
.ag-rail-title { font-size: 12.5px; font-weight: 500; color: #EDEDED; }
.ag-rail-link { font-size: 12px; color: #E8C27A; }
.ag-rail-link:hover { color: #F0D196; }
.ag-recipe-card { border-radius: 8px; background: #161616; padding: 10px; }
.ag-recipe-top { display: flex; justify-content: space-between; font-size: 11px; color: #737373; margin-bottom: 6px; }
.ag-recipe-row { display: flex; align-items: center; gap: 8px; }
.ag-track { margin-top: 8px; height: 4px; width: 100%; border-radius: 999px; background: #262626; overflow: hidden; }
/* Interactive Node Ports & Wires */
.ag-port-hit {
  position: absolute; width: 16px; height: 16px; display: flex; align-items: center; justify-content: center;
  cursor: crosshair; z-index: 6;
}
.ag-port-dot {
  width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid #4A4A4A; background: #1A1A1A;
  transition: transform 120ms ease, border-color 120ms ease, background-color 120ms ease;
}
.ag-port-dot.is-conn { background: #A1A1A1; border-color: #EDEDED; }
.ag-port-hit:hover .ag-port-dot { transform: scale(1.35); border-color: #E8C27A; background: #E8C27A; }
.ag-wire-hit { cursor: pointer; pointer-events: stroke; }
.ag-wire-group:hover .ag-wire-vis { stroke: #F87171 !important; stroke-width: 2.4px !important; }
.ag-ctx-menu {
  position: absolute; z-index: 80; min-width: 196px; padding: 8px;
  border-radius: 14px; border: 1px solid #262626; background: #141414;
  box-shadow: 0 18px 44px -12px rgba(0,0,0,0.88);
  display: flex; flex-direction: column; gap: 2px;
}
.ag-ctx-label {
  font-size: 11.5px; color: #737373; padding: 4px 8px 6px;
}
.ag-ctx-item {
  width: 100%; display: flex; align-items: center; gap: 10px;
  padding: 6px 8px; border-radius: 9px; font-size: 13.5px; color: #EDEDED; text-align: left;
  transition: background 120ms;
}
.ag-ctx-item:hover { background: #1E1E1E; }
.ag-ctx-ico {
  width: 28px; height: 28px; border-radius: 7px; background: #1E1E1E;
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #EDEDED;
}
.ag-ctx-tag {
  font-size: 10.5px; font-family: var(--font-family-mono); padding: 1px 6px; border-radius: 5px;
  background: rgba(232,194,122,0.12); color: #E8C27A;
}
.ag-ctx-item.danger { color: #F87171; }
.ag-ctx-item.danger .ag-ctx-ico { color: #F87171; border-color: rgba(248,113,113,0.28); background: rgba(248,113,113,0.08); }
.ag-ctx-item.danger:hover { background: rgba(248,113,113,0.12); }
/* 3-stage Semantic Ports & File Drop Overlay */
.ag-gen-ports {
  display: flex; flex-direction: column; gap: 6px; padding: 6px 10px 8px;
}
.ag-gen-port-row {
  height: 18px; display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #A1A1A1;
}
.ag-gen-port-name { display: inline-flex; align-items: center; gap: 6px; }
.ag-gen-port-hint { font-size: 10px; color: #666666; font-family: var(--font-family-mono); }
.ag-drop-overlay {
  position: absolute; inset: 10px; z-index: 40; pointer-events: none;
  border-radius: 12px; border: 1.5px dashed #E8C27A; background: rgba(10,10,10,0.78);
  backdrop-filter: blur(4px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
}
.ag-drop-title { font-size: 14px; font-weight: 500; color: #EDEDED; }
.ag-drop-sub { font-size: 12px; color: #A1A1A1; font-family: var(--font-family-mono); }
/* Generate Node Preset Controls */
.ag-seg-row {
  display: inline-flex; gap: 2px; padding: 2px; border-radius: 6px;
  background: #111111; border: 1px solid #262626;
}
.ag-seg-btn {
  padding: 2px 8px; border-radius: 4px; font-size: 11px; font-family: var(--font-family-mono);
  color: #8A8A8A; transition: all 120ms;
}
.ag-seg-btn.active { background: #262626; color: #EDEDED; font-weight: 500; }
.ag-adv-toggle {
  width: 100%; display: flex; align-items: center; justify-content: space-between;
  padding: 5px 7px; border-radius: 6px; background: #141414; border: 1px solid #1F1F1F;
  font-size: 11px; color: #8A8A8A; transition: all 120ms;
}
.ag-adv-toggle:hover { border-color: #2E2E2E; color: #D4D4D4; }
.ag-adv-box {
  display: flex; flex-direction: column; gap: 7px; padding: 8px;
  border-radius: 6px; background: #121212;
}
.ag-pro-badge {
  display: inline-flex; align-items: center; padding: 0 5px; height: 16px; border-radius: 4px;
  font-family: var(--font-family-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.04em;
  background: rgba(232,194,122,0.14); color: #E8C27A; border: 1px solid rgba(232,194,122,0.35);
}
.ag-switch {
  width: 28px; height: 16px; border-radius: 999px; background: #2A2A2A; position: relative;
  transition: background 140ms; flex-shrink: 0;
}
.ag-switch.on { background: #E8C27A; }
.ag-switch::after {
  content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
  border-radius: 50%; background: #0A0A0A; transition: transform 140ms;
}
.ag-switch.on::after { transform: translateX(12px); }
/* Canvas Right-Side Agent Dock */
.ag-dock {
  position: relative; width: 312px; flex-shrink: 0; display: flex; flex-direction: column; min-height: 0;
  background: #111111;
}
.ag-dock-collapse {
  position: absolute; top: 8px; right: 8px; z-index: 4;
  width: 24px; height: 24px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center;
  color: #737373; font-size: 14px; transition: all 140ms;
}
.ag-dock-collapse:hover { background: #1C1C1C; color: #EDEDED; }
.ag-model-tabs {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; padding: 4px;
  border-radius: 9px; background: #161616; border: 1px solid #242424;
}
.ag-model-tab {
  height: 30px; border-radius: 6px; font-size: 12.5px; color: #8A8A8A; transition: all 140ms;
}
.ag-model-tab.active { background: #242424; color: #EDEDED; font-weight: 500; }
.ag-model-row {
  display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px;
  background: transparent; text-align: left; width: 100%; transition: all 140ms;
}
.ag-model-row:hover { background: #181818; }
.ag-model-row.active { background: #181818; }
.ag-model-ico {
  width: 34px; height: 34px; border-radius: 8px; background: #141414;
  display: flex; align-items: center; justify-content: center; color: #A1A1A1; flex-shrink: 0; font-family: var(--font-family-mono); font-size: 12px;
}
.ag-model-row.active .ag-model-ico { color: #E8C27A; }
.ag-dock-body {
  flex: 1; min-height: 0; overflow-y: auto; padding: 12px;
  display: flex; flex-direction: column; gap: 10px;
}
.ag-dock-empty {
  margin: auto 0; text-align: center; padding: 14px 10px; font-size: 12px; color: #737373; line-height: 1.65;
}
.ag-dock-item {
  border-radius: 8px; background: #161616; padding: 9px 10px;
  display: flex; flex-direction: column; gap: 6px;
}
.ag-dock-prompt { font-size: 12.5px; color: #EDEDED; line-height: 1.5; }
.ag-dock-meta { font-size: 11px; color: #A1A1A1; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.ag-dock-composer {
  flex-shrink: 0; padding: 10px; background: #0E0E0E;
  display: flex; flex-direction: column; gap: 6px;
}
.ag-dock-box {
  border-radius: 8px; border: 1px solid #2A2A2A; background: #141414; padding: 7px 9px;
}
.ag-dock-box:focus-within { border-color: #3A3A3A; }
.ag-dock-textarea {
  width: 100%; resize: none; background: transparent; border: none; outline: none;
  color: #EDEDED; font-size: 12.5px; line-height: 1.5;
}
.ag-dock-textarea::placeholder { color: #737373; }
.ag-dock-actions { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; gap: 6px; }
.ag-left-history-wrap { display: flex; min-height: 0; }
.ag-left-history-wrap > aside { border-left: none !important; }
</style>"""

AGENT_COMPONENT_JS = r"""
/* === PBRMAX WORKSHOP AGENT INTEGRATION === */
var AGENT_STARTERS = [
    {
        title: '青苔大理石柱础',
        res: '8K PBR',
        tag: '材质混合',
        swatch: 'linear-gradient(135deg, #c9c6be 0%, #4b5d44 55%, #232d21 100%)',
        text: '用 @卡拉拉大理石柱础 融合 @苔藓覆盖岩石，增强顶部青苔质感',
        assetIds: ['ast-001', 'ast-013'],
        geo: 70,
        tex: 72
    },
    {
        title: '风化古典科林斯柱',
        res: '8K PBR',
        tag: '扫描资产迁移',
        swatch: 'linear-gradient(135deg, #b8b0a1 0%, #645e55 60%, #2c2a27 100%)',
        text: '古典科林斯石柱，叠加风化花岗岩粗糙表面，写实遗迹质感',
        assetIds: ['ast-008', 'ast-002'],
        geo: 65,
        tex: 74
    },
    {
        title: '丹霞砂岩石雕底座',
        res: '4K PBR',
        tag: '参考图生成',
        swatch: 'linear-gradient(135deg, #c28860 0%, #7d4f33 58%, #362216 100%)',
        text: '参考古建石雕构图，结合丹霞砂岩风化质感生成残件底座',
        assetIds: ['ast-010', 'ast-004'],
        refImg: { name: '古建石雕参考.jpg', tint: '#967658' },
        geo: 62,
        tex: 78
    }
];

var AGENT_REF_PRESETS = [
    { id: 'ref-1', name: '古建石柱参考.jpg', tint: '#7f7769' },
    { id: 'ref-2', name: '遗迹青苔石阶.png', tint: '#4b5f46' },
    { id: 'ref-3', name: '敦煌风化砂岩.jpg', tint: '#a97450' }
];

var PBRMAX_AGENT_MODELS = [
    { id: 'pbrmax-agent-fast', name: 'PBRMAX Agent Fast', badge: '低', desc: '快速理解需求与单步资产匹配', icon: 'F' },
    { id: 'pbrmax-agent-2.5', name: 'PBRMAX Agent 2.5', badge: '中', desc: '均衡理解 3D 结构、材质描述与节点编排', icon: '2.5' },
    { id: 'pbrmax-agent-pro', name: 'PBRMAX Agent Pro', badge: '高', desc: '复杂多步工作流规划与高精度参数推演', icon: 'Pro' }
];

var PBRMAX_GEN_MODELS = [
    { id: 'pbrmax-blend-v2', name: 'PBRMAX AI · 精修生模型', badge: '20 积分', cost: 20, desc: '精修几何、重拓扑与 8K 扫描级贴图输出（失败不扣积分）', icon: '精修' },
    { id: 'pbrmax-std-v2', name: 'PBRMAX AI · 标准生模型', badge: '5 积分', cost: 5, desc: '标准 3D 生成管线，兼顾结构稳定与出模速度（失败不扣积分）', icon: '标准' }
];

function ModelConfigModal(props) {
    var agentModelId = props.agentModelId,
        genModelId = props.genModelId,
        onSelectAgent = props.onSelectAgent,
        onSelectGen = props.onSelectGen,
        onClose = props.onClose;
    var _tab = source_sliced_to_array((0, react.useState)('agent'), 2), tab = _tab[0], setTab = _tab[1];
    var list = tab === 'agent' ? PBRMAX_AGENT_MODELS : PBRMAX_GEN_MODELS;
    var activeId = tab === 'agent' ? agentModelId : genModelId;

    return /*#__PURE__*/ jsxDEV(Modal, {
        titleId: "model-config-title",
        onClose: onClose,
        width: 460,
        children: [
            /*#__PURE__*/ jsxDEV(ModalHeader, {
                id: "model-config-title",
                title: "模型配置",
                onClose: onClose
            }, void 0, false),
            /*#__PURE__*/ jsxDEV("div", {
                style: { display: 'flex', flexDirection: 'column', gap: 14, padding: '14px 18px 18px' },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-model-tabs",
                        role: "tablist",
                        children: [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                role: "tab",
                                "aria-selected": tab === 'agent',
                                onClick: function() { setTab('agent'); },
                                className: "ag-model-tab" + (tab === 'agent' ? " active" : ""),
                                children: "Agent 模型 " + PBRMAX_AGENT_MODELS.length
                            }, "agent", false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                role: "tab",
                                "aria-selected": tab === 'gen',
                                onClick: function() { setTab('gen'); },
                                className: "ag-model-tab" + (tab === 'gen' ? " active" : ""),
                                children: "资产生成模型 " + PBRMAX_GEN_MODELS.length
                            }, "gen", false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { fontSize: 11.5, color: '#737373', paddingLeft: 4 },
                        children: tab === 'agent' ? "在线对话与编排模型" : "在线 3D PBR 资产生成模型"
                    }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', flexDirection: 'column', gap: 6 },
                        children: list.map(function(m) {
                            var isSel = m.id === activeId;
                            return /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() {
                                    if (tab === 'agent') onSelectAgent(m.id);
                                    else onSelectGen(m.id);
                                },
                                className: "ag-model-row" + (isSel ? " active" : ""),
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-model-ico", children: m.icon }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        style: { flex: 1, minWidth: 0 },
                                        children: [
                                            /*#__PURE__*/ jsxDEV("div", {
                                                style: { display: 'flex', alignItems: 'center', gap: 8 },
                                                children: [
                                                    /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 13.5, fontWeight: 500, color: '#EDEDED' }, children: m.name }, void 0, false),
                                                    /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11.5, color: '#8A8A8A' }, children: m.badge }, void 0, false)
                                                ]
                                            }, void 0, true),
                                            /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 11.5, color: '#737373', marginTop: 2 }, children: m.desc }, void 0, false)
                                        ]
                                    }, void 0, true),
                                    isSel && /*#__PURE__*/ jsxDEV("span", { style: { color: '#EDEDED', fontSize: 14, flexShrink: 0 }, children: "✓" }, void 0, false)
                                ]
                            }, m.id, true);
                        })
                    }, void 0, false)
                ]
            }, void 0, true)
        ]
    }, void 0, true);
}

function agentTierText(tier) {
    return tier === 'scan' ? '扫描级' : tier === 'community' ? '社区级' : '生成级';
}

function agentTierColor(tier) {
    return tier === 'scan' ? '#E8C27A' : tier === 'community' ? '#9DB8D9' : '#B9A6E0';
}

function agentSwatchBg(asset) {
    if (!asset) return '#262626';
    var map = {
        marble: 'linear-gradient(135deg, #dcd7cd, #8d8a84)',
        granite: 'linear-gradient(135deg, #7c7a76, #3d3c39)',
        basalt: 'linear-gradient(135deg, #43464b, #1d1f23)',
        sandstone: 'linear-gradient(135deg, #b8835e, #6d472f)',
        brick: 'linear-gradient(135deg, #6b727a, #373c42)',
        limestone: 'linear-gradient(135deg, #c6beae, #797264)',
        concrete: 'linear-gradient(135deg, #8e9092, #4d4f52)',
        moss: 'linear-gradient(135deg, #566b4e, #293625)',
        mud: 'linear-gradient(135deg, #87735c, #493d30)',
        bark: 'linear-gradient(135deg, #6c5340, #34261c)',
        pebble: 'linear-gradient(135deg, #7a7d7f, #3e4144)'
    };
    return map[asset.materialId] || 'linear-gradient(135deg, #686868, #2c2c2c)';
}

function agentMatchRecipe(text, attachments, currentA, currentB, currentGeo, currentTex, isFollowUp) {
    var supported = ASSETS.filter(function(a) {
        return MORPH_SUPPORTED_CATEGORIES.includes(a.category);
    });
    var attachedAssets = attachments
        .filter(function(x) { return x.type === 'asset'; })
        .map(function(x) { return assetCatalog_getAssetById(x.id); })
        .filter(Boolean);

    var a = isFollowUp ? currentA : null;
    var b = isFollowUp ? currentB : null;
    var geo = isFollowUp && typeof currentGeo === 'number' ? currentGeo : 68;
    var tex = isFollowUp && typeof currentTex === 'number' ? currentTex : 68;

    if (attachedAssets.length >= 2) {
        a = attachedAssets[0];
        b = attachedAssets[1];
    } else if (attachedAssets.length === 1) {
        if (isFollowUp) {
            if (/造型|几何|结构|柱|拱|形/.test(text)) a = attachedAssets[0];
            else b = attachedAssets[0];
        } else {
            a = attachedAssets[0];
        }
    }

    var scored = supported.map(function(item) {
        var score = 0;
        if (text.indexOf(item.name.slice(0, 3)) !== -1) score += 4;
        (item.tags || []).forEach(function(t) {
            if (text.indexOf(t) !== -1) score += 2;
        });
        if (text.indexOf(item.style || '') !== -1 && item.style) score += 1;
        if (/青苔|苔藓/.test(text) && item.id === 'ast-013') score += 4;
        if (/大理石|柱础/.test(text) && item.id === 'ast-001') score += 4;
        if (/科林斯|古典|石柱/.test(text) && item.id === 'ast-008') score += 4;
        if (/玄武岩|黑石|火山/.test(text) && item.id === 'ast-003') score += 4;
        if (/砂岩|丹霞|红岩/.test(text) && item.id === 'ast-004') score += 4;
        if (/青砖|砖墙/.test(text) && item.id === 'ast-007') score += 4;
        return { item: item, score: score };
    }).sort(function(x, y) { return y.score - x.score; });

    if (!a) {
        a = scored[0] && scored[0].score > 0 ? scored[0].item : assetCatalog_getAssetById('ast-008') || supported[0];
    }
    if (!b) {
        var cand = scored.find(function(s) { return s.score > 0 && s.item.id !== a.id; });
        b = cand ? cand.item : (a.id === 'ast-013' ? assetCatalog_getAssetById('ast-002') : assetCatalog_getAssetById('ast-013')) || supported[1];
    }

    var pctMatch = text.match(/(\d{1,3})\s*%/);
    if (pctMatch) {
        var val = Math.max(10, Math.min(95, parseInt(pctMatch[1], 10)));
        if (/几何|造型|结构/.test(text)) geo = val;
        else tex = val;
    } else {
        if (/青苔|风化|做旧|粗糙|侵蚀/.test(text)) tex = Math.min(90, tex + 10);
        if (/保留.*造型|强化.*结构/.test(text)) geo = Math.min(90, geo + 10);
    }

    return {
        assetA: a,
        assetB: b,
        geo: geo,
        tex: tex,
        category: MORPH_SUPPORTED_CATEGORIES.includes(a.category) ? a.category : 'stone'
    };
}

function WorkshopAgentWelcome(props) {
    var input = props.input,
        onInput = props.onInput,
        attachments = props.attachments,
        onRemoveAttachment = props.onRemoveAttachment,
        onOpenMention = props.onOpenMention,
        onOpenRefImg = props.onOpenRefImg,
        onSend = props.onSend,
        onRunStarter = props.onRunStarter,
        onOpenCanvas = props.onOpenCanvas,
        history = props.history || [],
        onOpenHistoryModel = props.onOpenHistoryModel,
        onOpenAllHistory = props.onOpenAllHistory,
        modelLabel = props.modelLabel,
        onOpenModelConfig = props.onOpenModelConfig;

    var hasContent = input.trim().length > 0 || attachments.length > 0;
    var recentModels = history.slice(0, 3);

    return /*#__PURE__*/ jsxDEV("div", {
        className: "ag-welcome",
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                className: "ag-welcome-floor-wrap",
                "aria-hidden": true,
                children: /*#__PURE__*/ jsxDEV("div", { className: "ag-welcome-floor" }, void 0, false)
            }, "floor", false),
            /*#__PURE__*/ jsxDEV("div", {
                className: "ag-welcome-inner",
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-hero-head",
                        children: [
                            /*#__PURE__*/ jsxDEV("svg", {
                                width: "26",
                                height: "26",
                                viewBox: "0 0 18 18",
                                "aria-hidden": true,
                                children: [
                                    /*#__PURE__*/ jsxDEV("path", { d: "M9 1.5 15.5 5.25v7.5L9 16.5 2.5 12.75v-7.5L9 1.5Z", fill: "none", stroke: "#EDEDED", strokeWidth: "1.3" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("path", { d: "M9 9 15.5 5.25M9 9v7.5M9 9 2.5 5.25", stroke: "#E8C27A", strokeWidth: "1.3" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("h1", {
                                className: "ag-title",
                                children: "创造你的PBR资产"
                            }, void 0, false)
                        ]
                    }, void 0, true),
                /*#__PURE__*/ jsxDEV("div", {
                    className: "ag-composer-shell",
                    children: [
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "ag-composer-top",
                            children: [
                                attachments.length > 0 && /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-chips",
                                    children: attachments.map(function(att, idx) {
                                        var a = att.type === 'asset' ? assetCatalog_getAssetById(att.id) : null;
                                        var label = a ? '@' + a.name : att.name;
                                        var bg = a ? agentSwatchBg(a) : (att.tint || '#444');
                                        return /*#__PURE__*/ jsxDEV("span", {
                                            className: "ag-chip" + (a ? " is-asset" : ""),
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { className: "ag-chip-sw", style: { background: bg } }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: label }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("button", {
                                                    type: "button",
                                                    onClick: function() { onRemoveAttachment(idx); },
                                                    className: "ag-chip-x",
                                                    "aria-label": "移除",
                                                    children: "×"
                                                }, void 0, false)
                                            ]
                                        }, idx, true);
                                    })
                                }, void 0, false),
                                /*#__PURE__*/ jsxDEV("textarea", {
                                    rows: 3,
                                    value: input,
                                    onChange: function(e) {
                                        var val = e.target.value;
                                        onInput(val);
                                        if (val.endsWith('@')) onOpenMention();
                                    },
                                    onKeyDown: function(e) {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            onSend();
                                        }
                                    },
                                    placeholder: "描述 3D 造型与扫描级 PBR 材质，或输入 @ 引用资产库……",
                                    className: "ag-textarea"
                                }, void 0, false),
                                /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-composer-bar",
                                    children: [
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenModelConfig,
                                            className: "ag-tool-btn",
                                            title: "配置 Agent 与资产生成模型",
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { children: modelLabel || "Auto" }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 10, color: '#737373' }, children: "▾" }, void 0, false)
                                            ]
                                        }, void 0, true),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenMention,
                                            className: "ag-tool-btn",
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { style: { color: '#E8C27A', fontFamily: 'var(--font-family-mono)' }, children: "@" }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: "资产库" }, void 0, false)
                                            ]
                                        }, void 0, true),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenRefImg,
                                            className: "ag-tool-btn",
                                            children: "参考图"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onSend,
                                            title: "开始创作",
                                            "aria-label": "开始创作",
                                            className: "ag-send-circle" + (hasContent ? " ready" : ""),
                                            children: "↑"
                                        }, void 0, false)
                                    ]
                                }, void 0, true)
                            ]
                        }, void 0, true),
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "ag-composer-strip",
                            children: [
                                /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-strip-pills",
                                    children: AGENT_STARTERS.map(function(s, i) {
                                        return /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: function() { onRunStarter(s); },
                                            className: "ag-strip-pill",
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { className: "ag-dot" }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: s.tag }, void 0, false)
                                            ]
                                        }, i, true);
                                    })
                                }, void 0, false),
                                /*#__PURE__*/ jsxDEV("span", {
                                    className: "ag-strip-meta",
                                    children: "8K PBR · 石材 / 建筑 / 自然"
                                }, void 0, false)
                            ]
                        }, void 0, true)
                    ]
                }, void 0, true),
                /*#__PURE__*/ jsxDEV("div", {
                    className: "ag-cards-grid",
                    children: [
                        /*#__PURE__*/ jsxDEV("button", {
                            type: "button",
                            onClick: onOpenCanvas,
                            className: "ag-new-card",
                            children: [
                                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 22, fontWeight: 300, lineHeight: 1 }, children: "+" }, void 0, false),
                                /*#__PURE__*/ jsxDEV("span", { children: "新建画布" }, void 0, false)
                            ]
                        }, "new-canvas", true),
                        recentModels.map(function(h) {
                            var aA = assetCatalog_getAssetById(h.assetAId);
                            var aB = assetCatalog_getAssetById(h.assetBId);
                            var bg = aB ? agentSwatchBg(aB) : (aA ? agentSwatchBg(aA) : 'linear-gradient(135deg, #666, #222)');
                            var gW = typeof h.geometryWeight === 'number' ? h.geometryWeight : 50;
                            var tW = typeof h.textureWeight === 'number' ? h.textureWeight : 50;
                            return /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onOpenHistoryModel(h.id); },
                                className: "ag-proj-card",
                                children: [
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-proj-thumb",
                                        children: /*#__PURE__*/ jsxDEV("div", { className: "ag-proj-orb", style: { background: bg } }, void 0, false)
                                    }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-proj-meta",
                                        children: [
                                            /*#__PURE__*/ jsxDEV("span", { className: "ag-proj-name", children: h.name }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("span", {
                                                className: "ag-proj-res",
                                                children: (function(ts) {
                                                    if (!ts) return '4K PBR';
                                                    if (typeof ts === 'string') return ts.slice(5, 16).replace('T', ' ');
                                                    var d = new Date(ts);
                                                    if (isNaN(d.getTime())) return '4K PBR';
                                                    var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
                                                    return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
                                                })(h.createdAt)
                                            }, void 0, false)
                                        ]
                                    }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-proj-pill",
                                        children: [
                                            /*#__PURE__*/ jsxDEV("span", { className: "ag-proj-pill-text", children: "进入工作流 · 几何 " + gW + "% / 纹理 " + tW + "%" }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("span", { style: { flexShrink: 0, color: '#737373' }, children: "↗" }, void 0, false)
                                        ]
                                    }, void 0, true)
                                ]
                            }, h.id, true);
                        })
                    ]
                }, void 0, true),
                /*#__PURE__*/ jsxDEV("div", {
                    className: "ag-cards-foot",
                    children: /*#__PURE__*/ jsxDEV("button", {
                        type: "button",
                        onClick: onOpenAllHistory,
                        className: "ag-foot-link",
                        children: "全部历史模型 →"
                    }, void 0, false)
                }, void 0, false)
            ]
        }, "inner", true)
        ]
    }, void 0, true);
}

function WorkshopAgentPane(props) {
    var messages = props.messages,
        input = props.input,
        onInput = props.onInput,
        attachments = props.attachments,
        onRemoveAttachment = props.onRemoveAttachment,
        onOpenMention = props.onOpenMention,
        onOpenRefImg = props.onOpenRefImg,
        onSend = props.onSend,
        assetA = props.assetA,
        assetB = props.assetB,
        param = props.param,
        genStatus = props.genStatus,
        onSwapA = props.onSwapA,
        onSwapB = props.onSwapB,
        onSwitchCanvas = props.onSwitchCanvas,
        onOpenResult = props.onOpenResult,
        onResetSession = props.onResetSession,
        modelLabel = props.modelLabel,
        onOpenModelConfig = props.onOpenModelConfig;

    var scrollRef = (0, react.useRef)(null);
    (0, react.useEffect)(function() {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages.length, genStatus]);

    var geo = param && typeof param.geo === 'number' ? param.geo : 50;
    var tex = param && typeof param.tex === 'number' ? param.tex : 50;

    return /*#__PURE__*/ jsxDEV("div", {
        className: "ag-split-pane",
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                className: "ag-thread-col",
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        ref: scrollRef,
                        className: "ag-messages",
                        children: messages.map(function(m, idx) {
                            if (m.role === 'system') {
                                return /*#__PURE__*/ jsxDEV("div", {
                                    style: { alignSelf: 'center', padding: '2px 10px', borderRadius: 999, background: '#111111', color: '#737373', fontSize: 12 },
                                    children: m.text
                                }, idx, false);
                            }
                            if (m.role === 'user') {
                                return /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-msg-user",
                                    children: /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-bubble-user",
                                        children: [
                                            m.attachments && m.attachments.length > 0 && /*#__PURE__*/ jsxDEV("div", {
                                                className: "ag-chips",
                                                style: { marginBottom: 0 },
                                                children: m.attachments.map(function(att, j) {
                                                    var a = att.type === 'asset' ? assetCatalog_getAssetById(att.id) : null;
                                                    return /*#__PURE__*/ jsxDEV("span", {
                                                        className: "ag-chip" + (a ? " is-asset" : ""),
                                                        children: [
                                                            /*#__PURE__*/ jsxDEV("span", {
                                                                className: "ag-chip-sw",
                                                                style: { background: a ? agentSwatchBg(a) : (att.tint || '#555') }
                                                            }, void 0, false),
                                                            /*#__PURE__*/ jsxDEV("span", { children: a ? '@' + a.name : att.name }, void 0, false)
                                                        ]
                                                    }, j, true);
                                                })
                                            }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("div", { children: m.text }, void 0, false)
                                        ]
                                    }, void 0, true)
                                }, idx, false);
                            }
                            var aItem = m.assetAId ? assetCatalog_getAssetById(m.assetAId) : assetA;
                            var bItem = m.assetBId ? assetCatalog_getAssetById(m.assetBId) : assetB;
                            return /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-msg-agent",
                                children: [
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-agent-head",
                                        children: [
                                            /*#__PURE__*/ jsxDEV("span", { className: "ag-dot" }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("span", { children: "PBRMAX Agent" }, void 0, false)
                                        ]
                                    }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-agent-body",
                                        children: [
                                            /*#__PURE__*/ jsxDEV("div", { className: "ag-agent-text", children: m.text }, void 0, false),
                                            aItem && bItem && /*#__PURE__*/ jsxDEV("div", {
                                                className: "ag-rag-grid",
                                                children: [
                                                    [aItem, '几何基底 · 资产 A', onSwapA],
                                                    [bItem, '材质基底 · 资产 B', onSwapB]
                                                ].map(function(pair, k) {
                                                    var item = pair[0], roleLabel = pair[1], swapFn = pair[2];
                                                    return /*#__PURE__*/ jsxDEV("div", {
                                                        className: "ag-rag-card",
                                                        children: [
                                                            /*#__PURE__*/ jsxDEV("span", { className: "ag-rag-sw", style: { background: agentSwatchBg(item) } }, void 0, false),
                                                            /*#__PURE__*/ jsxDEV("div", {
                                                                className: "ag-rag-info",
                                                                children: [
                                                                    /*#__PURE__*/ jsxDEV("div", { className: "ag-rag-role", children: roleLabel }, void 0, false),
                                                                    /*#__PURE__*/ jsxDEV("div", { className: "ag-rag-name", children: item.name }, void 0, false),
                                                                    /*#__PURE__*/ jsxDEV("div", {
                                                                        className: "ag-rag-meta",
                                                                        style: { color: agentTierColor(item.tier) },
                                                                        children: agentTierText(item.tier) + ' · ' + item.textureResolution
                                                                    }, void 0, false)
                                                                ]
                                                            }, void 0, true),
                                                            /*#__PURE__*/ jsxDEV("button", {
                                                                type: "button",
                                                                onClick: swapFn,
                                                                className: "ag-swap-btn",
                                                                children: "替换"
                                                            }, void 0, false)
                                                        ]
                                                    }, k, true);
                                                })
                                            }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("div", {
                                                className: "ag-wf-bar",
                                                children: [
                                                    /*#__PURE__*/ jsxDEV("div", {
                                                        style: { display: 'flex', alignItems: 'center', gap: 10 },
                                                        children: [
                                                            /*#__PURE__*/ jsxDEV("span", { style: typography_typeStyle('mono'), children: "WORKFLOW · 5 节点" }, void 0, false),
                                                            /*#__PURE__*/ jsxDEV("span", { children: "几何 " + m.geo + "% / 纹理 " + m.tex + "%" }, void 0, false)
                                                        ]
                                                    }, void 0, true),
                                                    /*#__PURE__*/ jsxDEV("button", {
                                                        type: "button",
                                                        onClick: onSwitchCanvas,
                                                        className: "ag-wf-btn",
                                                        children: "切到节点画布精调 →"
                                                    }, void 0, false)
                                                ]
                                            }, void 0, true)
                                        ]
                                    }, void 0, true)
                                ]
                            }, idx, true);
                        })
                    }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-inline-wrap",
                        children: /*#__PURE__*/ jsxDEV("div", {
                            className: "ag-inline-box",
                            children: [
                                attachments.length > 0 && /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-chips",
                                    children: attachments.map(function(att, idx) {
                                        var a = att.type === 'asset' ? assetCatalog_getAssetById(att.id) : null;
                                        return /*#__PURE__*/ jsxDEV("span", {
                                            className: "ag-chip" + (a ? " is-asset" : ""),
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", {
                                                    className: "ag-chip-sw",
                                                    style: { background: a ? agentSwatchBg(a) : (att.tint || '#555') }
                                                }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: a ? '@' + a.name : att.name }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("button", {
                                                    type: "button",
                                                    onClick: function() { onRemoveAttachment(idx); },
                                                    className: "ag-chip-x",
                                                    children: "×"
                                                }, void 0, false)
                                            ]
                                        }, idx, true);
                                    })
                                }, void 0, false),
                                /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-inline-row",
                                    children: [
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenMention,
                                            title: "引用扫描库资产 (@)",
                                            className: "ag-tool-btn",
                                            style: { height: 28, padding: '0 8px', color: '#E8C27A', fontFamily: 'var(--font-family-mono)' },
                                            children: "@"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenRefImg,
                                            title: "附带参考图",
                                            className: "ag-tool-btn",
                                            style: { height: 28, padding: '0 8px' },
                                            children: "参考图"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenModelConfig,
                                            title: "模型配置",
                                            className: "ag-tool-btn",
                                            style: { height: 28, padding: '0 9px' },
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { children: modelLabel || "Auto" }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 10, color: '#737373' }, children: "▾" }, void 0, false)
                                            ]
                                        }, void 0, true),
                                        /*#__PURE__*/ jsxDEV("input", {
                                            type: "text",
                                            value: input,
                                            onChange: function(e) {
                                                var val = e.target.value;
                                                onInput(val);
                                                if (val.endsWith('@')) onOpenMention();
                                            },
                                            onKeyDown: function(e) {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    onSend();
                                                }
                                            },
                                            placeholder: "继续微调，例如“把纹理权重调到 85%”或键入 @ 替换扫描资产……",
                                            className: "ag-inline-input"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onSend,
                                            disabled: genStatus === 'running',
                                            className: btnPrimary + " h-7 px-3.5",
                                            style: typography_typeStyle('caption'),
                                            children: genStatus === 'running' ? "生成中…" : "发送"
                                        }, void 0, false)
                                    ]
                                }, void 0, true)
                            ]
                        }, void 0, true)
                    }, void 0, false)
                ]
            }, void 0, true),
            /*#__PURE__*/ jsxDEV("aside", {
                className: "ag-rail",
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-rail-head",
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { className: "ag-rail-title", children: "当前工作流配方" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: onSwitchCanvas,
                                className: "ag-rail-link",
                                children: "展开节点 →"
                            }, void 0, false)
                        ]
                    }, void 0, true),
                    assetA && /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-recipe-card",
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-recipe-top",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { children: "几何基底 (A)" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: Object.assign({}, typography_typeStyle('mono'), { color: '#E8C27A' }), children: geo + "%" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-recipe-row",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-rag-sw", style: { width: 24, height: 24, background: agentSwatchBg(assetA) } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-rag-name", children: assetA.name }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-track",
                                children: /*#__PURE__*/ jsxDEV("div", { style: { height: '100%', background: '#E8C27A', width: geo + "%" } }, void 0, false)
                            }, void 0, false)
                        ]
                    }, void 0, true),
                    assetB && /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-recipe-card",
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-recipe-top",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { children: "材质基底 (B)" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: Object.assign({}, typography_typeStyle('mono'), { color: '#C7D7F2' }), children: tex + "%" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-recipe-row",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-rag-sw", style: { width: 24, height: 24, background: agentSwatchBg(assetB) } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-rag-name", children: assetB.name }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-track",
                                children: /*#__PURE__*/ jsxDEV("div", { style: { height: '100%', background: '#C7D7F2', width: tex + "%" } }, void 0, false)
                            }, void 0, false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8 },
                        children: [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: onOpenResult,
                                className: btnSecondary + " h-8 w-full justify-center",
                                style: typography_typeStyle('caption'),
                                children: "全屏对比 / 导出资产"
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: onResetSession,
                                style: { height: 28, width: '100%', borderRadius: 6, fontSize: 12, color: '#737373' },
                                children: "+ 新建工坊对话"
                            }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, void 0, true)
        ]
    }, void 0, true);
}

function CanvasAgentDock(props) {
    var open = props.open,
        onToggle = props.onToggle,
        messages = props.messages,
        input = props.input,
        onInput = props.onInput,
        attachments = props.attachments,
        onRemoveAttachment = props.onRemoveAttachment,
        onOpenMention = props.onOpenMention,
        onOpenRefImg = props.onOpenRefImg,
        onSend = props.onSend,
        genStatus = props.genStatus,
        modelLabel = props.modelLabel,
        onOpenModelConfig = props.onOpenModelConfig;

    var scrollRef = (0, react.useRef)(null);
    (0, react.useEffect)(function() {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages.length]);

    if (!open) {
        return /*#__PURE__*/ jsxDEV("div", {
            style: { width: 36, flexShrink: 0, background: '#111111', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 10 },
            children: /*#__PURE__*/ jsxDEV("button", {
                type: "button",
                onClick: onToggle,
                title: "展开对话框",
                style: { writingMode: 'vertical-rl', padding: '8px 4px', fontSize: 12, color: '#A1A1A1', letterSpacing: '0.1em' },
                children: "对话"
            }, void 0, false)
        }, void 0, false);
    }

    // Group user turns with their paired agent result for crisp prompt+asset history
    var turns = [];
    for (var i = 0; i < messages.length; i++) {
        if (messages[i].role === 'user') {
            var next = messages[i + 1] && messages[i + 1].role === 'agent' ? messages[i + 1] : null;
            turns.push({ user: messages[i], agent: next });
        }
    }

    return /*#__PURE__*/ jsxDEV("aside", {
        className: "ag-dock",
        "aria-label": "对话",
        children: [
            /*#__PURE__*/ jsxDEV("button", {
                type: "button",
                onClick: onToggle,
                title: "收起对话框",
                className: "ag-dock-collapse",
                children: "›"
            }, void 0, false),
            /*#__PURE__*/ jsxDEV("div", {
                ref: scrollRef,
                className: "ag-dock-body",
                style: { paddingTop: 14 },
                children: turns.length === 0 ? /*#__PURE__*/ jsxDEV("div", {
                    className: "ag-dock-empty",
                    children: [
                        /*#__PURE__*/ jsxDEV("div", { style: { color: '#A1A1A1', marginBottom: 4 }, children: "历史 Prompt 与引用资产将显示在这里" }, void 0, false),
                        /*#__PURE__*/ jsxDEV("div", { children: "在下方输入描述或键入 @ 引用扫描库资产，将自动同步左侧节点。" }, void 0, false)
                    ]
                }, void 0, true) : turns.map(function(t, idx) {
                    var refAssets = (t.user.attachments || []).filter(function(x) { return x.type === 'asset'; }).map(function(x) { return assetCatalog_getAssetById(x.id); }).filter(Boolean);
                    var refImgs = (t.user.attachments || []).filter(function(x) { return x.type !== 'asset'; });
                    if (refAssets.length === 0 && t.agent) {
                        var aA = t.agent.assetAId ? assetCatalog_getAssetById(t.agent.assetAId) : null;
                        var aB = t.agent.assetBId ? assetCatalog_getAssetById(t.agent.assetBId) : null;
                        if (aA) refAssets.push(aA);
                        if (aB) refAssets.push(aB);
                    }
                    return /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-dock-item",
                        children: [
                            /*#__PURE__*/ jsxDEV("div", { className: "ag-dock-prompt", children: t.user.text }, void 0, false),
                            (refAssets.length > 0 || refImgs.length > 0) && /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-chips",
                                style: { marginBottom: 0 },
                                children: [
                                    refAssets.map(function(a) {
                                        return /*#__PURE__*/ jsxDEV("span", {
                                            className: "ag-chip is-asset",
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { className: "ag-chip-sw", style: { background: agentSwatchBg(a) } }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: '@' + a.name }, void 0, false)
                                            ]
                                        }, a.id, true);
                                    }),
                                    refImgs.map(function(im, j) {
                                        return /*#__PURE__*/ jsxDEV("span", {
                                            className: "ag-chip",
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { className: "ag-chip-sw", style: { background: im.tint || '#555' } }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { children: im.name }, void 0, false)
                                            ]
                                        }, 'im-' + j, true);
                                    })
                                ]
                            }, void 0, true),
                            t.agent && /*#__PURE__*/ jsxDEV("div", {
                                className: "ag-dock-meta",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { color: '#C7D7F2', fontFamily: 'var(--font-family-mono)', fontSize: 11 }, children: "几何 " + t.agent.geo + "% · 纹理 " + t.agent.tex + "%" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: { color: '#4ADE80', fontSize: 11 }, children: "已同步节点" }, void 0, false)
                                ]
                            }, void 0, true)
                        ]
                    }, idx, true);
                })
            }, void 0, false),
            /*#__PURE__*/ jsxDEV("div", {
                className: "ag-dock-composer",
                children: /*#__PURE__*/ jsxDEV("div", {
                    className: "ag-dock-box",
                    children: [
                        attachments.length > 0 && /*#__PURE__*/ jsxDEV("div", {
                            className: "ag-chips",
                            children: attachments.map(function(att, idx) {
                                var a = att.type === 'asset' ? assetCatalog_getAssetById(att.id) : null;
                                return /*#__PURE__*/ jsxDEV("span", {
                                    className: "ag-chip" + (a ? " is-asset" : ""),
                                    children: [
                                        /*#__PURE__*/ jsxDEV("span", { className: "ag-chip-sw", style: { background: a ? agentSwatchBg(a) : (att.tint || '#555') } }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("span", { children: a ? '@' + a.name : att.name }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: function() { onRemoveAttachment(idx); },
                                            className: "ag-chip-x",
                                            children: "×"
                                        }, void 0, false)
                                    ]
                                }, idx, true);
                            })
                        }, void 0, false),
                        /*#__PURE__*/ jsxDEV("textarea", {
                            rows: 2,
                            value: input,
                            onChange: function(e) {
                                var val = e.target.value;
                                onInput(val);
                                if (val.endsWith('@')) onOpenMention();
                            },
                            onKeyDown: function(e) {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    onSend();
                                }
                            },
                            placeholder: "输入指令微调节点，或 @ 引用资产……",
                            className: "ag-dock-textarea"
                        }, void 0, false),
                        /*#__PURE__*/ jsxDEV("div", {
                            className: "ag-dock-actions",
                            children: [
                                /*#__PURE__*/ jsxDEV("div", {
                                    style: { display: 'flex', alignItems: 'center', gap: 6 },
                                    children: [
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenMention,
                                            title: "引用扫描库资产 (@)",
                                            className: "ag-tool-btn",
                                            style: { height: 26, padding: '0 8px', color: '#E8C27A', fontFamily: 'var(--font-family-mono)' },
                                            children: "@"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenRefImg,
                                            title: "附带参考图",
                                            className: "ag-tool-btn",
                                            style: { height: 26, padding: '0 8px' },
                                            children: "参考图"
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("button", {
                                            type: "button",
                                            onClick: onOpenModelConfig,
                                            title: "选择模型",
                                            className: "ag-tool-btn",
                                            style: { height: 26, padding: '0 8px' },
                                            children: [
                                                /*#__PURE__*/ jsxDEV("span", { style: { maxWidth: 74, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: modelLabel || "模型" }, void 0, false),
                                                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 10, color: '#737373' }, children: "▾" }, void 0, false)
                                            ]
                                        }, void 0, true)
                                    ]
                                }, void 0, true),
                                /*#__PURE__*/ jsxDEV("button", {
                                    type: "button",
                                    onClick: onSend,
                                    disabled: genStatus === 'running',
                                    className: btnPrimary + " h-7 px-3",
                                    style: typography_typeStyle('caption'),
                                    children: genStatus === 'running' ? "生成中…" : "发送"
                                }, void 0, false)
                            ]
                        }, void 0, true)
                    ]
                }, void 0, true)
            }, void 0, false)
        ]
    }, void 0, true);
}

function AgentRefImgModal(props) {
    var onSelect = props.onSelect, onClose = props.onClose;
    return /*#__PURE__*/ jsxDEV(Modal, {
        titleId: "agent-refimg-title",
        onClose: onClose,
        width: 480,
        children: [
            /*#__PURE__*/ jsxDEV(ModalHeader, {
                id: "agent-refimg-title",
                title: "添加参考图",
                onClose: onClose
            }, void 0, false),
            /*#__PURE__*/ jsxDEV("div", {
                style: { display: 'flex', flexDirection: 'column', gap: 14, padding: 20 },
                children: [
                    /*#__PURE__*/ jsxDEV("label", {
                        style: { display: 'flex', cursor: 'pointer', alignItems: 'center', justifyContent: 'center', borderRadius: 8, border: '1px dashed #3A3A3A', background: '#111111', padding: '22px 16px', textAlign: 'center', fontSize: 13, color: '#A1A1A1' },
                        children: [
                            /*#__PURE__*/ jsxDEV("input", {
                                type: "file",
                                accept: "image/*",
                                style: { display: 'none' },
                                onChange: function(e) {
                                    var f = e.target.files && e.target.files[0];
                                    if (f) onSelect({ name: f.name, tint: '#666' });
                                }
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("span", { children: "点击上传本地参考图，或选用下方示例" }, void 0, false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 },
                        children: AGENT_REF_PRESETS.map(function(p) {
                            return /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onSelect({ name: p.name, tint: p.tint }); },
                                style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, borderRadius: 8, border: '1px solid #2A2A2A', background: '#161616', padding: 12, fontSize: 12, color: '#A1A1A1' },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { width: 48, height: 48, borderRadius: 6, background: p.tint } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: p.name }, void 0, false)
                                ]
                            }, p.id, true);
                        })
                    }, void 0, false)
                ]
            }, void 0, true)
        ]
    }, void 0, true);
}
/* === END PBRMAX WORKSHOP AGENT INTEGRATION === */
"""


WORKSHOP_MODEL_JS = r"""
/* === PBRMAX WORKSHOP 3D MODEL (the generation API) ===
   「生成 3D」 with pictures on the canvas asks the local API for a model (server/index.mjs, POST /api/gen3d)
   and draws what comes back. Until 2026-12-21 every generation in the workshop was simulated. */

// The views a model can be made from, as Mind Palace names them.
var pbrmaxViews = ['front', 'left', 'right', 'back', 'top', 'bottom'];

// What the page says while a model is being made, and whether one is. Read by the generate node and by
// the viewport wherever they sit in the tree, so that it need not be passed down through every layer.
var PBRMAX_3D_NOTE = (function () {
    var text = '';
    var running = false;
    var listeners = [];
    var notify = function () { listeners.slice().forEach(function (fn) { fn(); }); };
    return {
        text: function () { return text; },
        running: function () { return running; },
        set: function (next) { if (next === text) return; text = next; notify(); },
        start: function () { running = true; text = '正在提交…'; notify(); },
        end: function () { running = false; text = ''; notify(); },
        fail: function (why) { running = false; text = why; notify(); },
        subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (other) { return other !== fn; }); }; }
    };
})();
function use3DNote() { return (0, react.useSyncExternalStore)(PBRMAX_3D_NOTE.subscribe, PBRMAX_3D_NOTE.text); }
function use3DRunning() { return (0, react.useSyncExternalStore)(PBRMAX_3D_NOTE.subscribe, PBRMAX_3D_NOTE.running); }

// The words of a model being made: what the service says of its job, in the order of a model's work.
function pbrmaxStageText(job) {
    var percent = Math.round(job.progress || 0) + '%';
    if (job.stage === 'shape') return (job.progress < 25 ? '正在理解形状… ' : '正在搭建模型… ') + percent;
    if (job.stage === 'texture') return '正在铺上材质… ' + percent;
    return '排队中…';
}
function pbrmaxSizeText(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
// What the side panel of a result lists for a model the API made.
function pbrmaxModelRows(model) {
    return [
        ['面数', model.stats && model.stats.triangles ? String(model.stats.triangles) : '—'],
        ['文件', String(model.format || 'glb').toUpperCase() + ' · ' + pbrmaxSizeText(model.bytes || 0)],
        ['出自', model.provider === 'placeholder' ? '生成接口 · 占位模型（真正的模型还没有接）' : '生成接口']
    ];
}

// The service's words in the viewport while a model is being made.
function GenNoteText(param) {
    var note = use3DNote();
    return note || param.fallback;
}
// Stops the model being made. Shown only while there is one.
function GenNoteStop() {
    var running = use3DRunning();
    if (!running) return null;
    return /*#__PURE__*/ jsxDEV("button", {
        type: "button",
        "data-viewport-ui": true,
        onClick: function onClick() { if (window.__PBRMAX_3D_STOP) window.__PBRMAX_3D_STOP(); },
        className: "pointer-events-auto h-7 rounded-[var(--radius-sm)] border border-[#363636] bg-[#161616] text-[12px] font-medium text-[#EDEDED] transition-colors hover:border-[#5A5A5A]",
        children: "停止，不要这个模型了"
    }, void 0, false);
}

// Draws a model the API made, as a model: WebGL, with the lighting of the shared viewer.
//   param: { model, thumb (small, and turning by itself), rotation (degrees), zoom, channel, wire, filter, reducedMotion }
// The canvas says how it is in its attributes: data-model-ready once drawn, data-model-grown once it has
// grown into place, data-model-error when the file could not be read.
var PBRMAX_CHANNELS = { pbr: 0, albedo: 1, roughness: 2, normal: 3, ao: 4 };
function ApiModelStage(param) {
    var model = param.model, thumb = Boolean(param.thumb);
    var ref = (0, react.useRef)(null);
    var mounted = (0, react.useRef)(null);
    var latest = (0, react.useRef)(param);
    latest.current = param;
    (0, react.useEffect)(function () {
        var el = ref.current;
        if (!el || !window.PBRMAX_MODEL || !window.PBRMAX_VIEWER || !window.PBRMAX_VIEWER.mountModel) return;
        var canvas = document.createElement('canvas');
        canvas.className = 'absolute inset-0 h-full w-full';
        canvas.setAttribute('data-model-stage', model.model_url);
        el.appendChild(canvas);
        var state = { gone: false, frame: 0 };
        window.PBRMAX_MODEL.load(model.model_url).then(function (loaded) {
            if (state.gone) return;
            var viewer = state.viewer = mounted.current = window.PBRMAX_VIEWER.mountModel(canvas, {
                parts: loaded.parts,
                autoRotate: thumb,
                speed: 0.014,
                onReady: function () { canvas.setAttribute('data-model-ready', '1'); }
            });
            if (!viewer) { canvas.setAttribute('data-model-ready', 'none'); return; }
            var now = latest.current;
            viewer.setChannel(PBRMAX_CHANNELS[now.channel] || 0);
            viewer.setWire(Boolean(now.wire));
            viewer.setYaw((now.rotation || 0) * Math.PI / 180);
            if (thumb || now.reducedMotion) return;
            // The picture grows into a model: a wireframe, then a white model, then its surface swept on from below.
            var started = performance.now(), total = 4200;
            var tick = function () {
                if (state.gone) return;
                var t = Math.min(1, (performance.now() - started) / total);
                if (t < 0.28) viewer.setProgress('wire', 0);
                else if (t < 0.55) viewer.setProgress('clay', 0);
                else viewer.setProgress('paint', (t - 0.55) / 0.45);
                if (t < 1) state.frame = requestAnimationFrame(tick);
                else {
                    viewer.setProgress('final', 1);
                    canvas.setAttribute('data-model-grown', '1');
                }
            };
            tick();
        }, function (err) {
            canvas.setAttribute('data-model-error', String(err && err.message ? err.message : err));
        });
        return function () {
            state.gone = true;
            cancelAnimationFrame(state.frame);
            if (state.viewer) state.viewer.dispose();
            mounted.current = null;
            if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        };
    }, [model.model_url]);
    (0, react.useEffect)(function () { if (mounted.current) mounted.current.setYaw((param.rotation || 0) * Math.PI / 180); }, [param.rotation, model.model_url]);
    (0, react.useEffect)(function () { if (mounted.current) mounted.current.setChannel(PBRMAX_CHANNELS[param.channel] || 0); }, [param.channel, model.model_url]);
    (0, react.useEffect)(function () { if (mounted.current) mounted.current.setWire(Boolean(param.wire)); }, [param.wire, model.model_url]);
    return /*#__PURE__*/ jsxDEV("div", {
        ref: ref,
        className: "absolute inset-0 pointer-events-none",
        style: { transform: 'scale(' + (param.zoom || 1) + ')', filter: param.filter || 'none' },
        children: thumb ? null : /*#__PURE__*/ jsxDEV("div", {
            "aria-hidden": true,
            style: { position: 'absolute', left: '50%', bottom: '15%', width: '46%', height: '6%', transform: 'translateX(-50%)', borderRadius: '50%', background: 'rgba(0,0,0,0.55)', filter: 'blur(12px)' }
        }, void 0, false)
    }, void 0, false);
}

// The stage of the viewport: the model the API made where there is one; the stand-in of two materials otherwise.
function PbrmaxStage(param) {
    var made = param.generated;
    if (!made) return /*#__PURE__*/ jsxDEV(ModelStage, param, void 0, false);
    return /*#__PURE__*/ jsxDEV(react.Fragment, {
        children: [
            /*#__PURE__*/ jsxDEV(ModelStage, viewport_object_spread_props(viewport_object_spread({}, param), { model: null }), void 0, false),
            /*#__PURE__*/ jsxDEV(ApiModelStage, {
                model: made,
                rotation: param.rotation,
                zoom: param.zoom,
                channel: param.channel,
                wire: param.wire,
                filter: ENV_LIGHT[param.env].filter,
                reducedMotion: param.reducedMotion
            }, void 0, false)
        ]
    }, void 0, true);
}

// What there is on the canvas to make a model from: a promise of { name, body } for PBRMAX_GEN.generate3D,
// or of null when the canvas has no picture (two library assets alone keep the simulation).
//   An image node that carries views (handed over by Mind Palace) gives them by name, each by the
//   address the service can read itself; any other picture goes without a name, as the service can read
//   it or read in as it is.
function pbrmaxModelInputs(nodes) {
    var gen = window.PBRMAX_GEN;
    if (!gen || !gen.generate3D) return Promise.resolve(null);
    var views = {}, unnamed = [], words = [], read = [], pictures = 0;
    nodes.forEach(function (node) {
        if (node.type === 'text' && node.promptText && !node.handoff) words.push(String(node.promptText));
        if (node.type !== 'image' || !node.imageUrl) return;
        var own = Array.isArray(node.views) && node.views.length ? node.views : null;
        (own ? own.map(function (view) { return view.url; }) : [node.imageUrl]).forEach(function (src, at) {
            pictures += 1;
            if (/^data:/i.test(src)) { unnamed.push(src); return; }
            var address = gen.pictureAddress(src);
            if (address) {
                if (own && own[at] && pbrmaxViews.indexOf(own[at].name) !== -1) views[own[at].name] = address;
                else unnamed.push(address);
                return;
            }
            // A picture from somewhere else: read in here, and sent as it is.
            read.push(fetch(src).then(function (response) {
                if (!response.ok) throw new Error('参考图读取失败');
                return response.blob();
            }).then(function (blob) {
                return new Promise(function (resolve, reject) {
                    var reader = new FileReader();
                    reader.onload = function () { resolve(String(reader.result)); };
                    reader.onerror = function () { reject(new Error('参考图读取失败')); };
                    reader.readAsDataURL(blob);
                });
            }));
        });
        if (node.prompt) words.unshift(String(node.prompt));
    });
    if (!pictures) return Promise.resolve(null);
    return Promise.all(read).then(function (readIn) {
        var body = { prompt: words.join('\n').slice(0, 1000) };
        var named = Object.keys(views);
        var loose = unnamed.concat(readIn).slice(0, 5);
        if (named.length) body.views = views;
        if (loose.length) body.images = loose;
        var head = (words[0] || '').split(/[，,。；;、\n]/)[0].trim().slice(0, 18);
        return { name: head || '由参考图生成 3D', body: body };
    }, function () {
        throw new Error('参考图读取失败，请重试');
    });
}
"""

def bust_local_assets(html: str) -> str:
    """Version every local script and style by a hash of its own content.

    The pages carry fixed numbers (catalog.js?v=2, ui_tokens.css?v=1 ...). A browser may reuse such a copy for
    hours after a rebuild — a preview tab kept running old scripts and old image paths that way — so each build
    stamps the real content instead: the URL changes exactly when the file does.
    """
    def repl(m: "re.Match") -> str:
        path = ROOT / m.group(1)
        if not path.is_file():
            return m.group(0)
        return f"{m.group(1)}?v={hashlib.sha1(path.read_bytes()).hexdigest()[:10]}"

    return re.sub(r"([A-Za-z0-9_\-./]+\.(?:js|css))\?v=[0-9a-zA-Z]+", repl, html)


# ---- palette of 工坊, 创作者工作室 and 创作者计划 ----------------------------------------------------------------
# The user, 2026-12-21 ("把旧配色全部统一"): 工坊 and 创作者工作室 are compiled React frames that carry the first version's
# design tokens — a gold accent (#E8C27A), a pale blue and a lavender for the tiers, a dozen near-black greys, a ring
# around every card — and 创作者计划 was hand-written with the same gold. unify_palette() rewrites that palette to the
# grayscale kit (pbrmax_ui_tokens.css) by role — text, surface, line — when this file is built, so the generated bundles
# stay as they were. Whatever is not UI chrome is left alone: the workshop's placeholder artwork (material swatches, the
# viewport backdrop) and picture colours; status red and green become the kit's own danger and success.

# old value → kit expression, per role
_PALETTE_TEXT = {
    "FFFFFF": "var(--ui-text-1)", "EFEFEF": "var(--ui-text-2)", "EDEDED": "var(--ui-text-2)", "E5E7EB": "var(--ui-text-2)",
    "D4D4D4": "var(--ui-text-3)", "D9D4CC": "var(--ui-text-3)",
    "C6C6C6": "var(--ui-text-4)", "C4C5D9": "var(--ui-text-4)",
    "A1A1A1": "var(--ui-text-secondary)", "9CA3AF": "var(--ui-text-secondary)", "8E8B87": "var(--ui-text-secondary)",
    "8F8F8C": "var(--ui-text-secondary)",
    "8A8A8A": "var(--ui-text-muted)", "7A7A7A": "var(--ui-text-muted)", "7C7A76": "var(--ui-text-muted)",
    "737373": "var(--ui-text-muted)", "686868": "var(--ui-text-muted)", "666666": "var(--ui-text-muted)",
    "5C5C5C": "var(--ui-text-disabled)", "555555": "var(--ui-text-disabled)", "4D4F52": "var(--ui-text-disabled)",
    "484848": "var(--ui-text-disabled)", "444444": "var(--ui-text-disabled)",
    "0A0A0A": "var(--ui-bg)", "080808": "var(--ui-bg)", "111111": "var(--ui-bg)", "000000": "var(--ui-bg)",
}
_PALETTE_SURFACE = {
    "000000": "var(--ui-bg)", "080808": "var(--ui-bg)", "0A0A0A": "var(--ui-bg)",
    "0C0C0C": "var(--ui-surface)", "0C0C0D": "var(--ui-surface)", "0D0D0D": "var(--ui-surface)", "0E0E0E": "var(--ui-surface)",
    "0F0F0F": "var(--ui-surface)", "101010": "var(--ui-surface)", "111111": "var(--ui-surface)", "121212": "var(--ui-surface)",
    "141414": "var(--ui-surface)", "151515": "var(--ui-surface)", "161616": "var(--ui-surface)",
    "191919": "var(--ui-surface-hover)", "1A1A1A": "var(--ui-surface-hover)", "1C1C1C": "var(--ui-surface-hover)",
    "1E1E1E": "var(--ui-surface-hover)",
    "222222": "var(--ui-surface-raised)", "242424": "var(--ui-surface-raised)", "262626": "var(--ui-surface-raised)",
    "282A2C": "var(--ui-surface-raised)",
    "2A2A2A": "var(--ui-surface-floating)", "2B2B2B": "var(--ui-surface-floating)", "2E2E2E": "var(--ui-surface-floating)",
    "303031": "var(--ui-surface-floating)", "363636": "var(--ui-surface-floating)", "3A3A3A": "var(--ui-surface-floating)",
    "3C4043": "var(--ui-surface-floating)",
    "484848": "var(--grey-7)", "4A4A4A": "var(--grey-7)", "555555": "var(--grey-7)", "5C5C5C": "var(--grey-7)",
    "5F6368": "var(--grey-7)",
    "666666": "var(--grey-8)", "686868": "var(--grey-8)", "737373": "var(--grey-8)", "7A7A7A": "var(--grey-8)",
    "8A8A8A": "var(--grey-8)", "80868B": "var(--grey-8)",
    "A1A1A1": "var(--ui-text-1)", "C6C6C6": "var(--ui-text-1)", "EDEDED": "var(--ui-text-1)", "EFEFEF": "var(--ui-text-1)",
    "FFFFFF": "var(--ui-text-1)",
}
_PALETTE_LINE = {
    "1A1A1A": "var(--ui-outline-subtle)", "1C1C1C": "var(--ui-outline-subtle)", "1E1E1E": "var(--ui-outline-subtle)",
    "1F1F1F": "var(--ui-outline-subtle)", "222222": "var(--ui-outline-subtle)", "242424": "var(--ui-outline-subtle)",
    "262626": "var(--ui-outline-subtle)", "282A2C": "var(--ui-outline-subtle)",
    "2A2A2A": "var(--ui-outline)", "2B2B2B": "var(--ui-outline)", "2E2E2E": "var(--ui-outline)", "303031": "var(--ui-outline)",
    "363636": "var(--ui-outline)",
    "3A3A3A": "var(--ui-outline-strong)", "3C4043": "var(--ui-outline-strong)", "444444": "var(--ui-outline-strong)",
    "484848": "var(--ui-outline-strong)", "4A4A4A": "var(--ui-outline-strong)", "555555": "var(--ui-outline-strong)",
    "737373": "var(--ui-text-muted)", "7A7A7A": "var(--ui-text-muted)", "8A8A8A": "var(--ui-text-muted)",
    "A1A1A1": "var(--ui-text-muted)",
    "FFFFFF": "var(--ui-text-1)", "EDEDED": "var(--ui-text-1)", "E5E7EB": "var(--ui-text-1)", "C6C6C6": "var(--ui-text-1)",
}
_ACCENTS = {"E8C27A", "F0D196", "C7D7F2", "9DB8D9", "B9A6E0", "8080FF", "3B82F6"}          # gold, pale blue, lavender → white
_STATUS = {"F87171": "FE6E6E", "EF4444": "FE6E6E", "4ADE80": "78D390"}                    # old red / green → danger / success
_TINTS = (0.05, 0.10, 0.15, 0.25, 0.50)                                                    # the kit's white tints

# tokens of the frames' own block whose value is a line, a ring or a shadow rather than one colour: stated outright.
# No divider lines and flat cards are the user's rules of 2026-12-21, the same ones the 资产库 page follows.
_KIT_TOKENS = {
    "--hairline": "0 solid transparent",
    "--split-divider": "0 solid transparent",
    "--card-shadow": "none",
    "--card-shadow-hover": "none",
    "--material-card": "none",
    "--card-inner-highlight": "none",
    "--node-shadow": "0 4px 12px -4px rgba(0, 0, 0, 0.5)",
    "--node-shadow-selected": "0 0 0 1px var(--ui-text-1), 0 0 0 4px var(--ui-tint-15), 0 8px 24px -8px rgba(0, 0, 0, 0.6)",
    "--node-header": "var(--ui-surface-hover)",
    "--overlay-shadow": "0 0 0 1px var(--ui-outline-subtle), 0 24px 64px -16px rgba(0, 0, 0, 0.8)",
    "--viewport-toolbar-shadow": "0 0 0 1px var(--ui-outline-subtle), 0 4px 12px -4px rgba(0, 0, 0, 0.5)",
    "--focus-shadow": "0 0 0 2px var(--ui-bg), 0 0 0 4px var(--ui-outline-strong)",
}
_PICTURE_TOKENS = ("--viewport-field", "--viewport-floor")       # the 3D viewport's own backdrop: a picture, not chrome
_KIT_ALIASES = {"--bg", "--surface", "--elevated", "--hover", "--b-sub", "--b-def", "--b-str", "--t1", "--t2", "--t3",
                "--canvas", "--tonal", "--tonal-2", "--tonal-hover", "--hairline-strong"}   # named by the kit itself, which wins anyway
_TIER_COLOURS = re.compile(r"var TIER_COLOR = \{\s*scan: '#E8C27A',\s*community: '#9DB8D9',\s*generated: '#B9A6E0'\s*\};")
                                                                                    # the tiers keep three steps, in lightness instead of hue
_TIER_KIT = "var TIER_COLOR = { scan: 'var(--ui-text-1)', community: 'var(--ui-text-4)', generated: 'var(--ui-text-2)' };"
_TILE_RIM = re.compile(r",?\s*boxShadow:\s*([\"'])inset 0 0 0 1px (?:#1F1F1F|rgba\(255,\s*255,\s*255,\s*0\.0\d\))\1")   # a picture tile's 1px rim

_ROLE_PROPS = {
    "text": ("color", "fill", "stroke", "caret-color", "caretColor", "-webkit-text-fill-color", "text-decoration-color",
             "textDecorationColor"),
    "surface": ("background", "background-color", "backgroundColor", "background-image", "backgroundImage"),
    "line": ("border", "border-color", "borderColor", "border-top", "border-right", "border-bottom", "border-left",
             "borderTop", "borderRight", "borderBottom", "borderLeft", "borderTopColor", "borderBottomColor",
             "borderLeftColor", "borderRightColor", "outline", "outline-color", "outlineColor", "column-rule",
             "box-shadow", "text-shadow", "boxShadow", "textShadow"),
}
_ROLE_OF_PROP = {p: r for r, ps in _ROLE_PROPS.items() for p in ps}
_COLOUR = re.compile(r"#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|"
                     r"rgba?\(\s*[\d.]+\s*[, ]\s*[\d.]+\s*[, ]\s*[\d.]+\s*(?:[,/]\s*[^)]+)?\)")
_CSS_DECL = re.compile(r"(?<![\w-])([a-zA-Z0-9-]+)\s*:\s*([^;{}\"'`\n]*?(?:#[0-9a-fA-F]{3,8}\b|rgba?\()[^;{}\"'`\n]*?)(?=\s*(?:;|\"))")
_JS_DECL = re.compile(r"(?<![\w-])([A-Za-z0-9-]+)\s*:\s*([\"'])((?:(?!\2)[^\\\n])*?(?:#[0-9a-fA-F]{3,8}\b|rgba?\()(?:(?!\2)[^\\\n])*)\2")
_MIRROR = re.compile(r"\"([A-Za-z0-9-]+)\"\s*:\s*\"([^\"]*(?:#[0-9a-fA-F]{3,8}\b|rgba?\()[^\"]*)\"")
_QUOTED_COLOUR = re.compile(r"([\"'])(#[0-9a-fA-F]{3,6}|rgba?\([^()]*\))\1")     # one quoted colour: #EDEDED or rgba(…)
_LUM_STEPS = {     # a grey of the old palette that is not listed above: the kit step of the same lightness
    "text": ((60, "var(--ui-bg)"), (100, "var(--ui-text-disabled)"), (140, "var(--ui-text-muted)"),
             (175, "var(--ui-text-secondary)"), (195, "var(--ui-text-4)"), (215, "var(--ui-text-3)"), (240, "var(--ui-text-2)"),
             (999, "var(--ui-text-1)")),
    "surface": ((20, "var(--ui-bg)"), (24, "var(--ui-surface)"), (31, "var(--ui-surface-hover)"),
                (44, "var(--ui-surface-raised)"), (75, "var(--ui-surface-floating)"), (140, "var(--grey-7)"),
                (190, "var(--grey-8)"), (999, "var(--ui-text-1)")),
    "line": ((40, "var(--ui-outline-subtle)"), (57, "var(--ui-outline)"), (95, "var(--ui-outline-strong)"),
             (190, "var(--ui-text-muted)"), (999, "var(--ui-text-1)")),
}


def _rgb(h):
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _lum(h):
    r, g, b = _rgb(h)
    return (r * 299 + g * 587 + b * 114) / 1000


def _sat(h):
    r, g, b = _rgb(h)
    return 0 if max(r, g, b) == 0 else (max(r, g, b) - min(r, g, b)) / max(r, g, b)


def _num(a):
    return ("%.2f" % a).rstrip("0").rstrip(".")


_KIT_TRIPLETS = {"FFFFFF": "0 0% 100%", "C4C7C5": "0 0% 77%", "F1F3F4": "0 0% 95%", "78D390": "133 56% 68%", "FE6E6E": "0 99% 71%"}


def _triplet(name):
    """the frames also keep their colours as H S% L% triplets (--color-tier-scan: 39.27 70.51% 69.41%), read with hsl();
    the tinted ones become the kit's colour in the same notation, the grey ones are already neutral"""
    n = name.lower().removeprefix("--color-")
    fam = ("78D390" if n.startswith("success") else "FE6E6E" if n.startswith("danger")
           else "C4C7C5" if n.startswith("tier-community") else "F1F3F4" if n.startswith("tier-generated")
           else "FFFFFF" if n.startswith(("accent", "tier-scan", "focus-ring", "focusRing", "highlight", "wireframe")) else None)
    return _KIT_TRIPLETS.get(fam) if fam else None


def _parse(token):
    """a colour token → (six hex digits, alpha)"""
    t = token.strip().lower()
    if t.startswith("#"):
        h = t[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        return h[:6].upper(), (int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0)
    n = [float(x) for x in re.findall(r"[\d.]+", t)]
    return "%02X%02X%02X" % tuple(int(round(v)) for v in n[:3]), (n[3] if len(n) > 3 else 1.0)


def _kit(role, token):
    """the kit expression for one colour token; None when it is not the old palette"""
    h, a = _parse(token)
    fam = _STATUS.get(h, "FFFFFF" if h in _ACCENTS else h)
    if h == "4B5563":                                          # tailwind gray-600: a muted text
        return "var(--ui-text-muted)"
    if a < 0.999:
        if fam == "FFFFFF":
            return "var(--ui-tint-%02d)" % round(min(_TINTS, key=lambda t: abs(t - a)) * 100)
        if fam in ("FE6E6E", "78D390"):
            return "rgba(%d, %d, %d, %s)" % (_rgb(fam) + (_num(a),))
        return ("rgba(0, 0, 0, %s)" if _lum(h) < 96 else "rgba(255, 255, 255, %s)") % _num(a)
    table = {"text": _PALETTE_TEXT, "surface": _PALETTE_SURFACE, "line": _PALETTE_LINE}[role]
    if h in table:
        return table[h]
    if fam != h:
        return {"FFFFFF": "var(--ui-text-1)", "FE6E6E": "var(--ui-danger)", "78D390": "var(--ui-success)"}[fam]
    if _sat(h) <= 0.30:                                        # another near-grey of the same palette
        return next(kit for top, kit in _LUM_STEPS[role] if _lum(h) < top)
    return None


def _role_of(prop):
    """text, surface, line or shadow — from a CSS property, or from the name of one of the frames' own tokens"""
    if prop in _ROLE_OF_PROP:
        return _ROLE_OF_PROP[prop]
    p = prop.lower()
    if p in _ROLE_OF_PROP:
        return _ROLE_OF_PROP[p]
    if not p.startswith("--") or "shadow" in p:
        return None                # not a colour property, or a token that holds a whole shadow: only the stated ones change
    if any(k in p for k in ("border", "divider", "hairline", "wire", "line", "ring")):
        return "line"
    if any(k in p for k in ("bg", "background", "surface", "overlay", "scrim", "track", "fill", "elevated", "card")):
        return "surface"
    return "text"


def _map_value(role, value, stats):
    """a declaration value with every colour of the old palette swapped for its kit expression"""
    out, last, changed = [], 0, False
    for m in _COLOUR.finditer(value):
        try:
            new = _kit(role, m.group(0))
        except (ValueError, IndexError):
            new = None
        if new is None:
            continue
        end = m.end()
        if m.group(0).lower().startswith("rgb") and "/" in m.group(0) and value[end:end + 1] == ")":
            end += 1            # rgb(237 237 237 / var(--tw-text-opacity, 1)): a compiled Tailwind colour is one value
        out.append(value[last:m.start()])
        out.append(new)
        last = end
        changed = True
        stats[role] += 1
    if not changed:
        return value
    out.append(value[last:])
    return "".join(out)


_BARE_HEX = re.compile(r"(['\"])(#[0-9a-fA-F]{6})\1")
_TRIPLET_DECL = re.compile(r"(--color-[A-Za-z0-9-]+)\s*:\s*\d+(?:\.\d+)?\s+[\d.]+%\s+[\d.]+%\s*;")      # --color-<name>: H S% L%;
_PICTURE_WORDS = ("palette", "gradient", "tint:", "hex:", "mesh", "colorStop")     # a line that draws a picture keeps its colours


def unify_palette(html):
    """one frame's content with the first version's palette rewritten to the kit; returns (content, {role: count})"""
    stats = {"text": 0, "surface": 0, "line": 0, "token": 0}
    names = {n.lower() for n in re.findall(r"--([a-zA-Z0-9-]+)\s*:", html)}     # the frame's own token names

    def stated(name):
        """the token's stated kit value, looked up under either spelling (--nodeHeader is --node-header); else None"""
        return _KIT_TOKENS.get("--" + re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", name).lower().lstrip("-"))

    def css(m):
        value = stated(m.group(1))
        if value is not None:
            stats["token"] += 1
            return m.group(1) + ":" + value
        if m.group(1).startswith(_PICTURE_TOKENS) or m.group(1) in _KIT_ALIASES:
            return m.group(0)
        role = _role_of(m.group(1))
        if role is None:
            return m.group(0)
        return m.group(1) + ":" + _map_value(role, m.group(2), stats)

    def js(m):
        role = _role_of(m.group(1))
        if role is None:
            return m.group(0)
        return m.group(1) + ":" + m.group(2) + _map_value(role, m.group(3), stats) + m.group(2)

    def mirror(m):                                       # the theme the frames also keep as JSON: "accent":"#E8C27A"
        key = m.group(1).lower().lstrip("-")
        if key not in names:
            return m.group(0)
        value = stated(key)
        if value is not None:
            stats["token"] += 1
            return '"' + m.group(1) + '":"' + value + '"'
        role = _role_of("--" + key)
        if role is None:
            return m.group(0)
        return '"' + m.group(1) + '":"' + _map_value(role, m.group(2), stats) + '"'

    def bare(m):                                          # a colour held in plain JS, bound to no CSS property
        line = out[max(0, m.start() - 220):m.start()]
        if "\n" in line:                                  # only the line the literal is on
            line = line[line.rindex("\n") + 1:]
        if any(w in line for w in _PICTURE_WORDS):
            return m.group(0)
        h = m.group(2)[1:].upper()
        new = _kit("text", m.group(2))
        if new is None and (h in _PALETTE_LINE or h in _ACCENTS):
            new = _kit("line", m.group(2))
        if new is None:
            return m.group(0)
        stats["text"] += 1
        return m.group(1) + new + m.group(1)

    def ternary(line):                                   # a colour inside an expression: border: on ? '#484848' : '#363636'
        def one(m):
            before = line[:m.start()]
            props = list(re.finditer(r"(?<![\w-])([A-Za-z-]+)\s*:\s*", before))
            if not props or re.search(r"[;{}]", before[props[-1].end():]):
                return m.group(0)
            role = _role_of(props[-1].group(1))
            new = _kit(role, m.group(2)) if role in ("text", "surface", "line") else None
            if new is None:
                return m.group(0)
            stats[role] += 1
            return m.group(1) + new + m.group(1)
        return _QUOTED_COLOUR.sub(one, line)

    def triplet(m):
        value = _triplet(m.group(1))
        if value is None:
            return m.group(0)
        stats["token"] += 1
        return m.group(1) + ":" + value + ";"

    html = _TRIPLET_DECL.sub(triplet, html)
    html, tiers = _TIER_COLOURS.subn(_TIER_KIT, html)
    stats["token"] += tiers
    html = _TILE_RIM.sub("", html)          # flat picture tiles: no 1px rim
    out = _JS_DECL.sub(js, _CSS_DECL.sub(css, html))
    out = _MIRROR.sub(mirror, out)
    out = "\n".join(ternary(line) if _QUOTED_COLOUR.search(line) else line for line in out.split("\n"))
    out = _BARE_HEX.sub(bare, out)
    return out, stats


def main():
    raw = SRC.read_text(encoding="utf-8")
    m = re.search(r"var data = (\{.*?\});\s*\n", raw, re.S)
    if not m:
        m = re.search(r"var data = (\{.*\});", raw)
    assert m, "Could not locate var data = {...} in source_original.html"

    data = json.loads(m.group(1))
    assert len(data["frames"]) == 5, f"Expected 5 frames, got {len(data['frames'])}"

    # 1. Update top nav label '工作流画布' -> '工坊' & wrap third-party 'MorphAny3D' under PBRMAX AI brand across all 5 frames
    for fr in data["frames"]:
        c = fr["content"]
        c = c.replace('label: "工作流画布"', 'label: "工坊"')
        c = c.replace('children: "工作流画布"', 'children: "工坊"')
        c = c.replace('"工作流画布"', '"工坊"')
        c = c.replace("生成 · MorphAny3D", "生成 · PBRMAX AI")
        c = c.replace("MorphAny3D 推理中", "PBRMAX AI 生成中")
        c = c.replace("MorphAny3D 正在混合源资产", "PBRMAX AI 正在混合源资产")
        c = c.replace("MorphAny3D 混合生成", "PBRMAX AI 混合生成")
        c = c.replace("经 MorphAny3D 混合生成", "经 PBRMAX AI 混合生成")
        c = c.replace("MorphAny3D", "PBRMAX AI")
        c = c.replace("AI 3D 资产平台", "AI PBR资产平台")
        fr["content"] = c

    # 1b. Inject AAA Game-Pipeline Home Page as Frame 0 (default entry) + keep Fab-style Discover as Frame 1
    HOME_AAA_PATH = (ROOT / "home_aaa.html")
    data["entryFrameIndex"] = 0
    data["frames"][0]["aliases"] = ["home", "page-1"]
    data["frames"][0]["content"] = HOME_AAA_PATH.read_text(encoding="utf-8")
    data["frames"][1]["aliases"] = [a for a in data["frames"][1]["aliases"] if a != "home"]

    disc = data["frames"][1]["content"]
    assert "</head>" in disc, "Could not find </head> in discover frame"
    disc = disc.replace("</head>", DISCOVER_STYLE_CSS + "</head>", 1)
    disc = disc.replace("加入工作流", "发给工坊创作")

    anchor_disc = "function DiscoverPage() {"
    assert anchor_disc in disc, "Could not find function DiscoverPage()"
    disc = disc.replace(anchor_disc, DISCOVER_HUB_JS + "\n" + anchor_disc, 1)

    # Add quickView & activeTopic state hooks inside DiscoverPage
    old_disc_state = "var _useState8 = source_sliced_to_array((0,react.useState)(null), 2), toastMsg = _useState8[0], setToastMsg = _useState8[1];"
    assert old_disc_state in disc, "Could not find toastMsg state in DiscoverPage"
    new_disc_state = old_disc_state + """
    var _qvSt = source_sliced_to_array((0,react.useState)('all'), 2), quickView = _qvSt[0], setQuickView = _qvSt[1];
    var _tpSt = source_sliced_to_array((0,react.useState)(null), 2), activeTopic = _tpSt[0], setActiveTopic = _tpSt[1];"""
    disc = disc.replace(old_disc_state, new_disc_state, 1)

    # Extend results filter to respect quickView ('scan'/'free') and activeTopic
    old_disc_results = """    var results = (0,react.useMemo)(function() {
        return ASSETS.filter(function(a) {
            return assetMatchesFilters(a, filters) && assetMatchesQuery(a, query) && tags.every(function(t) {
                return assetMatchesQuery(a, t);
            });
        });
    }, [
        filters,
        query,
        tags
    ]);"""
    assert old_disc_results in disc, "Could not find results memo in DiscoverPage"
    new_disc_results = """    var results = (0,react.useMemo)(function() {
        var tpObj = activeTopic ? DISCOVER_TOPICS.find(function(x) { return x.id === activeTopic; }) : null;
        return ASSETS.filter(function(a) {
            if (tpObj && !tpObj.ids.includes(a.id)) return false;
            if (!tpObj && quickView === 'scan' && a.tier !== 'scan') return false;
            if (!tpObj && quickView === 'free' && a.price !== 0) return false;
            return assetMatchesFilters(a, filters) && assetMatchesQuery(a, query) && tags.every(function(t) {
                return assetMatchesQuery(a, t);
            });
        });
    }, [
        filters,
        query,
        tags,
        quickView,
        activeTopic
    ]);"""
    disc = disc.replace(old_disc_results, new_disc_results, 1)

    # Reset quickView & activeTopic inside clearAll
    old_clear_all = """        setFilters(EMPTY_FILTERS);
        setQuery('');
        setTags([]);"""
    assert old_clear_all in disc, "Could not find clearAll body in DiscoverPage"
    disc = disc.replace(
        old_clear_all,
        """        setFilters(EMPTY_FILTERS);
        setQuery('');
        setTags([]);
        setQuickView('all');
        setActiveTopic(null);""",
        1
    )

    # Inject DiscoverExploreNav above FilterPanel in <aside>
    old_aside_fp = """                                children: /*#__PURE__*/ jsxDEV(FilterPanel, {"""
    assert old_aside_fp in disc, "Could not find FilterPanel inside <aside>"
    new_aside_fp = """                                children: [
                                    /*#__PURE__*/ jsxDEV(DiscoverExploreNav, {
                                        quickView: quickView,
                                        activeTopic: activeTopic,
                                        onSelectView: function(v) {
                                            setActiveTopic(null);
                                            setQuickView(v);
                                        },
                                        onSelectTopic: function(tid) {
                                            setQuickView('all');
                                            setActiveTopic(tid);
                                        },
                                        onGoCreator: function() {
                                            try {
                                                window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'creator_program', params: {} } }, '*');
                                            } catch (_) {}
                                        }
                                    }, "explore-nav", false),
                                    /*#__PURE__*/ jsxDEV(FilterPanel, {"""
    disc = disc.replace(old_aside_fp, new_aside_fp, 1)
    # Close the children array right after FilterPanel
    old_aside_fp_end = """                                }, void 0, false, {
                                    fileName: "/workspace/prototype/src/pages/discover/source/index.tsx",
                                    lineNumber: 143,
                                    columnNumber: 13
                                }, this)
                            }, void 0, false, {"""
    assert old_aside_fp_end in disc, "Could not find FilterPanel closing in <aside>"
    disc = disc.replace(
        old_aside_fp_end,
        """                                }, "filter-panel", false)
                                ]
                            }, void 0, true, {""",
        1
    )

    # Inject DiscoverEditorialStrip right below SearchBar in <main> (hidden when actively searching/filtering)
    old_after_sb = """                                    }, void 0, false, {
                                        fileName: "/workspace/prototype/src/pages/discover/source/index.tsx",
                                        lineNumber: 147,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "mt-4 flex min-h-9 items-center justify-between gap-4","""
    assert old_after_sb in disc, "Could not find SearchBar closing in <main>"
    new_after_sb = """                                    }, void 0, false),
                                    (!hasSearch && activeCount === 0 && (quickView === 'all' || Boolean(activeTopic))) && /*#__PURE__*/ jsxDEV(DiscoverEditorialStrip, {
                                        activeTopic: activeTopic,
                                        onSelectTopic: function(tid) {
                                            setQuickView('all');
                                            setActiveTopic(tid);
                                        },
                                        onClearTopic: function() { setActiveTopic(null); },
                                        onGoWorkshop: function() {
                                            try {
                                                window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'generate', params: {} } }, '*');
                                            } catch (_) {}
                                        },
                                        onSelectScan: function() {
                                            setActiveTopic(null);
                                            setQuickView('scan');
                                        }
                                    }, "editorial-strip", false),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "mt-4 flex min-h-9 items-center justify-between gap-4","""
    disc = disc.replace(old_after_sb, new_after_sb, 1)

    data["frames"][1]["content"] = disc

    # 2. Patch Frame 2 (generate -> 工坊)
    gen = data["frames"][2]["content"]

    # Bump canvas storage key so users immediately get the new 3-stage layout without stale localStorage
    gen = gen.replace("'pbrmax.generate.canvas.v2'", "window.PBRMAX_STORE.scopedKey('pbrmax.generate.canvas.v3')")

    # 2.0 Inject dedicated Agent CSS into <head> so all styles render crisply
    assert "</head>" in gen, "Could not find </head> in generate frame"
    gen = gen.replace("</head>", AGENT_STYLE_CSS + "</head>", 1)

    # Remove quota / 升级订阅 / MORPH_NOTE footer from SidePanel (生成历史)
    sp_foot_start_marker = """            /*#__PURE__*/ jsxDEV("div", {
                className: "shrink-0 px-4 py-4",
                style: {
                    borderTop: 'var(--hairline)'
                },"""
    sp_foot_end_marker = """        ]
    }, void 0, true, {
        fileName: "/workspace/prototype/src/pages/generate/source/panels.tsx",
        lineNumber: 90,
        columnNumber: 5
    }, this);"""
    assert sp_foot_start_marker in gen and sp_foot_end_marker in gen, "Could not find SidePanel quota footer"
    fs_i = gen.index(sp_foot_start_marker)
    fe_i = gen.index(sp_foot_end_marker, fs_i)
    gen = gen[:fs_i] + "            null\n" + gen[fe_i:]

    # 2.0c Upgrade PublishDialog -> full review & tier rating submission + sync to creator_studio
    pd_start = gen.index("function PublishDialog(param) {")
    pd_end = gen.index("function AssetPicker(param) {", pd_start)
    new_publish_dialog = r"""function PublishDialog(param) {
    var result = param.result, onCancel = param.onCancel, onConfirm = param.onConfirm, onGoStudio = param.onGoStudio;
    var _useState = overlays_sliced_to_array((0,react.useState)('18'), 2), price = _useState[0], setPrice = _useState[1];
    var _useState1 = overlays_sliced_to_array((0,react.useState)(null), 2), error = _useState1[0], setError = _useState1[1];
    var _tierSt = overlays_sliced_to_array((0,react.useState)('generated'), 2), tier = _tierSt[0], setTier = _tierSt[1];
    var _licSt = overlays_sliced_to_array((0,react.useState)('标准商用'), 2), license = _licSt[0], setLicense = _licSt[1];
    var _doneSt = overlays_sliced_to_array((0,react.useState)(false), 2), submitted = _doneSt[0], setSubmitted = _doneSt[1];

    var TIER_OPTS = [
        { id: 'generated', label: 'AI 生成', sub: '快速质检 · 自定义定价', color: '#C6C6C6' },
        { id: 'community', label: '原创资产', sub: '人工精度审核 · 40-50% 分成', color: '#EFEFEF' },
        { id: 'scan', label: 'PBRMAX 扫描级', sub: 'PBRMAX 扫描认证 · 60-70% 分成', color: '#FFFFFF' }
    ];
    var LIC_OPTS = ['标准商用', '扩展商用', '个人非商用'];

    var submit = function submit(e) {
        e.preventDefault();
        var n = Number(price);
        if (price.trim() === '' || Number.isNaN(n) || n < 0 || n > 9999) {
            setError('请输入 0–9999 之间的价格（0 表示免费）');
            return;
        }
        onConfirm(Math.round(n), tier, license);
        setSubmitted(true);
    };

    return /*#__PURE__*/ jsxDEV(Modal, {
        titleId: "publish-title",
        onClose: onCancel,
        width: 520,
        children: [
            /*#__PURE__*/ jsxDEV(ModalHeader, {
                id: "publish-title",
                title: submitted ? "已提交上架审核" : "提交上架与评级审核",
                onClose: onCancel
            }, void 0, false),
            submitted ? /*#__PURE__*/ jsxDEV("div", {
                style: { display: 'flex', flexDirection: 'column', gap: 16, padding: '22px 24px' },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 10, border: '1px solid rgba(199,215,242,0.22)', background: 'rgba(199,215,242,0.06)' },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { style: { width: 10, height: 10, borderRadius: '50%', background: '#C7D7F2', flexShrink: 0 } }, void 0, false),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { flex: 1 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 13.5, fontWeight: 500, color: '#EDEDED' }, children: "「" + result.name + "」已进入审核与评级队列" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 12, color: '#A1A1A1', marginTop: 3 }, children: "申请等级：" + agentTierText(tier) + " · 授权：" + license + " · 定价：¥" + Math.round(Number(price)) }, void 0, false)
                                ]
                            }, void 0, true)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 11.5, color: '#A1A1A1' },
                        children: [
                            /*#__PURE__*/ jsxDEV("div", { style: { padding: '8px 10px', borderRadius: 8, border: '1px solid #2A2A2A', background: '#161616', color: '#EDEDED' }, children: "1. 已提交申请 ✓" }, "s1", false),
                            /*#__PURE__*/ jsxDEV("div", { style: { padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(199,215,242,0.35)', background: 'rgba(199,215,242,0.08)', color: '#C7D7F2' }, children: "2. 质检与评级中…" }, "s2", false),
                            /*#__PURE__*/ jsxDEV("div", { style: { padding: '8px 10px', borderRadius: 8, background: '#111111', color: '#737373' }, children: "3. 通过并上架市场" }, "s3", false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
                        children: [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: onCancel,
                                className: btnSecondary + " h-9 px-4",
                                style: typography_typeStyle('utility'),
                                children: "留在工坊"
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: function() { onCancel(); if (onGoStudio) onGoStudio(); },
                                className: btnPrimary + " h-9 px-4",
                                style: typography_typeStyle('utility'),
                                children: "前往创作者工作室查看审核 →"
                            }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, void 0, true) : /*#__PURE__*/ jsxDEV("form", {
                onSubmit: submit,
                style: { display: 'flex', flexDirection: 'column', gap: 16, padding: '18px 24px 22px' },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', gap: 12 },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                className: "relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)]",
                                style: { boxShadow: 'inset 0 0 0 1px #1F1F1F' },
                                children: /*#__PURE__*/ jsxDEV(MaterialOrb, overlays_object_spread_props(overlays_object_spread({}, resultVisual(result)), {
                                    showGrid: false,
                                    size: "72%"
                                }), void 0, false)
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("span", {
                                style: { display: 'flex', minWidth: 0, flexDirection: 'column', gap: 4 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 14, fontWeight: 500, color: '#EDEDED' }, children: result.name }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 12, color: '#737373' }, children: "提交后将进入创作者工作室「审核状态」列表进行质检与评级" }, void 0, false)
                                ]
                            }, void 0, true)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', flexDirection: 'column', gap: 6 },
                        children: [
                            /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 12, color: '#A1A1A1' }, children: "申请贡献评级" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
                                children: TIER_OPTS.map(function(opt) {
                                    var sel = tier === opt.id;
                                    return /*#__PURE__*/ jsxDEV("button", {
                                        type: "button",
                                        onClick: function() { setTier(opt.id); },
                                        style: {
                                            textAlign: 'left', padding: '9px 10px', borderRadius: 8,
                                            border: sel ? '1px solid ' + opt.color : '1px solid #262626',
                                            background: sel ? '#1A1A1A' : '#121212',
                                            display: 'flex', flexDirection: 'column', gap: 3
                                        },
                                        children: [
                                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 12.5, fontWeight: 500, color: opt.color }, children: opt.label }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11, color: '#8A8A8A', lineHeight: 1.4 }, children: opt.sub }, void 0, false)
                                        ]
                                    }, opt.id, true);
                                })
                            }, void 0, false)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', flexDirection: 'column', gap: 6 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("label", { htmlFor: "publish-price", style: { fontSize: 12, color: '#A1A1A1' }, children: "自定价格（¥，0 为免费）" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("input", {
                                        id: "publish-price",
                                        "data-autofocus": true,
                                        inputMode: "numeric",
                                        value: price,
                                        onChange: function(e) { setPrice(e.target.value); setError(null); },
                                        className: "h-9 rounded-[var(--radius-md)] border border-[#2A2A2A] bg-[#111111] px-3 text-[#EDEDED] outline-none focus:border-[#3A3A3A]",
                                        style: typography_typeStyle('mono')
                                    }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', flexDirection: 'column', gap: 6 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("label", { style: { fontSize: 12, color: '#A1A1A1' }, children: "授权类型" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("select", {
                                        value: license,
                                        onChange: function(e) { setLicense(e.target.value); },
                                        className: "h-9 rounded-[var(--radius-md)] border border-[#2A2A2A] bg-[#111111] px-2.5 text-[13px] text-[#EDEDED] outline-none",
                                        children: LIC_OPTS.map(function(l) {
                                            return /*#__PURE__*/ jsxDEV("option", { value: l, children: l }, l, false);
                                        })
                                    }, void 0, false)
                                ]
                            }, void 0, true)
                        ]
                    }, void 0, true),
                    error && /*#__PURE__*/ jsxDEV("p", { style: { fontSize: 12, color: '#E8C27A', margin: 0 }, children: error }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { fontSize: 11.5, color: '#737373', padding: '8px 10px', borderRadius: 7, background: '#141414' },
                        children: "审核流程：提交申请 → 拓扑与 4 通道 PBR 贴图质检 → 评级定档 → 上架资产市场（预计 1–3 个工作日）"
                    }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', justifyContent: 'flex-end', gap: 8 },
                        children: [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                onClick: onCancel,
                                className: btnSecondary + " h-9 px-4",
                                style: typography_typeStyle('utility'),
                                children: "取消"
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "submit",
                                className: btnPrimary + " h-9 px-4",
                                style: typography_typeStyle('utility'),
                                children: "提交审核"
                            }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, void 0, true)
        ]
    }, void 0, true);
}
"""
    gen = gen[:pd_start] + new_publish_dialog + gen[pd_end:]

    # Update confirmPublish in GeneratePage to push a 'reviewing' record into localStorage['pbrmax.studio.reviews.v1']
    old_confirm_pub = """    var confirmPublish = function confirmPublish(price) {
        var id = publishTarget;
        if (!id) return;
        publishGeneration(id, price);
        setPublishTarget(null);
        showToast("已上架到资产市场 \\xb7 生成级 \\xb7 \\xa5".concat(price));
    };"""
    assert old_confirm_pub in gen, "Could not find confirmPublish"
    new_confirm_pub = """    var confirmPublish = function confirmPublish(price, tier, license) {
        var id = publishTarget;
        if (!id) return;
        var chosenTier = tier || 'generated';
        var h = history.find(function(r) { return r.id === id; });
        var matId = 'granite';
        if (h) {
            var aB = assetCatalog_getAssetById(h.assetBId);
            var aA = assetCatalog_getAssetById(h.assetAId);
            matId = (aB && aB.materialId) || (aA && aA.materialId) || 'granite';
        }
        try {
            var key = 'pbrmax.studio.reviews.v1';
            var existing = JSON.parse(localStorage.getItem(key) || '[]');
            var rec = {
                id: 'rv-gen-' + Date.now(),
                name: (h && h.name) || '工坊生成资产',
                materialId: matId,
                tier: chosenTier,
                submittedAt: new Date().toISOString(),
                status: 'reviewing',
                price: price,
                license: license || '标准商用'
            };
            localStorage.setItem(key, JSON.stringify([rec].concat(existing)));
        } catch (_) {}
        showToast("已提交审核 · " + agentTierText(chosenTier) + " · ¥" + price);
    };"""
    gen = gen.replace(old_confirm_pub, new_confirm_pub, 1)

    # Pass onGoStudio to PublishDialog in GeneratePage
    old_pd_call = """                onConfirm: confirmPublish
            }, void 0, false, {
                fileName: "/workspace/prototype/src/pages/generate/source/index.tsx","""
    assert old_pd_call in gen, "Could not find PublishDialog call in GeneratePage"
    new_pd_call = """                onConfirm: confirmPublish,
                onGoStudio: function() {
                    try {
                        window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'creator_studio', params: {} } }, '*');
                    } catch (_) {
                        go('creator_studio');
                    }
                }
            }, void 0, false, {
                fileName: "/workspace/prototype/src/pages/generate/source/index.tsx","""
    gen = gen.replace(old_pd_call, new_pd_call, 1)

    # === 3-STAGE GRAPH REFACTOR: Input (资产/文本/图片) -> Generate (merged params + semantic ports) -> Output ===
    # 1. Update NODE_W & NODE_H for 3-stage graph + text + image nodes
    old_node_w = """var NODE_W = {
    asset: 224,
    param: 236,
    generate: 208,
    output: 216
};
var NODE_H = {
    asset: 164,
    param: 194,
    generate: 126,
    output: 200
};"""
    assert old_node_w in gen, "Could not find NODE_W/NODE_H"
    gen = gen.replace(
        old_node_w,
        """var NODE_W = {
    asset: 224,
    param: 236,
    generate: 268,
    output: 216,
    text: 236,
    image: 224
};
var NODE_H = {
    asset: 164,
    param: 194,
    generate: 388,
    output: 200,
    text: 148,
    image: 178
};""",
        1
    )

    # 2. Update TEMPLATE_LAYOUT + EDGES + inPort to 3-column layout (no separate param node)
    old_layout_edges = """var TEMPLATE_LAYOUT = {
    morph: {
        geo: 50,
        tex: 50,
        pos: {
            assetA: [
                0,
                0
            ],
            assetB: [
                0,
                180
            ],
            param: [
                276,
                74
            ],
            gen: [
                560,
                108
            ],
            out: [
                812,
                72
            ]
        }
    },
    transfer: {
        geo: 20,
        tex: 85,
        pos: {
            assetA: [
                0,
                0
            ],
            assetB: [
                0,
                180
            ],
            param: [
                276,
                150
            ],
            gen: [
                560,
                40
            ],
            out: [
                812,
                4
            ]
        }
    },
    batch: {
        geo: 50,
        tex: 50,
        pos: {
            assetA: [
                0,
                0
            ],
            assetB: [
                0,
                180
            ],
            param: [
                276,
                74
            ],
            gen: [
                560,
                110
            ],
            out: [
                812,
                120
            ]
        }
    }
};
/** Data flow: A, B → parameter → generate → output. */ var EDGES = [
    [
        'assetA',
        'param',
        0
    ],
    [
        'assetB',
        'param',
        1
    ],
    [
        'param',
        'gen',
        0
    ],
    [
        'gen',
        'out',
        0
    ]
];
function outPort(n) {
    return {
        x: n.x + NODE_W[n.type],
        y: n.y + 16
    };
}
function inPort(n) {
    var index = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : 0;
    return n.type === 'param' ? {
        x: n.x,
        y: n.y + 12 + index * 14
    } : {
        x: n.x,
        y: n.y + 16
    };
}"""
    assert old_layout_edges in gen, "Could not find TEMPLATE_LAYOUT / EDGES / inPort"
    new_layout_edges = """var TEMPLATE_LAYOUT = {
    morph: {
        geo: 50,
        tex: 50,
        pos: {
            assetA: [0, 0],
            assetB: [0, 184],
            param: [296, 18],
            gen: [296, 18],
            out: [626, 62]
        }
    },
    transfer: {
        geo: 20,
        tex: 85,
        pos: {
            assetA: [0, 0],
            assetB: [0, 184],
            param: [296, 18],
            gen: [296, 18],
            out: [626, 62]
        }
    },
    batch: {
        geo: 50,
        tex: 50,
        pos: {
            assetA: [0, 0],
            assetB: [0, 184],
            param: [296, 18],
            gen: [296, 18],
            out: [626, 62]
        }
    }
};
/** 3-stage Data flow: Inputs (Asset/Text/Image) -> Generate (with merged params) -> Output. */ var EDGES = [
    ['assetA', 'gen', 0],
    ['assetB', 'gen', 1],
    ['gen', 'out', 0]
];
function outPort(n) {
    return {
        x: n.x + (NODE_W[n.type] || 224),
        y: n.y + 16
    };
}
function inPort(n) {
    var index = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : 0;
    if (n.type === 'generate') {
        return { x: n.x, y: n.y + 47 + index * 24 };
    }
    return n.type === 'param' ? {
        x: n.x,
        y: n.y + 12 + index * 14
    } : {
        x: n.x,
        y: n.y + 16
    };
}"""
    gen = gen.replace(old_layout_edges, new_layout_edges, 1)

    # 3. Remove standalone 'param' node from default nodes array and store geo/tex/category directly on 'gen' node!
    old_def_param = """        {
            id: 'param',
            type: 'param',
            title: NODE_TITLES.param,
            x: L.param[0],
            y: L.param[1],
            geo: 50,
            tex: 50,
            category: supportedCategory(assetCatalog_getAssetById(aId))
        },
        {
            id: 'gen',
            type: 'generate',
            title: NODE_TITLES.gen,
            x: L.gen[0],
            y: L.gen[1]
        },"""
    assert old_def_param in gen, "Could not find default param+gen nodes"
    new_def_gen = """        {
            id: 'gen',
            type: 'generate',
            title: NODE_TITLES.gen,
            x: L.gen[0],
            y: L.gen[1],
            geo: 50,
            tex: 50,
            category: supportedCategory(assetCatalog_getAssetById(aId))
        },"""
    gen = gen.replace(old_def_param, new_def_gen, 1)

    # Ensure param lookup & updates target 'gen' (falling back to 'param' if legacy)
    gen = gen.replace(
        """    var param = nodes.find(function(n) {
        return n.id === 'param';
    });""",
        """    var param = nodes.find(function(n) {
        return n.id === 'gen' || n.type === 'generate' || n.id === 'param';
    }) || { geo: 50, tex: 50, category: 'stone' };""",
        1
    )
    gen = gen.replace("return n.id === 'param' ? source_object_spread_props", "return (n.id === 'gen' || n.id === 'param') ? source_object_spread_props")

    # 4. Upgrade GenerateBody to include the 3 semantic port labels + merged geometry/texture sliders + category select + Generate button!
    gb_start = gen.index("function GenerateBody(param) {")
    gb_end = gen.index("function OutputBody(", gb_start)
    new_gen_body = r"""function GenerateBody(param) {
    var node = param.node, genStatus = param.genStatus, progress = param.progress, canGenerate = param.canGenerate, generateHint = param.generateHint, onGenerate = param.onGenerate, onParamChange = param.onParamChange, genModelId = param.genModelId, onSelectGenModel = param.onSelectGenModel;
    var _advSt = canvas_sliced_to_array((0, react.useState)(false), 2), advOpen = _advSt[0], setAdvOpen = _advSt[1];
    // What is happening with a model the API is making, or why the last one was not made.
    var note = use3DNote();
    var geo = node && typeof node.geo === 'number' ? node.geo : 50;
    var tex = node && typeof node.tex === 'number' ? node.tex : 50;
    var cat = (node && node.category) || 'stone';
    var res = (node && node.resolution) || '4K';
    var geoQual = (node && node.geoQuality) || 'standard';
    var topo = (node && node.topology) || 'tri';
    var delight = node && typeof node.delight === 'boolean' ? node.delight : true;
    var activeModel = genModelId || (node && node.genModelId) || 'pbrmax-blend-v2';
    var cats = [
        ['stone', '石材'],
        ['architectural', '建筑构件'],
        ['natural', '自然表面']
    ];
    var topoLabel = topo === 'quad' ? '四边面' : topo === 'lowpoly' ? '智能低模' : '三角面';
    return /*#__PURE__*/ jsxDEV("div", {
        style: { display: 'flex', flexDirection: 'column' },
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                className: "ag-gen-ports",
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-gen-port-row",
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                className: "ag-gen-port-name",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { width: 6, height: 6, borderRadius: '50%', background: '#E8C27A' } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "几何参考" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("span", { className: "ag-gen-port-hint", children: "资产 / 图片" }, void 0, false)
                        ]
                    }, "p0", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-gen-port-row",
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                className: "ag-gen-port-name",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { width: 6, height: 6, borderRadius: '50%', background: '#C7D7F2' } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "材质参考" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("span", { className: "ag-gen-port-hint", children: "资产 / 图片" }, void 0, false)
                        ]
                    }, "p1", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        className: "ag-gen-port-row",
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                className: "ag-gen-port-name",
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { width: 6, height: 6, borderRadius: '50%', background: '#A1A1A1' } }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "提示词" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("span", { className: "ag-gen-port-hint", children: "文本" }, void 0, false)
                        ]
                    }, "p2", true)
                ]
            }, void 0, true),
            /*#__PURE__*/ jsxDEV("div", {
                style: { padding: '9px 10px 10px', display: 'flex', flexDirection: 'column', gap: 8 },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11.5, color: '#A1A1A1', flexShrink: 0 }, children: "生成模型" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("select", {
                                "data-nodrag": "1",
                                value: activeModel,
                                onChange: function(e) {
                                    var val = e.target.value;
                                    if (onSelectGenModel) onSelectGenModel(val);
                                    if (onParamChange && node) onParamChange(node.id, { genModelId: val });
                                },
                                style: { flex: 1, minWidth: 0, height: 26, borderRadius: 6, border: '1px solid #2A2A2A', background: '#111111', color: '#EDEDED', fontSize: 11.5, padding: '0 6px', outline: 'none' },
                                children: PBRMAX_GEN_MODELS.map(function(m) {
                                    return /*#__PURE__*/ jsxDEV("option", { value: m.id, children: m.name }, m.id, false);
                                })
                            }, void 0, false)
                        ]
                    }, "row-model", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11.5, color: '#A1A1A1' }, children: "贴图清晰度" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("div", {
                                "data-nodrag": "1",
                                className: "ag-seg-row",
                                children: ['2K', '4K', '8K'].map(function(r) {
                                    return /*#__PURE__*/ jsxDEV("button", {
                                        type: "button",
                                        onClick: function() { if (onParamChange && node) onParamChange(node.id, { resolution: r }); },
                                        className: "ag-seg-btn" + (res === r ? " active" : ""),
                                        children: r
                                    }, r, false);
                                })
                            }, void 0, false)
                        ]
                    }, "row-res", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', flexDirection: 'column', gap: 3 },
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#A1A1A1' },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { children: "形状参考强度" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: { fontFamily: 'var(--font-family-mono)', color: '#C7D7F2' }, children: geo + "%" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("input", {
                                "data-nodrag": "1",
                                type: "range",
                                min: 0,
                                max: 100,
                                value: geo,
                                onChange: function(e) { if (onParamChange && node) onParamChange(node.id, { geo: Number(e.target.value) }); },
                                style: { width: '100%', accentColor: '#C7D7F2', cursor: 'pointer' }
                            }, void 0, false)
                        ]
                    }, "row-geo", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', flexDirection: 'column', gap: 3 },
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#A1A1A1' },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { children: "材质参考强度" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { style: { fontFamily: 'var(--font-family-mono)', color: '#C7D7F2' }, children: tex + "%" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("input", {
                                "data-nodrag": "1",
                                type: "range",
                                min: 0,
                                max: 100,
                                value: tex,
                                onChange: function(e) { if (onParamChange && node) onParamChange(node.id, { tex: Number(e.target.value) }); },
                                style: { width: '100%', accentColor: '#C7D7F2', cursor: 'pointer' }
                            }, void 0, false)
                        ]
                    }, "row-tex", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 11.5, color: '#A1A1A1' }, children: "类别" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("select", {
                                "data-nodrag": "1",
                                value: cat,
                                onChange: function(e) { if (onParamChange && node) onParamChange(node.id, { category: e.target.value }); },
                                style: { height: 26, borderRadius: 6, border: '1px solid #2A2A2A', background: '#111111', color: '#EDEDED', fontSize: 12, padding: '0 8px', outline: 'none' },
                                children: cats.map(function(c) {
                                    return /*#__PURE__*/ jsxDEV("option", { value: c[0], children: c[1] }, c[0], false);
                                })
                            }, void 0, false)
                        ]
                    }, "row-cat", true),
                    /*#__PURE__*/ jsxDEV("button", {
                        type: "button",
                        "data-nodrag": "1",
                        onClick: function() { setAdvOpen(function(v) { return !v; }); },
                        className: "ag-adv-toggle",
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                style: { display: 'inline-flex', alignItems: 'center', gap: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { children: "高级 · " + (geoQual === 'detailed' ? '高精' : '标准') + " · " + topoLabel }, void 0, false),
                                    delight && /*#__PURE__*/ jsxDEV("span", { className: "ag-pro-badge", children: "PRO" }, void 0, false)
                                ]
                            }, void 0, true),
                            /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 10 }, children: advOpen ? "▴" : "▾" }, void 0, false)
                        ]
                    }, "row-adv-btn", true),
                    advOpen && /*#__PURE__*/ jsxDEV("div", {
                        "data-nodrag": "1",
                        className: "ag-adv-box",
                        children: [
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { color: '#A1A1A1' }, children: "几何精度" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-seg-row",
                                        children: [['standard', '标准'], ['detailed', '高精']].map(function(opt) {
                                            return /*#__PURE__*/ jsxDEV("button", {
                                                type: "button",
                                                onClick: function() { if (onParamChange && node) onParamChange(node.id, { geoQuality: opt[0] }); },
                                                className: "ag-seg-btn" + (geoQual === opt[0] ? " active" : ""),
                                                children: opt[1]
                                            }, opt[0], false);
                                        })
                                    }, void 0, false)
                                ]
                            }, "adv-gq", true),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { style: { color: '#A1A1A1' }, children: "拓扑类型" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", {
                                        className: "ag-seg-row",
                                        children: [['tri', '三角'], ['quad', '四边'], ['lowpoly', '低模']].map(function(opt) {
                                            return /*#__PURE__*/ jsxDEV("button", {
                                                type: "button",
                                                onClick: function() { if (onParamChange && node) onParamChange(node.id, { topology: opt[0] }); },
                                                className: "ag-seg-btn" + (topo === opt[0] ? " active" : ""),
                                                children: opt[1]
                                            }, opt[0], false);
                                        })
                                    }, void 0, false)
                                ]
                            }, "adv-topo", true),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, paddingTop: 2 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", {
                                        style: { display: 'inline-flex', alignItems: 'center', gap: 6, color: '#EDEDED' },
                                        title: "剥离环境烘焙光，输出纯净 PBR Albedo 贴图",
                                        children: [
                                            /*#__PURE__*/ jsxDEV("span", { children: "去环境光" }, void 0, false),
                                            /*#__PURE__*/ jsxDEV("span", { className: "ag-pro-badge", children: "PRO" }, void 0, false)
                                        ]
                                    }, void 0, true),
                                    /*#__PURE__*/ jsxDEV("button", {
                                        type: "button",
                                        role: "switch",
                                        "aria-checked": delight,
                                        onClick: function() { if (onParamChange && node) onParamChange(node.id, { delight: !delight }); },
                                        className: "ag-switch" + (delight ? " on" : "")
                                    }, void 0, false)
                                ]
                            }, "adv-delight", true)
                        ]
                    }, "row-adv-box", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: {
                            borderRadius: 6,
                            border: '1px solid #363636',
                            background: '#161616',
                            padding: '6px 9px',
                            fontSize: 11,
                            color: '#C6C6C6',
                            textAlign: 'center'
                        },
                        children: "✓ 扫描级质感 · 无烘焙光照 · Quad"
                    }, "row-scan-badge", false),
                    /*#__PURE__*/ jsxDEV("button", {
                        type: "button",
                        onClick: onGenerate,
                        disabled: !canGenerate,
                        className: "".concat(btnPrimary, " h-8 w-full"),
                        style: Object.assign({}, typography_typeStyle('utility'), { marginTop: 2 }),
                        children: [
                            /*#__PURE__*/ jsxDEV(Sparkles, { size: 13, "aria-hidden": true }, void 0, false),
                            (function() {
                                var mObj = PBRMAX_GEN_MODELS.find(function(x) { return x.id === activeModel; }) || PBRMAX_GEN_MODELS[0];
                                var c = (mObj && mObj.cost) || 60;
                                return genStatus === 'running' ? '生成中… ' + Math.round(progress) + '%' : genStatus === 'done' ? '重新生成 · ' + c + ' 积分' : '生成 3D · ' + c + ' 积分';
                            })()
                        ]
                    }, "row-btn", true),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { fontSize: 11, color: genStatus === 'running' ? '#C6C6C6' : genStatus === 'done' ? '#4ADE80' : note ? '#E8C27A' : '#737373', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { children: genStatus === 'running' ? (note || 'PBRMAX AI 生成中…') : genStatus === 'done' ? '● 已完成 100%' : (note || generateHint || '待生成') }, void 0, false),
                            /*#__PURE__*/ jsxDEV("span", { style: { fontFamily: 'var(--font-family-mono)', color: '#737373' }, children: res + " PBR" }, void 0, false)
                        ]
                    }, "row-stat", true)
                ]
            }, void 0, true)
        ]
    }, void 0, true);
}
"""
    gen = gen[:gb_start] + new_gen_body + gen[gb_end:]

    # 5. Support 'text', 'image', 'generate' in addNode + dropped files!
    old_add_node = """        var node = type === 'asset' ? {
            id: id,
            type: type,
            title: "资产 ".concat(String.fromCharCode(65 + count)),
            x: Math.round(c.x - 108 + count * 16),
            y: Math.round(c.y - 128 + count * 16),
            assetId: null
        } : {
            id: id,
            type: type,
            title: "参数 ".concat(count + 1),
            x: Math.round(c.x - 120 + count * 16),
            y: Math.round(c.y - 107 + count * 16),
            geo: 50,
            tex: 50,
            category: 'stone'
        };
        setNodes(function(ns) {
            return source_to_consumable_array(ns).concat([
                node
            ]);
        });
        setSelectedId(id);
        showToast(type === 'asset' ? '已添加空资产节点，点击「从资产库选择」填充' : '已添加参数节点 · 50 / 50');"""
    assert old_add_node in gen, "Could not find addNode body"
    gen = gen.replace(
        old_add_node,
        """        var node = type === 'asset' ? {
            id: id,
            type: 'asset',
            title: "资产 ".concat(String.fromCharCode(65 + count)),
            x: Math.round(c.x - 108 + count * 16),
            y: Math.round(c.y - 100 + count * 16),
            assetId: null
        } : type === 'text' ? {
            id: id,
            type: 'text',
            title: count === 0 ? "文本" : "文本 ".concat(count + 1),
            x: Math.round(c.x - 118 + count * 16),
            y: Math.round(c.y - 74 + count * 16),
            promptText: ''
        } : type === 'image' ? {
            id: id,
            type: 'image',
            title: count === 0 ? "图片" : "图片 ".concat(count + 1),
            x: Math.round(c.x - 112 + count * 16),
            y: Math.round(c.y - 88 + count * 16),
            imageUrl: null,
            fileName: null
        } : {
            id: id,
            type: 'generate',
            title: "生成 · PBRMAX AI",
            x: Math.round(c.x - 134 + count * 16),
            y: Math.round(c.y - 140 + count * 16),
            geo: 50,
            tex: 50,
            category: 'stone'
        };
        setNodes(function(ns) {
            return source_to_consumable_array(ns).concat([
                node
            ]);
        });
        setSelectedId(id);
        showToast(type === 'asset' ? '已添加资产节点' : type === 'text' ? '已添加文本节点 · 拖出端口连入生成节点「提示词」' : type === 'image' ? '已添加图片节点 · 可上传或拖入参考图' : '已添加生成节点');""",
        1
    )

    old_text_prompt_btn = """                                    onTextPrompt: function onTextPrompt() {
                                        return setP1Open(true);
                                    },"""
    assert old_text_prompt_btn in gen, "Could not find LeftToolbar onTextPrompt"
    gen = gen.replace(
        old_text_prompt_btn,
        """                                    onTextPrompt: function onTextPrompt() {
                                        return addNode('text');
                                    },""",
        1
    )
    # Left toolbar second button (was onAddParam) -> adds Image reference node!
    gen = gen.replace(
        """                                    onAddParam: function onAddParam() {
                                        return addNode('param');
                                    },""",
        """                                    onAddParam: function onAddParam() {
                                        return addNode('image');
                                    },""",
        1
    )

    # Render TextBody & ImageBody & custom dropped 3D model info in NodeView
    old_nv_output_body = "node.type === 'output' && /*#__PURE__*/ jsxDEV(OutputBody, canvas_object_spread({}, p), void 0, false, {"
    assert old_nv_output_body in gen, "Could not find OutputBody in NodeView"
    extra_bodies_jsx = """node.type === 'text' && /*#__PURE__*/ jsxDEV("div", {
                style: { padding: 10, display: 'flex', flexDirection: 'column', gap: 6 },
                children: [
                    /*#__PURE__*/ jsxDEV("textarea", {
                        "data-nodrag": "1",
                        rows: 3,
                        value: node.promptText || '',
                        onChange: function(e) {
                            if (p.onParamChange) p.onParamChange(node.id, { promptText: e.target.value });
                        },
                        placeholder: "输入材质、风格或造型描述，连入生成节点的「提示词」端口……",
                        style: {
                            width: '100%', resize: 'none', borderRadius: 6,
                            border: '1px solid #2A2A2A', background: '#111111',
                            padding: '6px 8px', fontSize: 12, lineHeight: 1.5,
                            color: '#EDEDED', outline: 'none'
                        }
                    }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { fontSize: 10.5, color: '#737373', display: 'flex', justifyContent: 'space-between' },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", { children: "提示词参考" }, void 0, false),
                            /*#__PURE__*/ jsxDEV("span", { style: { fontFamily: 'var(--font-family-mono)' }, children: ((node.promptText || '').length) + " 字" }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, void 0, true),
            node.type === 'image' && /*#__PURE__*/ jsxDEV("div", {
                style: { padding: 10, display: 'flex', flexDirection: 'column', gap: 8 },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        style: {
                            height: 92, borderRadius: 6, border: '1px solid #262626', background: '#111111',
                            overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center'
                        },
                        children: node.imageUrl ? /*#__PURE__*/ jsxDEV("img", {
                            src: node.imageUrl,
                            alt: node.fileName || '参考图',
                            style: { width: '100%', height: '100%', objectFit: node.studioPreview ? 'contain' : 'cover' }
                        }, void 0, false) : /*#__PURE__*/ jsxDEV("span", {
                            style: { fontSize: 11.5, color: '#737373', textAlign: 'center', padding: '0 8px' },
                            children: "点击选择或直接拖入参考图"
                        }, void 0, false)
                    }, void 0, false),
                    /*#__PURE__*/ jsxDEV("label", {
                        "data-nodrag": "1",
                        style: {
                            height: 28, borderRadius: 6, border: '1px solid #2A2A2A', background: '#161616',
                            color: '#EDEDED', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer'
                        },
                        children: [
                            /*#__PURE__*/ jsxDEV("input", {
                                type: "file",
                                accept: "image/*",
                                style: { display: 'none' },
                                onChange: function(e) {
                                    var f = e.target.files && e.target.files[0];
                                    if (!f) return;
                                    var reader = new FileReader();
                                    reader.onload = function() {
                                        if (p.onParamChange) p.onParamChange(node.id, { imageUrl: reader.result, fileName: f.name, title: f.name.replace(/\.[^.]+$/, '').slice(0, 14) });
                                    };
                                    reader.readAsDataURL(f);
                                }
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 8px' }, children: node.fileName ? "更换图片 · " + node.fileName : "选择本地图片" }, void 0, false)
                        ]
                    }, void 0, true)
                ]
            }, void 0, true),
            """
    gen = gen.replace(old_nv_output_body, extra_bodies_jsx + old_nv_output_body, 1)

    # Also support custom dropped 3D model display in AssetBody if node.localModelName is present
    old_nv_asset_body = "node.type === 'asset' && /*#__PURE__*/ jsxDEV(AssetBody, {"
    assert old_nv_asset_body in gen, "Could not find AssetBody in NodeView"
    gen = gen.replace(
        old_nv_asset_body,
        """node.type === 'asset' && node.localModelName ? /*#__PURE__*/ jsxDEV("div", {
                style: { padding: 10, display: 'flex', flexDirection: 'column', gap: 8 },
                children: [
                    /*#__PURE__*/ jsxDEV("div", {
                        style: { display: 'flex', alignItems: 'center', gap: 9 },
                        children: [
                            /*#__PURE__*/ jsxDEV("span", {
                                style: { width: 38, height: 38, borderRadius: 6, border: '1px solid #2A2A2A', background: 'linear-gradient(135deg, #2b2b2b, #141414)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-family-mono)', fontSize: 11, color: '#E8C27A', flexShrink: 0 },
                                children: node.localModelExt || '3D'
                            }, void 0, false),
                            /*#__PURE__*/ jsxDEV("div", {
                                style: { minWidth: 0, flex: 1 },
                                children: [
                                    /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 12.5, fontWeight: 500, color: '#EDEDED', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: node.localModelName }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("div", { style: { fontSize: 11, color: '#A1A1A1', marginTop: 2 }, children: "本地模型 · " + (node.localModelSize || '已载入') }, void 0, false)
                                ]
                            }, void 0, true)
                        ]
                    }, void 0, true),
                    /*#__PURE__*/ jsxDEV("button", {
                        type: "button",
                        "data-nodrag": "1",
                        onClick: function() { return p.onPickAsset(node.id); },
                        className: btnSecondary + " h-7 w-full justify-center",
                        style: typography_typeStyle('caption'),
                        children: "替换为扫描库资产"
                    }, void 0, false)
                ]
            }, void 0, true) : """ + old_nv_asset_body,
        1
    )

    # Pass `node` into GenerateBody so it can read/update geo, tex, category
    gen = gen.replace(
        "node.type === 'generate' && /*#__PURE__*/ jsxDEV(GenerateBody, canvas_object_spread({}, p), void 0, false, {",
        "node.type === 'generate' && /*#__PURE__*/ jsxDEV(GenerateBody, canvas_object_spread({ node: node }, p), void 0, false, {",
        1
    )

    # Middle mouse button (e.button === 1) pans canvas (hand tool) anywhere on canvas
    old_ptr_down = """    var onPointerDown = function onPointerDown(e) {
        var _ref_current;
        if (e.button !== 0) return;
        var t = e.target;
        if (t.closest('button, input, select, textarea, a, [data-nodrag], [data-canvas-ui]')) return;
        var nodeEl = t.closest('[data-node-id]');
        if (nodeEl) {"""
    assert old_ptr_down in gen, "Could not find onPointerDown in canvas.tsx"
    new_ptr_down = """    var onPointerDown = function onPointerDown(e) {
        var _ref_current;
        if (e.button !== 0 && e.button !== 1) return;
        var t = e.target;
        if (e.button === 1) {
            e.preventDefault();
            drag.current = {
                kind: 'pan',
                sx: e.clientX,
                sy: e.clientY,
                ox: view.x,
                oy: view.y
            };
            setDragKind('pan');
            (_ref_current = ref.current) === null || _ref_current === void 0 ? void 0 : _ref_current.setPointerCapture(e.pointerId);
            return;
        }
        if (t.closest('button, input, select, textarea, a, [data-nodrag], [data-canvas-ui]')) return;
        var nodeEl = t.closest('[data-node-id]');
        if (nodeEl) {"""
    gen = gen.replace(old_ptr_down, new_ptr_down, 1)

    # Double-click on empty canvas -> quick menu to create new blank canvas or add nodes
    old_canvas_events = """        onPointerDown: onPointerDown,
        onPointerMove: onPointerMove,
        onPointerUp: endDrag,
        onPointerCancel: endDrag,"""
    assert old_canvas_events in gen, "Could not find canvas pointer event bindings"
    new_canvas_events = """        onPointerDown: onPointerDown,
        onPointerMove: onPointerMove,
        onPointerUp: endDrag,
        onPointerCancel: endDrag,
        onAuxClick: function onAuxClick(e) { if (e.button === 1) e.preventDefault(); },
        onDoubleClick: function onDoubleClick(e) {
            if (e.target.closest('[data-node-id], [data-canvas-ui], button, input, select')) return;
            var el = ref.current;
            var v = viewRef.current;
            if (!el) return;
            var rect = el.getBoundingClientRect();
            setCtxMenu({
                kind: 'canvas',
                x: (e.clientX - rect.left - v.x) / v.zoom,
                y: (e.clientY - rect.top - v.y) / v.zoom
            });
        },"""
    gen = gen.replace(old_canvas_events, new_canvas_events, 1)

    # Enable dragging local Images & 3D Models directly onto the canvas!
    old_drag_over = """        onDragOver: function onDragOver(e) {
            if (e.dataTransfer.types.includes(HISTORY_DRAG_TYPE)) {
                e.preventDefault();
                setDropActive(true);
            }
        },
        onDragLeave: function onDragLeave() {
            return setDropActive(false);
        },
        onDrop: function onDrop(e) {
            var id = e.dataTransfer.getData(HISTORY_DRAG_TYPE);
            setDropActive(false);
            if (id) {
                e.preventDefault();
                onDropHistory(id);
            }
        },"""
    assert old_drag_over in gen, "Could not find canvas onDragOver/onDrop"
    new_drag_over = """        onDragOver: function onDragOver(e) {
            var types = Array.from(e.dataTransfer.types || []);
            if (types.includes(HISTORY_DRAG_TYPE) || types.includes('Files')) {
                e.preventDefault();
                setDropActive(true);
            }
        },
        onDragLeave: function onDragLeave(e) {
            if (e.currentTarget.contains(e.relatedTarget)) return;
            setDropActive(false);
        },
        onDrop: function onDrop(e) {
            var id = e.dataTransfer.getData(HISTORY_DRAG_TYPE);
            setDropActive(false);
            if (id) {
                e.preventDefault();
                onDropHistory(id);
                return;
            }
            var files = e.dataTransfer.files;
            if (files && files.length > 0 && props.onDropFiles) {
                e.preventDefault();
                var el = ref.current;
                var v = viewRef.current;
                var cx = 120, cy = 80;
                if (el) {
                    var rect = el.getBoundingClientRect();
                    cx = Math.round((e.clientX - rect.left - v.x) / v.zoom);
                    cy = Math.round((e.clientY - rect.top - v.y) / v.zoom);
                }
                props.onDropFiles(Array.from(files), cx, cy);
            }
        },"""
    gen = gen.replace(old_drag_over, new_drag_over, 1)

    new_canvas_aria = """        "aria-label": "节点工作流画布",
        children: [
            dropActive && /*#__PURE__*/ jsxDEV("div", {
                className: "ag-drop-overlay",
                children: [
                    /*#__PURE__*/ jsxDEV("div", { className: "ag-drop-title", children: "松手以创建参考节点" }, void 0, false),
                    /*#__PURE__*/ jsxDEV("div", { className: "ag-drop-sub", children: "支持图片 (PNG / JPG / WEBP) · 3D 模型 (GLB / FBX / OBJ)" }, void 0, false)
                ]
            }, "drop-ov", true),
            /*#__PURE__*/ jsxDEV("div", {
                className: "absolute left-0 top-0","""
    old_canvas_aria = """        "aria-label": "节点工作流画布",
        children: [
            /*#__PURE__*/ jsxDEV("div", {
                className: "absolute left-0 top-0","""
    assert old_canvas_aria in gen, "Could not find canvas aria-label children"
    gen = gen.replace(old_canvas_aria, new_canvas_aria, 1)

    # Pass onDropFiles + onNewCanvas + onQuickAddNode + onDeleteNode to NodeCanvas in GeneratePage
    old_drop_hist = "onDropHistory: restoreHistory"
    assert old_drop_hist in gen, "Could not find onDropHistory in GeneratePage"
    gen = gen.replace(
        old_drop_hist,
        """onDropHistory: restoreHistory,
                                        syncedEdges: syncedEdges,
                                        genModelId: genModelId,
                                        onSelectGenModel: function onSelectGenModel(id) {
                                            setGenModelId(id);
                                            var m = PBRMAX_GEN_MODELS.find(function(x) { return x.id === id; });
                                            if (m) showToast('已切换生成模型：' + m.name);
                                        },
                                        onDropFiles: function onDropFiles(fileList, cx, cy) {
                                            fileList.forEach(function(file, idx) {
                                                var name = file.name || '未命名文件';
                                                var ext = (name.split('.').pop() || '').toUpperCase();
                                                var isImg = (file.type && file.type.startsWith('image/')) || ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF'].includes(ext);
                                                var isModel = ['GLB', 'GLTF', 'FBX', 'OBJ', 'USDZ'].includes(ext);
                                                var sizeMb = file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB';
                                                var nid = (isImg ? 'image-' : 'asset-') + Date.now() + '-' + idx;
                                                var nx = Math.round(cx - 110 + idx * 24);
                                                var ny = Math.round(cy - 80 + idx * 24);
                                                if (isImg) {
                                                    var reader = new FileReader();
                                                    reader.onload = function() {
                                                        setNodes(function(ns) {
                                                            return ns.concat([{
                                                                id: nid,
                                                                type: 'image',
                                                                title: name.replace(/\.[^.]+$/, '').slice(0, 14) || '图片',
                                                                x: nx,
                                                                y: ny,
                                                                imageUrl: reader.result,
                                                                fileName: name
                                                            }]);
                                                        });
                                                        setSelectedId(nid);
                                                        showToast('已拖入参考图片 · ' + name);
                                                    };
                                                    reader.readAsDataURL(file);
                                                } else if (isModel) {
                                                    setNodes(function(ns) {
                                                        return ns.concat([{
                                                            id: nid,
                                                            type: 'asset',
                                                            title: name.replace(/\.[^.]+$/, '').slice(0, 14) || '模型',
                                                            x: nx,
                                                            y: ny,
                                                            assetId: null,
                                                            localModelName: name,
                                                            localModelExt: ext,
                                                            localModelSize: sizeMb
                                                        }]);
                                                    });
                                                    setSelectedId(nid);
                                                    showToast('已拖入 3D 模型 · ' + name + ' (' + ext + ')');
                                                } else {
                                                    showToast('仅支持拖入图片 (PNG/JPG/WEBP) 或 3D 模型 (GLB/FBX/OBJ)');
                                                }
                                            });
                                        },
                                        onNewCanvas: function onNewCanvas() {
                                            setNodes([]);
                                            setCurrentResultId(null);
                                            setGenStatus('idle');
                                            setProgress(0);
                                            setSelectedId(null);
                                            showToast("已创建空白新画布，可双击添加节点或直接拖入图片/模型");
                                        },
                                        onQuickAddNode: function onQuickAddNode(type) {
                                            addNode(type);
                                        },
                                        onDeleteNode: function onDeleteNode(id) {
                                            var target = nodes.find(function(n) { return n.id === id; });
                                            setNodes(function(prev) { return prev.filter(function(n) { return n.id !== id; }); });
                                            if (selectedId === id) setSelectedId(null);
                                            if (target) showToast("已删除节点 · " + target.title);
                                        }""",
        1
    )

    # 2.0b Upgrade NodeCanvas with real interactive drag-to-connect & click-to-disconnect wires
    # Patch Port component to be interactive with data-port-* attributes
    old_port_fn = """function Port(param) {
    var side = param.side, top = param.top, connected = param.connected;
    var _obj;
    return /*#__PURE__*/ jsxDEV("span", {
        "aria-hidden": true,
        className: "absolute h-2 w-2 rounded-full border border-[#3A3A3A]",
        style: (_obj = {
            top: top - 4
        }, canvas_define_property(_obj, side === 'in' ? 'left' : 'right', -4), canvas_define_property(_obj, "backgroundColor", connected ? '#A1A1A1' : '#1A1A1A'), _obj)
    }, void 0, false, {
        fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
        lineNumber: 218,
        columnNumber: 10
    }, this);
}"""
    assert old_port_fn in gen, "Could not find Port function"
    new_port_fn = """function Port(param) {
    var side = param.side, top = param.top, connected = param.connected, nodeId = param.nodeId, portIdx = param.portIdx || 0, onStartWire = param.onStartWire;
    var posStyle = { top: top - 8 };
    posStyle[side === 'in' ? 'left' : 'right'] = -8;
    return /*#__PURE__*/ jsxDEV("span", {
        "data-nodrag": "1",
        "data-port-side": side,
        "data-port-node": nodeId,
        "data-port-idx": String(portIdx),
        title: side === 'out' ? "按住拖出连线到目标节点左侧端口" : "拖放连线至此端口",
        className: "ag-port-hit",
        style: posStyle,
        onPointerDown: side === 'out' && onStartWire ? function(e) {
            e.stopPropagation();
            e.preventDefault();
            onStartWire(nodeId, e);
        } : function(e) { e.stopPropagation(); },
        children: /*#__PURE__*/ jsxDEV("span", {
            className: "ag-port-dot" + (connected ? " is-conn" : "")
        }, void 0, false)
    }, void 0, false);
}"""
    gen = gen.replace(old_port_fn, new_port_fn, 1)

    # Patch NodeView to expose ports on ALL param/asset/generate/output nodes & pass port props
    old_nv_conn = "var connected = CONNECTED.has(node.id);"
    assert old_nv_conn in gen, "Could not find CONNECTED.has(node.id)"
    gen = gen.replace(old_nv_conn, "var connected = p.connectedSet ? p.connectedSet.has(node.id) : CONNECTED.has(node.id);", 1)

    old_nv_focus = """        onFocus: function onFocus(e) {
            if (e.target === e.currentTarget) onSelect(node.id);
        },"""
    assert old_nv_focus in gen, "Could not find NodeView onFocus"
    gen = gen.replace(
        old_nv_focus,
        old_nv_focus + """
        onContextMenu: function onContextMenu(e) {
            e.preventDefault();
            e.stopPropagation();
            onSelect(node.id);
            if (p.onNodeContextMenu) p.onNodeContextMenu(node, e);
        },""",
        1
    )

    old_nv_inputs = """    var inputs = node.type === 'param' && connected ? [
        12,
        26
    ] : node.type === 'generate' || node.type === 'output' ? [
        16
    ] : [];"""
    assert old_nv_inputs in gen, "Could not find NodeView inputs"
    new_nv_inputs = """    var inputs = node.type === 'generate' ? [
        47,
        71,
        95
    ] : node.type === 'param' ? [
        12,
        26
    ] : node.type === 'output' ? [
        16
    ] : [];"""
    gen = gen.replace(old_nv_inputs, new_nv_inputs, 1)

    old_nv_ports = """            inputs.map(function(t) {
                return /*#__PURE__*/ jsxDEV(Port, {
                    side: "in",
                    top: t,
                    connected: connected
                }, t, false, {
                    fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                    lineNumber: 255,
                    columnNumber: 26
                }, _this);
            }),
            hasOut && /*#__PURE__*/ jsxDEV(Port, {
                side: "out",
                top: 16,
                connected: connected
            }, void 0, false, {
                fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                lineNumber: 256,
                columnNumber: 18
            }, this)"""
    assert old_nv_ports in gen, "Could not find NodeView ports JSX"
    new_nv_ports = """            inputs.map(function(t, pi) {
                return /*#__PURE__*/ jsxDEV(Port, {
                    side: "in",
                    top: t,
                    connected: connected,
                    nodeId: node.id,
                    portIdx: pi
                }, t, false);
            }),
            hasOut && /*#__PURE__*/ jsxDEV(Port, {
                side: "out",
                top: 16,
                connected: connected,
                nodeId: node.id,
                portIdx: 0,
                onStartWire: p.onStartWire
            }, void 0, false)"""
    gen = gen.replace(old_nv_ports, new_nv_ports, 1)

    # Patch Canvas component to hold dynamic edges + wireDrag state and render clickable/draggable SVG wires
    old_byid = """    var byId = Object.fromEntries(nodes.map(function(n) {
        return [
            n.id,
            n
        ];
    }));"""
    assert old_byid in gen, "Could not find byId in canvas.tsx"
    new_byid = """    var _edgesState = canvas_sliced_to_array((0,react.useState)(function() { return EDGES.slice(); }), 2), dynEdges = _edgesState[0], setDynEdges = _edgesState[1];
    var _wireDragState = canvas_sliced_to_array((0,react.useState)(null), 2), wireDrag = _wireDragState[0], setWireDrag = _wireDragState[1];
    var _ctxState = canvas_sliced_to_array((0,react.useState)(null), 2), ctxMenu = _ctxState[0], setCtxMenu = _ctxState[1];
    (0,react.useEffect)(function() {
        if (!ctxMenu) return;
        var close = function() { setCtxMenu(null); };
        var onKey = function(e) { if (e.key === 'Escape') setCtxMenu(null); };
        window.addEventListener('pointerdown', close);
        window.addEventListener('keydown', onKey);
        return function() {
            window.removeEventListener('pointerdown', close);
            window.removeEventListener('keydown', onKey);
        };
    }, [ctxMenu]);
    var handleNodeContextMenu = function(node, e) {
        var el = ref.current;
        var v = viewRef.current;
        if (el) {
            var rect = el.getBoundingClientRect();
            setCtxMenu({
                x: (e.clientX - rect.left - v.x) / v.zoom,
                y: (e.clientY - rect.top - v.y) / v.zoom,
                nodeId: node.id,
                title: node.title
            });
        } else {
            setCtxMenu({ x: node.x + 40, y: node.y + 40, nodeId: node.id, title: node.title });
        }
    };
    var disconnectNodeWires = function(nodeId) {
        setDynEdges(function(prev) {
            return prev.filter(function(ed) { return ed[0] !== nodeId && ed[1] !== nodeId; });
        });
    };
    var connectedSet = new Set();
    dynEdges.forEach(function(e) { connectedSet.add(e[0]); connectedSet.add(e[1]); });
    var startWireDrag = function startWireDrag(fromId, e) {
        var el = ref.current;
        if (!el) return;
        var rect = el.getBoundingClientRect();
        var v = viewRef.current;
        var toCanvas = function(cx, cy) {
            return { x: (cx - rect.left - v.x) / v.zoom, y: (cy - rect.top - v.y) / v.zoom };
        };
        var pt0 = toCanvas(e.clientX, e.clientY);
        setWireDrag({ fromId: fromId, x: pt0.x, y: pt0.y });
        var onMove = function(ev) {
            var pt = toCanvas(ev.clientX, ev.clientY);
            setWireDrag({ fromId: fromId, x: pt.x, y: pt.y });
        };
        var onUp = function(ev) {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            setWireDrag(null);
            var hit = document.elementFromPoint(ev.clientX, ev.clientY);
            var portEl = hit && hit.closest ? hit.closest('[data-port-side="in"]') : null;
            if (portEl) {
                var toId = portEl.getAttribute('data-port-node');
                var portIdx = parseInt(portEl.getAttribute('data-port-idx') || '0', 10);
                if (toId && toId !== fromId) {
                    setDynEdges(function(prev) {
                        var filtered = prev.filter(function(ed) { return !(ed[1] === toId && ed[2] === portIdx); });
                        return filtered.concat([[fromId, toId, portIdx]]);
                    });
                }
            }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };
    var removeWire = function removeWire(from, to, idx) {
        setDynEdges(function(prev) {
            return prev.filter(function(ed) { return !(ed[0] === from && ed[1] === to && ed[2] === idx); });
        });
    };
    var byId = Object.fromEntries(nodes.map(function(n) {
        return [
            n.id,
            n
        ];
    }));"""
    gen = gen.replace(old_byid, new_byid, 1)

    old_svg_block = """                    /*#__PURE__*/ jsxDEV("svg", {
                        className: "pointer-events-none absolute left-0 top-0 overflow-visible",
                        width: 1,
                        height: 1,
                        "aria-hidden": true,
                        children: EDGES.map(function(param) {
                            var _param = canvas_sliced_to_array(param, 3), from = _param[0], to = _param[1], idx = _param[2];
                            var a = byId[from];
                            var b = byId[to];
                            if (!a || !b) return null;
                            var p1 = outPort(a);
                            var p2 = inPort(b, idx);
                            var dx = Math.max(40, Math.abs(p2.x - p1.x) / 2);
                            var active = running && (to === 'gen' || to === 'param');
                            return /*#__PURE__*/ jsxDEV("path", {
                                d: "M ".concat(p1.x, " ").concat(p1.y, " C ").concat(p1.x + dx, " ").concat(p1.y, ", ").concat(p2.x - dx, " ").concat(p2.y, ", ").concat(p2.x, " ").concat(p2.y),
                                fill: "none",
                                stroke: active ? '#C7D7F2' : 'rgba(237, 237, 237, 0.28)',
                                strokeDasharray: active && !reducedMotion ? '6 5' : undefined,
                                strokeDashoffset: active ? dashOffset : undefined,
                                strokeLinecap: "round",
                                style: {
                                    strokeWidth: 'var(--wire-width)',
                                    transition: 'stroke var(--duration-base) var(--ease-standard)'
                                }
                            }, "".concat(from, "-").concat(to), false, {
                                fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                                lineNumber: 186,
                                columnNumber: 15
                            }, _this);
                        })
                    }, void 0, false, {
                        fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                        lineNumber: 176,
                        columnNumber: 9
                    }, this),
                    nodes.map(function(n) {
                        return /*#__PURE__*/ jsxDEV(NodeView, canvas_object_spread({
                            node: n,
                            selected: selectedId === n.id,
                            dragging: dragKind === 'node' && selectedId === n.id
                        }, props), n.id, false, {
                            fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                            lineNumber: 194,
                            columnNumber: 11
                        }, _this);
                    })"""
    assert old_svg_block in gen, "Could not find SVG EDGES block in canvas.tsx"
    new_svg_block = """                    /*#__PURE__*/ jsxDEV("svg", {
                        className: "absolute left-0 top-0",
                        width: 2400,
                        height: 1400,
                        style: { width: '2400px', height: '1400px', maxWidth: 'none', maxHeight: 'none', overflow: 'visible', pointerEvents: 'none', zIndex: 0 },
                        children: [
                            dynEdges.map(function(param) {
                                var _param = canvas_sliced_to_array(param, 3), from = _param[0], to = _param[1], idx = _param[2];
                                var a = byId[from];
                                var b = byId[to];
                                if (!a || !b) return null;
                                var p1 = outPort(a);
                                var p2 = inPort(b, idx);
                                var dx = Math.max(44, Math.abs(p2.x - p1.x) / 2);
                                var dStr = "M ".concat(p1.x, " ").concat(p1.y, " C ").concat(p1.x + dx, " ").concat(p1.y, ", ").concat(p2.x - dx, " ").concat(p2.y, ", ").concat(p2.x, " ").concat(p2.y);
                                var active = running && (to === 'gen' || to === 'param');
                                return /*#__PURE__*/ jsxDEV("g", {
                                    className: "ag-wire-group",
                                    children: [
                                        /*#__PURE__*/ jsxDEV("path", {
                                            "data-nodrag": "1",
                                            d: dStr,
                                            fill: "none",
                                            stroke: "transparent",
                                            strokeWidth: 14,
                                            className: "ag-wire-hit",
                                            onPointerDown: function(ev) {
                                                ev.stopPropagation();
                                            },
                                            onClick: function(ev) {
                                                ev.stopPropagation();
                                                removeWire(from, to, idx);
                                            },
                                            children: /*#__PURE__*/ jsxDEV("title", { children: "点击断开连线" }, void 0, false)
                                        }, void 0, false),
                                        /*#__PURE__*/ jsxDEV("path", {
                                            d: dStr,
                                            fill: "none",
                                            className: "ag-wire-vis",
                                            stroke: active ? '#C7D7F2' : 'rgba(237, 237, 237, 0.42)',
                                            strokeDasharray: active && !reducedMotion ? '6 5' : undefined,
                                            strokeDashoffset: active ? dashOffset : undefined,
                                            strokeLinecap: "round",
                                            style: {
                                                strokeWidth: '1.75px',
                                                pointerEvents: 'none',
                                                transition: 'stroke 150ms ease'
                                            }
                                        }, void 0, false)
                                    ]
                                }, "".concat(from, "-").concat(to, "-").concat(idx), true);
                            }),
                            wireDrag && byId[wireDrag.fromId] && (function() {
                                var p1 = outPort(byId[wireDrag.fromId]);
                                var p2 = { x: wireDrag.x, y: wireDrag.y };
                                var dx = Math.max(40, Math.abs(p2.x - p1.x) / 2);
                                var dStr = "M ".concat(p1.x, " ").concat(p1.y, " C ").concat(p1.x + dx, " ").concat(p1.y, ", ").concat(p2.x - dx, " ").concat(p2.y, ", ").concat(p2.x, " ").concat(p2.y);
                                return /*#__PURE__*/ jsxDEV("path", {
                                    d: dStr,
                                    fill: "none",
                                    stroke: "#E8C27A",
                                    strokeWidth: 2,
                                    strokeDasharray: "5 4",
                                    strokeLinecap: "round",
                                    style: { pointerEvents: 'none' }
                                }, "wire-drag-preview", false);
                            })()
                        ]
                    }, void 0, true),
                    nodes.map(function(n) {
                        return /*#__PURE__*/ jsxDEV(NodeView, canvas_object_spread({
                            node: n,
                            selected: selectedId === n.id,
                            dragging: dragKind === 'node' && selectedId === n.id,
                            connectedSet: connectedSet,
                            onStartWire: startWireDrag,
                            onNodeContextMenu: handleNodeContextMenu
                        }, props), n.id, false);
                    }),
                    ctxMenu && /*#__PURE__*/ jsxDEV("div", {
                        "data-canvas-ui": "1",
                        "data-nodrag": "1",
                        className: "ag-ctx-menu",
                        style: { left: ctxMenu.x, top: ctxMenu.y },
                        onPointerDown: function(e) { e.stopPropagation(); },
                        children: ctxMenu.kind === 'canvas' ? [
                            /*#__PURE__*/ jsxDEV("div", { className: "ag-ctx-label", children: "添加节点" }, "lbl", false),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    if (props.onQuickAddNode) props.onQuickAddNode('text');
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", style: { fontFamily: 'var(--font-family-mono)', fontSize: 13, fontWeight: 600 }, children: "T" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "文本" }, void 0, false)
                                ]
                            }, "add-txt", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    if (props.onQuickAddNode) props.onQuickAddNode('image');
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", style: { fontSize: 12 }, children: "图" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "图片" }, void 0, false)
                                ]
                            }, "add-img", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    if (props.onQuickAddNode) props.onQuickAddNode('asset');
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", children: /*#__PURE__*/ jsxDEV(Box, { size: 14 }, void 0, false) }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "资产" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-tag", children: "PBR" }, void 0, false)
                                ]
                            }, "add-ast", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    if (props.onQuickAddNode) props.onQuickAddNode('generate');
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", children: /*#__PURE__*/ jsxDEV(Sparkles, { size: 14 }, void 0, false) }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "生成" }, void 0, false)
                                ]
                            }, "add-gen", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    setDynEdges([]);
                                    if (props.onNewCanvas) props.onNewCanvas();
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", style: { fontSize: 15, fontWeight: 400 }, children: "+" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "新画布" }, void 0, false)
                                ]
                            }, "new-cv", true)
                        ] : [
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item",
                                onClick: function() {
                                    disconnectNodeWires(ctxMenu.nodeId);
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", style: { fontSize: 12 }, children: "⊘" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "断开连线" }, void 0, false)
                                ]
                            }, "disc", true),
                            /*#__PURE__*/ jsxDEV("button", {
                                type: "button",
                                className: "ag-ctx-item danger",
                                onClick: function() {
                                    var nid = ctxMenu.nodeId;
                                    disconnectNodeWires(nid);
                                    if (props.onDeleteNode) props.onDeleteNode(nid);
                                    setCtxMenu(null);
                                },
                                children: [
                                    /*#__PURE__*/ jsxDEV("span", { className: "ag-ctx-ico", style: { fontSize: 13 }, children: "×" }, void 0, false),
                                    /*#__PURE__*/ jsxDEV("span", { children: "删除" }, void 0, false)
                                ]
                            }, "del", true)
                        ]
                    }, "ctx-menu", true)"""
    gen = gen.replace(old_svg_block, new_svg_block, 1)

    # 2a. Inject Agent components right before function GeneratePage()
    anchor_fn = "function GeneratePage() {"
    assert anchor_fn in gen, "Could not find function GeneratePage()"
    gen = gen.replace(anchor_fn, AGENT_COMPONENT_JS + "\n" + WORKSHOP_MODEL_JS + "\n" + anchor_fn, 1)

    # 2b. Default mode -> 'agent' + add Agent state hooks right after mode state
    old_mode_state = "var _useState8 = source_sliced_to_array((0,react.useState)('canvas'), 2), mode = _useState8[0], setMode = _useState8[1];"
    assert old_mode_state in gen, "Could not find mode useState"
    new_mode_state = """var _useState8 = source_sliced_to_array((0,react.useState)('agent'), 2), mode = _useState8[0], setMode = _useState8[1];
    var _agStarted = source_sliced_to_array((0,react.useState)(true), 2), agentStarted = _agStarted[0], setAgentStarted = _agStarted[1];
    var _agMsgs = source_sliced_to_array((0,react.useState)([]), 2), agentMessages = _agMsgs[0], setAgentMessages = _agMsgs[1];
    var _agInput = source_sliced_to_array((0,react.useState)(''), 2), agentInput = _agInput[0], setAgentInput = _agInput[1];
    var _agAtts = source_sliced_to_array((0,react.useState)(function() {
        var q = queueIds && queueIds.length ? queueIds[0] : null;
        return q ? [{ type: 'asset', id: q }] : [];
    }), 2), agentAttachments = _agAtts[0], setAgentAttachments = _agAtts[1];
    var _agMention = source_sliced_to_array((0,react.useState)(false), 2), agentMentionOpen = _agMention[0], setAgentMentionOpen = _agMention[1];
    var _agRefImg = source_sliced_to_array((0,react.useState)(false), 2), agentRefImgOpen = _agRefImg[0], setAgentRefImgOpen = _agRefImg[1];
    var _agDockOpen = source_sliced_to_array((0,react.useState)(true), 2), agentDockOpen = _agDockOpen[0], setAgentDockOpen = _agDockOpen[1];
    var _edgeSync = source_sliced_to_array((0,react.useState)(null), 2), syncedEdges = _edgeSync[0], setSyncedEdges = _edgeSync[1];
    var _agModelId = source_sliced_to_array((0,react.useState)('pbrmax-agent-2.5'), 2), agentModelId = _agModelId[0], setAgentModelId = _agModelId[1];
    var _genModelId = source_sliced_to_array((0,react.useState)('pbrmax-blend-v2'), 2), genModelId = _genModelId[0], setGenModelId = _genModelId[1];
    var _modelModal = source_sliced_to_array((0,react.useState)(false), 2), modelModalOpen = _modelModal[0], setModelModalOpen = _modelModal[1];
    var activeAgentModel = PBRMAX_AGENT_MODELS.find(function(m) { return m.id === agentModelId; }) || PBRMAX_AGENT_MODELS[1];
    var activeGenModel = PBRMAX_GEN_MODELS.find(function(m) { return m.id === genModelId; }) || PBRMAX_GEN_MODELS[0];
    var activeModelLabel = activeAgentModel.icon + ' · ' + activeGenModel.icon;
    var modelRequest = (0, react.useRef)(null); // the 3D job being waited for, while there is one"""
    gen = gen.replace(old_mode_state, new_mode_state, 1)

    # Default left history drawer (panelOpen) to collapsed (false) on all viewports
    gen, n_panel = re.subn(
        r"var _useState11 = source_sliced_to_array\(\(0,react\.useState\)\(function\(\)\s*\{[^}]*\}\),\s*2\),\s*panelOpen = _useState11\[0\],\s*setPanelOpen = _useState11\[1\];",
        "var _useState11 = source_sliced_to_array((0,react.useState)(false), 2), panelOpen = _useState11[0], setPanelOpen = _useState11[1];",
        gen,
        count=1,
    )
    assert n_panel == 1, "Could not patch panelOpen default to false"

    # 2c. Add Agent handlers right after runGenerate definition
    old_run_end = """        setProgress(0);
        setGenStatus('running');
    };"""
    assert old_run_end in gen, "Could not find runGenerate end"
    new_run_end = """        var _mCost = (activeGenModel && activeGenModel.cost) || 60;
        if (window.PBRMAX_CREDITS && !window.PBRMAX_CREDITS.spend(_mCost, '高级调整 · 生成 3D')) return;
        if (window.__PBRMAX_ACTIVE_ASSET_ID && window.PBRMAX_STORE) {
            window.PBRMAX_STORE.advance(window.__PBRMAX_ACTIVE_ASSET_ID, 'ai3d', { owner: 'me' });
        }
        setProgress(0);
        setGenStatus('running');
    };
    (0, react.useEffect)(function() {
        try {
            var rawHand = sessionStorage.getItem(window.PBRMAX_STORE.scopedKey('pbrmax.handoff.v1'));
            if (!rawHand) return;
            sessionStorage.removeItem(window.PBRMAX_STORE.scopedKey('pbrmax.handoff.v1'));
            var h = JSON.parse(rawHand);
            var aid = h && h.assetId;
            var item = aid && window.PBRMAX_STORE ? window.PBRMAX_STORE.get(aid) : null;
            if (!item && h && (h.title || h.image || aid)) {
                item = {
                    id: aid || ('ref-' + Date.now()),
                    title: h.title || '参考资产',
                    image: h.image || '',
                    worldTags: h.worldTags || null,
                    tags: {}
                };
            }
            if (!item) return;
            window.__PBRMAX_ACTIVE_ASSET_ID = item.id;
            // Mind Palace hands its views over by name, each with its address: two to six of them. They
            // are shown as one picture here, and go to the 3D API one by one.
            var named = h && h.views && !Array.isArray(h.views) && typeof h.views === 'object' ? h.views : null;
            var viewNames = (h && Array.isArray(h.viewNames) && h.viewNames.length ? h.viewNames : Object.keys(named || {}))
                .filter(function (k) { return named && named[k]; });
            var isFourView = viewNames.length >= 2;
            var VIEW_CN = { front: '正面', left: '左侧', right: '右侧', back: '背面', top: '顶部', bottom: '底部' };
            var N_CN = { 2: '两', 3: '三', 4: '四', 5: '五', 6: '六' };
            var viewLabels = viewNames.map(function (k) { return VIEW_CN[k] || k; });
            var viewsText = N_CN[viewNames.length] + '视图';
            var imgNode = {
                id: 'adv-img-' + Date.now(),
                type: 'image',
                title: isFourView ? (viewsText + '输入 · ' + item.title.slice(0, 9)) : ('参考图 · ' + item.title.slice(0, 10)),
                x: 0,
                y: 0,
                studioPreview: h.from === 'atlas_studio',
                imageUrl: (h.from === 'atlas_studio' && String(h.studioSheet).startsWith('data:image/jpeg;base64,') ? h.studioSheet : (h.image || item.image)) || '',
                fileName: isFourView ? (viewLabels.join(' / ') + ' (' + viewNames.length + '-View)') : item.title,
                views: isFourView ? viewNames.map(function (k) { return { name: k, url: named[k] }; }) : null,
                prompt: (h && h.prompt) || ''
            };
            var tg = item.tags || {};
            var allTags = (tg.style || []).concat(tg.material || [], tg.detail || []);
            var worldLabels = window.PBRMAX_STORE.worldLabels(h.worldTags || item.worldTags);
            if (h.from === 'mind_palace' || h.from === 'atlas_studio') {
                allTags = (tg.material || []).concat(tg.detail || []);
            }
            var conditions = worldLabels.join(' · ');
            var txtNode = {
                id: 'adv-tag-' + Date.now(),
                type: 'text',
                title: conditions ? '创作条件' : (isFourView ? 'PBRMAX 扫描材质与灯光' : '描述标签'),
                x: 0,
                y: 196,
                handoff: true, // says what was loaded, not what to make: a model is not asked for its words
                promptText: [conditions, isFourView
                    ? (viewsText + '一致重建（' + viewLabels.join('/') + '） · ' + (h.scanMatName || '8K 实扫') + ' · ' + (h.scanLightName || '无烘焙影棚光'))
                    : allTags.join(' · ')].filter(Boolean).join(' · ')
            };
            var genNode = {
                id: 'gen',
                type: 'generate',
                title: '生成 3D',
                x: 296,
                y: 20,
                geo: isFourView ? 88 : 72,
                tex: isFourView ? 84 : 78,
                category: 'all',
                resolution: '4K',
                geoQuality: 'detailed',
                topology: 'quad',
                delight: true,
                genModelId: 'pbrmax-blend-v2'
            };
            var outNode = { id: 'output', type: 'output', title: '输出', x: 636, y: 20 };
            setNodes([imgNode, txtNode, genNode, outNode]);
            setSyncedEdges({ edges: [[imgNode.id, 'gen', 0], [txtNode.id, 'gen', 2], ['gen', 'output', 0]], ts: Date.now() });
            setAgentStarted(true);
            setMode('canvas');
            showToast(isFourView ? ('已载入' + viewsText + '（' + viewLabels.join('/') + '）+ 扫描材质节点：' + item.title) : ('已载入资产：' + item.title));
        } catch (_) {}
    }, []);
    var runAgentGenerate = function runAgentGenerate(customText, customAtts, presetWeights) {
        var text = (customText !== undefined ? customText : agentInput).trim();
        var atts = customAtts !== undefined ? customAtts : agentAttachments;
        if (!text && atts.length === 0) {
            showToast('请输入创作描述，或键入 @ 引用扫描库资产');
            return;
        }
        var _chatGenCost = (activeGenModel && activeGenModel.cost) || 20;
        if (window.PBRMAX_CREDITS && !window.PBRMAX_CREDITS.spend(_chatGenCost, '工坊 · ' + (text ? text.slice(0, 14) : '对话生成 3D'))) {
            return;
        }
        var attachedAssets = atts.filter(function(x) { return x.type === 'asset'; }).map(function(x) { return assetCatalog_getAssetById(x.id); }).filter(Boolean);
        var attachedImgs = atts.filter(function(x) { return x.type !== 'asset'; });
        var isFollowUp = agentStarted && mode === 'canvas';
        var recipe = agentMatchRecipe(
            text,
            atts,
            assetA,
            assetB,
            param ? param.geo : 65,
            param ? param.tex : 65,
            isFollowUp
        );
        if (presetWeights) {
            recipe.geo = presetWeights.geo;
            recipe.tex = presetWeights.tex;
        }
        if (window.PBRMAX_STORE) {
            var _newGenId = 'ws-' + Date.now();
            window.__PBRMAX_ACTIVE_ASSET_ID = _newGenId;
            window.PBRMAX_STORE.upsert({
                id: _newGenId,
                title: text ? text.slice(0, 20) : (attachedAssets[0] ? (attachedAssets[0].name + ' 变体') : '工坊生成 3D 资产'),
                stage: 'ai3d',
                source: 'ai',
                owner: 'me',
                resolution: '4K PBR',
                polyCount: '48.2K TRIS',
                topology: 'Quad',
                prompt: text || '工坊 AI 混合生成',
                createdAt: Date.now()
            });
        }
        setAgentStarted(true);
        setMode('canvas');
        setAgentInput('');
        setAgentAttachments([]);
        if (!isFollowUp) {
            // Fresh prompt from welcome page: include user's prompt text node + explicitly attached reference nodes!
            var freshNodes = [];
            var freshEdges = [];
            var hasRefs = attachedAssets.length > 0 || attachedImgs.length > 0 || Boolean(text);
            var genX = hasRefs ? 296 : 140;
            var outX = hasRefs ? 626 : 470;
            if (attachedAssets.length >= 1) {
                freshNodes.push({ id: 'assetA', type: 'asset', title: '资产 A', x: 0, y: 0, assetId: attachedAssets[0].id });
                freshEdges.push(['assetA', 'gen', 0]);
            }
            if (attachedAssets.length >= 2) {
                freshNodes.push({ id: 'assetB', type: 'asset', title: '资产 B', x: 0, y: 184, assetId: attachedAssets[1].id });
                freshEdges.push(['assetB', 'gen', 1]);
            }
            if (attachedImgs.length >= 1) {
                var imgSlot = attachedAssets.length === 0 ? 0 : 1;
                var imgY = attachedAssets.length === 0 ? 16 : 184;
                freshNodes.push({ id: 'img-ref-1', type: 'image', title: attachedImgs[0].name || '图片', x: 0, y: imgY, imageUrl: null, fileName: attachedImgs[0].name });
                freshEdges.push(['img-ref-1', 'gen', imgSlot]);
            }
            if (text) {
                var txtY = (attachedAssets.length + attachedImgs.length) > 0 ? 196 : 16;
                freshNodes.push({ id: 'prompt-txt-1', type: 'text', title: '创作描述', x: 0, y: txtY, promptText: text });
                freshEdges.push(['prompt-txt-1', 'gen', 2]);
            }
            freshNodes.push({ id: 'gen', type: 'generate', title: text ? ('生成 · ' + text.slice(0, 10)) : NODE_TITLES.gen, x: genX, y: 18, geo: recipe.geo, tex: recipe.tex, category: recipe.category });
            freshNodes.push({ id: 'out', type: 'output', title: text ? text.slice(0, 12) : NODE_TITLES.out, x: outX, y: 62 });
            freshEdges.push(['gen', 'out', 0]);
            setNodes(freshNodes);
            setSyncedEdges({ edges: freshEdges, ts: Date.now() });
        } else {
            // Follow-up inside canvas: update existing gen params, prompt text & attach any newly referenced assets
            setNodes(function(prev) {
                var next = prev.map(function(n) {
                    if (n.id === 'gen' || n.id === 'param') return Object.assign({}, n, { geo: recipe.geo, tex: recipe.tex, category: recipe.category });
                    if (n.type === 'text' && text) return Object.assign({}, n, { promptText: text });
                    if (n.id === 'assetA' && attachedAssets[0]) return Object.assign({}, n, { assetId: attachedAssets[0].id });
                    if (n.id === 'assetB' && attachedAssets[1]) return Object.assign({}, n, { assetId: attachedAssets[1].id });
                    return n;
                });
                return next;
            });
        }
        snapRef.current = {
            aId: recipe.assetA.id,
            bId: recipe.assetB.id,
            geo: recipe.geo,
            tex: recipe.tex,
            category: recipe.category,
            template: template
        };
        setProgress(0);
        setGenStatus('running');
        showToast('已扣减 ' + _chatGenCost + ' 积分，正在按「' + (text ? text.slice(0, 14) : '参考资产') + '」生成并同步至我的资产');
        setAgentMessages(function(prev) {
            return prev.concat([
                {
                    role: 'user',
                    text: text || '请基于引用的扫描库资产进行混合生成',
                    attachments: atts
                },
                {
                    role: 'agent',
                    text: isFollowUp
                        ? '已按指令「' + (text || '参数更新') + '」重新生成（已扣 ' + _chatGenCost + ' 积分 · 几何 ' + recipe.geo + '% / 纹理 ' + recipe.tex + '%），产物同步归档至「我的资产」。'
                        : '已按「' + (text || '引用资产') + '」构建节点工作流并开始生成（已扣 ' + _chatGenCost + ' 积分），完成后可在「我的资产」中随时取回。',
                    assetAId: attachedAssets[0] ? attachedAssets[0].id : null,
                    assetBId: attachedAssets[1] ? attachedAssets[1].id : null,
                    geo: recipe.geo,
                    tex: recipe.tex
                }
            ]);
        });
    };"""
    gen = gen.replace(old_run_end, new_run_end, 1)

    # 2c-2. Make a 3D model through the generation API. With pictures on the canvas「生成 3D」asks the
    #       local API (server/index.mjs, POST /api/gen3d) and the result carries the model; with two
    #       library assets alone the simulation of 2c runs as it did.
    #       Read from the top of this block down: each patch is found in what the ones before left.
    def patch_model(anchor, replacement, after=None, count=1):
        nonlocal gen
        scope = gen.index(after) if after else 0
        at = gen.find(anchor, scope)
        assert at >= 0, f"Could not find, for the 3D model: {anchor[:90]!r}"
        if count == 1:
            assert gen.find(anchor, at + 1) < 0 or after, f"Not unique, for the 3D model: {anchor[:90]!r}"
        gen = gen[:at] + replacement + gen[at + len(anchor):]

    # Pictures on the canvas are enough to make a model from: the button on the generate node turns on.
    patch_model(
        """    var canGenerate = Boolean(assetA && assetB) && !quotaFull && genStatus !== 'running';
    var generateHint = !assetA || !assetB ? '需选择资产 A 与资产 B' : quotaFull ? '本月配额已用完，请升级订阅' : null;""",
        """    // Pictures on the canvas (a reference, or views from Mind Palace) are what the API makes a model from.
    var pictures = nodes.filter(function(n) { return n.type === 'image' && Boolean(n.imageUrl); }).length;
    var canGenerate = (Boolean(assetA && assetB) || pictures > 0) && !quotaFull && genStatus !== 'running';
    var generateHint = (!assetA || !assetB) && !pictures ? '选两个资产，或放入一张参考图' : quotaFull ? '本月配额已用完，请升级订阅' : null;"""
    )

    # The simulation's progress and its completion stay out of a run that waits for the API.
    patch_model(
        """        if (genStatus !== 'running') return;
        var t = window.setInterval(""",
        """        if (genStatus !== 'running' || modelRequest.current) return; // a model from the API reports its own progress
        var t = window.setInterval("""
    )
    patch_model(
        """        if (genStatus !== 'running' || progress < 100) return;
        var s = snapRef.current;""",
        """        if (genStatus !== 'running' || modelRequest.current || progress < 100) return;
        var s = snapRef.current;"""
    )

    # 「生成 3D」: the API where there are pictures; the simulation (runBlend, the function it was) otherwise.
    patch_model(
        """    var runGenerate = function runGenerate() {
        var _param_geo, _param_tex, _param_category;
        if (!canGenerate || !assetA || !assetB) return;""",
        """    var runGenerate = function runGenerate() {
        if (genStatus === 'running') return;
        pbrmaxModelInputs(nodes).then(function(inputs) {
            if (inputs) runModel(inputs);
            else runBlend();
        }, function(err) { showToast(String(err && err.message ? err.message : '参考图读取失败，请重试')); });
    };
    var runBlend = function runBlend() {
        var _param_geo, _param_tex, _param_category;
        if (!canGenerate || !assetA || !assetB) return;"""
    )
    patch_model(
        """    var runAgentGenerate = function runAgentGenerate(customText, customAtts, presetWeights) {""",
        """    // A model from the API: asked for with the pictures on the canvas, waited for, and kept as a result.
    // Its progress is the service's, stage by stage; it can be stopped; a failure is said on the node.
    var runModel = function runModel(inputs) {
        if (genStatus === 'running' || quotaFull) return;
        var cost = (activeGenModel && activeGenModel.cost) || 60;
        if (window.PBRMAX_CREDITS && !window.PBRMAX_CREDITS.spend(cost, '工坊 · 生成 3D：' + inputs.name.slice(0, 14))) return;
        var request = modelRequest.current = new AbortController();
        var before = currentResultId ? 'done' : 'idle';
        setProgress(0);
        setGenStatus('running');
        PBRMAX_3D_NOTE.start();
        window.PBRMAX_GEN.generate3D(inputs.body, {
            signal: request.signal,
            intervalMs: 1500,
            onStage: function(job) {
                if (modelRequest.current !== request) return; // stopped, or replaced by a later run
                setProgress(job.progress || 0);
                PBRMAX_3D_NOTE.set(pbrmaxStageText(job));
            }
        }).then(function(model) {
            if (modelRequest.current !== request) return;
            modelRequest.current = null;
            var made = recordGeneration({ name: inputs.name, sourceAId: null, sourceBId: null, geometryWeight: 0, textureWeight: 0, category: 'stone', template: template, variantCount: 1, model: model });
            if (!made) {
                PBRMAX_3D_NOTE.end();
                setGenStatus(currentResultId ? 'done' : 'idle');
                setProgress(currentResultId ? 100 : 0);
                showToast('本月生成配额已用完，请升级订阅');
                return;
            }
            PBRMAX_3D_NOTE.end();
            setCurrentResultId(made.id);
            setGenStatus('done');
            setProgress(100);
            showToast('模型已生成 · ' + String(model.format || 'glb').toUpperCase() + ' · ' + pbrmaxSizeText(model.bytes || 0) + (model.provider === 'placeholder' ? ' · 占位模型' : ''));
            // It is the user's now: listed under「我的资产」as a model the AI made.
            if (window.PBRMAX_STORE) {
                var modelAssetId = 'ws-' + Date.now();
                window.__PBRMAX_ACTIVE_ASSET_ID = modelAssetId;
                window.PBRMAX_STORE.upsert({
                    id: modelAssetId,
                    title: inputs.name,
                    stage: 'ai3d',
                    source: 'ai',
                    owner: 'me',
                    resolution: '4K PBR',
                    polyCount: model.stats && model.stats.triangles ? String(model.stats.triangles) + ' TRIS' : '',
                    topology: 'Tri',
                    prompt: inputs.body.prompt || '工坊 · 由参考图生成 3D',
                    modelUrl: model.model_url,
                    modelFormat: String(model.format || 'glb').toUpperCase(),
                    modelProvider: model.provider || '',
                    createdAt: Date.now()
                });
            }
        }, function(err) {
            if (modelRequest.current !== request) return; // stopped: that has been said already
            modelRequest.current = null;
            PBRMAX_3D_NOTE.fail(window.PBRMAX_GEN.describeError(err));
            setGenStatus(before);
            setProgress(before === 'done' ? 100 : 0);
            showToast(window.PBRMAX_GEN.describeError(err));
        });
    };
    var stopModel = function stopModel() {
        var request = modelRequest.current;
        if (!request) return;
        modelRequest.current = null;
        request.abort(); // the client tells the service to cancel the job
        PBRMAX_3D_NOTE.end();
        setGenStatus(currentResultId ? 'done' : 'idle');
        setProgress(currentResultId ? 100 : 0);
        showToast('已停止，模型没有生成。');
    };
    window.__PBRMAX_3D_STOP = stopModel;
    (0, react.useEffect)(function() {
        // Leaving the page while a model is being made cancels it: it is not made for nobody.
        return function() { if (modelRequest.current) { modelRequest.current.abort(); modelRequest.current = null; } };
    }, []);
    var runAgentGenerate = function runAgentGenerate(customText, customAtts, presetWeights) {
        if (modelRequest.current) { showToast('模型正在生成：等它完成，或者先停止'); return; }"""
    )

    # A result carries its model.
    patch_model(
        """        price: (_g_publishPrice = g.publishPrice) !== null && _g_publishPrice !== void 0 ? _g_publishPrice : undefined
    };
}""",
        """        price: (_g_publishPrice = g.publishPrice) !== null && _g_publishPrice !== void 0 ? _g_publishPrice : undefined,
        model: g.model || null // the 3D model the API made, when there is one
    };
}"""
    )
    patch_model(
        """            var b = assetCatalog_getAssetById(input.sourceBId);
            if (!a || !b) return null;""",
        """            var b = assetCatalog_getAssetById(input.sourceBId);
            if ((!a || !b) && !input.model) return null; // a model from the API has no source assets"""
    )
    patch_model(
        """                materialId: input.textureWeight >= input.geometryWeight ? b.materialId : a.materialId,
                sourceAId: a.id,
                sourceBId: b.id,""",
        """                materialId: input.model ? null : input.textureWeight >= input.geometryWeight ? b.materialId : a.materialId,
                sourceAId: a ? a.id : null,
                sourceBId: b ? b.id : null,"""
    )
    patch_model(
        """                published: false,
                publishPrice: null
            };""",
        """                published: false,
                publishPrice: null,
                model: input.model || null
            };""",
        after="recordGeneration: function recordGeneration(input) {"
    )
    patch_model(
        """        shape: types_clamp01(r.geo / 100 - off)
    };""",
        """        shape: types_clamp01(r.geo / 100 - off),
        model: r.model || null
    };"""
    )

    # The small previews: a model is drawn as itself where one drawing context is worth it (the output
    # node), and named where a list could have many (the history, the publish dialog).
    patch_model(
        """_param_size = param.size, size = _param_size === void 0 ? '62%' : _param_size, label = param.label;
    var _ref;
    var _PBR_CHANNELS_find;
    var a = getMaterial(aMaterialId);""",
        """_param_size = param.size, size = _param_size === void 0 ? '62%' : _param_size, label = param.label;
    var model = param.model, live = param.live;
    if (model) {
        return /*#__PURE__*/ jsxDEV("div", {
            role: "img",
            "aria-label": "".concat(label || '生成的模型', " 预览"),
            className: "relative h-full w-full overflow-hidden",
            style: { borderRadius: '16%', backgroundColor: '#151517' },
            children: live && model.model_url ? /*#__PURE__*/ jsxDEV(ApiModelStage, { model: model, thumb: true }, void 0, false) : [
                /*#__PURE__*/ jsxDEV(Box, { size: Math.max(12, Math.round((param.size || '').toString().replace('%', '') * 0.16) || 12), "aria-hidden": true, style: { color: '#C7D7F2' } }, void 0, false),
                /*#__PURE__*/ jsxDEV("span", { style: { fontSize: 10, letterSpacing: '0.08em', color: '#C7D7F2' }, children: "3D" }, void 0, false)
            ]
        }, void 0, true);
    }
    var _ref;
    var _PBR_CHANNELS_find;
    var a = getMaterial(aMaterialId);"""
    )
    patch_model(
        """                        size: "70%"
                    }), void 0, false, {""",
        """                        size: "70%",
                        live: true
                    }), void 0, false, {""",
        after="function OutputBody(param) {"
    )

    # The viewport: the model where there is one; what the service says while one is being made; a way to stop.
    patch_model(
        """jsxDEV(ModelStage, viewport_object_spread_props(viewport_object_spread({
                                        model: vis
                                    }, common), {""",
        """jsxDEV(PbrmaxStage, viewport_object_spread_props(viewport_object_spread({
                                        model: vis,
                                        generated: result ? result.model : null,
                                        reducedMotion: reducedMotion
                                    }, common), {"""
    )
    patch_model(
        """expanded && hasModel && /*#__PURE__*/ jsxDEV("div", {""",
        """expanded && hasModel && !result.model && /*#__PURE__*/ jsxDEV("div", {"""  # no source assets to compare a model with
    )
    patch_model(
        """    var poly = srcA && srcB ? Math.round((srcA.polyCount + srcB.polyCount) / 2 * 0.6) : null;""",
        """    var poly = srcA && srcB ? Math.round((srcA.polyCount + srcB.polyCount) / 2 * 0.6) : result && result.model && result.model.stats ? result.model.stats.triangles : null;"""
    )
    patch_model(
        """                                            children: "PBRMAX AI 生成中\"""",
        """                                            children: /*#__PURE__*/ jsxDEV(GenNoteText, { fallback: 'PBRMAX AI 生成中…' }, void 0, false)"""
    )
    # …and the stop button after the progress bar of the same box.
    box_at = gen.index('label: "视口生成进度"', gen.index("function ViewportArea(p) {"))
    bar_end = gen.index("}, this)", box_at) + len("}, this)")
    gen = gen[:bar_end] + ",\n                                /*#__PURE__*/ jsxDEV(GenNoteStop, {}, void 0, false)" + gen[bar_end:]

    # The side panel of a result says what the model is, and offers it in its own format.
    aside = "function ResultAside(param) {"
    patch_model(
        """                className: "flex flex-col",
                children: [
                    [
                        '几何权重',
                        String(result.geo)
                    ],""",
        """                className: "flex flex-col",
                children: (result.model ? pbrmaxModelRows(result.model) : [
                    [
                        '几何权重',
                        String(result.geo)
                    ],""",
        after=aside
    )
    rows_end = gen.index("].map(function(param) {", gen.index("'源资产',", gen.index(aside)))
    gen = gen[:rows_end + 1] + ")" + gen[rows_end + 1:]
    patch_model(
        """                        options: FORMAT_OPTIONS,""",
        """                        options: result.model ? FORMAT_OPTIONS.filter(function(option) { return option.value === String(result.model.format || 'GLB').toUpperCase(); }) : FORMAT_OPTIONS,""",
        after=aside
    )

    # A model the API made is a file on the server: downloading it downloads that file.
    patch_model(
        """    var startDownload = function startDownload(resultId, fmt) {
        var p = 0;""",
        """    var startDownload = function startDownload(resultId, fmt) {
        var made = result && result.model && result.id === resultId ? result.model : null;
        if (made && String(made.format || '').toUpperCase() === String(fmt).toUpperCase()) {
            try {
                var link = document.createElement('a');
                link.href = made.model_url;
                link.download = "".concat(result.name, ".").concat(made.format);
                link.rel = 'noopener';
                document.body.appendChild(link);
                link.click();
                link.remove();
            } catch (_) {}
        }
        var p = 0;"""
    )

    # 2d. Update header mode switcher pills: ['agent', '对话'] first (default), ['canvas', '画布'] second
    old_mode_pills = """                                [
                                    'canvas',
                                    '画布模式'
                                ],
                                [
                                    'quick',
                                    'Quick Mode'
                                ]"""
    assert old_mode_pills in gen, "Could not find header mode pills"
    new_mode_pills = """                                [
                                    'agent',
                                    '对话'
                                ],
                                [
                                    'canvas',
                                    '画布'
                                ]"""
    gen = gen.replace(old_mode_pills, new_mode_pills, 1)

    # 2d-2. Remove top-bar '← 返回' button and redundant right-side avatar (navigation & user live in persistent left rail)
    old_back_btn = """                                /*#__PURE__*/ jsxDEV("button", {
                                    type: "button",
                                    onClick: function onClick() {
                                        return go('discover');
                                    },
                                    className: "inline-flex items-center gap-1.5 whitespace-nowrap text-[#A1A1A1] transition-colors hover:text-[#EDEDED]",
                                    style: typography_typeStyle('utility'),
                                    children: [
                                        /*#__PURE__*/ jsxDEV(ArrowLeft, {
                                            size: 14,
                                            "aria-hidden": true
                                        }, void 0, false, {
                                            fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                                            lineNumber: 422,
                                            columnNumber: 15
                                        }, this),
                                        "返回资产库"
                                    ]
                                }, void 0, true, {
                                    fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                                    lineNumber: 421,
                                    columnNumber: 13
                                }, this),"""
    assert old_back_btn in gen, "Could not find header back button in generate frame"
    gen = gen.replace(old_back_btn, """                                /*#__PURE__*/ jsxDEV("span", {
                                    className: "text-[13px] font-semibold tracking-tight text-[#FFFFFF]",
                                    children: "工坊"
                                }, void 0, false),""", 1)

    old_hdr_avatar = """                                isLoggedIn ? /*#__PURE__*/ jsxDEV("button", {
                                    type: "button",
                                    onClick: toggleSession,
                                    title: "点击退出登录",
                                    "aria-label": "".concat(userName, " 已登录，点击退出登录"),
                                    className: "inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1C1C1C] text-[#EDEDED] transition-colors hover:bg-[#262626]",
                                    style: source_object_spread_props(source_object_spread({}, typography_typeStyle('caption')), {
                                        fontWeight: 600,
                                        boxShadow: 'inset 0 0 0 1px #3A3A3A'
                                    }),
                                    children: userName.slice(0, 1)
                                }, void 0, false, {
                                    fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                                    lineNumber: 443,
                                    columnNumber: 15
                                }, this) : /*#__PURE__*/ jsxDEV("button", {
                                    type: "button",
                                    onClick: toggleSession,
                                    className: "".concat(btnSecondary, " h-8 px-3"),
                                    style: typography_typeStyle('utility'),
                                    children: "登录 / 注册"
                                }, void 0, false, {
                                    fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                                    lineNumber: 448,
                                    columnNumber: 15
                                }, this)"""
    assert old_hdr_avatar in gen, "Could not find header avatar in generate frame"
    gen = gen.replace(old_hdr_avatar, "null", 1)

    # Sync dynEdges whenever syncedEdges updates from GeneratePage
    old_edges_state = "var _edgesState = canvas_sliced_to_array((0,react.useState)(function() { return EDGES.slice(); }), 2), dynEdges = _edgesState[0], setDynEdges = _edgesState[1];"
    assert old_edges_state in gen, "Could not find dynEdges state"
    gen = gen.replace(
        old_edges_state,
        old_edges_state + """
    (0,react.useEffect)(function() {
        if (props.syncedEdges && Array.isArray(props.syncedEdges.edges)) {
            setDynEdges(props.syncedEdges.edges);
        }
    }, [props.syncedEdges]);""",
        1
    )

    # Simplify mode rendering: 'agent' ALWAYS shows the clean welcome page (对话), 'canvas' ALWAYS shows split-screen 3D + Node Canvas + right dock (画布)!
    old_branch_start = "children: mode === 'canvas' ? /*#__PURE__*/ jsxDEV(\"div\", {"
    assert old_branch_start in gen, "Could not find mode === 'canvas' branch"
    gen = gen.replace(
        old_branch_start,
        "children: mode === 'canvas' ? /*#__PURE__*/ jsxDEV(\"div\", {",
        1
    )

    # Swap bottom section children when mode === 'agent'
    old_bottom_section = """                        /*#__PURE__*/ jsxDEV("section", {
                            "aria-label": "节点工作区",
                            "aria-hidden": expanded || undefined,
                            className: "flex min-h-0 min-w-0 flex-1 overflow-hidden",
                            style: {
                                visibility: expanded ? 'hidden' : 'visible'
                            },
                            children: [
                                /*#__PURE__*/ jsxDEV(LeftToolbar, {"""
    assert old_bottom_section in gen, "Could not find 节点工作区 section"
    new_bottom_section = """                        /*#__PURE__*/ jsxDEV("section", {
                            "aria-label": mode === 'agent' ? "Agent 对话区" : "节点工作区",
                            "aria-hidden": expanded || undefined,
                            className: "flex min-h-0 min-w-0 flex-1 overflow-hidden",
                            style: {
                                visibility: expanded ? 'hidden' : 'visible'
                            },
                            children: mode === 'agent' ? /*#__PURE__*/ jsxDEV(WorkshopAgentPane, {
                                messages: agentMessages,
                                input: agentInput,
                                onInput: setAgentInput,
                                attachments: agentAttachments,
                                onRemoveAttachment: function(idx) {
                                    setAgentAttachments(function(prev) { return prev.filter(function(_, i) { return i !== idx; }); });
                                },
                                onOpenMention: function() { setAgentMentionOpen(true); },
                                onOpenRefImg: function() { setAgentRefImgOpen(true); },
                                onSend: function() { runAgentGenerate(); },
                                assetA: assetA,
                                assetB: assetB,
                                param: param,
                                genStatus: genStatus,
                                onSwapA: function() { setPickerTarget('assetA'); },
                                onSwapB: function() { setPickerTarget('assetB'); },
                                onSwitchCanvas: function() { setMode('canvas'); },
                                onOpenResult: function() { openResult(null); },
                                onResetSession: function() {
                                    setAgentStarted(false);
                                    setAgentMessages([]);
                                    setAgentInput('');
                                    setAgentAttachments([]);
                                },
                                modelLabel: activeModelLabel,
                                onOpenModelConfig: function() { setModelModalOpen(true); }
                            }, void 0, false) : [
                                /*#__PURE__*/ jsxDEV(LeftToolbar, {"""
    gen = gen.replace(old_bottom_section, new_bottom_section, 1)

    # 2e-2. Move SidePanel (生成历史) to the LEFT (right after LeftToolbar, when panelOpen is true)
    #       and put CanvasAgentDock in the bottom-right position!
    old_canvas_mid = """                                }, void 0, false, {
                                    fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                                    lineNumber: 481,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ jsxDEV("div", {
                                    className: "relative min-h-0 min-w-0 flex-1","""
    assert old_canvas_mid in gen, "Could not find LeftToolbar -> NodeCanvas boundary"
    new_canvas_mid = """                                }, void 0, false),
                                panelOpen && /*#__PURE__*/ jsxDEV("div", {
                                    className: "ag-left-history-wrap",
                                    children: /*#__PURE__*/ jsxDEV(SidePanel, {
                                        open: true,
                                        onToggle: function onToggle() { setPanelOpen(false); },
                                        history: history,
                                        currentResultId: genStatus === 'done' ? currentResultId : null,
                                        onRestore: restoreHistory,
                                        quotaUsed: quotaUsed,
                                        quotaLimit: QUOTA_LIMIT,
                                        onUpgrade: function onUpgrade() {
                                            var _window_App;
                                            return (_window_App = window.App) === null || _window_App === void 0 ? void 0 : _window_App.transitionTo('dashboard', { tab: 'subscription' });
                                        }
                                    }, void 0, false)
                                }, void 0, false),
                                /*#__PURE__*/ jsxDEV("div", {
                                    className: "relative min-h-0 min-w-0 flex-1","""
    gen = gen.replace(old_canvas_mid, new_canvas_mid, 1)

    # Replace the old right-side SidePanel with CanvasAgentDock
    # Use rfind so we target the original right-side SidePanel, not the new left-side one!
    sp_marker = "                                /*#__PURE__*/ jsxDEV(SidePanel, {"
    sp_start = gen.rindex(sp_marker)
    sp_end_marker = """                        }, void 0, true, {
                            fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                            lineNumber: 479,
                            columnNumber: 13
                        }, this)"""
    sp_end = gen.index(sp_end_marker, sp_start)
    replacement_right_dock = """                                /*#__PURE__*/ jsxDEV(CanvasAgentDock, {
                                    open: agentDockOpen,
                                    onToggle: function() { setAgentDockOpen(function(v) { return !v; }); },
                                    messages: agentMessages,
                                    input: agentInput,
                                    onInput: setAgentInput,
                                    attachments: agentAttachments,
                                    onRemoveAttachment: function(idx) {
                                        setAgentAttachments(function(prev) { return prev.filter(function(_, i) { return i !== idx; }); });
                                    },
                                    onOpenMention: function() { setAgentMentionOpen(true); },
                                    onOpenRefImg: function() { setAgentRefImgOpen(true); },
                                    onSend: function() { runAgentGenerate(); },
                                    genStatus: genStatus,
                                    modelLabel: activeModelLabel,
                                    onOpenModelConfig: function() { setModelModalOpen(true); }
                                }, void 0, false)
                            ]
"""
    gen = gen[:sp_start] + replacement_right_dock + gen[sp_end:]

    # Replace the `: QuickMode` fallback branch with `WorkshopAgentWelcome`
    old_quick_branch = """                }, "canvas", true, {
                    fileName: "/workspace/prototype/src/pages/generate/source/index.tsx",
                    lineNumber: 456,
                    columnNumber: 11
                }, this) : /*#__PURE__*/ jsxDEV("div", {
                    className: "flex min-h-0 min-w-0 flex-1",
                    style: fade,
                    children: /*#__PURE__*/ jsxDEV(QuickMode,"""
    assert old_quick_branch in gen, "Could not find QuickMode branch"
    # Find the end of the QuickMode block right before `pickerTarget && pickerNode`
    q_start = gen.index(old_quick_branch)
    q_end = gen.index("pickerTarget && pickerNode &&", q_start)
    replacement_welcome_branch = """                }, "split", true) : /*#__PURE__*/ jsxDEV(WorkshopAgentWelcome, {
                    input: agentInput,
                    onInput: setAgentInput,
                    attachments: agentAttachments,
                    onRemoveAttachment: function(idx) {
                        setAgentAttachments(function(prev) { return prev.filter(function(_, i) { return i !== idx; }); });
                    },
                    onOpenMention: function() { setAgentMentionOpen(true); },
                    onOpenRefImg: function() { setAgentRefImgOpen(true); },
                    onSend: function() { runAgentGenerate(); },
                    onRunStarter: function(s) {
                        var atts = (s.assetIds || []).map(function(id) { return { type: 'asset', id: id }; });
                        if (s.refImg) atts.push({ type: 'refimg', name: s.refImg.name, tint: s.refImg.tint });
                        runAgentGenerate(s.text, atts, { geo: s.geo, tex: s.tex });
                    },
                    onOpenCanvas: function() { setMode('canvas'); },
                    history: history,
                    onOpenHistoryModel: function(id) {
                        restoreHistory(id);
                        setAgentStarted(true);
                        setMode('canvas');
                    },
                    onOpenAllHistory: function() {
                        var _window_App;
                        if ((_window_App = window.App) && _window_App.transitionTo) {
                            _window_App.transitionTo('dashboard', { tab: 'workflows' });
                        } else {
                            go('dashboard');
                        }
                    },
                    modelLabel: activeModelLabel,
                    onOpenModelConfig: function() { setModelModalOpen(true); }
                }, "welcome", false)
            }, void 0, false),
            modelModalOpen && /*#__PURE__*/ jsxDEV(ModelConfigModal, {
                agentModelId: agentModelId,
                genModelId: genModelId,
                onSelectAgent: function(id) {
                    setAgentModelId(id);
                    var m = PBRMAX_AGENT_MODELS.find(function(x) { return x.id === id; });
                    if (m) showToast('已切换 Agent 模型：' + m.name);
                },
                onSelectGen: function(id) {
                    setGenModelId(id);
                    var m = PBRMAX_GEN_MODELS.find(function(x) { return x.id === id; });
                    if (m) showToast('已切换资产生成模型：' + m.name);
                },
                onClose: function() { setModelModalOpen(false); }
            }, void 0, false),
            agentMentionOpen && /*#__PURE__*/ jsxDEV(AssetPicker, {
                targetLabel: "工坊 Agent 对话",
                currentId: null,
                queueIds: queueIds,
                onSelect: function(assetId) {
                    setAgentMentionOpen(false);
                    setAgentAttachments(function(prev) {
                        if (prev.some(function(x) { return x.type === 'asset' && x.id === assetId; })) return prev;
                        return prev.concat([{ type: 'asset', id: assetId }]);
                    });
                    setAgentInput(function(prev) { return prev.endsWith('@') ? prev.slice(0, -1) : prev; });
                    var picked = assetCatalog_getAssetById(assetId);
                    if (picked) showToast('已引用扫描资产 @' + picked.name);
                },
                onClose: function() { setAgentMentionOpen(false); }
            }, void 0, false),
            agentRefImgOpen && /*#__PURE__*/ jsxDEV(AgentRefImgModal, {
                onSelect: function(img) {
                    setAgentRefImgOpen(false);
                    setAgentAttachments(function(prev) { return prev.concat([{ type: 'refimg', name: img.name, tint: img.tint }]); });
                    showToast('已添加参考图 ' + img.name);
                },
                onClose: function() { setAgentRefImgOpen(false); }
            }, void 0, false),
            """
    gen = gen[:q_start] + replacement_welcome_branch + gen[q_end:]

    # 2e-3. Add Dual-Track Wish Refinement CTA button inside OutputBody right below 下载/上架
    old_out_btn_end = """            }, void 0, true, {
                fileName: "/workspace/prototype/src/pages/generate/source/canvas.tsx",
                lineNumber: 380,
                columnNumber: 7
            }, this)"""
    assert old_out_btn_end in gen, "Could not find OutputBody action row end"
    new_out_btn_end = old_out_btn_end + """,
                /*#__PURE__*/ jsxDEV("button", {
                    type: "button",
                    "data-nodrag": "1",
                    onClick: function() {
                        var aid = window.__PBRMAX_ACTIVE_ASSET_ID || 'ast-004';
                        try { window.parent.postMessage({ type: 'navigate', name: 'navigate', data: { targetPageId: 'discover', params: { assetId: aid } } }, '*'); } catch (_) {}
                    },
                    style: {
                        height: 28, width: '100%', borderRadius: 6,
                        border: '1px solid #363636',
                        background: '#161616',
                        color: '#EFEFEF', fontSize: 11.5, fontWeight: 500,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                        cursor: 'pointer'
                    },
                    children: "← 在资产视图中打开"
                }, "btn-back-asset", false)"""
    gen = gen.replace(old_out_btn_end, new_out_btn_end, 1)

    # 2f. Validate Frame 2's inline script syntax if node is available
    sm = re.search(r"<script defer>(.*)</script></body></html>", gen, re.S)
    assert sm, "Could not extract script from patched generate frame"
    import shutil
    node_bin = shutil.which("node")
    if node_bin:
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as tf:
            tf.write(sm.group(1))
            tmp_js = tf.name
        res = subprocess.run([node_bin, "--check", tmp_js], capture_output=True, text=True)
        if res.returncode != 0:
            print("JS SYNTAX ERROR:", res.stderr)
            raise SystemExit(1)
        print("Frame 2 JS syntax check: PASSED")
    else:
        print("node not on PATH; skipping offline syntax check (will verify in browser)")

    # no divider lines: the node cards' header line is the workshop's one divider that is not drawn with --hairline
    gen, node_lines = re.subn(r",?\s*borderBottom: '1px solid #1F1F1F'", "", gen)
    assert node_lines == 2, f"expected the two node-header lines in the workshop, found {node_lines}"
    # ... and the viewport toolbar's button separators, one component that draws a 1 px span
    gen, seps = re.subn(r'return /\*#__PURE__\*/ jsxDEV\("span", \{\s*"aria-hidden": true,\s*'
                        r'className: "mx-1 h-4 w-px shrink-0 bg-\[#1F1F1F\]"\s*\}, void 0, false, \{[^{}]*\}, \w+\);',
                        "return null;", gen)
    assert seps == 1, f"expected the viewport toolbar's separator in the workshop, found {seps}"
    data["frames"][2]["content"] = gen

    # 3. Connect Frame 4 (creator_studio) reviews state to localStorage['pbrmax.studio.reviews.v1']
    cs = data["frames"][4]["content"]
    old_cs_reviews = "var _useState9 = source_sliced_to_array((0,react.useState)(SEED_REVIEWS), 2), reviews = _useState9[0], setReviews = _useState9[1];"
    assert old_cs_reviews in cs, "Could not find SEED_REVIEWS useState in creator_studio"
    new_cs_reviews = """var _useState9 = source_sliced_to_array((0,react.useState)(function() {
        try {
            var extra = JSON.parse(localStorage.getItem('pbrmax.studio.reviews.v1') || '[]');
            if (Array.isArray(extra) && extra.length) return extra.concat(SEED_REVIEWS);
        } catch (_) {}
        return SEED_REVIEWS;
    }), 2), reviews = _useState9[0], setReviews = _useState9[1];"""
    cs = cs.replace(old_cs_reviews, new_cs_reviews, 1)
    # Update TIER_INFO & align creator_studio with PBRMAX 2.0 login + licensing terms
    cs = cs.replace("isLoggedIn: false,", "isLoggedIn: true,", 1)
    cs = cs.replace("标准商用", "个人项目授权")
    cs = cs.replace("扩展商用", "企业商用授权")
    cs = cs.replace("name: '扫描级',\n        en: 'Scan-grade',", "name: 'PBRMAX 扫描级',\n        en: 'Scan-grade',", 1)
    cs = cs.replace("name: '社区级',\n        en: 'Community-grade',", "name: '原创资产',\n        en: 'Original',", 1)
    cs = cs.replace("name: '生成级',\n        en: 'Generated',", "name: 'AI 生成',\n        en: 'AI Generated',", 1)
    # no divider lines: the 1 px accent rule across the top of a creator-studio card
    cs, card_tops = re.subn(r'/\*#__PURE__\*/ _?jsxDEV\("span", \{\s*"aria-hidden": true,\s*className: "absolute inset-x-0 top-0 h-px",'
                            r'\s*style: \{\s*backgroundColor: color\s*\}\s*\}, void 0, false, \{[^{}]*\}, \w+\),\s*', "", cs)
    assert card_tops == 1, f"expected the creator studio's card-top rule once, found {card_tops}"
    data["frames"][4]["content"] = cs

    # Replace Frame 1 (discover -> 「资产库」 pure 3D library) with assets_v2.html
    assets_v2_html = (ROOT / "assets_v2.html").read_text(encoding="utf-8")
    data["frames"][1]["name"] = "discover"
    data["frames"][1]["aliases"] = ["discover", "assets", "library", "page-2"]
    data["frames"][1]["content"] = assets_v2_html

    # Replace Frame 2 (generate -> 「工坊」 dynamic multi-paradigm workshop) with workshop_v2.html
    workshop_v2_html = (ROOT / "workshop_v2.html").read_text(encoding="utf-8")
    data["frames"][2]["name"] = "generate"
    data["frames"][2]["content"] = workshop_v2_html

    # Replace Frame 3 (dashboard -> 「我的资产」 management & data hub) with my_assets_v2.html
    my_assets_v2_html = (ROOT / "my_assets_v2.html").read_text(encoding="utf-8")
    data["frames"][3]["name"] = "dashboard"
    data["frames"][3]["aliases"] = ["dashboard", "my_assets", "page-4"]
    data["frames"][3]["content"] = my_assets_v2_html

    # Append Frame 5: Creator Program Brand & Community Showcase Page
    data["frames"].append({
        "name": "creator_program",
        "aliases": ["creator_program", "creators", "page-6"],
        "content": CREATOR_PROGRAM_HTML
    })

    # Append Frame 6: Pure 2D Concept Search & Grow-into-3D Atlas (「图谱」)
    atlas_v2_html = (ROOT / "atlas_v2.html").read_text(encoding="utf-8")
    data["frames"].append({
        "name": "atlas",
        "aliases": ["atlas", "world_atlas", "tupu", "page-7"],
        "content": atlas_v2_html
    })

    # Append Frame 7: Dedicated PBRMAX MCP / Plugin / CLI Hub Page
    mcp_v2_html = (ROOT / "mcp_v2.html").read_text(encoding="utf-8")
    data["frames"].append({
        "name": "mcp",
        "aliases": ["mcp", "plugin", "cli", "developers", "page-8"],
        "content": mcp_v2_html
    })

    # Unify TopNav in remaining React frame (creator_studio) -> 资产库 | 图谱 | 工坊 | 我的资产
    for fi in (4,):
        fc = data["frames"][fi]["content"]
        fc = fc.replace("返回资产库", "返回")
        for fn_name in ("jsxDEV", "_jsxDEV"):
            anchor_nav = f"""/*#__PURE__*/ {fn_name}(NavItem, {{
                            active: currentPageId === 'discover',
                            label: "资产库",
                            onClick: function onClick() {{
                                return onNavigate('discover');
                            }}
                        }}"""
            if anchor_nav in fc:
                extra_atlas = anchor_nav + f""", void 0, false),
                        /*#__PURE__*/ {fn_name}(NavItem, {{
                            active: currentPageId === 'atlas',
                            label: "图谱",
                            onClick: function onClick() {{
                                return onNavigate('atlas');
                            }}
                        }}"""
                # Match carefully with the trailing comma/args after anchor_nav by inserting right before the second NavItem (工坊)
                break
        # Cleanly insert 图谱 before 工坊 and 我的资产 after 工坊
        for fn_name in ("jsxDEV", "_jsxDEV"):
            target_ws = f"""/*#__PURE__*/ {fn_name}(NavItem, {{
                            active: currentPageId === 'generate',
                            label: "工坊","""
            if target_ws in fc:
                fc = fc.replace(
                    target_ws,
                    f"""/*#__PURE__*/ {fn_name}(NavItem, {{
                            active: currentPageId === 'atlas',
                            label: "图谱",
                            onClick: function onClick() {{ return onNavigate('atlas'); }}
                        }}, void 0, false),
                        """ + target_ws,
                    1
                )
                break
        # Append 我的资产 tab right after 工坊 tab inside GlobalNav
        fc = re.sub(
            r'(\}\s*,\s*this\)\s*\n\s*\]\s*\n\s*\},\s*void 0,\s*true,\s*\{\s*\n\s*fileName:\s*"/workspace/prototype/src/components/GlobalNav\.tsx",\s*\n\s*lineNumber:\s*87)',
            r'}, this), /*#__PURE__*/ jsxDEV(NavItem, { active: currentPageId === "dashboard", label: "我的资产", onClick: function() { return onNavigate("dashboard"); } }, void 0, false) ]\n                }, void 0, true, {\n                    fileName: "/workspace/prototype/src/components/GlobalNav.tsx",\n                    lineNumber: 87',
            fc,
            count=1
        )
        # Frame 2 uses _jsxDEV inside GlobalNav scope
        if fi == 2:
            fc = fc.replace('/*#__PURE__*/ jsxDEV(NavItem, { active: currentPageId === "dashboard"', '/*#__PURE__*/ _jsxDEV(NavItem, { active: currentPageId === "dashboard"')
        data["frames"][fi]["content"] = fc

    # Inject shared scripts cleanly across frames: store -> export -> viewer (home/discover/atlas) -> gen (atlas) -> credits -> checkout
    store_js = (ROOT / "pbrmax_store.js").read_text(encoding="utf-8")
    export_js = (ROOT / "pbrmax_export.js").read_text(encoding="utf-8")
    viewer_js = (ROOT / "pbrmax_viewer.js").read_text(encoding="utf-8")
    # Client of the local image API (server/index.mjs); Mind Palace creates concept images with it.
    gen_js = (ROOT / "pbrmax_gen.js").read_text(encoding="utf-8")
    model_js = (ROOT / "pbrmax_model.js").read_text(encoding="utf-8")
    credits_js = (ROOT / "pbrmax_credits.js").read_text(encoding="utf-8")
    checkout_js = (ROOT / "pbrmax_checkout.js").read_text(encoding="utf-8")

    for f in data["frames"]:
        if "</head>" in f["content"]:
            head_tags = f"\n<script>\n{store_js}\n</script>\n<script>\n{export_js}\n</script>"
            if f["name"] in ("discover","dashboard","atlas","generate"):
                head_tags += '\n<script src="pbrmax_real_catalog.js?v=2"></script>'
            if f["name"] in ("home","discover","atlas","generate"):
                head_tags += f"\n<script>\n{viewer_js}\n</script>"
            # Shared UI tokens (dark greyscale). Linked last so it follows each frame's own <style> and the :root
            # aliases in the token file win. Only link pbrmax_ui_components.css on frames that actually use .ui-* classes.
            if 'href="pbrmax_ui_tokens.css' not in f["content"]:
                head_tags += '\n<link rel="stylesheet" href="pbrmax_ui_tokens.css?v=1" />'
            if 'href="pbrmax_ui_components.css' not in f["content"] and re.search(r'\bui-(?:tile|card|btn|input|chip|divider|scrim)\b', f["content"]):
                head_tags += '\n<link rel="stylesheet" href="pbrmax_ui_components.css?v=1" />'
            # 心灵宫殿 (atlas) names its colours the other way round — --surface is the page and --elevated a card —
            # so the kit's aliases are re-pointed for that frame only, after the kit itself.
            if f.get("name") == "atlas":
                head_tags += '\n<style id="ui-kit-page-aliases">:root{--surface:var(--ui-bg);--elevated:var(--ui-surface)}</style>'
            # Client of the local image API (分支功能): atlas 与工坊用 pbrmax_gen.js 生成概念图/视图,
            # 工坊再把 API 返回的模型交给 pbrmax_model.js 绘制（在 viewer 之后加载）。
            if f["name"] in ("atlas", "generate"):
                head_tags += f"\n<script>\n{gen_js}\n</script>"
            if f["name"] == "generate":
                head_tags += f"\n<script>\n{model_js}\n</script>"
            f["content"] = f["content"].replace("</head>", head_tags + "\n</head>", 1)
        if "</body>" in f["content"]:
            tags = f"\n<script>\n{credits_js}\n</script>\n<script>\n{checkout_js}\n</script>"
            f["content"] = f["content"].replace("</body>", tags + "\n</body>", 1)

    # the first version's palette → the grayscale kit, on the pages that still carried it (the two React frames and
    # the creator program with its gold; the dashboard and the shell with blue-tinted near-blacks)
    for f in data["frames"]:
        if f["name"] in ("creator_studio", "creator_program", "dashboard"):
            f["content"], stats = unify_palette(f["content"])
            print(f"Palette → kit in '{f['name']}': {stats['text']} text, {stats['surface']} surface, "
                  f"{stats['line']} line, {stats['token']} stated token values")

    # WP-10: Global Glossary Replacement + Automated Banned-Term Gate
    GLOSSARY = [
        ("生成 · PBRMAX AI", "生成 3D"),
        ("去环境光", "无烘焙光照"),
        ("Delighting", "无烘焙光照"),
        ("DELIGHTED", "无烘焙光照"),
        ("Delighted", "无烘焙光照"),
        ("生成级", "AI 生成"),
        ("社区级", "原创资产"),
        ("Community-grade", "Original"),
        ("MorphAny3D", "PBRMAX AI"),
    ]
    for f in data["frames"]:
        c = f["content"]
        for old_w, new_w in GLOSSARY:
            c = c.replace(old_w, new_w)
        f["content"] = c

    BANNED = ["原胚", "扫描先验", "扫描风", "去死光", "光学筛", "意图解析", "许愿", "MorphAny3D", "Nano Banana", "Tripo", "Rodin", "混元"]
    hits = []
    for f in data["frames"]:
        c = f["content"]
        for bw in BANNED:
            if bw in c:
                pos = c.find(bw)
                snippet = c[max(0, pos - 30):pos + 40].replace("\n", " ")
                hits.append((f["name"], bw, snippet))
    if hits:
        for fn, bw, sn in hits:
            print(f"BANNED TERM HIT in frame '{fn}': '{bw}' -> ...{sn}...")
        raise SystemExit(1)
    print("WP-10 Banned-Term Gate: PASSED (0 hits across all frames)")

    # Intern byte-identical script tags after palette processing and the glossary gate.
    # Each frame still executes its own copy. Distinct themed versions stay distinct.
    scripts = []
    def intern(match):
        tag = match.group(0)
        if tag not in scripts:
            scripts.append(tag)
        return f"<!--pbr-shared:{scripts.index(tag)}-->"
    for frame in data["frames"]:
        original = frame["content"]
        frame["content"] = re.sub(r"<script>\s*/\* PBRMAX .*?</script>", intern, original, flags=re.S)
        restored = re.sub(r"<!--pbr-shared:(\d+)-->", lambda m: scripts[int(m[1])], frame["content"])
        assert restored == original, frame["name"]
    data["sharedScripts"] = scripts

    # Re-serialize into Flowith-style persistent Left-Right Global Shell
    shell_tpl, shell_stats = unify_palette((ROOT / "pbrmax_shell_template.html").read_text(encoding="utf-8"))
    print(f"Palette → kit in the shell: {shell_stats['text']} text, {shell_stats['surface']} surface, {shell_stats['line']} line")
    assert "__PBRMAX_DATA_JSON__" in shell_tpl, "Shell template missing __PBRMAX_DATA_JSON__ placeholder"
    new_json = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    out_html = shell_tpl.replace("__PBRMAX_DATA_JSON__", new_json, 1)
    pq_html = (ROOT / "pbrmax_points_quota_v2.html").read_text(encoding="utf-8")
    pq_json = json.dumps(pq_html, ensure_ascii=False).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    out_html = out_html.replace("__POINTS_QUOTA_HTML_JSON__", pq_json, 1)
    language = (ROOT/'pbrmax_language.js').read_text(encoding='utf-8')
    out_html = out_html.replace('__LANGUAGE_JS__', language, 1)
    out_html = bust_local_assets(out_html)
    for label, content in [("shell",shell_tpl),("points",pq_html),("language",language)]:
        for term in BANNED:
            if term in content:
                raise SystemExit(f"WP-10: {label} contains {term}")
    OUT.write_text(out_html, encoding="utf-8")
    print(f"Wrote merged Flowith-shell prototype: {OUT} ({OUT.stat().st_size:,} bytes)")

    # Keep standalone mcp/index.html strictly synced from canonical mcp_v2.html so the two never drift.
    sync_standalone_mcp()


def sync_standalone_mcp():
    src_path = ROOT / "mcp_v2.html"
    dst_path = ROOT / "mcp" / "index.html"
    if not src_path.exists() or not dst_path.parent.exists():
        return
    src = src_path.read_text(encoding="utf-8")
    solo_css = """
/* Standalone preview header (only injected in mcp/index.html) */
.mcp-solo-bar {
  position: sticky; top: 0; z-index: 60; height: 54px; padding: 0 24px;
  background: rgba(11,11,13,0.92); backdrop-filter: blur(14px);
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
}
.mcp-solo-l { display: inline-flex; align-items: center; gap: 12px; }
.mcp-solo-l img { filter:invert(1); height: 16px; width: auto; display: block; }
.mcp-solo-tag {
  font-family: var(--mono); font-size: 11px; color: var(--t2);
  padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.1);
}
.mcp-solo-r { display: inline-flex; align-items: center; gap: 8px; }
.mcp-solo-link {
  height: 30px; padding: 0 11px; border-radius: 8px;
  font-size: 12.5px; color: var(--t2); text-decoration: none;
  display: inline-flex; align-items: center; transition: background 140ms, color 140ms;
}
.mcp-solo-link:hover { background: rgba(255,255,255,0.08); color: #FFFFFF; }
"""
    solo_bar = """  <header class="mcp-solo-bar" aria-label="PBRMAX MCP 独立预览导航">
    <div class="mcp-solo-l">
      <a href="../pbrmax-workshop-merged.html" style="display:inline-flex;align-items:center"><img src="../assets/pbrmax-wordmark.svg" alt="PBRMAX" /></a>
      <span class="mcp-solo-tag">MCP · 独立原型项目</span>
    </div>
    <div class="mcp-solo-r">
      <a class="mcp-solo-link" href="../pbrmax-workshop-merged.html#discover">资产库</a>
      <a class="mcp-solo-link" href="../pbrmax-workshop-merged.html#dashboard">个人中心</a>
      <a class="mcp-solo-link" href="../pbrmax-workshop-merged.html#mcp">在主站中打开 ↗</a>
    </div>
  </header>
  <main class="mcp-page">"""
    out = src.replace("</style>", solo_css + "</style>", 1)
    out = out.replace('<body>\n<main class="mcp-page">', '<body>\n' + solo_bar, 1)
    # Prefix relative asset & shell links with ../ (skip already-prefixed ones)
    out = re.sub(r"""(["'])((?:assets|pbrmax_asset_samples)/)""", r"\1../\2", out)
    out = out.replace("'pbrmax-workshop-merged.html#'", "'../pbrmax-workshop-merged.html#'")
    dst_path.write_text(out, encoding="utf-8")
    print(f"Synced standalone MCP page: {dst_path} ({dst_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
