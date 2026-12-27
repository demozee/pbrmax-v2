# PBRMAX 2.0 仓库统一规范（AGENTS.md）

本文件对 `pbrmax-v2` 全仓库（主仓与工坊 / 资产库与市场 / 心灵宫殿各模块仓）**自动常驻生效**。执行任何 UI 设计、代码改动、文案调整或审查任务前，必须同时遵守本文件与全局 Skill `ui-craft-standards`（`~/.gemini/config/skills/ui-craft-standards/SKILL.md`）的 **U01–U24** 铁律。

## 1. 仓库分工与绝对红线

- **严禁触碰** `/Users/xijie/.gemini/antigravity/scratch/pbrmax-landing-page`（`feat/landing-page`），除非用户明确要求。
- 模块对应分支：
  - 工坊（`workshop_v2.html`）：`feat/workshop`
  - 资产库与市场 / 个人中心 / 创作者发布（`assets_v2.html` / `my_assets_v2.html` / `creator_studio_v2.html`）：`feat/assets-market`
  - 心灵宫殿（`atlas_v2.html`）：`feat/mind-palace`
  - 总控合并与发布：`main`（运行 `python3 build_merged_prototype.py` 重新生成 `pbrmax-workshop-merged.html`）
- 修改 `pbrmax-workshop-merged.html` 前必须先改源文件并经 `build_merged_prototype.py` 打包；提交前必须通过 `Frame 2 JS syntax check` 与 `WP-10 Banned-Term Gate`。

## 2. PBRMAX 2.0 专属视觉与色板硬规

1. **深色暗房色板（严禁偏色）**：
   - 必须使用严格纯中性深灰（`R = G = B`）：`#000000` / `#0B0B0B` / `#0F0F0F` / `#121212` / `#161616` / `#1A1A1A` / `#1E1E1E` / `#242424` / `#2A2A2A` / `#363636` / `#5E5E5E` / `#848484`。
   - **禁止**引入带蓝/紫偏色的暗灰（如 `#9898A2`、`#6E6E78`、`#181A1F`、`#f1f3f4`、`#dadce0` 等），避免干扰美术师对 3D PBR 贴图色准的判断。
2. **品牌强调色与弹窗黑字红线**：
   - 全局品牌绿：`#33CD96`（`--ui-success`）
   - 全局品牌蓝：`#2FB1FF`（`--ui-info`）
   - **`#000000` 黑色文字仅允许用在 `#33CD96` 和 `#2FB1FF` 背景的通知 toast 弹窗上**；其余深色按钮/标签/常规弹窗禁止随意配黑字蓝底。
3. **浅色高信任弹窗规约**（登录注册、3 步创作者认证）：
   - 纯白 `#FFFFFF` 背景、固定弹窗尺寸、固定标题区与固定底栏，仅在中间切换步骤内容（严禁嵌套弹窗）。
   - 辅助色块仅用浅蓝 `#9BD6FF` 描边，**不做彩色铺底填充**；弱取消按钮用纯文字（不做胶囊）；主按钮使用 `#111111` 黑底 `#FFFFFF` 白字胶囊。
4. **圆角与字体标尺**：
   - 严格沿用 `pbrmax_ui_tokens.css` 语义令牌（`--ui-radius-sm/md: 12px`、`--ui-radius-lg: 20px`、`--ui-radius-xl: 24px`、`--ui-radius-pill: 999px`），禁止随意新造零散圆角（如 `3px/5px/7px/9px/11px/13px/15px/17px`）。
   - 数字、价格、积分、面数、维度、百分比统一启用 `font-variant-numeric: tabular-nums`。

## 3. UI 工艺与去廉价感必查清单（对应 U01–U24）

- **禁彩色左边框（U01）**、**禁卡片套卡片（U02）**、**禁 emoji 充当 UI 图标（U03）**。
- **删废话、二次做减法（U05）**；每个区块/底栏**仅 1 个主 CTA（U07）**。
- **标签只用于异常或强阻断态（U09）**，例如 `IP 受限`、`失败`、`草稿未签发`；正常态资产不堆砌彩色胶囊。
- **永不嵌套弹窗（U13）**；列表与历史记录**整行可点击（U14）**；图片与顶栏导航锁死尺寸**拒绝布局偏移（U15）**。
- **禁用 `transition: all`、`scale(0)` 弹入与无替代焦点环的 `outline: none`（U16 / U23）**；动效克制在 `150–250ms` 物理缓动。
- **统一骨架屏（U11）**；语义化 `<button>` / `<a href>` 与纯图标 `aria-label`（U22 / U23）。

## 4. 文案、业务与诚实性红线

- **WP-10 禁词纪律**：上方导航、标题、提示、思考态严禁泄露内部模型名（如 `gpt-6.3-astra`）或研发黑话；仅工坊底部模型选择器允许展示旗舰卖点模型（`PBRMAX 3D · 实扫融合`、`Rodin Gen-2`、`Tripo 3.0`、`混元 3D 2.5`）。
- **创作者分成口径**：统一写 `最高 80%`，入口标题禁止写 `T+7` 账期（账期仅在规则说明内）。
- **精确编号与权属诚实**：
  - 资产库带入工坊必须全量精确 ID 查表，缺失或失权直接阻断，**严禁静默兜底到其他资产**。
  - 衍生项目（`projectId` / `derivedAssetId`）与母版（`sourceAssetId`）严格分离，保存完整工程快照并支持续作精确还原。
  - 个人空间仅生成「个人非商溯源记录」，仅企业商业空间且已构建非 IP 资产时签发「企业商业授权凭证」；草稿态不得挂载「已保存 / 商用授权可溯源」。
  - 导出配置 JSON 与复制 MCP 指令必须诚实表述，不得冒称已完成二进制交付或目标软件已入景。
