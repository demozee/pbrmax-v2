# PBRMAX 2.0 交互原型项目交接文档（Agent Handoff）

> 更新时间：2026-12-22
> 当前主分支：`main`（GitHub：`https://github.com/demozee/pbrmax-v2.git`）
> 在线预览（GitHub Pages）：`https://demozee.github.io/pbrmax-v2/pbrmax-workshop-merged.html#discover`
> 本地预览地址：`http://localhost:8766/pbrmax-workshop-merged.html#discover`（或 `#atlas`、`#mcp`、`#generate`）

---

## 1. 项目定位与硬性边界

- **项目路径**：`/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2`
- **项目性质**：PBRMAX 2.0 独立前端高保真交互原型（纯 HTML / CSS / Vanilla JS，零框架构建依赖），单文件发布产物为 `pbrmax-workshop-merged.html`（通过外层 Shell + `iframe[srcdoc]` 承载各个功能子页）。
- **严禁触碰的旧版目录**：绝对不要修改 PBRMAX 1.0 目录 `/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-demo` 或占用 `8765` 端口。
- **严禁手改构建产物**：**永远只改源文件，绝不直接编辑 `pbrmax-workshop-merged.html` 或 `mcp/index.html`**。每次改完源文件后必须执行构建脚本：
  ```bash
  python3 /Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2/build_merged_prototype.py
  ```
- **启动本地预览**：
  ```bash
  python3 -m http.server 8766 --directory /Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2
  ```

---

## 2. 架构与构建机制（`build_merged_prototype.py`）

`build_merged_prototype.py` 将外层 Shell、各业务子页、积分弹窗页及公共 JS 打包为主入口 `pbrmax-workshop-merged.html`（约 3.05 MB，部署需保留相对路径引用的脚本、样式与资源），同时同步生成独立入口 `mcp/index.html`：

1. **Shell 模板**：`pbrmax_shell_template.html`
   - 提供持久化全局顶部导航栏（`54px`）、右侧悬浮购物车/浏览记录胶囊（仅在 `#discover` 显示）、全局积分充值居中弹窗（`#pq-modal-ov`，内嵌 `<iframe id="pq-frame">`）、用户账号下拉菜单、以及子页路由与 `postMessage` 通信中枢。
2. **业务子页（注入为 `iframe[srcdoc]`）**：
   - `#atlas`（心灵宫殿）→ `atlas_v2.html`
   - `#discover`（资产库）→ `assets_v2.html`
   - `#mcp`（MCP 接入）→ `mcp_v2.html`（并自动同步到 `mcp/index.html`）
   - `#generate`（工坊）→ 内置/源自 `source_original.html`
   - `#dashboard`（个人中心）→ `my_assets_v2.html`
   - `#home` → `home_aaa.html`
3. **弹窗子页（注入 `__POINTS_QUOTA_HTML_JSON__`）**：
   - `pbrmax_points_quota_v2.html` → 嵌入 Shell 的 `#pq-modal-ov` 居中弹窗中，通过 `html.is-embed` 隐藏独立页头。
4. **构建期质量门禁与转换**：
   - **WP-10 禁用词门禁**：构建时自动扫描全部子页，确保前台文案不含内部开发/后台规则术语；控制台输出 `WP-10 Banned-Term Gate: PASSED (0 hits across all frames)` 方为通过。
   - **Palette → Kit 颜色重写器（重要踩坑点，见第 6 节）**：构建脚本会对 Shell 及部分子页中的十六进制灰阶色值做暗色主题 Token 自动替换（例如 `#6E7585` → `var(--ui-text-muted)`）。

---

## 3. 核心文件清单

| 文件 / 目录 | 作用说明 |
| --- | --- |
| `build_merged_prototype.py` | 唯一构建脚本：合并 Shell + 各子页 + 积分弹窗 + 同步 `mcp/index.html` + 跑 WP-10 门禁 |
| `pbrmax_shell_template.html` | 全局 Shell：顶栏、账号菜单、右侧悬浮购物车/历史胶囊、`#pq-modal-ov` 积分弹窗、iframe 路由与 `postMessage` 桥接 |
| `atlas_v2.html` | **心灵宫殿（`#atlas`）**：星空 Hero、420ms 下滑过渡、白色 5 列画廊与底部悬浮搜索框、Pinterest 式 Pin 详情页、`#studio` 全新资产创作弹窗流程 |
| `assets_v2.html` | **资产库（`#discover`）**：左侧可折叠筛选栏、顶部 Hero 轮播 + 右侧 4 卡运营栏、限时免费横幅、动态瑞士网格瀑布流、资产详情弹窗（含 10 条实景资产维基档案 + Fab 风格授权下拉 + 全屏灯箱）、场景包与 IP 典藏专题视图 |
| `pbrmax_points_quota_v2.html` | **积分充值方案 V2 弹窗**：4 档渐变卡片（`1px` 环绕流光描边）、自定义金额、企业/工作室 Tab、积分明细与开票 Tab |
| `mcp_v2.html` | **MCP 接入页（`#mcp`）**：独立开发分支 `feat/mcp` 已同步到主线，包含 3 步先试后买流程与 WebGL 3DGS/PBR 演示 |
| `pbrmax_checkout.js` | 全局结算弹窗、积分扣减/充值逻辑、购物车与 IP 单独咨询分栏（`可直接支付` / `IP 单独咨询`） |
| `pbrmax_credits.js` | 全局积分账本、账户类型（个人/企业）、资产价格计算（`PBRMAX_CREDITS.getAssetPrice(tier, mode)`） |
| `pbrmax_viewer.js` | 轻量 3D 预览器（含 `setView(yaw, pitch)` 供新版心灵宫殿调用） |
| `pbrmax_real_catalog.js` / `pbrmax_live_media.js` | 真实 PBRMAX 资产目录数据与实景媒体映射 |
| `pbrmax_language.js` / `pbrmax_store.js` / `pbrmax_export.js` | 简中、英文、日文切换（部分日文文案仍待补齐）、分空间存储、导出预设与清单 |
| `assets/` | 本地静态资源：`live/`（含 `ip_heritage_scene.webp` 等官网实景图）、`everyday-cutouts/`、`landmarks/`、`peach/`、`rock/`、`pbrmax-logo.png` |
| `pbrmax-workshop-merged.html` | **构建产物（勿手改）** |
| `mcp/index.html` | **构建产物（勿手改）** |

---

## 4. 各模块当前完成状态

### 4.1 全局顶栏（`pbrmax_shell_template.html`）
- 顶栏高 54px。左侧使用 `assets/pbrmax-wordmark.svg` 文字标，桌面高度 16px，三项纯文字导航 14px。右侧保留语言菜单、积分、MCP 和账户入口。
- **心灵宫殿专属透明→纯白切换**：
  - 仅在 `#atlas` 激活 `body.atlas-immersive`：首屏顶栏 `position: fixed` 无背景色、无底边线，所有现有控件直接浮于星空之上。
  - 下滑离开首屏前过渡为暗色半透（`topbar-scrim`）；进入白色画廊或 Pin 详情页时收到 `pbrmax-topbar-theme` 自动切换 `body.topbar-light` 纯白顶栏，所有现有控件均已适配浅色高对比样式（使用 `rgba(17,19,24,...)` 避开构建脚本暗色替换）。
  - 切回 `资产库` / `工坊` 时自动清除 `atlas-immersive` / `topbar-light` / `topbar-scrim`，恢复常规深色顶栏。

### 4.2 心灵宫殿（`atlas_v2.html` + `pbrmax_viewer.js`）
- 已从 `feat/mind-palace`（`574a248`）完整合入新版页面与创建流程：
  - **首屏星空 Hero**：`从灵感出发 / 创作真实的 3D 世界`，支持滚轮一滑顺滑 420ms 过渡至白色画廊（含触控板惯性防抖与星空 Canvas 自动暂停优化）。
  - **白色 5 列画廊（`#mp-explore`）**：底部 Cosmos 风格悬浮搜索框 + 右下角 `+` 快捷创作按钮。
  - **Pinterest 式 Pin 详情页（`#mp-pin-view`）**：左 3 列四视图大卡 + 右 2 列与下方 5 列无限相关灵感瀑布流，顶部偏移严格对齐 `54px` 顶栏。
  - **统一创作弹窗（`#studio`）**：支持从画廊或 Pin 详情页「引用创作」带入参考资产 Chip、提示词输入、品类/风格/材质/成色筛选与完整后续创建流程。

### 4.3 资产库（`assets_v2.html` + `pbrmax_checkout.js`）
- **顶部与栅格对齐**：
  - 左侧筛选栏可折叠，折叠按钮为 Iconoir `←|` 图标，与下方筛选箭头/单选圆/多选方严格共用右侧 `20px` 垂直中轴；筛选展开时隐藏顶栏左侧筛选按钮，收起时再显示。
  - `layoutGrid()` 动态计算 `--ds-col-w` 与 `--rail-w`，使「限时免费」卡片列宽与下方「全部资产」瀑布流 1:1 严格对齐，Hero 右侧 4 张运营卡片及搜索框右边界与瀑布流最右两列对齐。
  - Hero 右侧 `IP 典藏 · 古寺彩塑` 及专题页均已替换为官网实景场景图 `assets/live/ip_heritage_scene.webp`。
- **资产详情居中弹窗（`#dv`）**：
  - 无模糊半透明暗色遮罩（`rgba(0,0,0,0.48)`），右侧留白 `76px` 保持右侧悬浮购物车/浏览记录胶囊可见且可交互。
  - 左侧 `92%` 大图，点击直接进入全屏黑底灯箱（仅保留右上角 `×` 关闭，关闭后恢复详情弹窗与悬浮胶囊）。
  - 右侧顶部：资产类型标签 + `8K PBR · 实景扫描` + 右对齐可点击复制的 `ID:...`、大标题、可点击分类面包屑（点击关闭弹窗并筛选外层瀑布流，同时在瀑布流标题左侧显示返回按钮 `#grid-back-detail` 一键回到原详情页）。
  - **可折叠「档案」维基卡片（`#dv-wiki-card`）**：与下方「授权类型」同级标题、正文左对齐 `15px`、右侧垂直居中下拉箭头（右边距 `8px`）；已写入 10 条真实实景资产结构化档案（`四羊方尊`、`青铜簋`、`释迦殿彩塑`、`蓝花丹`、`桑叶`、`枇杷叶`、`岩石 MDCNR47CN301`、`椅子 MDCNT34UXX77`、`老式相机`、`安息香`），展开显示类属/产地与年代/特征/适合用于/参考来源。
  - **Fab 风格授权下拉 & 无边框双列详情**：支持 `个人非商业授权` 与 `企业商用授权` 切换；底部价格/限免左对齐，主操作按钮采用纯白全圆角胶囊（`999px`）+ 悬停 PBRMAX 品牌青蓝渐变（`#33CD96 → #2FB1FF`）扫光动效。
- **购物车与浏览记录**：
  - 采用 Iconoir `shopping-bag` 图标，支持加购抛物线小球飞入动效。
  - 购物车区分「可直接支付」与「IP 单独咨询」两类资产；打开状态下切换购物车与浏览记录不再重复播放弹出动画；清空按钮统一位于右上角。
  - 授权规则：**个人版无授权书（仅限非商业项目），企业版可下载具体项目电子授权证书**；购物车内不展示多余授权废话。

### 4.4 积分充值方案 V2 弹窗（`pbrmax_points_quota_v2.html`）
- 点击顶栏右上角积分胶囊打开 `#pq-modal-ov` 居中弹窗（支持 `×`、点击遮罩、`ESC` 关闭，并与主壳同步余额/账户类型/语言）。
- 4 档卡片采用克制缎面石墨渐变底色，悬停提亮：
  - `体验包`：淡冷灰蓝（静态底边）
  - `常用包 · 推荐`：PBRMAX 品牌蓝 `#4A8FE2`（`1px` 环绕流光 `9.5s`）
  - `工作室包`：蓝绿渐变（`1px` 环绕流光 `6.5s`）
  - `项目包`：PBRMAX 珊瑚红 `#E15241` + 明黄 `#F8E043` 渐变（`1px` 环绕流光 `4.8s`，**禁用橘色**）
- 环绕描边通过 `@property --rim-angle` + `conic-gradient` 直接绘制在 `border-box` 上，严格 `1px` 紧贴四边与 `16px` 圆角；企业/工作室 Tab 两张卡片同步一致。

---

## 5. 视觉与产品硬规范（接手必读）

1. **前台文案洁癖**：绝对不要把后台规则、防盗风控、内部字段名、冗余副标题写到前台 UI 上；面向创作者保持克制、专业、简洁。
2. **VI 色彩纪律**：
   - `#FAE319`（明黄）严格保留给付费积分数值与顶栏积分胶囊，不要滥用于「限免」标签或其他装饰。
   - 积分页「项目包」必须走 PBRMAX 珊瑚红 `#E15241` + 黄 `#F8E043`，不要偏橘色。
   - 主 CTA 按钮默认高对比纯白全圆角胶囊（`#F4F5F7`），悬停使用品牌青蓝渐变 `#33CD96 → #2FB1FF` 扫光。
3. **全局图标体系**：统一采用 **Iconoir** 线性风格；筛选栏单选用圆形选中、多选用方形选中。
4. **单次点击即生效**：任何筛选、弹窗、标签切换都不允许出现“需要点两下才生效”的 DOM 重复重建问题（见第 6 节）。

---

## 6. 关键技术踩坑与维护须知

1. **Shell 浅色样式避坑（Palette Rewriter）**：
   - `build_merged_prototype.py` 会把 `pbrmax_shell_template.html` 里的十六进制灰色（如 `#6E7585`、`#5A6272`）改写成暗色主题变量 `var(--ui-text-muted)`，导致白底顶栏下文字隐形。
   - **解法**：凡是 `body.topbar-light` 下的深灰/黑色文字，一律使用 `rgba(17, 19, 24, 0.58)` 写法，构建后会安全保留为 `rgba(0, 0, 0, 0.58)`。
2. **CSS 多层 `background` 语法陷阱**：
   - 多层 `background` 简写中，非最后一层不能写裸色值（如 `#1B1C20 padding-box`），否则浏览器会整条规则作废导致填充与 `border-box` 描边同时消失。必须包成 `linear-gradient(...) padding-box`。
3. **防止瀑布流 / 列表“点两下才生效”**：
   - `assets_v2.html` 中 `layoutGrid()` 的 `ResizeObserver` 已用 `requestAnimationFrame` 防抖并缓存 `gridW|cards.length`（非 `growOnly` 重建时清空缓存），避免鼠标按下瞬间触发回流吞掉 `click`。
   - `renderPacksCatalog()` 与 `renderCollectionHero()` 均带状态缓存键，避免交互时无条件 `innerHTML` 重写销毁正在点击的节点。
4. **价格接口返回值**：
   - `PBRMAX_CREDITS.getAssetPrice(tier, mode)` 直接返回数字（如 `10`、`100`），不是 `{ amount }` 对象。
5. **`iframe ↔ Shell` 核心 `postMessage` 协议**：
   - `navigate`：切换顶栏子页（`targetPageId` + `params`）
   - `pbrmax-topbar-theme`：心灵宫殿通知 Shell 切换顶栏态（`mode: 'transparent' | 'scrim' | 'light'`）
   - `pbrmax-open-credits-modal`：打开居中积分充值弹窗
   - `pbrmax-credits-updated` / `pbrmax-cart-updated`：同步积分余额与购物车角标
   - `pbrmax-detail-state` / `pbrmax-drawer-state` / `pbrmax-filter-state`：同步右侧悬浮胶囊位置与状态

---

## 7. Git 分支与未跟踪文件说明

- **主分支**：`main`（所有最新资产库、积分 V2、心灵宫殿合并、MCP 同步均已合入 `main`）。
- **历史功能分支**（远端保留备查）：
  - `feat/mind-palace`（`574a248`，已合并页面与创建流程到 `main`）
  - `feat/mcp`（`4f1fe04`，已同步到 `main` 的 `mcp_v2.html`）
  - `feat/live-media`（`0024e6c`，已合并）
- **本地未跟踪文件（请勿误删或误提交）**：
  - `PBRMAX-Points-V2-DevHandoff-20261217.zip`
  - `UX_REVIEW_v2.md`
  - `assets/everyday/`
  - `pbrmax_wireframe.css` / `pbrmax_wireframe.js`

---

## 8. 接手 Agent 快速验证清单

每次改动并运行 `python3 build_merged_prototype.py` 后，建议按以下顺序做 1 分钟冒烟检查：
1. 终端确认 `WP-10 Banned-Term Gate: PASSED (0 hits across all frames)`。
2. 打开 `http://localhost:8766/pbrmax-workshop-merged.html#atlas`：确认首屏顶栏透明悬浮 → 下滑进入白色画廊后顶栏变纯白且全部导航/胶囊文字清晰 → 点击卡片打开 Pin 详情页 → 点击「引用创作」打开 `#studio` 弹窗，控制台 `0` 报错。
3. 切到「资产库」（`#discover`）：确认顶栏恢复深色常规态 → 筛选栏展开/收起对齐 → 点开任意含档案资产（如 `释迦殿彩塑`）确认详情弹窗、档案折叠、授权下拉、全屏灯箱、返回原详情均单次点击生效。
4. 点击顶栏右上角积分胶囊：确认 V2 居中弹窗弹出，4 档卡片 `1px` 环绕流光描边顺滑，切换企业/工作室 Tab 正常。


## 9. 本地修补与回归检查

- 合并页的 sharedScripts 保存经主题和文案处理后的公共脚本。构建时逐页验证替换可以无损还原，运行时按路由装配。发布时记得同时纳入文字标 SVG 和 scripts/regression.cjs。
- 创作、草稿、画布以及搜索记录分个人与企业空间存储。旧版无归属数据留在原键，只有明确公开的旧作品作为公共参考展示。若需迁移私密旧数据，先确认归属并备份。工坊交接使用分空间的 sessionStorage，仅当前标签页消费。
- 保存及转入工坊默认私密，个人用户可单独发布。授权下拉只预览价格，用户确认切换才更换付款空间。企业项目重新绑定沿用原有规则，同步更新证书和资产记录。
- 本地合并页在 localhost 或 127.0.0.1 进行模拟充值，确认后仅修改本地账本。非本机预览保留现有外部付款入口。开票为演示记录。资产导出清单是 JSON 配置，不含模型或贴图。跨标签页结算使用浏览器 Web Locks 和提交前校验，实际商用仍需服务端校验、事务和重复请求保护。
- 测试需本机 Chrome 与可由 Node 解析的 playwright 包。启动本地服务后执行下方命令，端口可按实际情况更换。测试使用独立浏览器上下文，不使用日常浏览器中的钱包或草稿。

```bash
node scripts/regression.cjs http://127.0.0.1:8786/pbrmax-workshop-merged.html
```
