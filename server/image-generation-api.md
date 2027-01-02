# 图像生成接口

本文说明 Inception 3D 生成器的代理（`proxy.mjs`）目前是怎样调用图像生成的：对外开放的接口、发往上游的请求、各项限制和已知问题。

- 对应代码：`PBRMAX-Design-System` 的 `main`（`e56887d`，2026-12-08 起在生产上运行），2026-12-16 核对。
- 「生产」指团队实例 spark（`http://10.10.10.71:5500/`）。

## 1. 概述

图像生成只用于一个功能：**AI 补全多视角**。用户上传一张前视图，由模型合成同一物体其他视角的图片，再把这些视角交给 3D 生成（Rodin 多视角、Tripo 多视角）。Tripo 的文生图（`text-to-image`）和图生图（`image-to-image`）没有接入。

代理对外有两条路由：

| 路由 | 作用 | 上游 |
|---|---|---|
| `POST /api/genview` | 合成**一个**视角 | Gemini（默认）或 GPT-Image 的图生图 |
| `POST /api/genmulti` | 一次生成前 / 左 / 后 / 右**四个**视角，或在它们的基础上按文字修改 | Tripo 的 `image-to-multiview`、`edit-multiview` |

```
页面 / 其他客户端              代理 proxy.mjs :5500                       上游
──────────────────            ───────────────────────                    ─────────────────────
POST /api/genview     ──▶     provider 不是 "gpt"    ───────────────▶   Gemini  generateContent
                              provider 是 "gpt"      ───────────────▶   GPT-Image  images/edits

POST /api/genmulti    ──▶     上传、提交、轮询、取图   ───────────────▶   Tripo  image-to-multiview
                                                                           或 edit-multiview
```

两条路由都是同步的：请求一直挂到图片生成完才返回。

## 2. 通用约定

- **地址**：`http://<代理主机>:5500`（端口由 `PORT` 改）。
- **鉴权**：代理本身没有鉴权。能连到这个端口的机器都能调用，用的是代理所在机器 `.env` 里的 key。
- **跨域**：所有响应都带 `Access-Control-Allow-Origin: *`，`OPTIONS` 返回 204。
- **请求**：`Content-Type: application/json`。
- **出错时的返回**：`{"error": "…", "detail": "…"}`（`detail` 可选）。`detail` 里的 URL、IP、域名会被替换成 `[url]`、`[host]`，最长 300 个字符。
- **请求体上限**：两条路由都是 25 MB。超过上限返回 413 `{"error":"payload too large"}` 并关闭连接。JSON 不合法返回 400 `{"error":"invalid JSON body"}`。

## 3. 引擎与配置

三个引擎都从 `.env` 读配置（进程环境里已有的同名变量优先）。

| 引擎 | 变量 | 代码里的默认值 |
|---|---|---|
| Gemini | `GEMINI_API_KEY`、`GEMINI_BASE_URL`、`GEMINI_MODEL` | —、`https://generativelanguage.googleapis.com`、`gemini-3.1-flash-image-preview` |
| GPT-Image | `GPT_IMAGE_API_KEY`、`GPT_IMAGE_BASE_URL`、`GPT_IMAGE_MODEL` | —、`https://api.openai.com`、`gpt-image-2` |
| Tripo | `TRIPO_API_KEY`、`TRIPO_BASE_URL`、`TRIPO_PIN` | —、`https://openapi.tripo3d.ai/v3`、—（`TRIPO_PIN` 的用法见 README「大陆服务器访问国际站」） |

两个图像引擎的 `BASE_URL` 可以指向任意兼容网关：Gemini 走 `<BASE_URL>/v1beta/models/<模型>:generateContent`，GPT-Image 走 `<BASE_URL>/v1/images/edits`，鉴权都是 `Authorization: Bearer <key>`。

### 生产环境现状（2026-12-16 查看，密钥值未查看）

| 引擎 | 配置 | 状态 |
|---|---|---|
| Gemini | `GEMINI_BASE_URL` = `https://new.suxi.ai/`，`GEMINI_MODEL` = `gemini-3.1-flash-image-preview` | key 已配置 |
| GPT-Image | `GPT_IMAGE_BASE_URL` = `https://new.suxi.ai/`，`GPT_IMAGE_MODEL` = `gpt-image-2` | key 已配置 |
| Tripo | `TRIPO_BASE_URL` 为默认值，`openapi.tripo3d.ai` 走钉 IP | key 已配置 |

也就是两个图像引擎都经同一个中转站 `https://new.suxi.ai/` 调用，模型是代码里的默认值。本地检出的 `.env` 没有 Gemini / GPT-Image 变量，本地起代理会返回 `GEMINI_API_KEY not set`。

## 4. `POST /api/genview`

用参考图合成指定的一个视角。

### 4.1 请求体

```json
{
  "view": "left",
  "image": "data:image/png;base64,…",
  "refs": ["data:image/png;base64,…", "data:image/png;base64,…"],
  "ref_views": ["front", "left"],
  "provider": "gemini",
  "aspect_ratio": "1:1",
  "image_size": "1K"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `view` | 是 | 要合成的视角：`left`、`right`、`back`、`top` |
| `image` | 是 | data URL（`data:image/<类型>;base64,…`）。只有 `refs` 里没有可用参考图时，它才被当作参考图 |
| `refs` | 否 | 参考图的 data URL 数组，前视图排第一，最多用前 5 张 |
| `ref_views` | 否 | 与 `refs` 同序的视角名，用来给每张参考图贴标签 |
| `provider` | 否 | `gpt` 走 GPT-Image；其他任何值（或不传）走 Gemini |
| `aspect_ratio` | 否 | 默认 `1:1`。接口接受 `auto` 或任意 `a:b`；页面提供 1:1、4:3、3:4、16:9、9:16、auto |
| `image_size` | 否 | `512`、`1K`（默认）、`2K`、`4K` |

### 4.2 校验顺序与错误

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 1 | 413 | `payload too large` | 请求体超过 25 MB |
| 2 | 400 | `invalid JSON body` | 请求体不是合法 JSON |
| 3 | 400 | `missing image` | 没有 `image`，或它不是字符串 |
| 4 | 400 | `invalid view (left\|right\|back\|top)` | `view` 不在四个值里 |
| 5 | 500 | `GEMINI_API_KEY not set` | 没配 Gemini key。这一步在选引擎之前，所以走 GPT 也要求它已配置 |
| 6 | 400 | `invalid base64 image data` | `image` 不是 `data:image/…;base64,…` 的形式 |
| 7 | 413 | `image too large (max ~7.5MB)` | `image` 的 base64 超过 10 MB |
| 8 | 413 | `references too large (max ~20MB total)` | 所有参考图的 base64 合计超过 20 MB |
| 9 | 400 | `unable to determine client IP` | 拿不到客户端地址 |
| 10 | 429 | `too many genview requests — retry in ~2min` | 同一客户端 IP 两分钟内已调用 12 次（与 `/api/genmulti` 共用计数） |
| 11 | 500 | `GPT_IMAGE_API_KEY not set` | `provider` 是 `gpt` 而没配 GPT-Image 的 key |

`refs` 里的每一项要满足和 `image` 一样的格式与大小限制，不满足的被跳过；全部被跳过时退回只用 `image`。

### 4.3 提示词

提示词写死在代理里，只有两处会变：参考图标签和视角描述。

```
You are a multi-view product photography synthesizer. You are given reference images of ONE subject, in order: {参考图标签}. Generate the exact same subject seen from {视角描述}, consistent with ALL provided references: identical shape, proportions, colors, materials, textures and lighting style — as if only the camera position changed. CRITICAL: the output must be a NEW viewpoint — never return a copy, near-duplicate, or mirror of any reference image. Keep the subject centered occupying roughly 85 percent of the frame on the same neutral background. Do not restyle, re-interpret or add anything. Output a single photograph.
```

**参考图标签**：每张参考图一个，用逗号连接。

- `ref_views` 里是 `left` / `right` / `back` / `top` 之一：该名字的大写，如 `LEFT view`。
- 否则第一张是 `FRONT view`，其余是 `established view`。

**视角描述**：

| `view` | 拼进提示词的文字 |
|---|---|
| `left` | `90 degrees around the subject to its LEFT side — the subject's LEFT profile faces the camera straight-on (a brand-new side, never shown in the references)` |
| `right` | `90 degrees around the subject to its RIGHT side — the subject's RIGHT profile faces the camera straight-on; this is the side directly OPPOSITE any LEFT-view reference, NOT a repeat or mirror of it` |
| `back` | `180 degrees around the subject — the subject's BACK/rear faces the camera straight-on (directly opposite the FRONT view)` |
| `top` | `directly overhead — the camera moves from the front position to above the subject's head, then points straight down in a vertical top-down view` |

### 4.4 上游请求：Gemini（默认）

```
POST {GEMINI_BASE_URL}/v1beta/models/{GEMINI_MODEL}:generateContent
Authorization: Bearer {GEMINI_API_KEY}
Content-Type: application/json

{
  "contents": [{ "parts": [
    { "inlineData": { "mimeType": "image/png", "data": "<纯 base64，不带 data: 前缀>" } },
    { "text": "<提示词>" }
  ] }],
  "generationConfig": {
    "responseModalities": ["IMAGE"],
    "imageConfig": { "aspectRatio": "1:1", "imageSize": "1K" }
  }
}
```

- 每张参考图一个 `inlineData`，按 `refs` 的顺序排在 `text` 前面。
- `aspectRatio` 就是请求里的 `aspect_ratio`；值为 `auto` 时不发这个键。
- `imageSize` 就是请求里的 `image_size`。
- 超时 180 秒。
- 取响应里第一个带 `inlineData` 的 part（`candidates[0].content.parts[…]`）。图片类型用它返回的 `mimeType`，可能是 JPEG。
- 模型没有返回图片时，代理在日志里记一行 `genview gemini no-image` 和响应的前 400 个字符，返回 502 `no image in response`。

### 4.5 上游请求：GPT-Image（`provider` 为 `gpt`）

```
POST {GPT_IMAGE_BASE_URL}/v1/images/edits
Authorization: Bearer {GPT_IMAGE_API_KEY}
Content-Type: multipart/form-data

model=gpt-image-2
prompt=<提示词>
image=@image.png
size=1024x1024
quality=high
```

- 参考图作为文件字段：只有一张时字段名是 `image`，文件名 `image.png`；多张时字段名是 `image[]`，文件名 `image-0.png`、`image-1.png`……
- `size` 由代理从 `aspect_ratio` 和 `image_size` 换算（见 4.7）。
- `quality` 固定为 `high`。
- 超时 180 秒（包括下面下载 `url` 的时间）。
- 响应取 `data[0].b64_json`，一律标成 `data:image/png;base64,…`。没有 `b64_json` 时取 `data[0].url`，由代理下载后转成 data URL，类型取下载响应的 `Content-Type`。

### 4.6 返回

成功（200）：

```json
{ "image": "data:image/png;base64,…", "view": "left" }
```

上游失败（502）：

| `error` | 条件 |
|---|---|
| `Gemini HTTP <状态码>` | Gemini 返回非 2xx |
| `GPT HTTP <状态码>` | GPT-Image 返回非 2xx |
| `no image in response` | 上游成功但响应里没有图片 |

这三种情况都带 `detail`，内容是上游响应的前 200 个字符（已按第 2 节的规则抹掉地址）。

### 4.7 GPT-Image 的尺寸换算

长边取 512 / 1024 / 2048 / 3840（对应 `512` / `1K` / `2K` / `4K`），短边按比例缩放，两边对齐到 16 的倍数且不小于 256，总像素不超过约 800 万。用源码里的函数算出来的结果：

| 比例 \ 档位 | 512 | 1K | 2K | 4K |
|---|---|---|---|---|
| 1:1 | 512×512 | 1024×1024 | 2048×2048 | 2816×2832 |
| 4:3 | 512×384 | 1024×768 | 2048×1536 | 3264×2448 |
| 3:4 | 384×512 | 768×1024 | 1536×2048 | 2448×3264 |
| 16:9 | 512×288 | 1024×576 | 2048×1152 | 3744×2128 |
| 9:16 | 288×512 | 576×1024 | 1152×2048 | 2112×3776 |

`aspect_ratio` 为 `auto` 或写错时按 1:1 处理。Gemini 不做换算，两个值原样传给上游。

## 5. `POST /api/genmulti`

调用 Tripo。这条路由消耗 Tripo 积分：实测一次多视图生成扣 10 积分，约 45 秒返回（2026-12-16，以 `/api/tripo/usage` 的记录为准）。

### 5.1 生成四个视角

```json
{ "image": "data:image/png;base64,…" }
```

- `image` 只收 png、jpeg、webp 的 data URL，否则 400 `invalid base64 image data (png, jpeg or webp)`。
- base64 超过 10 MB 时 413 `image too large (max ~7.5MB)`。
- 代理的处理步骤：
  1. `POST {TRIPO_BASE_URL}/files`（multipart，字段 `file`）上传图片，得到 `file_token`。
  2. `POST {TRIPO_BASE_URL}/generation/image-to-multiview`，请求体 `{"input": "<file_token>"}`，得到 `task_id`。
  3. 每 2 秒 `GET {TRIPO_BASE_URL}/tasks/{task_id}`，最多 90 次（约 3 分钟），直到 `status` 为 `success`。
  4. 取 `output.generate_multiview_image` 里的 `front_view_url`、`left_view_url`、`back_view_url`、`right_view_url`，由代理下载后转成 data URL。

### 5.2 在四个视角上按文字修改

```json
{
  "edit_of": "<上一次返回的 task_id>",
  "edits": [{ "view": "left", "prompt": "把帽子改成红色" }]
}
```

- `edit_of` 必须是一个多视角任务的 id（字母、数字、`_`、`-`，最长 128），否则 400 `invalid edit_of (a multiview task id)`。
- `edits` 最多 4 条，每个视角一条，`view` 取 `front` / `left` / `back` / `right`，`prompt` 最长 1024 个字符。至少要有一条有效的，且视角不重复，否则 400 `edits: one instruction per view (front / left / back / right)`。
- 代理调用 `POST {TRIPO_BASE_URL}/generation/edit-multiview`，请求体 `{"input": "<task_id>", "prompts": [{"view": "…", "prompt": "…"}]}`，之后的等待和取图与 5.1 相同。修改会应用在所有视角上，整套视角被替换。

### 5.3 校验顺序与错误

| 顺序 | 状态 | `error` | 条件 |
|---|---|---|---|
| 1 | 413 | `payload too large` | 请求体超过 25 MB |
| 2 | 400 | `invalid JSON body` | 请求体不是合法 JSON |
| 3 | 500 | `TRIPO_API_KEY not set` | 没配 Tripo key |
| 4 | 400 | `unable to determine client IP` | 拿不到客户端地址 |
| 5 | 429 | `too many genview requests — retry in ~2min` | 同一客户端 IP 两分钟内已调用 12 次 |
| 6 | 400 / 413 | 见 5.1、5.2 | `image`、`edit_of` 或 `edits` 不合规 |

之后的失败一律 502，`error` 是代理给出的原因：

| `error` | 条件 |
|---|---|
| `Tripo 多视图生成失败: <Tripo 的 error_message>`、`Tripo 多视图编辑失败: …` | 任务进入 `failed`、`cancelled`、`banned`、`expired` |
| `Tripo 多视图生成超时`、`Tripo 多视图编辑超时` | 轮询 90 次后仍未结束 |
| `Tripo network error [<错误码>]` | 连接、握手或超时失败。提交类请求遇到网络错误不自动重试 |
| `Tripo [<错误码>] <消息>` | Tripo 返回了业务错误 |

### 5.4 返回

成功（200）：

```json
{
  "views": {
    "front": "data:image/png;base64,…",
    "left": "data:image/png;base64,…",
    "back": "data:image/png;base64,…",
    "right": "data:image/png;base64,…"
  },
  "task_id": "…"
}
```

`views` 只包含上游给了地址的视角。`task_id` 是下一次「编辑视角」要传的 `edit_of`。

## 6. 限制汇总

| 项 | 值 |
|---|---|
| 请求体上限 | 25 MB |
| 单张图的 base64 上限 | 10 MB（约 7.5 MB 的图片） |
| 参考图数量 | 最多 5 张（`/api/genview`） |
| 参考图合计 | base64 不超过 20 MB（`/api/genview`） |
| 限流 | 每个客户端 IP 两分钟 12 次，两条路由共用 |
| Gemini、GPT-Image 单次调用超时 | 180 秒 |
| Tripo 轮询 | 每 2 秒一次，最多 90 次；单次 HTTP 请求超时 60 秒 |

## 7. 页面的调用方式

- **Rodin / Trellis 多视角的「AI 补全多视角」**：按左、右、后、上的顺序逐个请求 `/api/genview`。每次把已填的所有视角作为 `refs` 带上（前视图在前），`image` 传前视图，填上一个再生成下一个。引擎、比例、尺寸取自页面上的「视角引擎」和两个下拉框。
- **Tripo 多视角的「AI 补全多视角」**：只发一次 `/api/genmulti`（不带 `edit_of`）。返回的图只填空槽位，用户自己传的前视图保留。
- **「编辑视角」**（仅 Tripo）：发带 `edit_of` 和 `edits` 的 `/api/genmulti`，并用返回的 `task_id` 更新页面记下的任务 id。

## 8. 调用示例

从能访问代理的机器上执行（生产实例要从 spark 自己或局域网内的其他机器访问）。

```bash
B64=$(base64 < front.png | tr -d '\n')
BASE=http://10.10.10.71:5500

# 合成左侧视角（Gemini）
curl -s $BASE/api/genview -H 'Content-Type: application/json' \
  -d "$(jq -n --arg i "data:image/png;base64,$B64" \
        '{view:"left", image:$i, provider:"gemini", aspect_ratio:"1:1", image_size:"1K"}')" > answer.json
if jq -e '.image' answer.json >/dev/null; then
  # 图片类型取自返回的 data URL（Gemini 可能返回 JPEG），文件名跟着类型走
  TYPE=$(jq -r '.image' answer.json | sed -E 's#^data:image/([a-z+]+);base64,.*#\1#')
  jq -r '.image' answer.json | sed 's#^data:image/[a-z+]*;base64,##' | base64 --decode > "left.$TYPE"
else
  echo "失败: $(jq -r '.error' answer.json)"
fi

# 带参考图合成背面视角（GPT-Image）
curl -s $BASE/api/genview -H 'Content-Type: application/json' \
  -d "$(jq -n --arg front "data:image/png;base64,$B64" --arg left "data:image/png;base64,$(base64 < left.png | tr -d '\n')" \
        '{view:"back", image:$front, refs:[$front,$left], ref_views:["front","left"],
          provider:"gpt", aspect_ratio:"1:1", image_size:"2K"}')"

# 一次生成四个视角（Tripo，计费）
curl -s $BASE/api/genmulti -H 'Content-Type: application/json' \
  -d "$(jq -n --arg i "data:image/png;base64,$B64" '{image:$i}')" > views.json
```

不经代理，直接调生产在用的中转站（`PROMPT` 是第 4.3 节拼好的提示词）：

```bash
# Gemini
curl -s https://new.suxi.ai/v1beta/models/gemini-3.1-flash-image-preview:generateContent \
  -H "Authorization: Bearer $GEMINI_API_KEY" -H 'Content-Type: application/json' \
  -d "$(jq -n --arg p "$PROMPT" --arg img "$B64" \
       '{contents:[{parts:[{inlineData:{mimeType:"image/png",data:$img}},{text:$p}]}],
          generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:"1:1",imageSize:"1K"}}}')"

# GPT-Image
curl -s https://new.suxi.ai/v1/images/edits -H "Authorization: Bearer $GPT_IMAGE_API_KEY" \
  -F model=gpt-image-2 -F "prompt=$PROMPT" -F image=@front.png -F size=1024x1024 -F quality=high
```

在页面或 Node 里用 `fetch`：

```js
const image = "data:image/png;base64," + b64;           // 前视图
const res = await fetch("/api/genview", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ view: "left", image, provider: "gemini", aspect_ratio: "1:1", image_size: "1K" }),
});
const data = await res.json();
if (!res.ok || !data.image) throw new Error(data.error || "HTTP " + res.status);
// data.image 是合成结果的 data URL，可以直接放进 <img src>
```

## 9. 生产环境使用情况（截至 2026-12-16）

数据来自 spark 上保留的服务日志（2026-08-10 起）。

| 项 | 数值 |
|---|---|
| `/api/genview` 请求总数 | 131（8 月 107、9 月 12、11 月 3、12 月 9） |
| 其中 Gemini 成功 | 38 次 |
| 其中 GPT-Image 成功 | 25 次 |
| 401 / 403 | 全部在 2026-08-18 至 08-25（配置调试期），之后没有再出现 |
| 其他失败 | `no image in response` 2 次、`payload too large` 4 次、`image too large` 2 次、限流 4 次、`GPT HTTP 400` 1 次 |
| 最近一次成功 | 2026-12-10 17:42，Gemini，四个视角，每个约 20–30 秒 |
| GPT-Image 最近一次成功 | 2026-12-02，四个视角，每个约 33–42 秒 |
| `/api/genmulti` | 2 次（2026-12-02、2026-12-16），都成功，每次 10 积分 |

2026-12-16 的两条记录是核对本文档时误发的请求（1×1 像素的测试图），不是页面使用：一次 `provider: "gpt"` 的 `/api/genview` 被上游以 400 拒绝，一次 `/api/genmulti` 成功并扣了 10 积分。

## 10. 已知问题

1. **Rodin / Trellis 下单个视角的「重新生成」不能用。** 页面上每个视角槽位的「重新生成」按钮发的 `/api/genview` 请求没带 `image`（只带了 `refs`），代理固定回 400 `missing image`。生产日志里这个 400 一次都没出现过，说明还没有人点过；Tripo 下这个按钮走的是 `/api/genmulti`，不受影响。修法是页面补上 `image`，或代理在给了 `refs` 时不要求 `image`。
2. **`GEMINI_API_KEY not set` 的检查在选引擎之前。** 只配 GPT-Image 的 key 时，`provider: "gpt"` 的请求也会因为缺 Gemini key 被拒。
3. **GPT-Image 的 4K 正方形不是正方形。** 总像素上限约 800 万，超过时只缩了宽边，1:1 得到 2816×2832。
4. **代理没有鉴权。** 两条路由和 5500 端口上的其他接口一样，能连上就能用。

## 11. 代码位置

| 内容 | 位置 |
|---|---|
| 引擎配置 | `proxy.mjs` 第 31–40 行 |
| 请求体读取与上限 | `proxy.mjs` 第 44–88 行 |
| 视角描述 | `proxy.mjs` 第 195 行（`VIEW_PROMPTS`） |
| GPT-Image 尺寸换算 | `proxy.mjs` 第 218 行（`gptSizeFor`） |
| GPT-Image 上游调用 | `proxy.mjs` 第 239 行（`genviewGpt`） |
| `/api/genview` | `proxy.mjs` 第 1038 行 |
| `/api/genmulti` | `proxy.mjs` 第 1109 行 |
| Tripo 多视图调用与轮询 | `proxy.mjs` 第 769 行（`tripoMultiview`）、第 565 行（`tripoWait`） |
| 页面的补全流程 | `inception-generator.html` 第 946 行 |
| 页面的「编辑视角」 | `inception-generator.html` 第 1608 行 |
