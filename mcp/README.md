# PBRMAX MCP · 前端交互原型独立子项目

本目录为 **PBRMAX 2.0** 主仓库（`https://github.com/demozee/pbrmax-v2.git`）下的 **MCP 独立前端原型子项目**，采用 **Monorepo 同仓多目录 + `feat/mcp` 独立分支 / `git worktree`** 协作模式，与主站原型并行开发、提交至同一个 Git 地址。

---

## 1. 工作区与 Git 协作规范

| 项 | 说明 |
| :--- | :--- |
| **同一 Git 仓库** | `https://github.com/demozee/pbrmax-v2.git` |
| **独立本地工作区** | `/Users/xijie/.gemini/antigravity/scratch/pbrmax-mcp`（建议在 Antigravity 新窗口将其设为活动工作区） |
| **专属开发分支** | `feat/mcp`（已关联 `origin/feat/mcp`，随时可提交与推送） |
| **主站工作区（勿在此改动）** | `/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-v2`（`main` 分支，端口 `8766`） |
| **独立本地预览** | `python3 -m http.server 8767 --directory /Users/xijie/.gemini/antigravity/scratch/pbrmax-mcp` → 访问 `http://localhost:8767/mcp/` |
| **线上独立预览（合入 `main` 后）** | `https://demozee.github.io/pbrmax-v2/mcp/` |

### 编辑边界（避免合并冲突）
- **专注编辑范围**：优先在 `mcp/` 目录内迭代前端交互原型（`mcp/index.html` 及新增的组件/样式/脚本）。
- **同步回主站壳体时**：若需要将 `mcp/` 的最新改版同步回主站顶部 Codex 图标进入的 `#mcp` 页，再同步更新根目录 `mcp_v2.html` 并运行 `python3 build_merged_prototype.py` 重新生成 `pbrmax-workshop-merged.html`。
- **禁止修改**：请勿改动主站的 `assets_v2.html`、`atlas_v2.html`、`my_assets_v2.html`、`home_aaa.html`，更不要触碰 1.0 目录 `pbrmax-workshop-demo`。

---

## 2. 当前原型定位与设计铁律

1. **参考标杆与视觉体系**
   - 页面结构参考 `https://www.libtv.com/plugin`：首屏景深扇形图标阵 → 两步自然语言安装卡片（Prompt-as-Installer） → 3 场景交互剧场 → 核心创作优势 → 收口 CTA。
   - 保持 PBRMAX 2.0 极简暗黑单色美学（`#08080A` / `#111114`，无模糊遮罩，白底黑字主按钮，`#FAE319` 仅用于积分数字）。
2. **前台文案铁律（面向创作者，不暴露后台风控）**
   - 前台只传达**专业、高效、自由创作**（真实物理尺度、秒级预览、原生直通 UE5 / Blender / Unity、8K PBR 全通道、场景包整包同步）。
   - **禁止**在前台页面写「防盗 / 追责 / 隐形指纹 / 查单放行 / 硬拦截 / 无三角面防扒」等后台防御规则，避免引发用户不信任感。
3. **底层业务与后端防盗共识（供交互逻辑对齐，不在前台直白说教）**
   - **未购资产**：默认仅返回精确包围盒（AABB cm）+ 水印预览图 + 轻量化 3DGS 预览，不向未授权客户端下发真实网格与 8K 贴图。
   - **已购资产**：后端校验当前空间已购订单后，按目标引擎导出标准放行（15 分钟短效签名链 + 静默溯源指纹）。
   - **单 Token 绑单空间**：个人空间与企业空间严格分库，防止越权与授权体系串账。
   - **场景包对齐 `pbrmax.cn`**：场景包为复合资产合集（`3D模型 + 贴图 + 透贴`，如 `SC70m841 · 斑驳巷陌 54件`、`SCk6mfay · 林深不知处，忽逢万生阁 96件`），支持按资产类型筛选子集同步；**切勿使用心灵宫殿概念图代表资产库场景包**。

---

## 3. 日常提交流程

```bash
# 在独立工作区 /Users/xijie/.gemini/antigravity/scratch/pbrmax-mcp 中：
git status
git add mcp/
git commit -m "feat(mcp): ..."
git push origin feat/mcp
```

阶段性定稿后，在 GitHub 上发起 `feat/mcp → main` 的 Pull Request（或在主工作区合并），即可统一同步至主仓库与 GitHub Pages。
