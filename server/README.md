# 图像生成接口：概念图与四视图

本文说明 `server/` 下的图像生成接口：对外开放的路由、发往上游的请求、提示词怎么拼、日志、各项限制和已知问题，以及心灵宫殿怎么用它。约定与 [image-generation-api.md](image-generation-api.md) 里的 Inception 代理保持一致。

- 对应代码：本仓库 `server/index.mjs`、`server/prompt.mjs`、`server/log.mjs`、`server/prompt-config.json`，2026-12-17。
- 状态：心灵宫殿「创作资产」已接到这些接口，目前只在本地联调（见第 11 节）。2026-12-17 换到新的中转站和模型之后，一组完整的四视图在真实链路上跑通了（第 12 节）。样例和记录在 `test/samples/`。

## 1. 概述

调用方只传用户描述、4 维标签和可选的参考图。接口在服务端拼上 PBRMAX 预提示词，再交给图像模型。模型名和 key 都留在服务端。

| 路由 | 作用 |
|---|---|
| `GET /` | 原型页面。页面、接口和生成图在同一个地址上，本机和局域网都用它 |
| `POST /api/genconcept` | 生成一张概念图 |
| `POST /api/genfour/step` | 四视图生成中的一步：正面、左侧、右侧或背面 |
| `GET /generated/<文件名>` | 取回某次生成的图片 |

```
浏览器（本机或局域网）          本服务 :5500                 中转站
──────────────────             ─────────────────            ─────────────────────
GET  /                        原型页面
POST /api/genconcept     ──▶  校验、限流、拼装提示词  ──▶  Gemini  generateContent
POST /api/genfour/step   ──▶                                  每个请求一次调用
GET  /generated/…        ──▶  读回存下的图片
```

- 两个 POST 路由都是同步的：请求一直挂到图片生成完才返回。
- **四视图由调用方一步一步推进。** 先出正面；再用正面出左侧；再用正面和左侧出右侧；最后用三张出背面。每出一张就能给用户看，调用方随时可以不再发起下一步。服务端不保存“这一次四视图”的状态，每一步由调用方把前面已出的视图地址传回来。
- **调用方放弃时，服务也放弃。** 页面关掉或用户按停止，服务立刻断开对模型的请求。中转站对这一次怎么计费，取决于中转站。
- 静态文件只提供页面用到的几样，见 4.6。

## 2. 运行与配置

需要 Node 20.12 或更高版本，没有 npm 依赖。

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
| `GENCONCEPT_RATE_MAX` | `12` | 时间窗口内每个客户端 IP 的最多调用次数，两个 POST 路由共用 |
| `GENCONCEPT_RATE_WINDOW_MS` | `120000` | 限流的时间窗口 |
| `LOG_DIR` | `logs` | 日志目录，相对 `server/` 目录。留空就不写文件，只输出到控制台。已加入 `.gitignore` |
| `LOG_LEVEL` | `info` | 记到哪一级：`debug`、`info`、`warn`、`error` |
| `LOG_MAX_BYTES` | `10485760` | 一个日志文件超过多少字节就滚动 |
| `LOG_KEEP` | `5` | 滚动后保留几份旧的 |

### 中转站地址

中转站一般给出一个以 `/v1` 结尾的地址，那是给 OpenAI 格式用的。这个服务说的是 Gemini 格式，请求发到`<地址>/v1beta/models/<模型>:generateContent`，所以 `GEMINI_BASE_URL` 只需要主机部分。填成带 `/v1` 的也可以，服务会把它去掉：`https://new-us.suxi.ai/v1` 和 `https://new-us.suxi.ai` 是同一个意思。启动日志的 `gateway:` 一行写着实际用的地址。

2026-12-17 换过一次。之前用的是 `https://new.suxi.ai` 和 `gemini-3.1-flash-image-preview`：那台中转站后来连不上，而且收不下 8 KB 以上的请求体（第 14 节第 2 条）。

### 中转站要经过代理才连得上时

Node 的 `fetch` 默认不走系统代理，也不认 `.env` 里的代理变量。中转站只有经过代理才能访问时，把两个变量写在**启动命令**里，而不是 `.env`：

```bash
NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:7897 node index.mjs
```

两个变量都要在进程启动时就存在，少一个都不走代理。2026-12-17 下午，写这些的那台机器就是开着代理但没有用增强模式，直连不了中转站；页面上的表现是「连不上中转站」，日志里是 `Gemini network error [UND_ERR_CONNECT_TIMEOUT]`。

同一天晚一些换到 `new-us.suxi.ai` 时，那台机器的代理开着增强模式，服务没带代理参数也连得上。代理关掉增强模式之后要不要带，取决于这台机器不经代理能不能到中转站。

## 3. 通用约定

与 Inception 代理相同：

- **鉴权**：没有。能连到这个端口的机器都能调用，用的是这台机器 `.env` 里的 key。
- **跨域**：所有响应都带 `Access-Control-Allow-Origin: *`，`OPTIONS` 返回 204。
- **请求**：`Content-Type: application/json`。
- **出错时的返回**：`{"error": "…", "detail": "…"}`（`detail` 可选）。`detail` 里的 URL、IPv4 地址、域名会被替换成 `[url]`、`[host]`，最长 300 个字符。
- **请求体上限**：25 MB。超过上限返回 413 `{"error":"payload too large"}` 并关闭连接。JSON 不合法返回 400 `{"error":"invalid JSON body"}`。
- **限流**：两个 POST 路由共用一个计数。超了返回 429 `too many generation requests — retry in ~2min`。一组四视图算 4 次调用。

这里是自己的做法：

- **每个请求有一个编号。** 响应头 `X-Request-Id` 带着它，页面出错时也显示它，日志里和这个请求有关的每一行都带着它。出问题时拿它去日志里找。
- **调用方在收到任何回应之前就断开的，记作 499。** 这是日志里的状态码，不会发给任何人。回应已经开始送出、传到一半被掐断的（比如页面下载到一半关掉了），保留原来的状态码并标上 `aborted`。

## 4. `POST /api/genconcept`

心灵宫殿的页面从 2026-12-18 起不再调用这个接口：页面只出四视图，变体也是四视图（5.5 节）。接口保留，给别的调用方用。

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
| `image` | data URL，可以直接放进 `<img src>`。类型取上游返回的 `mimeType`：单张概念图是 JPEG；四视图是带透明通道的 PNG |
| `image_url` | 同一张图存到服务端后的读取路径，放在同一台主机上。没存成时是 `null`，这时只有 `image` |
| `prompt_version` | 这次用的配置版本 |
| `assembled_prompt` | 实际发给上游的完整提示词 |
| `latency_ms` | 从收到请求到返回的耗时 |
| `usage` | 上游的 `usageMetadata` 原样透传，用来算费用。上游没给时是 `null` |

### 4.5 `GET /generated/<文件名>`

取回某次生成的图片，`HEAD` 也可以。

- 只认本服务自己写出的文件：`gen-<uuid>.png`、`.jpg` 或 `.webp`。别的路径一律 404，没有目录列表。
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

## 5. 四视图：`POST /api/genfour/step`

四视图指同一个物体的正面、左侧、右侧、背面，顺序固定。一组四视图是四次调用，每次出一张。

| 步骤 | 这一步要带上的视图 | 带几张参考图 |
|---|---|---|
| `front` | 无。就是一张概念图，只是相机正对物体 | 0 |
| `left` | `front` | 1 |
| `right` | `front`、`left` | 2 |
| `back` | `front`、`left`、`right` | 3 |

哪一步要哪几张由配置的 `four_view.views` 决定，上表是现在的配置。

### 5.1 请求体

```json
{
  "step": "left",
  "prompt": "宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹",
  "tags": { "material": "ceramic", "condition": "weathered" },
  "views": { "front": "/generated/gen-….jpg" },
  "refs": ["data:image/png;base64,…"],
  "ref_mode": "shape",
  "image_size": "1K"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `step` | 是 | `front`、`left`、`right`、`back` 之一 |
| `views` | 出正面以外的视图时必填 | 这一步要用到的前序视图。键是视图名，值是它的 `image_url` |
| `prompt`、`tags`、`refs`、`ref_mode` | 否 | 与 4.1 相同。`refs` 和 `nothing to generate` 的规则只在 `step` 是 `front` 时生效 |
| `base` | 否 | 变体用的「原本的四视图」。带上它，四步的每一步都会收到这四张图和 `prompt`，见 5.5 |

- `step` 是 `front` 时，就是一张概念图的请求，只是相机改成正对物体。`prompt`、`tags`、`refs` 的用法和 `/api/genconcept` 完全一样。
- 后面三步的提示词不重复用户的描述，只描述要看哪个角度。物体是什么完全由参考图决定，这样各个视图之间才一致。`tags` 会带上，用来统一材质和成色；`prompt` 会收下但不使用（带 `base` 的变体除外，见 5.5）。
- `views` 里的每一张都必须是本服务生成的图片，并且文件还在。别的图片不行。

### 5.2 校验顺序与错误

先按 4.2 的第 1–3 步检查请求体，然后：

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 4 | 400 | `invalid step (front\|left\|right\|back)` | `step` 缺失，或不是这四个之一 |
| 5 | 400 | `view "front" is needed for step left: pass the address of a view this service generated` | 这一步要用的视图没传，不是本服务生成的图片，或者文件已经不在 |
| 6 | 400 | `refs are only used for the front view` | 出其他视图时带了 `refs` |
| 7–19 | | 同 4.2 的第 4–19 步 | `nothing to generate` 只在 `step` 是 `front` 时检查 |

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

页面就是这样做的（见 11.2）。客户端 `pbrmax_gen.js` 的 `generateFourViews` 接受一个 `views` 参数，跳过里面已有的步骤。

### 5.5 变体：用原本的四视图加一句改动，出一组新的四视图

请求体多带一个 `base`。四步都带 `base`，也四步都带 `prompt`：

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

- `base` 是物体**现在**的四视图，四张都要有。每一张可以是本服务生成的图片地址（文件要还在），也可以是图片本身的 data URL（图库的图片就这样传）。data URL 的大小限制和 `refs` 一样。
- 带了 `base` 的每一步，模型收到的图依次是：这四张（正面、左侧、右侧、背面），然后是本次已出的新视图，最后是 `prompt`。`views` 的规则不变。
- 模型拿到的指令是：新正面 = 现在的正面加上这句改动；新的侧面和背面 = 现在那个角度的那一张加上同样的改动，新正面就是改动的样子。提示词见 7.2。
- 返回与 5.3 相同。

| 状态 | `error` | 条件 |
|---|---|---|
| 400 | `base must be an object with front, left, right and back` | `base` 不是对象 |
| 400 | `base.left is needed: pass the address of a view this service generated, or the image as a data URL` | 缺某个视图，或者不是字符串 |
| 400 | `base.back: not an image this service generated; pass the address of one, or the image as a data URL` | 地址像本服务生成的，但文件已经不在 |
| 400 | `base.back: invalid base64 image data (png, jpeg or webp)` | 既不是生成的地址，也不是 data URL |
| 413 | `base.back: image too large (max ~7.5MB)`、`the four views are too large (max ~20MB total)` | 超过大小限制 |
| 400 | `refs cannot go together with base: a variant is made from its four views` | 同时带了 `base` 和 `refs` |
| 400 | `a variant needs a prompt: say what to change` | 带了 `base` 却没有 `prompt` |

这些都发生在限流之前，不占名额。实测见 12.4 节。


## 6. 日志

### 6.1 写在哪

| 位置 | 内容 |
|---|---|
| 控制台 | 每个事件一行，给人读 |
| `server/logs/access.log` | 每个 HTTP 请求一行，JSON |
| `server/logs/app.log` | 其他事件：启动、配置热更新、上游失败、崩溃，JSON |

文件里每行是一个 JSON 对象，字段是 `time`、`level`、`message` 加上事件自己的字段。`LOG_DIR` 留空时不写文件。

一个文件超过 `LOG_MAX_BYTES` 就滚动：`access.log` 变成 `access.log.1`，依次后移，保留最新的 `LOG_KEEP` 份。

### 6.2 每个请求记了什么

| 字段 | 说明 |
|---|---|
| `requestId` | 请求编号，与响应头 `X-Request-Id` 相同 |
| `message`、`status`、`durationMs`、`ip` | 方法与路径、状态码、耗时、客户端地址 |
| `route` | `genconcept` 或 `genfour/step`。静态文件和图片没有这一项 |
| `step`、`views` | 四视图的哪一步、带上了哪些视图 |
| `base` | 变体请求带了几张「现在的视图」，现在是 4。不是变体就没有这一项 |
| `prompt`、`tags`、`refs` | 描述的前 80 个字符、标签、参考图张数 |
| `promptVersion`、`imageBytes`、`inputTokens`、`imageTokens`、`saved` | 出图结果：配置版本、图片大小、输入和图片 token、有没有存成文件 |
| `upstreamStatus`、`upstreamMs`、`upstreamKind` | 中转站回了什么状态、等了多久、是哪一类失败：`http`、`timeout`、`network`、`caller` |
| `error`、`detail` | 失败时的原因 |
| `aborted` | 回应已经开始送出时调用方断开了。只有这样的请求才有这一项 |

不记 key，不记请求体，不记图片数据。

### 6.3 长什么样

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

`app.log` 里，服务连不上中转站时的那一行：

```json
{"time":"2026-12-17T05:42:21.416Z","level":"warn","message":"gateway did not answer","requestId":"r1","route":"genfour/step","step":"front","kind":"network","status":502,"upstreamMs":5,"error":"Gemini network error [ECONNREFUSED]","hint":"The service could not reach the gateway. Check the network. When the gateway is only reachable through a proxy, start the service with NODE_USE_ENV_PROXY=1 and HTTPS_PROXY set (see the README)."}
```

- 中转站没给出图时，`app.log` 里多一行 `gateway did not answer`，带上原因和中转站的原话 `detail`。`hint` 是针对这类失败的建议：连不上时提代理，超时时提 `GEMINI_TIMEOUT_MS`，中转站自己报错时看 `detail`。
- 调用方在收到回应之前断开的请求，状态码是 `499`，`upstreamKind` 是 `caller`，不算中转站的失败。回应已经发出、传到一半被掐断的，保留原状态码并带 `aborted: true`。

### 6.4 崩溃和停止

- 没有被路由处理掉的异常、没有处理的 Promise 拒绝：写进 `app.log` 之后进程以状态码 1 退出。Node 本来也会这样做，只是现在留下了记录。
- 收到 `SIGINT` 或 `SIGTERM`：记一行 `stopping`，然后退出。
- 日志目录建不出来、或者写不进去：在控制台说一次，服务照常运行。

### 6.5 查一次失败

页面上看到「…（请求编号 r7）」时：

```bash
grep '"requestId":"r7"' server/logs/access.log server/logs/app.log
```

## 7. 提示词拼装

### 7.1 概念图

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

### 7.2 四视图

| 步骤 | 拼法 |
|---|---|
| 正面（`step: front`） | 与概念图相同，只把「主体」那条规则换成 `four_view.framing` 加 `four_view.front_camera`：正对物体的正面，而不是四分之三视角 |
| 左侧、右侧、背面 | `[视角描述] + [与参考图对齐] + [取景、背景、灯光、材质、禁止项] + [标签映射词]`。视角描述是配置里的 `four_view.synthesis`，填入参考图的名称和这一步的 `description` |

左、右的含义和图库自己的四视图一致：**「左侧」是从正面画面的左边看过去**，物体的正面朝向画面右边；「右侧」相反。每一步都以前一张正面参考图为基准，说明相机往哪边移了 90 度、物体的正面朝向画面哪一边。背面说明「正面参考图里靠左的部分，现在在画面右边」。

2026-12-17 之前写的是「物体自身的左侧面正对相机」，那是另一种约定，出来的左右和图库相反，当天改掉了。图库的约定是这样量的：相机、椅子、吸尘器、手柄这几套四视图里，`left.png` 亮的那一端（正面）都在右边。

四视图也是**透明背景的抠图**，和图库的四视图一样（图库那几套图片的 46%–79% 是透明的）。所以四视图不用基础规范里的背景和灯光，而用自己的两条：物体周围全部透明，没有地面、渐变、阴影；灯光里去掉了「正下方留一圈接触阴影」，因为抠图不该带影子。单张概念图不变，仍是深灰背景和带一圈接触阴影的灯光。

**变体**（带 `base` 的请求，5.5 节）不用上面两段，用自己的两段模板：

- 正面：`priority` → 变体指令（四张当前视图的叫法、改动、「新正面是现在的正面加上这个改动」）→ 取景和正面相机规则 → 四视图的背景和灯光 → 材质 → 禁止项 → 标签行。
- 侧面和背面：变体指令（四张当前视图、本次已出的新视图、改动、「新左侧是现在的左侧加上同样的改动」）→ `match_references` → 四视图的取景、背景和灯光 → 材质 → 禁止项 → 标签行。

用户的描述按原样填进模板，所以其中的 `$` 不会被当成替换规则。变体不带「造型参考」那一段：物体还是原来那个，不是照着参考图另做一个。

### 7.3 配置文件 `prompt-config.json`

| 字段 | 说明 |
|---|---|
| `version` | 版本号，写进每次返回 |
| `order` | 概念图四段的顺序 |
| `base_rules` | 五条必填规则：`subject`、`background`、`lighting`、`material`、`forbidden`。可以有别的键（现在是 `priority`），按书写顺序拼接 |
| `tag_rules.precedence` | 标签段开头的那句说明 |
| `tags` | 每个维度一段。`lead` 是行首的词；`values` 里每个取值有 `label`（前端显示的中文名）和 `text`（拼进提示词的映射词） |
| `reference` | 每个 `ref_mode` 一段约束文字。`shape` 必填 |
| `four_view.names` | 四个视图在提示词里的叫法 |
| `four_view.framing`、`front_camera` | 正面视图的取景规则和相机规则 |
| `four_view.background`、`lighting` | 四视图的背景和灯光：透明背景的抠图，不带任何阴影。单张概念图不用这两条，用 `base_rules` 里的 |
| `four_view.match_references` | 侧面和背面「与参考图同样大小、同样位置」的那句 |
| `four_view.synthesis` | 侧面和背面的视角描述模板，必须含 `{labels}` 和 `{description}` |
| `four_view.views` | 每个后续视图一段：`refs` 列出它之前已出的视图（只能列在它之前生成的），`description` 是这一步的角度描述 |
| `four_view.variant.short`、`none` | 变体提示词里四个视图的短叫法，以及一张新视图都还没出时填的词 |
| `four_view.variant.front` | 变体正面的指令模板，必须含 `{labels}`（四张当前视图的叫法）和 `{prompt}`（改动） |
| `four_view.variant.view` | 变体侧面和背面的指令模板，必须含 `{labels}`、`{made}`（本次已出的新视图）、`{prompt}`、`{view}`（这一步的视图） |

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

### 7.4 热更新

- 每次请求时检查文件有没有变化。改完保存，下一次请求就用新配置，不用重启。日志记 `prompt-config reloaded: version …`。
- 改坏的文件不会被采用：继续用上一份合法配置，日志记 `prompt-config not reloaded…`。修好再保存即可。
- 每次调优都改一下 `version`，测试报告才能对上是哪一版出的图。回滚就是把文件改回去。

## 8. 上游请求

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

- 每张参考图一个 `inlineData`，按 `refs` 的顺序排在 `text` 前面。四视图的后续步骤里，前序视图也是这样带上的，正面永远排第一。
- `aspect_ratio` 为 `auto` 时不发 `aspectRatio`。
- 取响应里第一个带图片的 part。字段名驼峰（`inlineData`）和下划线（`inline_data`）两种写法都认，中转站两种都返回过。
- 没有图片时在日志里记一行 `gateway answered without a picture` 和响应的前 400 个字符（已抹掉地址）。

## 9. 限制汇总

| 项 | 值 |
|---|---|
| 请求体上限 | 25 MB |
| `prompt` 长度 | 1024 个字符 |
| 参考图数量 | 最多 5 张（只在概念图和四视图的正面这一步）。变体的 `base` 固定 4 张，每一步都带 |
| 单张图的 base64 上限 | 10 MB（约 7.5 MB 的图片） |
| 参考图合计 | base64 不超过 20 MB |
| 四视图的后续步骤 | 带的参考图不超过 3 张，由配置决定 |
| 限流 | 每个客户端 IP 两分钟 12 次，两个路由共用 |
| 单次调用超时 | 180 秒 |

## 10. 调用示例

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
```

在页面或 Node 里用客户端 `pbrmax_gen.js`：

```js
// 每出一张调一次 onView，随时可以中止。views 是上一次已经出的，传回去就从缺的那一步继续
const views = await PBRMAX_GEN.generateFourViews(
  { prompt: "宋代破损青瓷长颈瓶", tags: { material: "ceramic" } },
  { onView: (step, data) => show(step, data.image_url), signal: controller.signal, views: madeSoFar }
);
// views.front.image_url, views.left.image_url, views.right.image_url, views.back.image_url
```

## 11. 本地联调：心灵宫殿「创作资产」

心灵宫殿的「创作资产」已接到这些接口，目前只在本地联调：没有鉴权，也不扣积分。

### 11.1 怎么跑

```bash
cd server && node index.mjs        # server/.env 里填好 GEMINI_API_KEY
```

启动后会打印可以打开的地址，例如：

```
listening on port 5500
  this machine:   http://127.0.0.1:5500/
  on the LAN:     http://10.10.10.21:5500/  (en0)
  gateway:        https://new-us.suxi.ai  (model gemini-nano-banana-3)
  logs:           /…/server/logs
```

浏览器打开「this machine」那个地址。不需要别的服务器，也不要双击 HTML 文件打开，原因见 11.4。

页面这样找接口，依次是：

1. 页面地址上的参数：`…?api=http://主机:端口`。
2. 没有参数、页面是 http 打开的：用页面自己的地址。页面由接口服务提供时就是这样。
3. 页面是本地文件：`http://127.0.0.1:5500`。

所以页面从别的服务器打开时（比如同机上的另一个静态服务器），要在地址后加 `?api=`。忘了加，页面会提示。

注意 https 页面不能调用 http 的接口，本机地址除外。部署在 GitHub Pages 上的那份副本因此连不到局域网里的这个服务，要用 11.3 打印的地址打开。

### 11.2 页面里的行为

开始页只生成四视图。2026-12-18 之前描述框下面有「单张概念图 / 四视图」的切换，当天去掉了：四视图是图库资产的样子，单张概念图不是。

| 操作 | 结果 |
|---|---|
| 四视图，点「生成四视图」 | 选中的创作条件作为标签一起发。引用的图库素材或上传的本地图片作为造型参考，只随正面那一步发。先出正面，再左侧、右侧、背面。面板上四个格子，出一格显示一格，当前在生成的格子标着「生成中」。格子随窗口尽量放大，标题、状态和按钮在格子右边，窗口窄时在格子下面。点已经出来的视图可以放大到整个窗口，放大之后见下一行 |
| 四视图，点「测试一遍」 | **不调用接口，不产生费用。** 用这个浏览器里最近一次真实生成的那组四视图，把同样的流程再走一遍，节奏和真实生成一样：第一张要等一分钟，之后每张再等一分钟，一组四分钟上下，可以停止。没输入描述时，用那组视图原来的描述。结果标着「测试 · 缓存视图」。这个浏览器里还没有生成过四视图时，按钮是灰的 |
| 生成期间点「停止，保留已生成的」 | 立刻断开当前这一步，不再往下走。已经出来的视图保留 |
| 某一步失败 | 面板留下，说出原因和请求编号，已出的视图还在。两个选择：「重试，接着生成剩下的 N 张」从失败的那一步继续，前面的不重做；「保留已生成的」把已出的留下 |
| 只选图库素材，不写描述 | 和以前一样，立刻免费预览这件素材，不调接口 |
| 生成后写修改意见，点「生成变体」 | **出一组新的四视图。** 模型的输入是当前这组四视图加上这句描述：新正面是现在的正面加上改动，新的侧面和背面是现在那个角度的那一张加上同样的改动。四张依次出来，面板和开始页一样。出齐后是当前创作下的一个新版本（V2、V3…），名称和创作条件都沿用原来的。一组约 4.5 分钟 |
| 「发布到心灵宫殿」 | 成为「我的资产」里的资产。四视图的资产在信息流里可以像图库素材一样轮转四个角度 |
| 当前创作只有一张图时点「生成变体」 | 没有四视图可以给模型，就把这一张当作造型参考，走开始页那条路出一组新的四视图 |
| 不写描述直接点「生成变体」 | 不调用接口：把预设的材质外观换到下一种（本地滤镜），加一个版本。这是原型原有的模拟功能 |
| 变体中途停止或失败 | 停止：已出的那几张各是一个版本。失败：可以「重试，接着生成剩下的」；一张都没出来时按钮是「返回」，回到工作视图，什么都没变 |
| 「去工坊创建 3D」 | 四视图合成一张 2×2 的图交给工坊；只有一张图的版本作为一张参考图交给工坊。工坊之后的步骤仍然是模拟 |

- **只发明确选中的创作条件。** 图库素材自带的标签不会带入，否则「引用台灯的造型、描述一个青瓷瓶」会被强制成金属。
- **图存在服务端，页面只记地址。** `localStorage` 里只有地址，不受它约 5 MB 上限的影响。四视图的图是带透明通道的 PNG，每张 1.7–2.2 MB。
- **四视图出齐是一个版本**，可以切换角度、查看四视图。**中途停止时，出来的每一张各是一个版本**（标题带「· 左侧」这样的后缀），发布时保存当前这一张。
- **一张约一分钟，一组四视图要四分钟上下。** 生成期间除了停止、放大已经出来的视图，只能关闭面板，关闭就是放弃这一次。
- **放大之后还能继续放大看细节。** 滚轮向上滚，围绕鼠标所在的位置放大，最多到适应窗口时的 8 倍；往下滚缩小，最小回到适应窗口。放大到比窗口大之后，按住拖动可以移动着看。放大时下方有「适应窗口」按钮，点它回到初始大小。
- **关闭放大视图**：点图片旁边的空白，或按 Esc。刚才是拖动出来的那一下点击不算；放大着的时候点图片本身也不关闭，免得看细节时误触。没放大时点哪里都能关。
- **触控板**：两指滑动和捏合同样会缩放，因为它们在浏览器里也是滚轮事件；单指拖动是移动。这部分只用模拟的事件测过，没有在真的鼠标和触控板上试过。
- **出齐以后，工作视图里的大图也能放大。** 四视图的 2×2 格子里点一下是切换到那个角度，不是放大。
- 生成中途停止的那一步，服务端已经发给中转站了，会不会计费取决于中转站。

### 11.3 局域网访问

服务监听所有网卡。把启动时打印的「on the LAN」地址发给同一局域网里的同事，他们用浏览器打开就能用，不用带任何参数：页面会去找它自己所在地址上的接口。

- 机器上有虚拟网卡（虚拟机、容器、VPN）时会列出好几个地址，选同事能访问到的那一个。
- 别的机器打不开时，先看这台机器的防火墙有没有放行 node 或这个端口。
- **没有鉴权。** 能连到这个端口的任何人都能用这台机器的 key 生成图片。只放在内部网络里，不要映射到公网。
- Inception 代理默认也用 5500 端口。同一台机器上两个都跑时，用 `PORT` 给其中一个换端口，页面地址跟着变。

### 11.4 直接打开 HTML 文件时的限制

浏览器不允许 `file://` 页面读取另一张本地图片的像素。所以双击打开原型时，只写描述能正常生成；引用图库素材再生成会失败，页面会提示改用服务打印的地址打开。

### 11.5 涉及的文件

| 文件 | 作用 |
|---|---|
| `pbrmax_gen.js` | 页面里唯一和接口通信的脚本。只封装了四视图（含变体），没有单张概念图的调用 |
| `atlas_v2.html` | 「创作资产」工作台。`generateFour` 出四视图：开始页的新创作、工作视图里的变体（`makeVariant`）和「测试一遍」都走它。`generated` 记着本次创作的生成图 |
| `build_merged_prototype.py` | 把 `pbrmax_gen.js` 注入心灵宫殿页面 |
| `pbrmax-workshop-merged.html` | 构建产物，浏览器打开的是它 |
| `server/index.mjs` | 提供页面、接口和生成图 |
| `server/log.mjs` | 日志 |

改了前三个文件里的任何一个，都要重新构建：`python3 build_merged_prototype.py`。改了 `server/` 下的文件，重启服务即可。

## 12. 逐步生成四视图的耗时与消耗

### 12.1 实测（2026-12-17，`new-us.suxi.ai`，`gemini-nano-banana-3`）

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

这一组是用 2026-12-17.1 版提示词出的，那一版的左右和图库相反（7.2 节），所以它的左侧、右侧两张方向是反的；耗时和消耗不受影响。改掉之后，用一辆红车头、蓝车斗的玩具卡车核对过方向：左侧那张红色全在右边，右侧那张红色全在左边，和图库一致。同一辆卡车后来在 2026-12-17.3 版上又出了一组完整的四视图，这一版把四视图改成了透明背景的抠图：

| 步骤 | 带几张参考图 | 耗时 | 输入 token | 图片 token |
|---|---|---|---|---|
| 正面 | 0 | 22.9s | 411 | 1120 |
| 左侧 | 1 | 40.6s | 1651 | 1120 |
| 右侧 | 2 | 31.7s | 2803 | 1120 |
| 背面 | 3 | 29.9s | 3891 | 1120 |
| 合计 | | 125.1s | 8756 | 4480 |

四张都是 1024×1024 的 PNG，图片的 75%–79% 是透明的，半透明的像素只有 0.2–0.3%，也就是没有阴影残留。四张图在 `test/samples/four-view-orientation/`。

只跑过这两组，耗时和消耗还不算稳定。换中转站之前，同样这三组描述都只出了正面，左侧被旧中转站挡了回来；那三张正面图留在 12.3 节的 `four-view-compare/`。

### 12.2 怎么测

`test/measure-four-view.mjs` 对几组描述各生成一组四视图，记录每一步的耗时和 token，把图片存下来。结果写到 `test/samples/four-view-measure/`：`measure.md` 是表格，`measure.json` 是原始数据。中途失败的那一组也会报告已经出来的那几张。

这个脚本走真实调用，每一组描述是 4 张图。针对正在运行的服务执行：

```bash
node server/test/measure-four-view.mjs                       # 三组都跑
node server/test/measure-four-view.mjs --only 1 --api http://127.0.0.1:5500
```

### 12.3 曾经有过的另一种方式

2026-12-17 上午做过另一种方式：让模型一次画一张 2×2 拼图，再切成四张。当天下午按决定去掉了，页面、接口和它用的切图依赖都已删除。它的实测结果留在 `test/samples/four-view-compare/`（`compare.md`、`compare.json`、`run.log` 和图片）：

- 三组都成功，每次 26.6–32.5 秒，图片 token 1680 个，输入 600 个上下，估算 $0.051。
- 切出来的四个视图里，物体的大小和位置：青瓷长颈瓶很一致（宽度差 0%），蒸汽阀门的左侧视图明显比其他视图窄，木壳收音机的背面视图明显比其他视图宽。是物体本来如此还是模型没画一致，没有下结论。

### 12.4 变体的实测（2026-12-18）

拿 12.1 节那辆玩具卡车（红车头、蓝车斗）的四视图当作「原本的四视图」，提示词是「车斗改成绿色」。这次 `base` 四张是用 data URL 传的。页面上，本服务生成的视图直接传地址，请求体小得多。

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

蓝色都没有了，绿色占了原来的位置，车头没动，物体的大小和位置几乎逐像素一致。四张图和 `record.json` 在 `test/samples/four-view-variant/`。只跑过这一组，别的改动没有试过（第 14 节第 3 条）。


## 13. 测试

```bash
node --test server/test/                                   # 接口和日志，不需要 key 和浏览器
node server/test/studio-flow.mjs                           # 心灵宫殿的界面流程，需要 Chrome
API_PORT=5500 STATIC=api node server/test/studio-flow.mjs  # 同一个流程，按 11.3 的局域网方式打开页面
```

**接口测试**起真实的服务进程，上游指向一个假的 Gemini 网关（`test/mock-gemini.mjs`）。不需要 key，不产生费用。

- 覆盖概念图：成功路径和发往上游的请求体、参考图的顺序和类型、`auto` 不发 `aspectRatio`、4.2 节的每种校验错误、25 MB 以上的请求体、图片存盘和取回、配置热更新和中途改坏、缺 key、限流、中转站的五种失败、畸形路径不会让进程退出。
- 覆盖四视图：正面用的是正对相机的规则；每一步带的前序视图是哪几张、什么顺序；拼不出来的步骤在到达模型之前被拒；调用方放弃时服务也放弃请求。
- 覆盖变体：每一步都带原本的四视图和描述，正面之后还带本次已出的新视图；图库的图片以 data URL 传入；缺描述、和 `refs` 同带、缺视图、地址不对，都在到达模型之前被拒。
- 覆盖日志：每个请求在 `access.log` 里有一行，带编号、状态、步骤、token；中转站失败在 `app.log` 里有一行带建议；499；日志里没有 key 也没有图片数据。日志模块另有单元测试：控制台与文件的内容、按大小滚动、按级别过滤、目录建不出来时不停服。
- 覆盖页面和静态文件：页面原样返回、没变的文件回 304，4.6 节说不提供的路径逐个都是 404；资产库的 792 张缩略图逐个都能取到，内容与磁盘上的文件一致。
- 有一条检查中转站地址以 `/v1` 结尾时也能用：请求发到的是主机根路径下的 `/v1beta/models/<模型>:generateContent`。

**界面流程测试**用无头 Chrome 把 11.2 里的每一步走一遍，外加资产库的 48 张卡片缩略图全部显示：四视图（出齐四张、调整成四视图变体、图库资产和单张创作的变体、变体停止和失败后返回、发布、详情页里轮转、重新打开后还在、交给工坊、出一张显示一张、格子大小、生成中和出齐后放大视图（滚轮围绕鼠标位置放大、退回适应窗口、拖动、放大时点图片不关闭）、停止后保留、测试一遍、某一步失败后重试、带参考图时参考图只随正面那一步发），另外检查四种失败（内容被拒绝、中转站用自己的 500 页面拒收、接口没启动、页面不是从接口服务打开又没带 `?api=`）和 11.4 的限制。「测试一遍」检查的是：没生成过四视图时按钮是灰的；有了之后一个请求都不发，重放的是同一组四张图，四次等待每次要的都是一分钟（测试里把这一分钟缩短了，不然要等四分钟）；单张概念图下不提供；中途停止保留已经显示的那一张。它用同一个假网关，返回的是 `test/samples/` 里真实的样例图，所以负载的大小和格式与真实出图一致。要先构建；加 `--shots <目录>` 会把截图存下来。`CHROME=/路径/chrome` 可以指定浏览器。

默认的跑法把页面放在另一个小服务器上、地址带 `?api=`。加上 `API_PORT=5500 STATIC=api` 就完全按 11.1 和 11.3 的方式跑：页面由接口服务自己提供，用这台机器的局域网地址打开，不带参数。

**真实出图**的记录都在 `test/samples/`，每张图旁边有一个同名的 `.json`，记着请求、实际提示词、耗时和 token 用量。

- `concept-sample`：一张概念图，2026-12-16，旧中转站、旧模型。1024×1024 的 JPEG，约 53 秒；输入 562 个文本 token，输出 1487 个 token，其中图片 1120 个。
- `four-view-sheet-sample`：12.3 节那种方式画的一张四视图拼图。2048×2048，约 90 秒；输入 525 个，输出 1951 个，其中图片 1680 个。
- `four-view-compare/`：12.3 节的实测结果（旧中转站、旧模型），以及逐步方式那三张正面图。
- `four-view-measure/`：12.1 节那一组四视图（新中转站、新模型），四张图和 `measure.md`、`measure.json`。
- `four-view-orientation/`：12.1 节那组透明背景的玩具卡车四视图，和 `record.json`。
- `four-view-variant/`：12.4 节那组变体（「车斗改成绿色」），四张图和 `record.json`。

这些只说明链路通了，不代表出图质量和耗时稳定。费用没有在中转站的账单上核对过。

## 14. 已知问题

1. **没有鉴权。** 和 Inception 代理一样，能连上就能用。现在页面也在同一个端口上，局域网里的人打开地址就能花这台机器的 key 生成图片。只放在内部网络里；对公网开放之前必须先加鉴权，或至少确认限流够用。
2. **旧中转站收不下约 8 KB 以上的请求体（2026-12-17 实测）。** 在 `https://new.suxi.ai` 上，请求体 4 KB 能到模型，8 KB 起一律被它前面的 openresty 以 500 挡回，和图片格式、大小都无关；当天下午起整台机器也连不上它。所以服务已换到 `https://new-us.suxi.ai`：新的这个 300 KB 的请求体也收得到，一组带参考图的四视图已经跑通。换回旧的那个，带参考图的请求会重新走不通：四视图的第二步起、生成变体、引用图库素材。
3. **变体只用一辆玩具卡车实测过一组，改动只是换颜色。** 那一组里四张视图都改到了，物体的大小和位置几乎逐像素不变（12.4 节）。加部件、改形状这类改动没有试过。新的侧面和背面是模型看着「正面是怎么变的」套上去的，改动大的时候可能和正面不完全对应。一组变体约 4.5 分钟，每张 60–75 秒，比 12.1 节那组四视图慢，原因没有查。
4. **出图质量没有人眼把关。** 写这些代码的过程里没法看图，只用数值检查过布局、大小和背景色。四视图只跑过一组，四个视角像不像同一个物体，需要看过 `test/samples/four-view-measure/` 里的图再定。
5. **返回里带完整提示词。** `assembled_prompt` 把预提示词交给了调用方，调优和出测试报告时需要。不想让页面拿到时，去掉这个字段。
6. **限流与 Inception 代理不共用。** 两个是独立的进程，各数各的。
7. **`refs` 不合规时整条请求报错。** Inception 代理是跳过不合规的参考图继续生成。这里选择报错：参考图被悄悄丢掉，会出一张不是用户想要的图，还扣了钱。
8. **中转站只验证了一个模型。** `new-us.suxi.ai` 上只试过 `gemini-nano-banana-3`。换别的模型 ID 之前，先确认中转站支持。
9. **日志只写在本机，没有清理总量。** 滚动只限制单个文件的份数，`access.log` 和 `app.log` 各自最多 `LOG_KEEP + 1` 份。磁盘满了之前要自己搬走。
10. **生成的图片堆在本机磁盘上，没有清理。** 单张概念图的 JPEG 每张约 400 KB，四视图的 PNG 每张 1.7–2.2 MB，一组约 7 MB，`IMAGE_DIR` 只会变多。正式环境要换成对象存储。
11. **图片地址跟着这台机器。** 目录被清空或换机器后，「我的资产」里已有的生成图会显示不出来。
12. **页面不扣积分。** 概念图和四视图的积分价都没定，工作台上标的是「暂不扣积分」。
13. **`server/` 会随仓库推到 GitHub。** 仓库根目录部署在 GitHub Pages，这个目录下的文件会原样发布。不要往仓库里放 key。`logs/` 和 `generated/` 已被 `.gitignore` 忽略。
14. **IPv6 地址不在脱敏范围。** `detail` 只处理 URL、IPv4 地址和域名。
