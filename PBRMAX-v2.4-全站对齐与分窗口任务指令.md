# PBRMAX 2.0 · v2.4 全站对齐与分窗口任务指令

> **唯一真源文档**：`PBRMAX-工坊v2产品设计规划.md`（v2.4 · 2026-12-28）  
> **统一规范门禁**：`AGENTS.md`（U01–U24 视觉规范 + 中性灰 `R=G=B` + 禁止 `transition: all` / 原生 Emoji + `#33CD96`/`#2FB1FF` 提示条黑字）  
> **保护红线**：严禁修改 `pbrmax-landing-page`；严禁覆盖其他兄弟窗口未提交的本地改动；`pbrmax-auth-cert`（`feat/auth-cert`）为 P0 先行上线线，本轮无需返工。

---

## 指令 1 · 发给「PBRMAX - 工坊」
- **工作目录**：`/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-studio`（分支 `feat/workshop`）
- **注意**：请保留你当前本地未提交的 `workshop_v2.html` / `pbrmax_viewer.js` / `assets/upload-test-samples/` 改动；合并前先 `git fetch origin` 对齐主仓 `v2.4` 真源文档，**不要再往 `PBRMAX-工坊v2产品设计规划.md` 写入旧版 v2.3**。

```markdown
【HQ v2.4 对齐指令 · 工坊（#generate）】

总控窗口已将 12-26《体检报告对齐版》与 12-28《全站协同与场景闭环版》合并矫正为唯一真源 `PBRMAX-工坊v2产品设计规划.md`（v2.4），请先对齐文档口径并按以下 5 条收敛 Stage 1 改造：

1. **交互主态正式定型**：确认采用「左悬浮 4 步轻 DCC（模型 · 拆件 · 拓扑 · 纹理★）+ 满高 3D 视口 + 右侧唯一 PBRMAX Agent 对话与账单」。所有异步扣分统一走右侧单一账单确认；完整节点图退居右上角 `···` 菜单的只读「查看构建配方」。
2. **血统自动跃迁 + 严守窄闭环**：资产库 8K 实扫（`scan_3d`）进工坊锁定 `① 模型` 并默认直达 `④ 纹理`（或 `② 拆件`）；继续保持 `475/475` 精确 ID 绑定、缺失/失权阻断不兜底、`projectId / sourceAssetId / derivedAssetId` 分离与完整快照续作。
3. **新增 植物品类专属生态参数态**：承接 `isPlant: true（统一归属 assetKind: 'scan_3d'）` 时，自动隐藏「拆件 / 拓扑」，切换为「生态参数面板（季节枯荣 / 雨湿附着 / 生长阶段 / LOD / 同生态位植物一键替换）」。
4. **守住 Web 工坊边界**：工坊仅承接单件精造、小组合件（2–8 件）、`scene_video_bom` 中的少数异形缺件补差与统一环境材质配方预览；**不要在浏览器 WebGL 里硬扛 46–300 件大场景总装**，整套 BOM 明确提供「一键转交 `#mcp` 推入本地 UE5/Blender」出口。
5. **WP-10 唯一红线清理**：全面排查顶栏、对话头、思考提示与 Toast，将任何 `Astra` / `GPT-6.3` / `OpenAI` 字样统一改为 **`PBRMAX Agent`**（仅底部「3D 生成引擎选择器」允许公开展示外部旗舰 3D 模型档位）。

完成后请自检 `code_health_audit.cjs`、`verify_audit_fixes.cjs`（`475/475`、`9/9 PASS`）、WP-10 门禁 0 违规，提交推送至 `feat/workshop` 后回报总控。
```

---

## 指令 2 · 发给「pbrmax - 心灵宫殿」
- **工作目录**：`/Users/xijie/.gemini/antigravity/scratch/pbrmax-mind-palace`（分支 `feat/mind-palace`）
- **注意**：请保留你当前本地未提交的 `atlas_v2.html` 滚动条防抖修复改动，先 `git fetch origin` 对齐主仓 `v2.4`。

```markdown
【HQ v2.4 对齐指令 · 心灵宫殿（#atlas）】

总控窗口已采纳你对「极简前台产品感」的客观反驳，并正式敲定全站 v2.4 真源规划（`PBRMAX-工坊v2产品设计规划.md`），请按以下 4 条边界落地「场景拆解 / Scene BOM」与工坊、MCP 联动：

1. **严格守住极简入口（0 视觉污染）**：
   - 搜索框（首屏 + 画廊底栏）保持 100% 纯粹（只搜图 / 找相似），**坚决不加拆解入口**；
   - 单品生图起点页**不恢复笨重双 Tab**，采用「工坊跳转静默直达 + 二级轻量入口」进入独立的场景拆解视图。
2. **纯白极简画廊风 + 贴边轮廓高亮**：
   - 场景拆解视图延续纯白极简风格，左侧参考原画/视频关键帧使用青色贴边轮廓（SVG 多边形贴边描边，非粗糙矩形框）；
   - 右侧 BOM 资产卡片每卡仅保留 3 个要素：**裁切缩略图 + 右上勾选圆点 / 资产名 + 单一极短状态词（`8K 实扫命中` / `PBRMAX 资产库`（绿 #33CD96） / `心灵宫殿`（蓝 #2FB1FF） / `未命中`（虚线框真实裁切））/ 悬停图内轻操作按钮**（砍掉多余分类标签）。
3. **补齐三层匹配（PBRMAX 资产库 / 心灵宫殿 / 未命中真实裁切）与参考视频入口预埋**：
   - BOM 预命中结果区分 `scan_3d`（PBRMAX 资产库 8K 实扫）与 `isPlant: true`（PBRMAX 资产库植物品类）；
   - 为「参考视频 / 空间多帧 ＋ 风格变化原画」预留轻量演示入口（不破坏单品生图默认流程）。
4. **双出口精准导流（Handoff v2）**：
   - 少数「待补差」异形件 → 发送 `assetKind: 'scene_video_bom'` / `'four_view'` 至 **工坊（`#generate`）** 补差精造；
   - 整套已命中 BOM 清单 → 提供 **「通过 MCP 整包推入 UE5 / Blender」** 出口，跳至 `#mcp` 并携带 `sceneBom` 清单。

完成后请验证无滚动条抖动、0 JS 错误 / 0 404，严格符合 `AGENTS.md`（U01–U24、中性灰、无 `transition: all`/Emoji），提交推送至 `feat/mind-palace` 后回报总控。
```

---

## 指令 3 · 发给「PBRMAX - 资产库与市场」
- **工作目录**：`/Users/xijie/.gemini/antigravity/scratch/pbrmax-assets-market`（分支 `feat/assets-market`，当前干净且与 `origin/main` 同步）

```markdown
【HQ v2.4 对齐指令 · 资产库与市场（#discover / #my_assets）】

总控窗口已发布 `PBRMAX-工坊v2产品设计规划.md`（v2.4 全站统一真源），请在不破坏现有 `475/475` 精确编号与市场 `fixedPrice` 计费的前提下，补齐唯一 PBRMAX 资产库统一归属（EcoPlants 为母公司，非独立资产库）：

1. **统一核心品类与能力标**：
   - 在侧栏/顶部筛选中明确呈现三大核心品类：`建筑与器物`、`生态植物`、`PBR 材质`（保持极简中性灰风格，不花哨）；
   - 植物类资产卡片与详情页支持植物专属能力标签（`季节变体` / `生长阶段` / `LOD` / `引擎就绪`），建筑/器物类标注（`8K 实扫` / `可调尺寸` / `一键换肤` / `MCP 直调`）。
2. **维基档案升级为「同规制 / 同场景搭配」**：
   - 在资产详情页轻量增加同风格/同场景配套推荐（如宋代石灯笼 → 联动推荐同场景青苔石阶与 禅意松竹（PBRMAX 资产库）），一键加购或带入工坊。
3. **带入工坊 Handoff v2 对齐**：
   - 从资产详情点击「在工坊中打开」时，准确透传 `assetKind: 'scan_3d'` 或 `isPlant: true` 及精确 `sourceAssetId`，绝不降级成参考图。
4. **整包场景授权样张准备**：
   - 在 `pbrmax_checkout.js` / `my_assets_v2.html` 预留「场景 BOM 整包订单」的**单张《场景级企业项目商用授权证书》**展示逻辑（附明细清单，区分 `CLEAN-IP 实扫` 与 `AI 补差`），兼容国内专票与海外 US/EU/JP 账单语义。

完成后请跑通 `code_health_audit.cjs`、`verify_audit_fixes.cjs` 与页面实测（确认 `0 JS errors / 0 404s`），提交推送至 `feat/assets-market` 后回报总控。
```

---

## 指令 4 · 发给「PBRMAX 2.0 MCP」（含主仓 `mcp_v2.html`）
- **说明**：`#mcp` 在 v2.4 中升格为 **「AI 原生公民（Agent）第一商业通道」**；当前独立目录 `pbrmax-mcp` 不在本机，可由总控或在原 MCP 窗口 [PBRMAX 2.0 MCP](conversation://9d065ad5-2003-4048-a48e-21a5c7d26a28) 对齐 `mcp_v2.html`（及自动同步的 `mcp/index.html`）执行。

```markdown
【HQ v2.4 对齐指令 · MCP（#mcp / mcp_v2.html）】

总控窗口已将 `#mcp` 升格为「AI 原生公民（Agent）第一商业通道」，请在 `mcp_v2.html` 中补齐以下 3 项企业级核心能力（保持现有 `快速接入 / API 密钥 / 确认与记录` 三 Tab 极简卡片布局与 `AGENTS.md` U01–U24 规范）：

1. **4 大标准 Agent 工具契约展示（「快速接入」Tab）**：
   - 清晰列出对外开放的 4 个标准工具及用途示例：`search_pbrmax_assets`（检索 PBRMAX 资产库）、`apply_pbr_material_and_weathering`（批量换肤）、`edit_asset_part_or_spawn_variants`（改参/微调/变体繁衍）、`export_openusd_scene_package`（拉取 OpenUSD 场景包推入 UE5 / Blender）。
2. **企业积分预算熔断安全阀（「API 密钥」与「确认与记录」Tab）**：
   - 在密钥配置卡片增加 **单次调用自动放行上限**（如 `≤ 20 积分静默放行`）与 **单日总预算熔断上限**（如 `200 积分 / 日`）；
   - 在「确认与记录」中清晰演示超过阈值后自动挂起为「待人工审批」的拦截记录与一键批准/拒绝操作（低于阈值标为「预算内自动放行」）。
3. **承接 Scene BOM 整包推送与单张商用授权回执**：
   - 支持接收来自心灵宫殿/工坊携带的 `sceneBom` 清单，生成可直接复制给本地 UE5 / Blender / Claude / Cursor 的整包拉取指令与 **「单张场景级企业商用授权明细摘要」**，并诚实标注原型模拟态与正式生产包边界。

严禁露出 `Astra` / `GPT-6.3` 等内部编排模型名；完成后运行 `build_merged_prototype.py`（自动同步 `mcp/index.html`）与 `code_health_audit.cjs`，回报总控合并。
```

---

## 同步备注 · 已独立先行线
- **`PBRMAX - 登录与认证`**（`pbrmax-auth-cert`，分支 `feat/auth-cert`，已合入主仓 `b25adc0`）：按 v2.4 为 **P0 第一批独立上线线**，当前包含独立开发评审台（`auth/`）、国内/海外双轨认证与法律协议页（`legal.html`），**本轮无需返工**。
- **`PBRMAX Landing Page 规划`**（`pbrmax-landing-page`）：按既定保护规则保持不动。
