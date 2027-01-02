# 生成接口：概念图、多视图与 3D 模型

本文说明 `server/` 下的生成接口：对外开放的路由、发往上游的请求、提示词怎么拼、日志、各项限制和已知问题，以及心灵宫殿和工坊怎么用它。约定与 [image-generation-api.md](image-generation-api.md) 里的 Inception 代理保持一致。

- 对应代码：本仓库 `server/index.mjs`、`server/prompt.mjs`、`server/log.mjs`、`server/prompt-config.json`、`server/model3d.mjs`、`server/modelsteps.mjs`、`server/mesh.mjs`，2026-12-25。
- 状态：心灵宫殿「创作资产」已接到这些接口，目前只在本地联调（见第 12 节）。2026-12-17 换到新的中转站和模型之后，一组完整的四视图在真实链路上跑通了（第 13 节）。样例和记录在 `test/samples/`。
- 3D 这条路由从工坊到模型文件是通的：工坊里照着参考图出整个模型的生成调它，其余的生成还是原型自带的模拟（第 12.5 节）。出模型的是一个占位符，真正的模型还没有接（第 6 节、第 15 节第 1 条）。
- 模型出来之后的三步也有了接口：`POST /api/gen3d/retopo`、`/material`、`/export`，对应工坊的拓扑规范、8K 材质、引擎输出。做法是占位的，框架（任务、进度、取消、换实现的方式）和出模型的那条一样（第 6.7 节、第 15 节第 24 条）。

## 1. 概述

图片这边，调用方只传用户描述、4 维标签和可选的参考图。接口在服务端拼上 PBRMAX 预提示词，再交给图像模型。模型名和 key 都留在服务端。3D 这边，调用方传几张图和一句描述，接口交给出模型的那一方（现在是占位符），把模型存成文件。

| 路由 | 作用 |
|---|---|
| `GET /` | 原型页面。页面、接口和生成文件在同一个地址上，本机和局域网都用它 |
| `POST /api/genconcept` | 生成一张概念图 |
| `POST /api/genfour/step` | 一组视图生成中的一步：正面、左侧、右侧、背面、顶部或底部 |
| `GET /generated/<文件名>` | 取回某次生成的图片或模型 |
| `POST /api/gen3d` | 提交一个 3D 生成任务，立刻返回任务编号 |
| `GET /api/gen3d/<任务编号>` | 问任务怎么样了：进行到哪一步，或者模型好了没有 |
| `DELETE /api/gen3d/<任务编号>` | 取消任务 |

```
浏览器（本机或局域网）          本服务 :5500                 中转站 / 出模型的一方
──────────────────             ─────────────────            ─────────────────────
GET  /                        原型页面
POST /api/genconcept     ──▶  校验、限流、拼装提示词  ──▶  Gemini  generateContent
POST /api/genfour/step   ──▶                                  每个请求一次调用
GET  /generated/…        ──▶  读回存下的图片或模型
POST /api/gen3d          ──▶  校验、限流，建一个任务   ──▶  model3d.mjs（现在是占位符）
GET  /api/gen3d/…        ──▶  任务进行到哪一步、结果     （真正的模型接在这里）
```

- 图片的两个 POST 路由都是同步的：请求一直挂到图片生成完才返回。
- **一组视图由调用方一步一步推进。** 先出正面；再用正面出左侧；再用正面和左侧出右侧；最后用三张出背面。每出一张就能给用户看，调用方随时可以不再发起下一步。服务端不保存“这一次”的状态，每一步由调用方把前面已出的视图地址传回来。
- **这一次出哪几个视图由调用方选。** 六个视图（正面、左侧、右侧、背面、顶部、底部）里任选，正面必须有；默认是前四个。请求里用 `steps` 说明（第 5 节）。
- **调用方放弃时，服务也放弃。** 页面关掉或用户按停止，服务立刻断开对模型的请求。中转站对这一次怎么计费，取决于中转站。
- **3D 是任务，不是同步请求。** 出一个模型要几十秒到几分钟，所以 `POST /api/gen3d` 只做校验和建任务，马上返回任务编号；页面每隔一两秒问一次，不要了就取消（第 6 节）。
- 静态文件只提供页面用到的几样，见 4.6。
## 2. 运行与配置

需要 Node 20.12 或更高版本，没有 npm 依赖。读 PNG、写 PNG、GLB 和 ZIP 也都是自己写的，不引第三方包。

```bash
cd server
cp .env.example .env      # 填上 GEMINI_API_KEY
node index.mjs            # 监听 http://<本机>:5500
```

`.env` 放在 `server/` 下，进程环境里已有的同名变量优先。`.env` 已加入 `.gitignore`。

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `5500` | 监听端口 |
| `GEMINI_API_KEY` | — | 必填，中转站的 key。没配时接口返回 500 `GEMINI_API_KEY not set` |
| `GEMINI_BASE_URL` | `https://new-us.suxi.ai` | 中转站地址。带不带 `/v1` 都可以，见下面的说明 |
| `GEMINI_MODEL` | `gemini-nano-banana-3` | 模型 |
| `GEMINI_TIMEOUT_MS` | `180000` | 单次上游调用超时 |
| `PROMPT_CONFIG` | `prompt-config.json` | 提示词配置文件，相对 `server/` 目录 |
| `IMAGE_DIR` | `generated` | 生成图片的存放目录，相对 `server/` 目录。已加入 `.gitignore` |
| `GENCONCEPT_RATE_MAX` | `12` | 时间窗口内每个客户端 IP 的最多调用次数，图片的两个 POST 路由共用（3D 另算） |
| `GENCONCEPT_RATE_WINDOW_MS` | `120000` | 限流的时间窗口 |
| `LOG_DIR` | `logs` | 日志目录，相对 `server/` 目录。留空就不写文件，只输出到控制台。已加入 `.gitignore` |
| `LOG_LEVEL` | `info` | 记到哪一级：`debug`、`info`、`warn`、`error` |
| `LOG_MAX_BYTES` | `10485760` | 一个日志文件超过多少字节就滚动 |
| `LOG_KEEP` | `5` | 滚动后保留几份旧的 |
| `MODEL3D_PROVIDER` | `placeholder` | 3D 路由用哪一方出模型。现在只有占位符（第 6 节） |
| `MODEL3D_TIMEOUT_MS` | `600000` | 一个 3D 任务最多等多久，超过了任务以 `model timeout` 失败 |
| `MODEL3D_PLACEHOLDER_DELAY_MS` | `3000` | 占位符出模型装用多久，分几个阶段报进度。`0` 是立刻出 |
| `MODEL3D_STEPS` | `standin` | 模型之后的三步（拓扑规范、材质、引擎输出）用哪一套做法。现在只有占位的那一套（第 6.7 节） |
| `MODEL3D_STEP_DELAY_MS` | `1200` | 占位的一步装用多久，分两个阶段报进度。`0` 是立刻出 |
| `MODEL3D_STEP_TIMEOUT_MS` | `120000` | 三步里的一个任务最多等多久 |
| `GEN3D_RATE_MAX` | `6` | 3D 路由的限流：时间窗口内每个客户端 IP 最多提交几个任务 |
| `GEN3D_RATE_WINDOW_MS` | `600000` | 3D 限流的时间窗口 |
| `GEN3D_STEP_RATE_MAX`、`GEN3D_STEP_RATE_WINDOW_MS` | `120`、`60000` | 三步的限流：时间窗口内每个客户端 IP 最多提交几个任务。和出模型的限流分开数 |
| `GEN3D_KEEP_MS` | `1800000` | 结束的任务在内存里记多久，之后再来问就是 404。模型文件不受影响 |

### 中转站地址

中转站一般给出一个以 `/v1` 结尾的地址，那是给 OpenAI 格式用的。这个服务说的是 Gemini 格式，请求发到`<地址>/v1beta/models/<模型>:generateContent`，所以 `GEMINI_BASE_URL` 只需要主机部分。填成带 `/v1` 的也可以，服务会把它去掉：`https://new-us.suxi.ai/v1` 和 `https://new-us.suxi.ai` 是同一个意思。启动日志的 `gateway:` 一行写着实际用的地址。

2026-12-17 换过一次。之前用的是 `https://new.suxi.ai` 和 `gemini-3.1-flash-image-preview`：那台中转站后来连不上，而且收不下 8 KB 以上的请求体（第 15 节第 3 条）。

### 中转站要经过代理才连得上时

Node 的 `fetch` 默认不走系统代理，也不认 `.env` 里的代理变量。中转站只有经过代理才能访问时，把两个变量写在**启动命令**里，而不是 `.env`：

```bash
NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:7897 node index.mjs
```

两个变量都要在进程启动时就存在，少一个都不走代理。2026-12-17 下午，写这些的那台机器就是开着代理但没有用增强模式，直连不了中转站；页面上的表现是「连不上中转站」，日志里是 `Gemini network error [UND_ERR_CONNECT_TIMEOUT]`。

同一天晚一些换到 `new-us.suxi.ai` 时，那台机器的代理开着增强模式，服务没带代理参数也连得上。代理关掉增强模式之后要不要带，取决于这台机器不经代理能不能到中转站。

## 3. 通用约定

与 Inception 代理相同：

- **鉴权**：没有。能连到这个端口的机器都能调用，用的是这台机器 `.env` 里的 key。3D 的任务编号猜不到，但知道编号就能问它、取消它。
- **跨域**：所有响应都带 `Access-Control-Allow-Origin: *`，`OPTIONS` 返回 204。
- **请求**：`Content-Type: application/json`。
- **出错时的返回**：`{"error": "…", "detail": "…"}`（`detail` 可选）。`detail` 里的 URL、IPv4 地址、域名会被替换成 `[url]`、`[host]`，最长 300 个字符。
- **请求体上限**：25 MB。超过上限返回 413 `{"error":"payload too large"}` 并关闭连接。JSON 不合法返回 400 `{"error":"invalid JSON body"}`。
- **限流**：图片的两个 POST 路由共用一个计数。超了返回 429 `too many generation requests — retry in ~2min`。一组四视图算 4 次调用，六个视图算 6 次。3D 路由另有自己的计数，超了返回 429 `too many 3D requests — retry in ~10min`（第 6 节）。

这里是自己的做法：

- **每个请求有一个编号。** 响应头 `X-Request-Id` 带着它，页面出错时也显示它，日志里和这个请求有关的每一行都带着它。出问题时拿它去日志里找。
- **调用方在收到任何回应之前就断开的，记作 499。** 这是日志里的状态码，不会发给任何人。回应已经开始送出、传到一半被掐断的（比如页面下载到一半关掉了），保留原来的状态码并标上 `aborted`。
- **3D 的任务结束时才写一行。** 问任务怎么样的请求（成功的）不写进 `access.log`，页面每一两秒问一次，写下来全是重复；任务结束时写一行 `JOB …`，带它一共用了多久、结果如何（7.2 节）。

## 4. `POST /api/genconcept`

心灵宫殿的页面从 2026-12-18 起不再调用这个接口：页面只出一组组视图，变体也是（5.5 节）。接口保留，给别的调用方用。

### 4.1 请求体

```json
{
  "prompt": "宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹",
  "tags": { "category": "daily", "style": "oriental", "material": "ceramic", "condition": "weathered", "color": "green" },
  "refs": ["data:image/png;base64,…"],
  "ref_mode": "shape",
  "aspect_ratio": "1:1",
  "image_size": "1K"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `prompt` | 否 | 用户的自然语言描述，最长 1024 个字符。原样放进提示词，不改写 |
| `tags` | 否 | 4 维标签：品类 `category`、风格 `style`、材质 `material`、成色 `condition`，另有色系 `color`。每一维可以是一个值或数组，取值与前端 `pbrmax_store.js` 的 `WB_OPTIONS`、`WB_COLORS` 相同。空字符串表示「全部」，忽略 |
| `refs` | 否 | 参考图的 data URL 数组，png、jpeg、webp，最多 5 张 |
| `ref_mode` | 否 | `shape`（默认）：只参考造型。`material`：只参考材质。没有 `refs` 时不生效 |
| `aspect_ratio` | 否 | 默认 `1:1`。接受 `auto` 或任意 `a:b` |
| `image_size` | 否 | `512`、`1K`（默认）、`2K`、`4K` |

`prompt`、`tags`、`refs` 至少要有一个：只传标签或只传参考图也能生成。

### 4.2 校验顺序与错误

两个 POST 路由按同一顺序校验公共字段，下表以这个路由为准。

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 1 | 413 | `payload too large` | 请求体超过 25 MB |
| 2 | 400 | `invalid JSON body` | 请求体不是合法 JSON |
| 3 | 400 | `invalid request body (JSON object expected)` | 请求体不是 JSON 对象 |
| 4 | 400 | `prompt must be a string` | `prompt` 不是字符串 |
| 5 | 400 | `prompt too long (max 1024 characters)` | `prompt` 超过 1024 个字符 |
| 6 | 400 | `tags must be an object` | `tags` 是数组或别的类型 |
| 7 | 400 | `unknown tag dimension: "…"`、`unknown tag <维度>: "…"` | 标签的维度或取值不在配置里 |
| 8 | 400 | `nothing to generate (need prompt, tags or refs)` | `prompt`、`tags`、`refs` 都为空 |
| 9 | 400 | `invalid ref_mode (shape\|material)` | `ref_mode` 不是配置里 `reference` 的键 |
| 10 | 400 | `refs must be an array of data URLs` | `refs` 不是数组 |
| 11 | 400 | `too many refs (max 5)` | 超过 5 张 |
| 12 | 400 | `refs[N]: invalid base64 image data (png, jpeg or webp)` | 第 N 张不是这三种 data URL |
| 13 | 413 | `refs[N]: image too large (max ~7.5MB)` | 第 N 张的 base64 超过 10 MB |
| 14 | 413 | `references too large (max ~20MB total)` | 参考图的 base64 合计超过 20 MB |
| 15 | 400 | `invalid aspect_ratio (auto or a:b)` | `aspect_ratio` 不合规 |
| 16 | 400 | `invalid image_size (512\|1K\|2K\|4K)` | `image_size` 不合规 |
| 17 | 400 | `unable to determine client IP` | 拿不到客户端地址 |
| 18 | 429 | `too many generation requests — retry in ~2min` | 同一客户端 IP 两分钟内调用超过 12 次 |
| 19 | 500 | `GEMINI_API_KEY not set` | 没配 key |

这些校验都在访问上游之前完成，不合规的请求不产生费用，也不占限流的名额。

### 4.3 上游失败

接口不自动重试。

| 状态 | `error` | 条件 | `detail` |
|---|---|---|---|
| 502 | `Gemini HTTP <状态码>` | 中转站返回非 2xx | 上游响应的前 200 个字符（已抹掉地址） |
| 502 | `no image in response` | 上游返回成功，但响应里没有图片 | 同上 |
| 422 | `blocked by safety filter` | 上游的安全策略拒绝了这次内容：`promptFeedback.blockReason` 有值，或 `finishReason` 是 `IMAGE_SAFETY`、`PROHIBITED_CONTENT`、`BLOCKLIST`、`SAFETY` 之一 | `blockReason` 或 `finishReason: …` |
| 504 | `Gemini timeout` | 超过 `GEMINI_TIMEOUT_MS` 没有回应 | `no answer within … ms` |
| 502 | `Gemini network error [<错误码>]` | 连不上中转站 | 无 |

### 4.4 返回

成功（200）：

```json
{
  "image": "data:image/png;base64,…",
  "image_url": "/generated/gen-3f2a….png",
  "prompt_version": "2026-12-17.1",
  "assembled_prompt": "…",
  "latency_ms": 8412,
  "usage": { "promptTokenCount": 1290, "candidatesTokenCount": 1120, "totalTokenCount": 2410 }
}
```

| 字段 | 说明 |
|---|---|
| `image` | data URL，可以直接放进 `<img src>`。类型取上游返回的 `mimeType`：单张概念图是 JPEG；视图是带透明通道的 PNG |
| `image_url` | 同一张图存到服务端后的读取路径，放在同一台主机上。没存成时是 `null`，这时只有 `image` |
| `prompt_version` | 这次用的配置版本 |
| `assembled_prompt` | 实际发给上游的完整提示词 |
| `latency_ms` | 从收到请求到返回的耗时 |
| `usage` | 上游的 `usageMetadata` 原样透传，用来算费用。上游没给时是 `null` |

### 4.5 `GET /generated/<文件名>`

取回某次生成的图片，`HEAD` 也可以。

- 只认本服务自己写出的文件：`gen-<uuid>.png`、`.jpg`、`.webp`，或 3D 模型 `.glb`。别的路径一律 404，没有目录列表。
- 模型带 `Content-Disposition: attachment`，在浏览器里点链接就是下载；图片不带，页面要把它们画到 canvas 上。
- 文件名不会重复使用，所以带 `Cache-Control: public, max-age=31536000, immutable`。
- 带 `Access-Control-Allow-Origin: *`，因为页面会把这些图画到 canvas 上再导出。

### 4.6 页面与静态文件

服务从上一级目录（仓库根目录）提供原型，所以一个地址同时到达页面、接口和生成图。

| 路径 | 内容 |
|---|---|
| `/`、`/pbrmax-workshop-merged.html` | 合并后的原型页面 |
| `/index.html` | 跳转到上一项 |
| `/pbrmax_real_catalog.js` | 页面运行时加载的目录数据 |
| `/assets/…` | 图片、JSON、ZIP。只放行 png、jpg、jpeg、webp、gif、svg、json、zip |
| `/pbrmax_asset_samples/…` | 资产库的缩略图，地址写在 `pbrmax_real_catalog.js` 里。只放行 png、jpg、jpeg、webp、gif |

- 仓库里的其他东西一律 404：`.env`、`.git`、`server/` 目录、各个源码文件，以及上表两个目录里不在放行类型内的文件。带 `..` 的路径也进不去。
- **页面用到新的目录时要在这里加放行**，否则对应的图会显示不出来。2026-12-17 资产库的缩略图就漏过一次。界面流程测试里有一步检查资产库的缩略图全部显示。
- 响应带 `Last-Modified`。浏览器带着 `If-Modified-Since` 再来时，文件没变就回 304。
- `server/` 要留在仓库里，上一级就是原型文件。挪出去后页面打不开，接口不受影响。

## 5. 一组视图：`POST /api/genfour/step`

一组视图指同一个物体的几个正交视图。能出的有六个：正面、左侧、右侧、背面、顶部、底部，先后顺序固定，每出一个调用一次。

**这一次出哪几个由调用方选。** `steps` 是视图名的数组，六个里任选，必须含正面，因为其他视图都是用正面生成的。不带 `steps` 时是默认的四个：正面、左侧、右侧、背面。2026-12-21 之前这里固定只能出这四个，路由名里的 “four” 就是这么来的；路由没有改名，免得已经接上的调用方都要改。

| 步骤 | 最多带上的视图 | 带几张参考图 |
|---|---|---|
| `front` | 无。就是一张概念图，只是相机正对物体 | 0 |
| `left` | `front` | 1 |
| `right` | `front`、`left` | 2 |
| `back` | `front`、`left`、`right` | 3 |
| `top` | `front`、`left`、`right` | 3 |
| `bottom` | `front`、`left`、`right` | 3 |

每一步最多带哪几张由配置的 `four_view.views` 决定，上表是现在的配置。**实际带的是其中这一次要出的那几个。** 只出正面和背面时，背面只带正面；只出正面和右侧时，右侧只带正面。配置里针对某一张参考图写的话（右侧的「和左侧相反」，顶部、底部的「侧面参考图说明进深」）也只在带上那张图时才出现在提示词里。

一张视图也可以不用它前面那几张，而用**其余所有的视图**重新出一张（重绘，带 `anew`，见 5.6）：那时带几张由调用方给几张，正面也能这样出。

顶部和底部的朝向按制图的习惯：相机从拍正面的位置升到正上方再向下拍，所以**顶部视图里正面朝向画面的下边**，背面朝向上边；底部视图相反，正面朝向画面的上边。这两个视图里，正面视图中靠左的那一边仍在画面左边。

### 5.1 请求体

```json
{
  "step": "left",
  "steps": ["front", "left", "right", "back", "top", "bottom"],
  "prompt": "宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹",
  "tags": { "material": "ceramic", "condition": "weathered" },
  "views": { "front": "/generated/gen-….png" },
  "refs": ["data:image/png;base64,…"],
  "ref_mode": "shape",
  "image_size": "1K"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `step` | 是 | `front`、`left`、`right`、`back`、`top`、`bottom` 之一，并且是这一次要出的视图之一 |
| `steps` | 否 | 这一次要出的视图，见上。不带时是默认的四个，再加上 `step` 自己 |
| `views` | 出正面以外的视图时必填 | 这一步要用到的前序视图。键是视图名，值是它的 `image_url`。带 `anew` 时给的是其余的视图（5.6） |
| `prompt`、`tags`、`refs`、`ref_mode` | 否 | 与 4.1 相同。`refs` 和 `nothing to generate` 的规则只在 `step` 是 `front` 时生效 |
| `base` | 否 | 变体用的「原本的视图」，见 5.5 |
| `anew` | 否 | `true` 时这一张是用其余的视图重新出的（重绘），见 5.6。不能带这一张自己，也不能带 `prompt`、`refs`、`base` |

- `step` 是 `front` 时，就是一张概念图的请求，只是相机改成正对物体。`prompt`、`tags`、`refs` 的用法和 `/api/genconcept` 完全一样。
- 正面以外各步的提示词不重复用户的描述，只描述要看哪个角度。物体是什么完全由参考图决定，这样各个视图之间才一致。`tags` 会带上，用来统一材质和成色；`prompt` 会收下但不使用（带 `base` 的变体除外，见 5.5）。
- `views` 里的每一张都必须是本服务生成的图片，并且文件还在。别的图片不行。
- `steps` 里重复的视图名会被去掉，写的顺序也无所谓：视图只能按上表的先后出，服务端会排好。

### 5.2 校验顺序与错误

先按 4.2 的第 1–3 步检查请求体，然后：

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 4 | 400 | `invalid step (front\|left\|right\|back\|top\|bottom)` | `step` 缺失，或不是这六个之一 |
| 5 | 400 | `steps must be an array of view names` | `steps` 不是数组 |
| 6 | 400 | `invalid step in steps (front\|left\|right\|back\|top\|bottom)` | `steps` 里有不认识的视图名 |
| 7 | 400 | `steps must include the front view: every other view is made from it` | `steps` 里没有正面 |
| 8 | 400 | `step "left" is not one of the steps of this run (front, back)` | `step` 不在 `steps` 里 |
| — | | 变体的几项检查（5.5 的表） | 带了 `base` 才有 |
| — | | 重做的几项检查（5.6 的表） | 带了 `anew: true` 才有 |
| 9–21 | | 同 4.2 的第 4–16 步 | `refs are only used for the front view` 也在其中；`nothing to generate` 只在 `step` 是 `front` 时检查 |
| 22 | 400 | `view "front" is needed for step left: pass the address of a view this service generated` | 这一步要用的视图没传，不是本服务生成的图片，或者文件已经不在 |
| 23–25 | | 同 4.2 的第 17–19 步 | 客户端地址、限流、key |

### 5.3 返回

与 4.4 相同，多一个字段 `step`，值就是请求里的 `step`。`assembled_prompt` 是这一步实际发出的提示词。上游失败同 4.3。

### 5.4 中途失败后接着生成

任何一步都可能失败，比如中转站超时。已经出来的视图不用重做：下一次请求把已经有的视图放进 `views`，从缺的那一步继续。

```
正面 → 出来了
左侧 → 失败
左侧 → 重试：带上正面
右侧 → 带上正面、左侧
背面 → 带上正面、左侧、右侧
```

页面就是这样做的（见 12.2）：一次只出一张，每一步调 `generateFourStep`，把已经有的视图放进 `views`。客户端 `pbrmax_gen.js` 另有 `generateFourViews`，接受 `hooks.steps`（这一次要出的视图）和 `hooks.views`（上一次已经出的），跳过里面已有的步骤，按顺序把缺的出完。

### 5.5 变体：用原本的视图加一句改动，出一组新的

请求体多带一个 `base`。每一步都带 `base`，也每一步都带 `prompt`：

```json
{
  "step": "left",
  "prompt": "车斗改成绿色",
  "base": {
    "front": "/generated/gen-….png",
    "left": "/generated/gen-….png",
    "right": "/generated/gen-….png",
    "back": "/generated/gen-….png"
  },
  "views": { "front": "/generated/gen-….png" }
}
```

- `base` 是物体**现在**的视图，这一次要出的每一个都得有：默认四个，带了 `steps` 就按它。每一张可以是本服务生成的图片地址（文件要还在），也可以是图片本身的 data URL（图库的图片就这样传）。data URL 的大小限制和 `refs` 一样。
- 原来有几个视图，变体就出几个：四个视图的创作，变体是四个新视图；六个的，是六个。
- 也可以只微调其中一个视图：`base` 带全套，`views` 一张都不带，只出 `step` 指定的那一个（心灵宫殿的工作台这样「微调某一格」，2026-12-24 起）。
- 也可以只有正面一个视图：`steps` 写 `["front"]`，`base` 只有 `front`，出的是改过之后的正面。
- 带了 `base` 的每一步，模型收到的图依次是：现在的这几个视图（按出的顺序），然后是本次已出的新视图，最后是 `prompt`。变体的新视图以 `views` 里**带了哪些**为准（必须是本服务生成的地址）：带几张算几张，一张都不带就是只改这一个视图。不是变体时，`views` 仍然必须带全（见 5.2）。
- 模型拿到的指令是：新正面 = 现在的正面加上这句改动；新的其他视图 = 现在那个角度的那一张加上同样的改动，新正面就是改动的样子。提示词里会说出现在有几个视图（“the four CURRENT views”“the six CURRENT views”）。提示词见 8.2。
- 返回与 5.3 相同。

| 状态 | `error` | 条件 |
|---|---|---|
| 400 | `base must be an object with a picture for each of front, left, right, back` | `base` 不是对象。括号里列的是这一次的视图 |
| 400 | `base.left is needed: pass the address of a view this service generated, or the image as a data URL` | 缺某个视图，或者不是字符串 |
| 400 | `base.back: not an image this service generated; pass the address of one, or the image as a data URL` | 地址像本服务生成的，但文件已经不在 |
| 400 | `base.back: invalid base64 image data (png, jpeg or webp)` | 既不是生成的地址，也不是 data URL |
| 413 | `base.back: image too large (max ~7.5MB)`、`the views are too large (max ~20MB total)` | 超过大小限制 |
| 400 | `refs cannot go together with base: a variant is made from its views` | 同时带了 `base` 和 `refs` |
| 400 | `a variant needs a prompt: say what to change` | 带了 `base` 却没有 `prompt` |

这些都发生在限流之前，不占名额。实测见 13.4 节（那次是四个视图）。

只是要「重新出一张」而没有改动时，不用变体，用 5.6 节的重做。

### 5.6 重做：用其余的视图把这一张重新出一张

带 `anew: true`。模型拿到的是这个物体**其余的视图**，没有这一张自己的图，也没有描述；它照着其余的视图把这个角度重新出一张。心灵宫殿工作台里对某一格点「重绘」就是这样（2026-12-24 起）。

```json
{
  "step": "left",
  "anew": true,
  "views": {
    "front": "/generated/gen-….png",
    "right": "/generated/gen-….png",
    "back": "/generated/gen-….png"
  }
}
```

- `views` 里给几张就带几张，按生成的先后排好发出去，都必须是本服务生成的图片地址。**不能带 `step` 这一张自己**；其余的视图一张都不给也不行。
- 正面也能这样出：`step` 是 `front`，`views` 给左侧、右侧、背面（有顶部、底部也可以一起给）。
- 提示词和这个视图平时那一步的一样（8.2 节），只是参考图的名单换成实际带上的那几张。正面平时没有这样一段（它从描述出），所以它的角度写在 `four_view.anew.front` 里。
- 带了 `anew` 就不能再带 `prompt`、`refs`、`base`：这一张是从其余的视图出的，没有改动，也不照参考图另做一个。`tags` 可以带。`"anew": false` 等于没带。
- 返回与 5.3 相同。

| 状态 | `error` | 条件 |
|---|---|---|
| 400 | `anew must be true or false` | `anew` 不是布尔值 |
| 400 | `anew cannot go together with base: a view made anew is made from the other views, with nothing changed` | 同时带了 `base` |
| 400 | `anew cannot go together with refs: a view made anew is made from the other views` | 同时带了 `refs` |
| 400 | `anew takes no prompt: the other views say what the object is` | 带了非空的 `prompt` |
| 400 | `anew: the left view is the one being made; give the other views, not it` | `views` 里带了 `step` 这一张自己 |
| 400 | `anew needs the other views of the object: pass their addresses in views (front, right, back)` | `views` 里一张其余的视图都没有。括号里列出的是这一次可以给的 |
| 400 | `view "front" is needed for step left: pass the address of a view this service generated` | 给的视图不是本服务生成的，或者文件已经不在 |
| 400 | `the front view cannot be made anew: four_view.anew.front is missing from the prompt config` | 配置里没有 `four_view.anew.front`，却要重做正面 |

这些和变体的检查一样，发生在限流之前，不占名额。**没有在真实模型上试过**，只对着假网关测过流程。

## 6. 3D 模型：`POST /api/gen3d`

**出模型的那一方现在是一个占位符。** 这条路由、任务、页面上的显示和下载都通了，但真正接哪一个模型还没有定。`server/model3d.mjs` 里的 `placeholder` 按送进来的图拼出一个方块样的替身，为的是整条路在没有模型的时候也能走一遍。它不是模型，出来的东西也不像模型。接真正的模型要改哪里，见 6.5。

### 6.1 怎么工作

```
POST /api/gen3d            校验 → 限流 → 建任务，马上回答 202 和任务编号
      │
      │  服务在后台出模型，边出边记进行到哪一步
      │
GET  /api/gen3d/<编号>     页面每一两秒问一次：running（到哪一步、百分之几）、done、failed、cancelled
DELETE /api/gen3d/<编号>   不要了：任务马上变成 cancelled，模型不再往下做
```

- 任务只记在服务的内存里，服务重启就没了；已经出来的文件还在。
- **和图片路由不一样：任务一旦提交就会做完，除非被取消。** 页面按「停止」时会取消，离开工坊页面时也会。只是不再来问（直接关掉浏览器、断网）的话，任务会做完，文件留在 `generated/` 里。
- 结束的任务在内存里记 `GEN3D_KEEP_MS`（默认 30 分钟），之后再来问就是 404 `no such job`。
- 模型出来之后的三步（6.7 节）用的是同一套：也是任务，也是这三个地址问和取消，只是提交到 `/api/gen3d/retopo`、`/material`、`/export`。

### 6.2 请求体

```json
{
  "prompt": "宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹",
  "tags": { "material": "ceramic", "condition": "weathered" },
  "views": {
    "front": "/generated/gen-….png",
    "left": "/generated/gen-….png",
    "right": "/generated/gen-….png",
    "back": "/generated/gen-….png"
  },
  "images": ["data:image/png;base64,…"],
  "format": "glb"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `prompt` | 否 | 描述，最长 1024 个字符，原样交给模型 |
| `tags` | 否 | 4 维标签，与 4.1 相同 |
| `views` | 否 | **有名字的视图。** 键是 `front`、`left`、`right`、`back`、`top`、`bottom` 之一，值是一张图（见下）。心灵宫殿出的视图就这样传 |
| `images` | 否 | **没有名字的图片**，最多 5 张：一张参考图、一张上传的图 |
| `format` | 否 | 默认 `glb`。占位符只会出 `glb` |
| `quality` | 否 | 工坊「高精主体」这一步的精度：`standard` 或 `refine`。转给模型；占位符只把它记进模型 |
| `poly_target` | 否 | 希望多少个三角面，100 到 5000000 的整数。转给模型；占位符按自己的网格出，不跟着它，会在 `notes` 里说明 |
| `seed` | 否 | 种子，0 到 4294967295 的整数。转给模型 |

`prompt`、`tags`、`views`、`images` 至少要有一个。

**一张图怎么给。** 三种都行：

1. 本服务生成的图片的地址：`/generated/gen-<uuid>.png`。文件要还在。
2. 图库图片的地址：`/assets/…` 或 `/pbrmax_asset_samples/…` 下的 png、jpeg、webp。只能是这两个目录里的图片，也就是页面自己能取到的那些。
3. 图片本身的 data URL（png、jpeg、webp）。大小限制和 `refs` 一样：单张 base64 不超过 10 MB，合计不超过 20 MB。

前两种由服务自己读文件，请求很小；第三种是图跟着请求走。页面尽量用前两种（`PBRMAX_GEN.pictureAddress()`），只有服务读不到的图才转成 data URL。

### 6.3 校验顺序与错误

都发生在建任务之前，不占限流的名额。下表以 `views` 为例，`images` 的每一条把 `views.front` 换成 `images[0]`：

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 1–7 | | 同 4.2 的第 1–7 步 | 请求体太大、不是 JSON、不是对象、`prompt`、`tags` |
| 8 | 400 | `views must be an object with a picture for each view` | `views` 是数组或别的类型 |
| 9 | 400 | `unknown view "side": front, left, right, back, top, bottom` | `views` 的键不是六个视图名之一 |
| 10 | 400 | `views.front is needed: pass the address of an image this service generated or of a picture of the library, or the image as a data URL` | 图的值不是字符串，或是空的 |
| 11 | 400 | `views.front: not an image this service generated; pass the address of one, or the image as a data URL` | 地址像生成的，但文件不在 |
| 12 | 400 | `views.front: not a picture of the library (png, jpeg or webp); pass the address of one, or the image as a data URL` | `/assets/…` 下没有这个图片 |
| 13 | 400 | `views.front: invalid picture (png, jpeg or webp as a data URL, the address of an image this service generated, or of a picture of the library)` | 以上都不是 |
| 14 | 413 | `views.front: image too large (max ~7.5MB)` | 一张 data URL 太大 |
| 15 | 400 | `images must be an array of pictures` | `images` 不是数组 |
| 16 | 400 | `too many images (max 5)` | 超过 5 张 |
| 17 | 400 | `nothing to generate (need prompt, views or images)` | 四样都没有 |
| 18 | 413 | `the pictures are too large (max ~20MB total)` | data URL 合计超过 20 MB |
| 19 | 400 | `invalid format (glb)` | `format` 不是模型能出的 |
| 20 | 400 | `unable to determine client IP` | 拿不到客户端地址 |
| 21 | 429 | `too many 3D requests — retry in ~10min` | 同一客户端 IP 十分钟内提交超过 6 个任务 |

`views` 里的每一张查完才轮到 `images`。

### 6.4 返回

提交成功（202）：

```json
{
  "job": {
    "id": "m3d-3f2a9c1e-7b2d-4e6a-9f10-8ab3c4d5e6f7",
    "status": "running",
    "stage": "queued",
    "progress": 0,
    "created_at": 1766100000000,
    "updated_at": 1766100000001,
    "kind": "generate",
    "result": null,
    "error": null
  }
}
```

`kind` 说是哪一个任务：`generate` 是出模型，`retopo`、`material`、`export` 是之后的三步（6.7 节）。

之后用 `GET /api/gen3d/<编号>` 问，每次都是同样的样子（200）：

| `status` | 意思 | `stage` | 其他 |
|---|---|---|---|
| `running` | 在做 | `queued`、`shape`（理解形状、搭模型）、`texture`（铺材质）。三步另有 `retopo`、`uv`、`material`、`package`（6.7 节） | `progress` 0–99，只增不减 |
| `done` | 模型好了 | `done` | `progress` 100，`result` 见下 |
| `failed` | 没出模型 | `failed` | `error`：`{ "error": "…", "detail": "…" }` |
| `cancelled` | 被取消 | `cancelled` | `result`、`error` 都是 `null` |

`result`（图库一套四视图的马克杯，2026-12-21，占位符）：

```json
{
  "model_url": "/generated/gen-3f2a9c1e-….glb",
  "format": "glb",
  "mime_type": "model/gltf-binary",
  "bytes": 242132,
  "stats": { "vertices": 6880, "triangles": 3440, "size": [1, 0.88, 0.74], "carved_from": ["front", "left", "right", "back"], "voxels": 2943 },
  "notes": [],
  "provider": "placeholder",
  "usage": null,
  "latency_ms": 3046
}
```

| 字段 | 说明 |
|---|---|
| `model_url` | 模型在服务上的读取路径，`GET` 就是文件。客户端 `pbrmax_gen.js` 把它补成完整的地址 |
| `format`、`mime_type`、`bytes` | 文件的格式、类型、大小 |
| `stats` | 出模型的一方给的统计，原样透传。占位符给的是顶点数、面数、三边的长度、用了哪几个视图、体素数 |
| `notes` | 出模型的一方想说的话，原样透传。占位符用它说明哪些图读不了、视图之间对不上 |
| `provider` | 是谁出的模型：`placeholder` |
| `usage` | 模型收了多少，原样透传；不知道时是 `null` |
| `latency_ms` | 从提交到模型存好，一共多久 |

`failed` 时的 `error`：

| `error` | 条件 | `detail` |
|---|---|---|
| `model timeout` | 超过 `MODEL3D_TIMEOUT_MS` 没出模型。晚来的结果不收 | `no model within 600000 ms` |
| `model network error [<错误码>]` | 连不上出模型的服务 | 无 |
| `model HTTP <状态码>` | 出模型的服务回了错误 | 它回的话（抹掉地址，最长 300 个字符） |
| 模型自己给的 `error` | 模型答了，但不是能用的模型 | 模型给的 `detail` |
| `model not saved` | 模型出来了，服务没把它写进 `generated/` | 无 |

页面读 GLB 不用任何库：`pbrmax_model.js` 自己读位置、法线、UV、材质的颜色和 albedo 贴图、节点的平移旋转缩放，交给共享的 `PBRMAX_VIEWER.mountModel()` 画。**不读的**：动画、蒙皮、稀疏访问器（sparse）、放在模型文件外面的贴图（这样的部分用材质的颜色画），以及粗糙度、法线、AO 贴图。接真正的模型时，它的 GLB 用到这些的话，要在这里补。

### 6.5 接真正的模型

改 `server/model3d.mjs`，别的都不用动：

```js
const PROVIDERS = {
  placeholder,
  // 加一项，名字写进 .env 的 MODEL3D_PROVIDER
  myModel: {
    formats: ['glb'],
    async generate(input, { signal, report }) {
      // input:  { prompt, tags, pictures: [{ view, mimeType, data }], format }
      //         view 是 front、left…，没名字的图是 null；data 是 base64
      //         tags 是 normalizeTags 之后的样子：[[维度, [取值]], …]
      // signal: 调用方取消、或者超时会 abort：停下来，抛 new ModelError('caller', 'stopped')
      // report: report('shape' | 'texture', 0 到 100) 报进度
      // 返回:  { bytes: Buffer, mimeType, extension, stats, usage }
      // 失败: 抛 new ModelError(kind, message, detail)，kind 是 'http'、'network'、'timeout' 或 'model'
    }
  }
};
```

- 服务这边已经做好的：校验、限流、任务、超时（`MODEL3D_TIMEOUT_MS`）、取消、存文件、日志、给页面取文件。模型那一方只要“给图和描述，还一个模型的字节”。
- 超时和取消都走 `signal`。那一方不理会 `signal` 也可以：时间到了任务照样按超时失败，晚到的结果不收。
- 页面那边不用改，除非模型的 GLB 里有 6.4 说的没读的东西。

### 6.6 占位符做了什么

`placeholder` 把送进来的图当成正交视图：抠出每张图里不透明的部分当轮廓，求它们的交集得到一个体素模型，再拼成网格。所以它出得了“看得出是那个物体”的方块模型，仅此而已。

- 只认 **PNG、并且有透明背景** 的图。心灵宫殿出的视图和图库的四视图都是；JPEG、没有透明通道的图读不了，会记在 `notes` 里。
- 有名字的视图按名字摆；没名字的图里第一张能抠的当作正面。只有正面时，进深按一个圆盘的形状收圆；只有顶面、底面时，高度同样收圆。
- 各个视图对不上（交集几乎为空）时，丢掉最不要紧的视图再试，并在 `notes` 里说明。
- 一张能抠的图都没有时，按描述的哈希出一个圆角的方块，换一句描述，方块的高矮胖瘦就不一样。
- 材质只有一个颜色（图里不透明像素的平均色），没有贴图。一个模型 0.1–1 MB，三千到三万个顶点。
- 出一个只要几毫秒到一百多毫秒。它故意按 `MODEL3D_PLACEHOLDER_DELAY_MS`（默认 3 秒）分成几个阶段报进度，好让页面上的等待和停止能试；设成 0 就立刻出。

### 6.7 模型之后的三步：`POST /api/gen3d/retopo`、`/material`、`/export`

**这三步现在是占位做法（`standin`）。** 接口、任务、进度、取消、存文件、页面上的显示和下载都通了，但每一步做的事是简单的（见下面「占位做法做了什么」）。它们对应工坊里「形态生成」之后的三步：拓扑规范、8K 材质、引擎输出。2026-12-25 之前这三步在工坊里只是标签：模型一出来就标成已完成，面数预算、材质、引擎这些设置不改变文件。

```
POST /api/gen3d/retopo     拓扑规范：按面数预算精简，重排 UV     → 新的模型文件（GLB）
POST /api/gen3d/material   8K 材质：写进材质和一张贴图            → 新的模型文件（GLB）
POST /api/gen3d/export     引擎输出：打包                          → 资产包（ZIP），或 GLB 本身
```

每一步都是任务，和 6.1 同一套：提交回答 202 和任务编号，`GET /api/gen3d/<编号>` 问进度，`DELETE` 取消。任务的 `kind` 是 `retopo`、`material` 或 `export`，`provider` 是 `standin`。每一步拿**上一步给的 `model_url`** 当输入，所以是串起来的：出模型 → retopo → material → export。

**请求体。** 都要先给 `model`：本服务出的一个 GLB 文件的地址，就是某个任务结果里的 `model_url`（带域名的完整地址也可以）。其余的按步骤：

| 步骤 | 字段 | 必填 | 说明 |
|---|---|---|---|
| retopo | `topology` | 否 | `quad` 或 `tri`，默认 `tri`。占位做法不做四边面，只记下来 |
| | `poly_budget` | 否 | 面数预算，12 到 2000000 的整数。不给或 0 就不精简 |
| | `tex_res` | 否 | 希望的贴图分辨率（像素），64 到 16384。记进模型；占位做法不按它出 |
| material | `material` | 否 | `marble`、`granite`、`bronze`、`moss`、`ceramic`、`sandstone`（大理石、花岗岩、氧化青铜、青苔石、青绿釉、砂岩），默认 `marble` |
| | `moss`、`weathering` | 否 | 青苔、风化，0 到 100 的整数，默认 0 |
| | `zone` | 否 | 青苔长在哪：`top`（高处）、`all`、`bottom`（低处），默认 `all` |
| | `tex_res` | 否 | 同上 |
| export | `engine` | 否 | `glb`、`ue5`、`unity` 或 `blender`，默认 `glb`。**`fbx` 还没有做**，回 400 |
| | `name` | 否 | 包和模型叫什么，最长 80 个字符。文件名里只留字母、数字、`_`、`-`；一个都没有时（比如中文名）叫 `model_<6 位哈希>` |

校验的顺序：先是 `model`（没给、不是本服务出的 GLB、文件已经不在 → 400；超过 256 MB → 413），再是各自的字段，`retopo` 是 `tex_res`、`topology`、`poly_budget`，`material` 是 `tex_res`、`material`、`moss`、`weathering`、`zone`，`export` 是 `engine`、`name`。校验在限流之前，不合规的请求不占名额。

**返回。** 和 6.4 同一个样子，`result` 多几项（拓扑规范，占位做法）：

```json
{
  "step": "retopo",
  "model_url": "/generated/gen-….glb",
  "format": "glb",
  "mime_type": "model/gltf-binary",
  "bytes": 148212,
  "files": null,
  "stats": { "vertices": 2380, "triangles": 2988, "before": { "vertices": 22088, "triangles": 11044 }, "cell": 0.0552, "uv": "atlas", "topology": "tri", "asked": { "topology": "quad", "poly_budget": 3000, "tex_res": 4096 } },
  "notes": ["reduced from 11044 to 2988 triangles, to stay within 3000", "quads were asked for and are not made: a GLB file has triangles only, and the stand-in does not retopologize"],
  "provider": "standin",
  "latency_ms": 1213
}
```

| 字段 | 说明 |
|---|---|
| `step` | 哪一步：`retopo`、`material`、`export` |
| `model_url` | retopo、material：这一步出来的模型。export：它打包的那个模型，没有变 |
| `package_url` | 只有 export 有：资产包的地址（`gen-<uuid>.zip`；`engine` 是 `glb` 时就是 `.glb`）。`GET` 时作为附件下载 |
| `engine` | 只有 export 有：为哪个引擎打的包 |
| `files` | export：包里有哪些文件（路径）。其他步骤是 `null` |
| `stats`、`notes` | 这一步给的统计和说明，原样透传 |

失败时的 `error` 和 6.4 一样读。模型文件里读不出三角面时是 `the model could not be read as triangles`，`detail` 里是读文件的那句话。

**占位做法做了什么。** 都在 `server/modelsteps.mjs`，用的是 `server/mesh.mjs` 里几个不依赖任何库的网格操作：

- **拓扑规范。** 面数超过预算时，把落在同一个网格小格里、而且朝向相同的顶点并成一个，面数就降下来：平面还在原处，棱角保得住。取能降到预算以内的最细的小格。然后重排 UV：每个三角面按它最朝向的那个轴做平面投影，六个方向各占一张 3×2 图集里的一块，互不重叠。**不做四边面**——GLB 里只有三角面；要了 `quad` 会在 `notes` 里说明。这是简单的做法，不是真正的重拓扑。
- **8K 材质。** 把材质（底色、粗糙度、金属度）写进模型，并烤一张 **256×256** 的颜色贴图嵌在文件里：风化是压暗的噪点，青苔长在朝上的面上（`zone` 说偏高处还是低处）。要的分辨率（2K/4K/8K）只记进模型，贴图永远是 256。模型原来带的贴图会被换掉。
- **引擎输出。** `glb` 就是模型本身。`ue5`、`unity`、`blender` 是一个 ZIP 包：模型 GLB、贴图（做过材质那步的话）、一份 `manifest.json`（格式、面数、文件清单、单位、朝向）、一份 `README.txt`（怎么导进引擎）。按引擎的习惯放目录（UE5 在 `Content/<名字>/`，Unity 在 `Assets/<名字>/`）。**包里没有引擎自己的工程文件**（`.uasset`、`.prefab`、`.blend`），要靠各引擎的 glTF 导入器。
- 一步实际只要几十到一百多毫秒；它按 `MODEL3D_STEP_DELAY_MS`（默认 1.2 秒）分成两个阶段报进度，好让页面上的等待和取消能试。
- 模型里有好几个材质时会并成一个；模型文件外的贴图、动画、蒙皮不读，和页面一样。

**接真正的做法。** 改 `server/modelsteps.mjs` 的 `IMPLEMENTATIONS`，加一项，名字写进 `.env` 的 `MODEL3D_STEPS`：

```js
const IMPLEMENTATIONS = {
  standin,
  real: {
    engines: ['glb', 'ue5', 'unity', 'blender'],          // export 认哪些引擎
    materials: ['marble', 'granite', 'bronze', 'moss', 'ceramic', 'sandstone'],  // material 认哪些材质
    topologies: ['quad', 'tri'], zones: ['top', 'all', 'bottom'],
    async retopo(input, { signal, report }) { /* … */ }, // 和 6.5 的形状一样
    async material(input, { signal, report }) { /* … */ },
    async export(input, { signal, report }) { /* … */ }
  }
};
```

- `input`：`{ bytes }` 是模型文件的字节（Buffer），加上请求里的各个字段：`topology`、`polyBudget`、`texRes`；`material`、`moss`、`weathering`、`zone`；`engine`、`name`。
- `report(stage, progress)`：retopo 报 `retopo` 再 `uv`，material 报 `material` 再 `texture`，export 报 `package`。
- 返回 `{ bytes, mimeType, extension, stats, notes, files? }`，失败抛 `ModelError`，都和 6.5 一样。服务这边做好校验、限流、任务、超时（`MODEL3D_STEP_TIMEOUT_MS`）、取消、存文件、日志。
- 可以只换其中一步：比如 `real.retopo` 写成自己的，`material` 和 `export` 先照用 `standin` 的。

## 7. 日志

### 7.1 写在哪

| 位置 | 内容 |
|---|---|
| 控制台 | 每个事件一行，给人读 |
| `server/logs/access.log` | 每个 HTTP 请求一行，JSON；3D 任务结束时也有一行 |
| `server/logs/app.log` | 其他事件：启动、配置热更新、上游失败、崩溃，JSON |

文件里每行是一个 JSON 对象，字段是 `time`、`level`、`message` 加上事件自己的字段。`LOG_DIR` 留空时不写文件。

一个文件超过 `LOG_MAX_BYTES` 就滚动：`access.log` 变成 `access.log.1`，依次后移，保留最新的 `LOG_KEEP` 份。

3D 的任务在 `access.log` 里有两行：提交那一行（`202 POST /api/gen3d`）和结束那一行（`JOB /api/gen3d/<编号>`）。中间页面来问任务怎么样的请求不写。

### 7.2 每个请求记了什么

| 字段 | 说明 |
|---|---|
| `requestId` | 请求编号，与响应头 `X-Request-Id` 相同 |
| `message`、`status`、`durationMs`、`ip` | 方法与路径、状态码、耗时、客户端地址 |
| `route` | `genconcept`、`genfour/step`、`gen3d`，或三步的 `gen3d/retopo`、`gen3d/material`、`gen3d/export`。静态文件和图片没有这一项 |
| `step`、`steps`、`views` | 一组视图的哪一步、这一次要出哪几个、这一步带上了哪些。3D 请求里 `views` 是带上的有名字的视图 |
| `base` | 变体请求带了几张「现在的视图」。不是变体就没有这一项 |
| `job`、`provider`、`kind` | 3D 任务的编号、是谁出的模型、是哪一个任务（出模型，还是之后的三步）。提交和结束两行都有 |
| `model`、`topology`、`polyBudget`、`texRes`、`material`、`moss`、`weathering`、`zone`、`engine`、`name` | 三步：处理的是哪个模型文件，要的是什么 |
| `prompt`、`tags`、`refs` | 描述的前 80 个字符、标签、参考图张数 |
| `promptVersion`、`imageBytes`、`inputTokens`、`imageTokens`、`saved` | 出图结果：配置版本、图片大小、输入和图片 token、有没有存成文件 |
| `images`、`modelBytes`、`vertices`、`triangles` | 3D：没名字的图片有几张；模型文件多大、多少个顶点、多少个面 |
| `upstreamStatus`、`upstreamMs`、`upstreamKind` | 中转站回了什么状态、等了多久、是哪一类失败：`http`、`timeout`、`network`、`caller` |
| `error`、`detail` | 失败时的原因 |
| `aborted` | 回应已经开始送出时调用方断开了。只有这样的请求才有这一项 |

不记 key，不记请求体，不记图片数据。

### 7.3 长什么样

启动时的几行，原样取自服务自己的日志。它记下用的是哪个中转站和哪个模型：

```
2026-12-17T10:06:24.269Z listening on port 5500
2026-12-17T10:06:24.270Z   gateway:        https://new-us.suxi.ai  (model gemini-nano-banana-3)
2026-12-17T10:06:24.270Z   logs:           /…/server/logs
```

一次成功、一次被中转站拒收，取自对着测试用的假网关跑的一次，所以耗时是毫秒级，真实出图是十几秒：

```
2026-12-17T05:43:48.057Z 200 POST /api/genfour/step 127.0.0.1 13ms [r1] route=genfour/step step=front prompt=宋代破损青瓷长颈瓶 tags={"material":"ceramic"} promptVersion=2026-12-17.1 upstreamStatus=200 upstreamMs=9 imageBytes=409136 inputTokens=42 saved=true
2026-12-17T05:43:48.063Z gateway did not answer requestId=r2 route=genfour/step step=left kind=http status=502 upstreamStatus=500 upstreamMs=2 error=Gemini HTTP 500 detail="<html>\r\n<head><title>500 Internal Server Error</title></head>\r\n<body><center><h1>500 Internal Server Error</h1></center><hr><center>openresty</center></body></html>" hint=The gateway answered with an error of its own; what it said is in "detail".
2026-12-17T05:43:48.064Z 502 POST /api/genfour/step 127.0.0.1 3ms [r2] route=genfour/step step=left views=["front"] promptVersion=2026-12-17.1 upstreamStatus=500 upstreamMs=2 error=Gemini HTTP 500 detail="<html>\r\n<head><title>500 Internal Server Error</title></head>\r\n<body><center><h1>500 Internal Server Error</h1></center><hr><center>openresty</center></body></html>" upstreamKind=http
```

`access.log` 里那个被拒收的请求：

```json
{"time":"2026-12-17T05:43:48.064Z","level":"info","message":"POST /api/genfour/step","requestId":"r2","status":502,"durationMs":3,"ip":"127.0.0.1","route":"genfour/step","step":"left","views":["front"],"promptVersion":"2026-12-17.1","upstreamStatus":500,"upstreamMs":2,"error":"Gemini HTTP 500","detail":"<html>\r\n<head><title>500 Internal Server Error</title></head>\r\n<body><center><h1>500 Internal Server Error</h1></center><hr><center>openresty</center></body></html>","upstreamKind":"http"}
```

一次 3D 生成，取自界面流程测试的日志：提交那一行，任务结束时那一行。中间页面来问过几次，没有记。

```
2026-12-21T09:22:13.652Z 202 POST /api/gen3d 127.0.0.1 1ms [ru] route=gen3d prompt=宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹 views=["front","left","right","back"] images=0 job=m3d-7f405678-… provider=placeholder
2026-12-21T09:22:16.688Z 200 JOB /api/gen3d/m3d-7f405678-… 127.0.0.1 3036ms [ru] route=gen3d job=m3d-7f405678-… provider=placeholder views=["front","left","right","back"] images=0 modelBytes=849748 vertices=24240 triangles=12120
```

结束那一行的状态码按结果来：做成了是 200，被取消是 499，失败时是对应的状态（504 超时、502 模型那边出错、500 没存下来），并带 `upstreamKind`、`error`、`detail`。

`app.log` 里，服务连不上中转站时的那一行：

```json
{"time":"2026-12-17T05:42:21.416Z","level":"warn","message":"gateway did not answer","requestId":"r1","route":"genfour/step","step":"front","kind":"network","status":502,"upstreamMs":5,"error":"Gemini network error [ECONNREFUSED]","hint":"The service could not reach the gateway. Check the network. When the gateway is only reachable through a proxy, start the service with NODE_USE_ENV_PROXY=1 and HTTPS_PROXY set (see the README)."}
```

`app.log` 里，3D 任务超时时的那一行：

```json
{"time":"…","level":"warn","message":"3d model not made","requestId":"ru","job":"m3d-…","provider":"placeholder","kind":"timeout","status":504,"error":"model timeout","detail":"no model within 600000 ms","hint":"The model gave nothing within 600000 ms. Raise MODEL3D_TIMEOUT_MS, or send fewer or smaller pictures."}
```

- 中转站没给出图时，`app.log` 里多一行 `gateway did not answer`，带上原因和中转站的原话 `detail`。`hint` 是针对这类失败的建议：连不上时提代理，超时时提 `GEMINI_TIMEOUT_MS`，中转站自己报错时看 `detail`。
- 3D 任务失败时，`app.log` 里多一行 `3d model not made`，同样是原因和建议：超时时提 `MODEL3D_TIMEOUT_MS`。
- 调用方在收到回应之前断开的请求，状态码是 `499`，`upstreamKind` 是 `caller`，不算中转站的失败。回应已经发出、传到一半被掐断的，保留原状态码并带 `aborted: true`。

### 7.4 崩溃和停止

- 没有被路由处理掉的异常、没有处理的 Promise 拒绝：写进 `app.log` 之后进程以状态码 1 退出。Node 本来也会这样做，只是现在留下了记录。
- 收到 `SIGINT` 或 `SIGTERM`：记一行 `stopping`，然后退出。
- 日志目录建不出来、或者写不进去：在控制台说一次，服务照常运行。

### 7.5 查一次失败

页面上看到「…（请求编号 r7）」时：

```bash
grep '"requestId":"r7"' server/logs/access.log server/logs/app.log
```

3D 任务页面上显示的是任务编号去掉 `m3d-` 之后的前 12 位（「任务 7f405678-fca」）。拿它到日志里找：

```bash
grep '"job":"m3d-7f405678-fca' server/logs/access.log server/logs/app.log
```

## 8. 提示词拼装

### 8.1 概念图

```
[基础规范] + [用户描述] + [标签映射词] + [参考图约束]
```

拼好的提示词用空行分成最多四段，空段不出现：

| 段 | 内容 | 来自 |
|---|---|---|
| 基础规范 | 优先级声明，加上主体、背景、灯光、材质、禁止项五条规则 | 配置的 `base_rules` |
| 用户描述 | `prompt` 原文 | 请求 |
| 标签映射词 | 一句优先级说明，然后每个维度一行，如 `Material: ceramic, with a glaze layer…` | 配置的 `tag_rules`、`tags` |
| 参考图约束 | 按 `ref_mode` 选一段 | 配置的 `reference` |

- **优先级**：基础规范 > 显式选的标签 > 用户描述 > 参考图。用户写「白色背景」时以基础规范为准；标签与描述冲突时以标签为准。
- **段的顺序**由配置的 `order` 决定，可以调整后对比出图效果。
- 标签映射词在服务端，前端只传标签值，所以调词不用重新发页面。

### 8.2 一组视图

| 步骤 | 拼法 |
|---|---|
| 正面（`step: front`） | 与概念图相同，只把「主体」那条规则换成 `four_view.framing` 加 `four_view.front_camera`：正对物体的正面，而不是四分之三视角 |
| 左侧、右侧、背面、顶部、底部 | `[视角描述] + [与参考图对齐] + [取景、背景、灯光、材质、禁止项] + [标签映射词]`。视角描述是配置里的 `four_view.synthesis`，填入**这一步实际带上的**参考图的名称和这一步的 `description`；配置里针对某一张参考图写的 `with` 那句话，带上了那张图才填进去 |

左、右的含义和图库自己的四视图一致：**「左侧」是从正面画面的左边看过去**，物体的正面朝向画面右边；「右侧」相反。每一步都以前一张正面参考图为基准，说明相机往哪边移了 90 度、物体的正面朝向画面哪一边。背面说明「正面参考图里靠左的部分，现在在画面右边」。

2026-12-17 之前写的是「物体自身的左侧面正对相机」，那是另一种约定，出来的左右和图库相反，当天改掉了。图库的约定是这样量的：相机、椅子、吸尘器、手柄这几套四视图里，`left.png` 亮的那一端（正面）都在右边。

顶部和底部是 2026-12-21 加的，朝向按制图的习惯写：相机从拍正面的位置升到正上方再向下拍，所以顶部视图里正面朝向画面的下边、背面朝向上边；底部视图相反，正面朝向画面的上边。两个视图里，正面视图中靠左的那一边仍在画面左边。顶部、底部各带正面、左侧、右侧三张参考图，不带背面。

这些视图也是**透明背景的抠图**，和图库的四视图一样（图库那几套图片的 46%–79% 是透明的）。所以它们不用基础规范里的背景和灯光，而用自己的两条：物体周围全部透明，没有地面、渐变、阴影；灯光里去掉了「正下方留一圈接触阴影」，因为抠图不该带影子。单张概念图不变，仍是深灰背景和带一圈接触阴影的灯光。

**变体**（带 `base` 的请求，5.5 节）不用上面两段，用自己的两段模板：

- 正面：`priority` → 变体指令（当前有几个视图、它们的叫法、改动、「新正面是现在的正面加上这个改动」）→ 取景和正面相机规则 → 视图的背景和灯光 → 材质 → 禁止项 → 标签行。
- 正面以外：变体指令（当前视图的个数和叫法、本次已出的新视图、改动、「新左侧是现在的左侧加上同样的改动」）→ `match_references` → 视图的取景、背景和灯光 → 材质 → 禁止项 → 标签行。
- 几个视图写在 `{count}` 里，填英文数词：四个时是 “the four CURRENT views”，和 2026-12-18 实测的那句逐字相同；六个是 “the six CURRENT views”。

用户的描述按原样填进模板，所以其中的 `$` 不会被当成替换规则。变体不带「造型参考」那一段：物体还是原来那个，不是照着参考图另做一个。

**重做**（带 `anew` 的请求，5.6 节）用的是和「正面以外」同一段模板：视角描述里填的是实际带上的那几张的叫法，可以是这一张之后的视图；`with` 里针对某一张写的话，也是带上了才填。正面重做时，角度描述取 `four_view.anew.front`，`match_references` 之后再多一句正面的相机规则 `front_camera`。重做同样不带用户的描述。

### 8.3 配置文件 `prompt-config.json`

| 字段 | 说明 |
|---|---|
| `version` | 版本号，写进每次返回 |
| `order` | 概念图四段的顺序 |
| `base_rules` | 五条必填规则：`subject`、`background`、`lighting`、`material`、`forbidden`。可以有别的键（现在是 `priority`），按书写顺序拼接 |
| `tag_rules.precedence` | 标签段开头的那句说明 |
| `tags` | 每个维度一段。`lead` 是行首的词；`values` 里每个取值有 `label`（前端显示的中文名）和 `text`（拼进提示词的映射词） |
| `reference` | 每个 `ref_mode` 一段约束文字。`shape` 必填 |
| `four_view.names` | 六个视图在提示词里的叫法 |
| `four_view.framing`、`front_camera` | 正面视图的取景规则和相机规则 |
| `four_view.background`、`lighting` | 视图的背景和灯光：透明背景的抠图，不带任何阴影。单张概念图不用这两条，用 `base_rules` 里的 |
| `four_view.match_references` | 正面以外的视图「与参考图同样大小、同样位置」的那句 |
| `four_view.synthesis` | 正面以外视图的视角描述模板，必须含 `{labels}` 和 `{description}` |
| `four_view.views` | 正面以外每个视图一段，五个都要有：`refs` 列出它最多可以带的视图（只能是在它之前生成的），`description` 是这一步的角度描述，`with` 是带上某一张参考图时才加的一句话（键必须在 `refs` 里，可以没有） |
| `four_view.variant.short`、`none` | 变体提示词里六个视图的短叫法，以及一张新视图都还没出时填的词 |
| `four_view.variant.front` | 变体正面的指令模板，必须含 `{labels}`（当前视图的叫法）、`{count}`（几个，英文数词）和 `{prompt}`（改动） |
| `four_view.variant.view` | 变体正面以外视图的指令模板，必须含 `{labels}`、`{count}`、`{made}`（本次已出的新视图）、`{prompt}`、`{view}`（这一步的视图） |
| `four_view.variant.front_one` | 可选。只有正面一个视图的变体用的指令模板，必须含 `{prompt}`；没有它时用 `front`，个数填 “one” |
| `four_view.anew` | 可选。重做（5.6 节）时视图自己的角度描述，现在只有 `front` 一段：`description` 是角度，`with` 是带上其余某一张视图时才加的一句话（键不能是它自己）。正面平时从描述出，在 `four_view.views` 里没有一段，所以要在这里另写；没有它时正面不能重做。其余视图重做时照旧用 `four_view.views` 里的 |

`tags` 里一个维度的写法：

```json
"material": {
  "lead": "Material",
  "values": {
    "ceramic": { "label": "陶瓷", "text": "ceramic, with a glaze layer, subtle glaze pooling and fine surface imperfections" }
  }
}
```

启动时配置不合法，进程直接退出，错误里指出是哪个字段。

### 8.4 热更新

- 每次请求时检查文件有没有变化。改完保存，下一次请求就用新配置，不用重启。日志记 `prompt-config reloaded: version …`。
- 改坏的文件不会被采用：继续用上一份合法配置，日志记 `prompt-config not reloaded…`。修好再保存即可。
- 每次调优都改一下 `version`，测试报告才能对上是哪一版出的图。回滚就是把文件改回去。

## 9. 上游请求

```
POST {GEMINI_BASE_URL}/v1beta/models/{GEMINI_MODEL}:generateContent
Authorization: Bearer {GEMINI_API_KEY}
Content-Type: application/json

{
  "contents": [{ "parts": [
    { "inlineData": { "mimeType": "image/png", "data": "<纯 base64，不带 data: 前缀>" } },
    { "text": "<拼装后的提示词>" }
  ] }],
  "generationConfig": {
    "responseModalities": ["IMAGE"],
    "imageConfig": { "aspectRatio": "1:1", "imageSize": "1K" }
  }
}
```

- 每张参考图一个 `inlineData`，按 `refs` 的顺序排在 `text` 前面。一组视图里正面以后的各步，前序视图也是这样带上的，正面永远排第一。
- `aspect_ratio` 为 `auto` 时不发 `aspectRatio`。
- 取响应里第一个带图片的 part。字段名驼峰（`inlineData`）和下划线（`inline_data`）两种写法都认，中转站两种都返回过。
- 没有图片时在日志里记一行 `gateway answered without a picture` 和响应的前 400 个字符（已抹掉地址）。

3D 路由不直接发请求。它调 `model3d.mjs` 里的那一方（6.5 节）；现在那一方是占位符，不向任何地方发请求。

## 10. 限制汇总

| 项 | 值 |
|---|---|
| 请求体上限 | 25 MB |
| `prompt` 长度 | 1024 个字符 |
| 一组视图 | 1 到 6 个，正面必须有；默认 4 个 |
| 参考图数量 | 最多 5 张（只在概念图和一组视图的正面这一步）。变体的 `base` 是这一次的每个视图，每一步都带 |
| 单张图的 base64 上限 | 10 MB（约 7.5 MB 的图片） |
| 参考图合计 | base64 不超过 20 MB |
| 正面以外的各步 | 带的参考图不超过 3 张，由配置决定，而且只带这一次要出的 |
| 图片的限流 | 每个客户端 IP 两分钟 12 次，两个图片路由共用 |
| 图片的单次调用超时 | 180 秒 |
| 3D 的图片 | 有名字的视图最多 6 张，没名字的最多 5 张 |
| 3D 的限流 | 每个客户端 IP 十分钟 6 个任务 |
| 3D 任务的时限 | 600 秒 |
| 3D 任务的格式 | `glb` |
| 三步读的模型 | 只能是本服务出的 GLB（`/generated/gen-….glb`），最大 256 MB |
| 三步的限流 | 每个客户端 IP 一分钟 120 个任务，和出模型的限流分开数 |
| 三步任务的时限 | 120 秒 |
| `poly_budget` | 12 到 2000000 |
| `tex_res` | 64 到 16384 |
| `moss`、`weathering` | 0 到 100 |
| export 的 `engine` | `glb`、`ue5`、`unity`、`blender`。`fbx` 还没有做 |

## 11. 调用示例

```bash
BASE=http://127.0.0.1:5500

# 一张概念图：文字 + 标签
curl -s $BASE/api/genconcept -H 'Content-Type: application/json' \
  -d '{"prompt":"宋代破损青瓷长颈瓶","tags":{"material":"ceramic","condition":"weathered"}}' > answer.json

# 四视图：四条请求，后一条把前面的视图带上
FRONT=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d '{"step":"front","prompt":"宋代破损青瓷长颈瓶"}' | jq -r .image_url)
LEFT=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d "$(jq -n --arg f "$FRONT" '{step:"left",views:{front:$f}}')" | jq -r .image_url)
RIGHT=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d "$(jq -n --arg f "$FRONT" --arg l "$LEFT" '{step:"right",views:{front:$f,left:$l}}')" | jq -r .image_url)
BACK=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d "$(jq -n --arg f "$FRONT" --arg l "$LEFT" --arg r "$RIGHT" '{step:"back",views:{front:$f,left:$l,right:$r}}')" | jq -r .image_url)

# 六个视图：上面四条请求每条都多带一个 steps:$SIX，再用其中三张出顶部和底部
SIX='["front","left","right","back","top","bottom"]'
TOP=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d "$(jq -n --argjson s "$SIX" --arg f "$FRONT" --arg l "$LEFT" --arg r "$RIGHT" '{step:"top",steps:$s,views:{front:$f,left:$l,right:$r}}')" | jq -r .image_url)
BOTTOM=$(curl -s $BASE/api/genfour/step -H 'Content-Type: application/json' \
  -d "$(jq -n --argjson s "$SIX" --arg f "$FRONT" --arg l "$LEFT" --arg r "$RIGHT" '{step:"bottom",steps:$s,views:{front:$f,left:$l,right:$r}}')" | jq -r .image_url)

# 3D 模型：提交，然后问它怎么样了；不要了就取消
JOB=$(curl -s $BASE/api/gen3d -H 'Content-Type: application/json' \
  -d "{\"prompt\":\"宋代破损青瓷长颈瓶\",\"views\":{\"front\":\"$FRONT\"}}" | jq -r .job.id)
curl -s $BASE/api/gen3d/$JOB | jq '.job.status, .job.stage, .job.progress, .job.result.model_url'
curl -s -X DELETE $BASE/api/gen3d/$JOB | jq .job.status
```

```bash
# 模型好了之后的三步（6.7 节）：每一步拿上一步给的 model_url。都是任务，问法和取消同上
MODEL=$(curl -s $BASE/api/gen3d/$JOB | jq -r .job.result.model_url)
TOPO=$(curl -s $BASE/api/gen3d/retopo -H 'Content-Type: application/json' \
  -d "{\"model\":\"$MODEL\",\"topology\":\"quad\",\"poly_budget\":30000,\"tex_res\":4096}" | jq -r .job.id)
curl -s $BASE/api/gen3d/$TOPO | jq '.job.status, .job.result.model_url, .job.result.notes'
PACK=$(curl -s $BASE/api/gen3d/export -H 'Content-Type: application/json' \
  -d "{\"model\":\"$MODEL\",\"engine\":\"ue5\",\"name\":\"宋代破损青瓷长颈瓶\"}" | jq -r .job.id)
curl -s $BASE/api/gen3d/$PACK | jq '.job.status, .job.result.package_url, .job.result.files'
```

在页面或 Node 里用客户端 `pbrmax_gen.js`：

```js
// 每出一张调一次 onView，随时可以中止。views 是上一次已经出的，传回去就从缺的那一步继续。
// steps 是这一次要出的视图；不带就是 front、left、right、back
const views = await PBRMAX_GEN.generateFourViews(
  { prompt: "宋代破损青瓷长颈瓶", tags: { material: "ceramic" } },
  { steps: ["front", "left", "right", "back", "top", "bottom"], onView: (step, data) => show(step, data.image_url), signal: controller.signal, views: madeSoFar }
);
// views.front.image_url, views.left.image_url, views.right.image_url, views.back.image_url, views.top.image_url, views.bottom.image_url

// 3D：模型好了才返回，onStage 听得到每一步。中止 signal 时任务也被取消。
// views 的值和 images 里的图：服务读得到的用地址（PBRMAX_GEN.pictureAddress(src)），读不到的用 data URL
const model = await PBRMAX_GEN.generate3D(
  { prompt: "宋代破损青瓷长颈瓶", views: { front: views.front.image_url, left: views.left.image_url, right: views.right.image_url, back: views.back.image_url } },
  { onStage: (job) => show(job.stage, job.progress), signal: controller.signal }
);
// model.model_url, model.format, model.bytes, model.stats

// 模型之后的三步：每一步拿上一步的 model_url，等它好了才返回；中止 signal 时任务也被取消
const topo = await PBRMAX_GEN.modelStep("retopo", { model: model.model_url, topology: "quad", poly_budget: 30000, tex_res: 4096 }, { signal: controller.signal });
const mat = await PBRMAX_GEN.modelStep("material", { model: topo.model_url, material: "sandstone", moss: 18, weathering: 40, zone: "top", tex_res: 4096 });
const pack = await PBRMAX_GEN.modelStep("export", { model: mat.model_url, engine: "ue5", name: "宋代破损青瓷长颈瓶" });
// pack.package_url 是资产包（engine 是 "glb" 时就是模型本身），pack.files 是包里的文件
```

## 12. 本地联调：心灵宫殿「创作资产」与工坊「生成 3D」

心灵宫殿的「创作资产」已接到图片接口，目前只在本地联调。接口没有鉴权；页面上标的积分照扣，但那只是原型里的数字。工坊里照着参考图出整个模型的生成（「形态生成」）也接到了 3D 接口，见 12.5。

### 12.1 怎么跑

```bash
cd server && node index.mjs        # server/.env 里填好 GEMINI_API_KEY
```

启动后会打印可以打开的地址，例如（`3d model` 一行说出模型的是哪一方，现在是占位符）：

```
listening on port 5500
  this machine:   http://127.0.0.1:5500/
  on the LAN:     http://10.10.10.21:5500/  (en0)
  gateway:        https://new-us.suxi.ai  (model gemini-nano-banana-3)
  3d model:       placeholder  (formats glb)
  logs:           /…/server/logs
```

浏览器打开「this machine」那个地址。不需要别的服务器，也不要双击 HTML 文件打开，原因见 12.4。

页面这样找接口，依次是：

1. 页面地址上的参数：`…?api=http://主机:端口`。
2. 没有参数、页面是 http 打开的：用页面自己的地址。页面由接口服务提供时就是这样。
3. 页面是本地文件：`http://127.0.0.1:5500`。

所以页面从别的服务器打开时（比如同机上的另一个静态服务器），要在地址后加 `?api=`。忘了加，页面会提示。

注意 https 页面不能调用 http 的接口，本机地址除外。部署在 GitHub Pages 上的那份副本因此连不到局域网里的这个服务，要用 12.3 打印的地址打开。

### 12.2 页面里的行为

开始页和流程照 main 分支的样子（2026-12-24 合并，12-25 又合并了一次）：一段描述、创作条件，没有选视图的开关（12-21 加的六个开关和「测试一遍」都去掉了）。先出正面，确认后出四视图，需要时再补全六视图。每一张都由这里的接口出；版本、微调、暂停、材质预设这些逻辑和 main 一样。

创作条件是 main 的引导卡（12-25 合并带来的）：写了描述，它一次问一个还没定的维度（材质、成色、风格、品类），每问给出几个选项，也可以「一键补齐推荐」。选了的成为描述框下的标签。12-24 到 12-25 之间是全部选项平铺的一张表，现在没有了。**有一处和 main 不一样**：引导卡里「锈蚀」「釉面」两个选项的取值，main 写的是 `rusted`、`glazed`，和标签词表（`rust`、`glaze`）对不上——选中后标签不显示，发给接口时这个条件就被丢了。这里改成了词表里的取值，界面不变。

| 操作 | 结果 |
|---|---|
| 写描述，点「生成」 | 选中的创作条件作为标签一起发。引用的图库素材或上传的本地图片作为造型参考，只随正面这一步发（`step: "front"`）。先只出正面，出来后停在「主视图」等确认 |
| 主视图出来后点「微调」，写改动，发送 | 现在的正面加上这句改动再出一张（5.5 节，只有正面一个视图），是这个视图的下一个版本（V2、V3…），版本条上可以来回切。用掉一次免费微调，用完扣积分（原型里的数字） |
| 点「微调」后什么也不写，直接发送 | 重绘：不带改动，照生成时用的描述、创作条件和造型参考把正面再出一张，也算一次免费微调（main 也是这样）。这时还没有别的视图可以参考，所以一张图都不带 |
| 点「确认，生成四视图」 | 左侧、右侧、背面依次出，每一张带它前面已经出来的视图（和第 5 节一样）。主画布上先是正面，下面的胶片条列出四个视角，出一格亮一格；底栏是「正在生成 · 2/4 左侧」和「暂停」。点右上角的「平铺查看全部视角」，四个并排（2×2），正在出的那一格有进度条。打开一个项目、确认四视图之后都是先在主画布上，平铺要自己点 |
| 生成期间点「暂停」 | **不打断正在出的这一张。** 它已经发给中转站了，做完就是做完了：这一张出来后停下，还没开始的等「继续生成」。按钮先变成「做完就停」，底栏写着「这一张做完就停」 |
| 点「继续生成」 | 只出还没出来的视图，已经出来的不重做 |
| 某一张失败 | 已经出来的留着；没出来的那一格回到等待，底栏是「已暂停 · 已保留 1/4 视图」和「继续生成」。原因和请求编号留在提示里，不自己消失，直到做了别的操作 |
| 生成期间关闭面板，或点「返回新建」 | 也不打断正在出的那一张，出好了照样存进「我的项目」，其余的视图不再出。再打开这个项目时是暂停的样子，可以「继续生成」 |
| 四视图/六视图里对某一格点「重绘」 | 先「平铺查看全部视角」。模型拿到这个创作**其余的视图**现在的样子（四视图里是三张，六视图里是五张），照着它们把这个角度重新出一张；不带这一张自己，也不带描述。正面也是这样，从另外几张重新出。其他视图不动，这一格多一个版本 |
| 四视图里对某一格点「编辑」，写改动 | **只改这一张**：模型拿到四个视图现在的样子和这句改动，出这一张新的样子（5.5 节）。其他三张不动。主画布上则是点「微调此视角」，改的是画布上这一张 |
| 换一种材质预设 | 多一个版本（V2、V3…）：四个视图都以原来的四张为底，加上预设的那句改动各出一张，依次进行。版本条上可以来回切 |
| 胶片条末尾点「顶底视图」（补全六视图） | 顶视、底视从正面和侧面出（`steps` 为六个）。这是 main 自己的第三步，保留着 |
| 打开「发布到心灵宫殿」开关，点「完成」 | 成为「我的资产」里的资产（在「灵感」一栏下），带视图的资产在信息流和详情页里可以轮转各个角度。开关关着点「完成」是私密保存，只有自己可见 |
| 「去工坊创建 3D」 | 每一个视图的地址和当时的描述交给工坊，见 12.5 |
| 只选图库素材，不写描述 | 和以前一样，立刻免费预览这件素材，不调接口 |
| 打开合并之前做过的项目 | 它的图是旧预览里图库的图片，不是这个创作的视图。第一次要对它出视图时（继续生成、重绘、微调、换材质都算），从它引用的那件素材出发重新生成 |

- **只发明确选中的创作条件。** 图库素材自带的标签不会带入，否则「引用台灯的造型、描述一个青瓷瓶」会被强制成金属。
- **图存在服务端，页面只记地址。** `localStorage` 里只有地址，不受它约 5 MB 上限的影响。视图的图是带透明通道的 PNG，每张 1.7–2.2 MB。
- **一组视图出齐是一个版本**，可以切换角度、看全部视图（四个是 2×2，六个是 3×2）。一个视图自己的几个版本（微调、重绘）在版本条里。
- **一张约一分钟，四个视图四分钟上下。** 进度条按这个节奏走，实际快慢看中转站。
- 暂停、关闭面板、换版本、返回新建时正在出的那一张，服务端已经发给中转站了，会不会计费取决于中转站。只有同一张被要求重做时，才会断开那一次请求。

### 12.3 局域网访问

服务监听所有网卡。把启动时打印的「on the LAN」地址发给同一局域网里的同事，他们用浏览器打开就能用，不用带任何参数：页面会去找它自己所在地址上的接口。

- 机器上有虚拟网卡（虚拟机、容器、VPN）时会列出好几个地址，选同事能访问到的那一个。
- 别的机器打不开时，先看这台机器的防火墙有没有放行 node 或这个端口。
- **没有鉴权。** 能连到这个端口的任何人都能用这台机器的 key 生成图片。只放在内部网络里，不要映射到公网。
- Inception 代理默认也用 5500 端口。同一台机器上两个都跑时，用 `PORT` 给其中一个换端口，页面地址跟着变。

### 12.4 直接打开 HTML 文件时的限制

浏览器不允许 `file://` 页面读取另一张本地图片的像素。所以双击打开原型时，只写描述能正常生成；引用图库素材再生成会失败，页面会提示改用服务打印的地址打开。

### 12.5 工坊：「形态生成」走 3D 接口

工坊是 main 的新工坊（`workshop_v2.html`），界面和流程照 main。2026-12-24 起，其中**照着参考图出整个模型**的生成调真的接口（`POST /api/gen3d`）；2026-12-25 起，模型出来之后的三步也调真的接口（`POST /api/gen3d/<step>`，第 6.7 节），资产详情页交过来的四视图资产也走同一条路。其余的生成仍是 main 的模拟。

| 入口 | 结果 |
|---|---|
| 心灵宫殿点「去工坊创建 3D」 | `sessionStorage` 里一条 `pbrmax.handoff.v1`，带着描述、创作条件、一张拼好的缩略图（四个视图 2×2，六个 3×2）；有多个视图时，每个视图的地址**按名字**（`views`）一起交。工坊进入工作台，方案是「四视图参考 → 形态生成 → 拓扑规范 → 8K 表面材质 → 引擎输出」 |
| 心灵宫殿里资产详情页点「去工坊创建 3D 资产 →」，资产有四视图（图库的资产，或自己做完发布的创作） | 和工作台交过来的一样：`pbrmax.handoff.v1` 带着标题、描述（图库对它的介绍，或做它时的描述）、创作条件、四个视图的地址（**按名字**，`views`）。工坊进入工作台，方案是「四视图参考 → 形态生成 → 拓扑规范 → 8K 表面材质 → 引擎输出」。2026-12-25 之前这条路是模拟的：按关键词分流，视口里放仓库自带的样例网格 |
| 工坊首页放参考图（上传，或在首页下面的心灵宫殿条目上按一下），路线选「全新生成」，提交 | 首页是 main 12-25 合并后的样子（12-24 之前是「试试示例四视图」按钮）：先点「分析需求」，它列出可走的路线；选「全新生成」（卡片上标的是「形态生成」），按钮变成「确认生成 · N 积分」，再点。任务卡出现在「我的生成」里，服务端出模型，卡片上写着服务端报的进度（「正在理解形状… 4%」「正在搭建模型… 48%」「正在铺上材质… 94%」）。好了之后点卡片进入工作台，模型已经在视口里 |
| 工作台里点「开始生成」，或对「形态生成」这一步点「重跑此步」 | 参考图交给接口：心灵宫殿交过来的视图**按名字**一张一张交（`views`），别的图片当作没名字的图（`images`，最多五张），描述和创作条件，以及这一步的精度、面数和种子（`quality`、`poly_target`、`seed`）一起交。模型出来后接着问三步。遮罩上写着服务端报的每一步进度 |

有三处和 main 不一样：

- **心灵宫殿交过来的创作，一律是「照图出模型」。** main 会按关键词把瓶、杯这类分到「精准结构」，那样方案里没有「形态生成」，也就不出模型。首页选了「全新生成」的任务同理。
- **资产详情页交过来的四视图资产，也一律是「照图出模型」。** main 在这里同样按关键词分流，而且模拟的视口里放的是仓库自带的两份样例网格（一块岩石、半个桃子），靠关键词挑：图库的「琉璃瓦方亭」材质列表里有「陶瓷」，于是成了「精准结构」，材质节点叫「青绿釉陶瓷」，视口里是半个桃子，和方亭的四视图没有关系。现在它带着四个视图交给接口。只有一张图、没有视图的资产（比如实扫母版）还是 main 的模拟，实扫母版显示的本来就是它自己的扫描网格。
- **等模型的时候没有「暂停」。** 服务端的任务只能取消，不能暂停，所以遮罩上只剩「取消」。

| 操作 | 结果 |
|---|---|
| 模型好了 | 紧接着「拓扑规范」「8K 表面材质」「引擎输出」一个接一个问接口（`retopo` → `material` → `export`），每一步拿上一步给的文件，遮罩上写着是哪一步、做到哪（「拓扑规范 · 正在展开 UV… 74%」）。都好了才算这一次生成完成：视口里（流程视图右下角的小预览里也是）换成材质那步出来的模型，先播一遍「长成 3D」：线框，灰白模，表面由下而上刷出来，四秒多。之后和原来一样可以拖动旋转、切通道、线框、白模。各步变成已完成，多一个版本，时间线里依次写着每一步出了什么（「模型 GLB 830 KB · 占位模型 · 拓扑 12,120 Tris · 四边面未做 · 砂岩 青苔 18%（贴图 256×256，占位）· UE5 资产包 449 KB（占位包）」） |
| 改「拓扑规范」的面数、四边面/三角面、贴图分辨率，或「8K 材质」的材质、青苔、风化 | 松手就向接口重新要这一步和它后面的步骤（0 积分，不重新出模型），遮罩上同上。材质那步出来的模型带贴图，画的是接口给的样子，不再套材质节点的色调 |
| 等模型时点「取消」 | 页面不再等，并让服务端取消任务（`DELETE`，日志里记成 499）。步骤回到「待更新」，原来的模型还在 |
| 等三步中的某一步时点「取消」 | 同上取消那一步。**做完的步骤留着**：视口里换成最后一个做完的那步给的模型，它之前的各步算已完成；后面的回到「待更新」。再点「更新 · 0 积分」只补后面的，不重新出模型 |
| 失败（接口没启动、任务超时、参考图读不到……） | 时间线里用红字写原因，带任务编号或请求编号，例如「模型没有生成出来：等了太久，模型没有生成出来。请再试一次。（任务 7f405678-fca）」。步骤回到没做之前，可以再点「开始生成」。首页的任务卡上同样写原因，积分退回。三步里失败的那一步也这样，红字写的是哪一步：「8K 材质没有完成：…」；做完的留着，和取消时一样 |
| 导出菜单 | 「导出前质检」里写模型真实的面数、文件格式和大小、拓扑那步做了什么（「三角面（四边面未做）· 预算 30K」，没做过是「未做」）、有没有贴图、最后一次导出的包。点「GLB」下载模型文件（`gen-<uuid>.glb`）。点「UE5」「Unity」「Blender」下载资产包（`gen-<uuid>.zip`）：上一次导出不是这个引擎时，当场向接口要一个，几秒钟，好了自动下载。「FBX」还没有做，点了会提示 |
| 模型好了之后 | 「我的资产」里这件资产记着模型文件的地址（`modelUrl`）、格式和是谁出的 |
| 回退到某个版本 | 显示那个版本的模型和各步的结果：模型跟着版本走，只改材质的那次更新出的是新的模型文件，重新出模型的那次之前沿用上一个 |
| 调光照、通道、线框、白模 | 和原来一样。材质是接口出的：模型带贴图时画的是接口给的样子，不套材质节点的色调 |

- **还是模拟的**：「实扫改造」（在实扫母版上改）、「精准结构」（参数化）、「结构 + 生成」（只生成一个部件再装配）、批量流程（心灵宫殿的场景拆解）、在对话（Agent）里发一句话、资产详情页里只有一张图的资产。接口只能照着图出整个模型，做不了这几样；这些流程和 main 一样是几秒钟的模拟。
- **占位符出的不是真模型。** 它按视图的轮廓抠出一个方块样的东西，看得出大致的形状，没有贴图（6.6 节）。时间线和导出菜单里都写着「占位模型」。
- **三步现在是占位做法。** 拓扑规范只按面数预算并顶点、重排 UV，不出四边面；材质写进材质和一张 256×256 的贴图，不是 8K；引擎输出是带清单的 ZIP，不是引擎自己的工程文件（6.7 节）。时间线和导出菜单里都标着「未做」「占位」。
- **页面关掉再打开，正在做的任务找不回来。** 离开工坊页面时任务被取消；就算没取消（浏览器直接关掉），任务在服务端做完，页面也不会自动去找回它，文件在 `generated/` 里。
- **要 WebGL。** 浏览器不给 WebGL 时模型画不出来，视口里只有背景，别的不受影响。

### 12.6 涉及的文件

| 文件 | 作用 |
|---|---|
| `pbrmax_gen.js` | 页面里唯一和接口通信的脚本。心灵宫殿用它的 `generateFourStep` 一张一张出视图（含变体和重做）；工坊用它的 `generate3D` 要模型、`modelStep` 要模型之后的三步，等它、取消它 |
| `atlas_v2.html` | 「创作资产」工作台，开始页和流程照 main。资产详情页的「去工坊创建 3D 资产」把标题、描述、创作条件和四个视图的地址交给工坊（`send` 在工作台里做同样的事）。`generateSlot` 出一个视图：开始页的新创作（正面从描述、创作条件和造型参考出）、四视图和六视图的每一步、某一格的微调、某一格的重绘（其余的视图都带上）、材质预设的变体都走它；`runSlotsSequentially` 排队，暂停，失败后停下；`send` 把视图和描述交给工坊 |
| `workshop_v2.html` | 工坊页，main 的新工坊，构建时整页放进去。`runBuild` 把一次生成分成两种：有接口能做的步骤的（带参考图的「形态生成」，和模型之后的三步），一次一个任务地交给接口（`servicePlan` 排出先后，`startServiceBuild` 跑：进度、取消、失败、做完的留着）；其余的照 main 计时（`startTimedBuild`）。改三步里哪一步的设置就重问那一步和它后面的；导出菜单按需向 `export` 要另一个引擎的包（`exportPackage`）。`mountViewers` 有接口出的模型时画它，没有时画原来的网格；首页「全新生成」带图的任务由 `startTaskModel` 交给接口 |
| `build_merged_prototype.py` | 把 `pbrmax_gen.js` 注入心灵宫殿和工坊两页，`pbrmax_viewer.js` 注入用到查看器的几页，`pbrmax_model.js` 注入工坊；工坊页整体换成 `workshop_v2.html`。里面给旧工坊接 3D 接口的 `WORKSHOP_MODEL_JS` 是给 main 之前那一版工坊的，现在没有生效 |
| `pbrmax_model.js` | 读 GLB 模型文件（位置、法线、UV、材质、贴图），给共享的查看器画。工坊用它读接口出的模型 |
| `pbrmax_viewer.js` | 共享的 WebGL 查看器。`mount()` 画程序生成的网格，给它 `parts` 时画接口出的模型，转、通道、线框、「长成 3D」都一样。`mountModel()` 是给 main 之前那一版工坊的，现在没有页面在用 |
| `pbrmax-workshop-merged.html` | 构建产物，浏览器打开的是它 |
| `server/index.mjs` | 提供页面、接口、生成图和 3D 任务 |
| `server/model3d.mjs` | 3D 路由背后出模型的那一方，现在是占位符。接真正的模型改这里 |
| `server/modelsteps.mjs` | 模型之后三步背后的做法，现在是占位的 `standin`（拓扑规范、材质、引擎输出）。接真正的做法改这里 |
| `server/mesh.mjs` | 把 GLB 读成一个网格，按预算精简，重排 UV，往贴图上烤颜色。占位做法和它的测试用 |
| `server/png.mjs`、`server/glb.mjs`、`server/zip.mjs`、`server/crc32.mjs` | 读 PNG、写 PNG、写 GLB（带贴图）、写 ZIP，和它们要的校验和。没有第三方包 |
| `server/log.mjs` | 日志 |

改了页面那几个文件（`atlas_v2.html`、`workshop_v2.html`、`pbrmax_gen.js`、`pbrmax_model.js`、`pbrmax_viewer.js`、`build_merged_prototype.py`）里的任何一个，都要重新构建：`python3 build_merged_prototype.py`。改了 `server/` 下的文件，重启服务即可。

## 13. 逐步生成四视图的耗时与消耗

这里只有四个视图的数字。顶部、底部两个视图（页面上的「顶底视图」，补全六视图），以及接口允许的其他组合（`steps`，页面上已经不提供），是 2026-12-21 加的，之后只对着测试用的假网关试过流程，没有在真实模型上跑过。

### 13.1 实测（2026-12-17，`new-us.suxi.ai`，`gemini-nano-banana-3`）

跑了一组，描述是「宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹」，标签是日用、古风、陶瓷、风化。四张都出来了，图在 `test/samples/four-view-measure/`。

| 步骤 | 带几张参考图 | 耗时 | 输入 token | 图片 token |
|---|---|---|---|---|
| 正面 | 0 | 13.0s | 521 | 1120 |
| 左侧 | 1 | 15.0s | 1705 | 1120 |
| 右侧 | 2 | 17.2s | 2837 | 1120 |
| 背面 | 3 | 33.1s | 3942 | 1120 |
| 合计 | | 78.3s | 9005 | 4480 |

- **一组一分多钟。** 四次调用是顺序的，耗时相加。
- **每带一张参考图，输入多 1130 个 token 上下。** 图片 token 每张固定 1120 个，一组 4480 个。估算费用一组 $0.148。
- **四张都是 1024×1024 的 JPEG**，435–591 KB。

没有人看图，只用数值检查过：

- 四个视图里物体的大小和位置很一致：宽占画面 41.4%–41.6%，高占 81.2%–81.4%，中心离画面中心不超过 1.1%。没有过曝。
- 背景不是纯色，是上暗下亮的渐变：上部两角约 `#11`–`#16`，在要求的 `#111111`–`#1A1A1A` 之内；下部两角约 `#2D`–`#32`，比要求亮一倍。四张都如此。

这一组是用 2026-12-17.1 版提示词出的，那一版的左右和图库相反（8.2 节），所以它的左侧、右侧两张方向是反的；耗时和消耗不受影响。改掉之后，用一辆红车头、蓝车斗的玩具卡车核对过方向：左侧那张红色全在右边，右侧那张红色全在左边，和图库一致。同一辆卡车后来在 2026-12-17.3 版上又出了一组完整的四视图，这一版把四视图改成了透明背景的抠图：

| 步骤 | 带几张参考图 | 耗时 | 输入 token | 图片 token |
|---|---|---|---|---|
| 正面 | 0 | 22.9s | 411 | 1120 |
| 左侧 | 1 | 40.6s | 1651 | 1120 |
| 右侧 | 2 | 31.7s | 2803 | 1120 |
| 背面 | 3 | 29.9s | 3891 | 1120 |
| 合计 | | 125.1s | 8756 | 4480 |

四张都是 1024×1024 的 PNG，图片的 75%–79% 是透明的，半透明的像素只有 0.2–0.3%，也就是没有阴影残留。四张图在 `test/samples/four-view-orientation/`。

只跑过这两组，耗时和消耗还不算稳定。换中转站之前，同样这三组描述都只出了正面，左侧被旧中转站挡了回来；那三张正面图留在 13.3 节的 `four-view-compare/`。

### 13.2 怎么测

`test/measure-four-view.mjs` 对几组描述各生成一组四视图，记录每一步的耗时和 token，把图片存下来。结果写到 `test/samples/four-view-measure/`：`measure.md` 是表格，`measure.json` 是原始数据。中途失败的那一组也会报告已经出来的那几张。

这个脚本走真实调用，每一组描述是 4 张图。针对正在运行的服务执行：

```bash
node server/test/measure-four-view.mjs                       # 三组都跑
node server/test/measure-four-view.mjs --only 1 --api http://127.0.0.1:5500
```

### 13.3 曾经有过的另一种方式

2026-12-17 上午做过另一种方式：让模型一次画一张 2×2 拼图，再切成四张。当天下午按决定去掉了，页面、接口和它用的切图依赖都已删除。它的实测结果留在 `test/samples/four-view-compare/`（`compare.md`、`compare.json`、`run.log` 和图片）：

- 三组都成功，每次 26.6–32.5 秒，图片 token 1680 个，输入 600 个上下，估算 $0.051。
- 切出来的四个视图里，物体的大小和位置：青瓷长颈瓶很一致（宽度差 0%），蒸汽阀门的左侧视图明显比其他视图窄，木壳收音机的背面视图明显比其他视图宽。是物体本来如此还是模型没画一致，没有下结论。

### 13.4 变体的实测（2026-12-18）

拿 13.1 节那辆玩具卡车（红车头、蓝车斗）的四视图当作「原本的四视图」，提示词是「车斗改成绿色」。这次 `base` 四张是用 data URL 传的。页面上，本服务生成的视图直接传地址，请求体小得多。

| 步骤 | 带几张图 | 耗时 | 输入 token |
|---|---|---|---|
| 正面 | 原本 4 张 | 60.1s | 1607 |
| 左侧 | 原本 4 张，新正面 | 73.2s | 1856 |
| 右侧 | 原本 4 张，新正面、新左侧 | 74.0s | 2119 |
| 背面 | 原本 4 张，新正面、新左侧、新右侧 | 65.6s | 2382 |
| 合计 | | 272.9s | 7964 |

图片 token 每张 1120，合计 4480，估算约 $0.14。背面那一步第一次被中转站以 429 拒了（等了 72.6 秒才回），重试就成功了；合计里不算这一次。

改动有没有套到四张上，是数像素看的（占物体像素的比例）：

| 视图 | 蓝色（原车斗） | 绿色（新车斗） | 红色（车头） | 物体的像素数 |
|---|---|---|---|---|
| 正面 | 5.9% → 0.0% | 0% → 7.4% | 21.8% → 21.8% | 55207 → 55210 |
| 左侧 | 26.9% → 0.0% | 0% → 25.4% | 19.7% → 19.7% | 64338 → 64363 |
| 右侧 | 27.1% → 0.0% | 0% → 25.8% | 20.3% → 20.2% | 63807 → 63828 |
| 背面 | 52.6% → 0.0% | 0% → 50.0% | 0.3% → 0.3% | 62014 → 62006 |

蓝色都没有了，绿色占了原来的位置，车头没动，物体的大小和位置几乎逐像素一致。四张图和 `record.json` 在 `test/samples/four-view-variant/`。只跑过这一组，别的改动没有试过（第 15 节第 4 条）。


## 14. 测试

```bash
node --test server/test/                                   # 接口、日志、占位符和页面脚本，不需要 key 和浏览器
node server/test/studio-flow.mjs                           # 心灵宫殿的界面流程，需要 Chrome
API_PORT=5500 STATIC=api node server/test/studio-flow.mjs  # 同一个流程，按 12.3 的局域网方式打开页面
```

**接口测试**起真实的服务进程，上游指向一个假的 Gemini 网关（`test/mock-gemini.mjs`）。不需要 key，不产生费用。

- 覆盖概念图：成功路径和发往上游的请求体、参考图的顺序和类型、`auto` 不发 `aspectRatio`、4.2 节的每种校验错误、25 MB 以上的请求体、图片存盘和取回、配置热更新和中途改坏、缺 key、限流、中转站的五种失败、畸形路径不会让进程退出。
- 覆盖一组视图（默认的四个）：正面用的是正对相机的规则；每一步带的前序视图是哪几张、什么顺序；拼不出来的步骤在到达模型之前被拒；调用方放弃时服务也放弃请求。
- 覆盖变体：每一步都带原本的四视图和描述，正面之后还带本次已出的新视图；图库的图片以 data URL 传入；缺描述、和 `refs` 同带、缺视图、地址不对，都在到达模型之前被拒。只微调一个视图（`views` 一张都不带，其余视图照带）和只有正面一个视图的变体（`four_view.variant.front_one`）各有一组。
- 覆盖重做（`anew`）：背面、正面、顶部各从其余的视图出一次，图按生成的先后排；带的视图乱了顺序也照样排好；`anew: false` 等于没带；不是布尔值、带了描述、带了 `refs`、和 `base` 同带、带了自己这一张、一张其余的视图都不给、地址不对，都在到达模型之前被拒。提示词的单元测试另有一组（`prompt.test.mjs`）：各视图重做时的叫法和角度描述，`with` 里的话只在带上那张图时出现，正面重做时多一句相机规则，`four_view.anew` 可选、写错了会被指出。
- 覆盖任选的一组视图：六个视图各带哪几张；只出其中几个时，后一步只带这一次出了的，提示词里也不提没带的那个视图；`steps` 的每种不合规；变体按原来的个数出（六个、两个），只有正面时走 `front_one`。
- 覆盖 3D 路由（`gen3d.test.mjs`）：只给描述、给图库的视图地址、给生成的图片地址、给 data URL，各出一次；6.3 节的每种校验错误；任务被取消、超时、模型存不下来；3D 自己的限流，不和图片的共用；日志里提交一行、结束一行，中间的询问不写，没有 key 也没有图片数据；任务过了一阵被忘掉，文件还在；指定的那一方出不了模型时服务不启动。
- 覆盖模型之后的三步（`gen3d-steps.test.mjs`）：出模型 → 拓扑规范 → 材质 → 引擎输出各出一次，后一步拿的是前一步给的文件；资产包取回来是 ZIP，里面就是 `files` 列的那些文件，作为附件下载；6.7 节的每种校验错误和它们的先后；模型文件读不出三角面时任务怎么失败、怎么说；一步做到一半取消（记成 499），不留下文件；三步自己的限流，不合规的请求不占名额；出模型时多带的 `quality`、`poly_target`、`seed` 的校验，占位符把它们记进模型。
- 占位做法和它用到的读写（`modelsteps.test.mjs`）：网格读成一个面，按预算精简（降到了预算以内，又没有降得太狠），UV 落在各自的图集格子里、上下两面分在两行；烤出来的贴图上朝上的面和朝下的面是两种颜色；PNG 写出来读回去一样；ZIP 写出来解回去一样，改了一个字节会被校验和发现，想爬出目录的文件名被拒；三步各自给出的文件和 `notes`，读不了的文件算模型的错；名字里没有拉丁字母的包叫 `model_<哈希>`。
- 页面那头的两个脚本（`page-client.test.mjs`）：`pbrmax_gen.js` 怎么提交、问、停止时取消（连任务编号都还没拿到时也不漏），失败时怎么说；`modelStep` 怎么把三步交给各自的地址、把地址补全，失败时带着是哪一步；出模型时怎么带上精度、面数和种子。`pbrmax_model.js` 怎么读节点、材质、嵌在文件里的贴图、镜子和缩放，读不了的怎么说。
- 覆盖日志：每个请求在 `access.log` 里有一行，带编号、状态、步骤、token；中转站失败在 `app.log` 里有一行带建议；499；日志里没有 key 也没有图片数据。日志模块另有单元测试：控制台与文件的内容、按大小滚动、按级别过滤、目录建不出来时不停服。
- 覆盖页面和静态文件：页面原样返回、没变的文件回 304，4.6 节说不提供的路径逐个都是 404；资产库的 792 张缩略图逐个都能取到，内容与磁盘上的文件一致。
- 有一条检查中转站地址以 `/v1` 结尾时也能用：请求发到的是主机根路径下的 `/v1beta/models/<模型>:generateContent`。

**界面流程测试**用无头 Chrome 把 12.2 里的每一步走一遍。开始页是 main 12-25 合并后的样子（没有选视图的开关；创作条件在引导卡里选，陶瓷和釉面）；正面从描述和创作条件出，停在主视图；主视图的微调和重绘各多一个版本；确认后左侧、右侧、背面依次出，每一步带前面的视图；打开「发布到心灵宫殿」开关、点「完成」后，资产带四个视图的地址、上面没有滤镜，详情页把视图按名字交给工坊；重新加载后还在「我的项目」里（一页四个）；「我的资产」的「灵感」一栏下有它；「去工坊创建 3D」交过去、工坊接收；「我的资产」里有它，资产库的 48 张卡片缩略图全部显示；引用图库素材（带描述、只选素材）；暂停（做完手上这张就停，已出的都保留，继续生成只补缺的）；生成中关闭面板（手上这张照样存下来，其余等继续生成）；四视图里微调一格、重绘一格（带上其余三张，不带自己）、重绘正面（带上另外三张，不带描述）；材质预设出一个新版本（四个请求）；从胶片条补全六视图并发布；某一步失败后保留、继续生成；微调失败保留原图并退回免费次数；合并前做的旧项目第一次出视图时由接口重做。打开一个项目、确认四视图、换一种材质预设之后，工作台先停在一张图的主画布上（main 的布局，12.2），脚本每次先点右上角的「平铺查看全部视角」再去看四格。另外检查四种失败（内容被拒绝、中转站用自己的 500 页面拒收、接口没启动、页面不是从接口服务打开又没带 `?api=`）、12.4 的限制，以及整个过程页面没有脚本错误。它用同一个假网关，返回的是 `test/samples/` 里真实的样例图，所以负载的大小和格式与真实出图一致。

**工坊的流程**也在同一个脚本里，从心灵宫殿交过去之后走 12.5 的每一步：工作台点「开始生成」，发往 3D 接口的是按名字的四个视图；遮罩上写着服务端报的进度，没有「暂停」；模型画在视口里和小预览里——这一条是读回像素确认的（视口自己的画布每显示完一帧就清空，所以用同一个查看器把同一个模型再画到一张留着读的画布上，数它占了多少像素、中间占了多少）；「我的资产」里记着模型文件的地址，取回来是 GLB；导出菜单里写的是模型真实的面数和文件，点「GLB」给出的就是那个文件；等模型时点「取消」，服务端把任务记成 499；交过去的视图服务端没有时，原因留在时间线里，步骤等着再跑；首页把一张心灵宫殿的条目按进输入框，先「分析需求」、再选「全新生成」提交的任务由服务端出模型，卡片跟着走，打开就是带模型的工作台。工坊里其余的生成（实扫改造、精准结构、结构加生成、批量）没有接口调用，脚本不走。要先构建；加 `--shots <目录>` 会把截图存下来。`CHROME=/路径/chrome` 可以指定浏览器。

默认的跑法把页面放在另一个小服务器上、地址带 `?api=`。加上 `API_PORT=5500 STATIC=api` 就完全按 12.1 和 12.3 的方式跑：页面由接口服务自己提供，用这台机器的局域网地址打开，不带参数。模型出来后接着问三步（拓扑规范、8K 材质、引擎输出），后一步拿的是前一步给的文件，遮罩上跟着每一步的进度（记下遮罩说过的每一句话来确认）；导出菜单里写着拓扑那步做了什么、有没有贴图、最后一次的包，点「Unity」当场要一个 ZIP 并下载；换材质时只重问材质和导出两步（0 积分），不重新出模型；材质那步在页面里失败时，模型和拓扑那步的结果留着、视口换成拓扑那步的模型，再点「更新 · 0 积分」只补后面两步。

资产详情页交过去两次：自己发布的创作，和图库的「琉璃瓦方亭」。两次的方案都是「形态生成」，不是按关键词分出来的「精准结构」；方亭那一次发往接口的是四个视图的名字和图库对它的描述，出来的模型文件里写着这两样，接着做完三步。

两种跑法 2026-12-25 都跑通过（41 步和 40 步：页面由接口服务提供时，没有「忘了带 `?api=`」那一步）。

脚本最后检查整个过程页面没有脚本错误，只有一条例外。工坊首页的动画（main 12-25 带来的）一进工坊就开始下载它的 20 个模型，哪怕只是路过首页进工作台；这时如果页面正好被重新加载，正在离开的那个页面会报几条「模型/贴图加载失败」——是导航把它们打断的，不是页面的问题。脚本只在页面被替换的那一瞬间不把这两条算进去，别的时候、别的错误照算。

**真实出图**的记录都在 `test/samples/`，每张图旁边有一个同名的 `.json`，记着请求、实际提示词、耗时和 token 用量。

- `concept-sample`：一张概念图，2026-12-16，旧中转站、旧模型。1024×1024 的 JPEG，约 53 秒；输入 562 个文本 token，输出 1487 个 token，其中图片 1120 个。
- `four-view-sheet-sample`：13.3 节那种方式画的一张四视图拼图。2048×2048，约 90 秒；输入 525 个，输出 1951 个，其中图片 1680 个。
- `four-view-compare/`：13.3 节的实测结果（旧中转站、旧模型），以及逐步方式那三张正面图。
- `four-view-measure/`：13.1 节那一组四视图（新中转站、新模型），四张图和 `measure.md`、`measure.json`。
- `four-view-orientation/`：13.1 节那组透明背景的玩具卡车四视图，和 `record.json`。
- `four-view-variant/`：13.4 节那组变体（「车斗改成绿色」），四张图和 `record.json`。

这些只说明链路通了，不代表出图质量和耗时稳定。费用没有在中转站的账单上核对过。

## 15. 已知问题

1. **3D 模型是占位符。** `POST /api/gen3d` 背后不是一个模型（6.5 节、6.6 节）：出来的东西只看得出大致形状，没有贴图。接真正的模型之前，工坊的「生成 3D」只能当流程演示。
2. **没有鉴权。** 和 Inception 代理一样，能连上就能用。现在页面也在同一个端口上，局域网里的人打开地址就能花这台机器的 key 生成图片。只放在内部网络里；对公网开放之前必须先加鉴权，或至少确认限流够用。
3. **旧中转站收不下约 8 KB 以上的请求体（2026-12-17 实测）。** 在 `https://new.suxi.ai` 上，请求体 4 KB 能到模型，8 KB 起一律被它前面的 openresty 以 500 挡回，和图片格式、大小都无关；当天下午起整台机器也连不上它。所以服务已换到 `https://new-us.suxi.ai`：新的这个 300 KB 的请求体也收得到，一组带参考图的四视图已经跑通。换回旧的那个，带参考图的请求会重新走不通：四视图的第二步起、生成变体、引用图库素材。
4. **变体只用一辆玩具卡车实测过一组，改动只是换颜色。** 那一组里四张视图都改到了，物体的大小和位置几乎逐像素不变（13.4 节）。加部件、改形状这类改动没有试过。新的侧面和背面是模型看着「正面是怎么变的」套上去的，改动大的时候可能和正面不完全对应。一组变体约 4.5 分钟，每张 60–75 秒，比 13.1 节那组四视图慢，原因没有查。
5. **出图质量没有人眼把关。** 写这些代码的过程里没法看图，只用数值检查过布局、大小和背景色。四视图只跑过一组，四个视角像不像同一个物体，需要看过 `test/samples/four-view-measure/` 里的图再定。
6. **返回里带完整提示词。** `assembled_prompt` 把预提示词交给了调用方，调优和出测试报告时需要。不想让页面拿到时，去掉这个字段。
7. **限流与 Inception 代理不共用。** 两个是独立的进程，各数各的。
8. **`refs` 不合规时整条请求报错。** Inception 代理是跳过不合规的参考图继续生成。这里选择报错：参考图被悄悄丢掉，会出一张不是用户想要的图，还扣了钱。
9. **中转站只验证了一个模型。** `new-us.suxi.ai` 上只试过 `gemini-nano-banana-3`。换别的模型 ID 之前，先确认中转站支持。
10. **日志只写在本机，没有清理总量。** 滚动只限制单个文件的份数，`access.log` 和 `app.log` 各自最多 `LOG_KEEP + 1` 份。磁盘满了之前要自己搬走。
11. **生成的文件堆在本机磁盘上，没有清理。** 单张概念图的 JPEG 每张约 400 KB，视图的 PNG 每张 1.7–2.2 MB，一组约 7 MB；占位符出的 3D 模型每个 0.1–1 MB（真正的模型带上贴图会大得多）。`IMAGE_DIR` 只会变多。正式环境要换成对象存储。
12. **图片地址跟着这台机器。** 目录被清空或换机器后，「我的资产」里已有的生成图会显示不出来。
13. **页面不扣积分。** 概念图和四视图的积分价都没定。工作台在免费微调用完之后写着「已消耗 1 积分」，和 main 一样只是提示，没有真扣。
14. **`server/` 会随仓库推到 GitHub。** 仓库根目录部署在 GitHub Pages，这个目录下的文件会原样发布。不要往仓库里放 key。`logs/` 和 `generated/` 已被 `.gitignore` 忽略。
15. **IPv6 地址不在脱敏范围。** `detail` 只处理 URL、IPv4 地址和域名。
16. **3D 任务只记在内存里。** 服务重启，正在做的和做过的任务都没了；做过的模型文件还在 `generated/`，但页面找不回它们。正式环境要换成持久化的任务队列。
17. **工坊里不是照图出整个模型的生成还是模拟的。** 实扫改造、精准结构、结构加生成（只生成一个部件）、批量流程、在对话里发一句话，都还是 main 的模拟（12.5 节）：接口只能照着图出整个模型。第 1、18、19、22 条说的接口和脚本的限制，对接上的那部分照样适用。
18. **页面刷新后找不回正在做的 3D 任务。** 离开页面时任务被取消；直接关掉浏览器的话任务会在服务端做完，但页面不会自动去找回它。
19. **页面读 GLB 读得浅。** 动画、蒙皮、稀疏访问器、放在模型文件外面的贴图，以及粗糙度、法线、AO 贴图都不读（6.4 节），也没有金属度。占位符出的模型用不到这些；真正的模型可能会。
20. **顶部、底部两个视图没有在真实模型上试过。** 提示词按制图的习惯写了朝向（第 5 节、8.2 节），但 2026-12-21 加上之后只对着假网关试过流程。出图的方向对不对、要不要调词，要真实跑过、看过才知道。
21. **变体的提示词只对四个视图实测过。** 2026-12-21 起提示词里写的是视图的个数（`{count}`），四个视图时和 2026-12-18 实测的那句逐字相同；六个、两个视图的说法没有在真实模型上试过。
22. **3D 的积分是原型里的数字。** 工坊上标着「20 积分」「5 积分」，但模型还没有，价没有定。
23. **重做的提示词没有在真实模型上试过。** 2026-12-24 加的（5.6 节）：正面从左、右、背重新出，其他视图从其余的视图重新出。角度描述里写的是别的视图和这张的关系，写对了没有、出来的图和其余几张对不对得上，要真实跑过、看过才知道。
24. **模型之后的三步是占位做法。** `POST /api/gen3d/retopo`、`/material`、`/export` 的框架（任务、进度、取消、换实现）和出模型的那条一样，但做法是简单的（6.7 节）：拓扑规范只并顶点降面数、重排 UV，不出四边面，投影分不出前后重叠的两个面；材质是一张 256×256 的贴图，不是 8K，也只有一个材质（模型里原有的贴图会被换掉）；引擎输出是带清单的 ZIP，不是 `.uasset`、`.prefab`、`.blend`，FBX 没有做。真正接的时候按 6.7 节在 `IMPLEMENTATIONS` 里加一项。
