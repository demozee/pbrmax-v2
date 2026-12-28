#!/usr/bin/env python3
"""
PBRMAX Workshop Local Preview & Agent Proxy Server (Port 8768)
- Serves static prototype files from this workspace directory
- Proxies /api/agent/health and /api/agent/chat to the configured OpenAI-compatible LLM (gpt-6.3-astra)
- Keeps API credentials strictly in .env.local (gitignored, never exposed in frontend HTML)
"""
import http.server
import json
import os
import pathlib
import socketserver
import ssl
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", "8768"))


def load_env_local():
    env = {}
    env_file = ROOT / ".env.local"
    if env_file.exists():
        for raw in env_file.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


ENV = load_env_local()
BASE_URL = (os.environ.get("PBRMAX_LLM_BASE_URL") or ENV.get("PBRMAX_LLM_BASE_URL") or "").rstrip("/")
API_KEY = os.environ.get("PBRMAX_LLM_API_KEY") or ENV.get("PBRMAX_LLM_API_KEY") or ""
MODEL = os.environ.get("PBRMAX_LLM_MODEL") or ENV.get("PBRMAX_LLM_MODEL") or "gpt-6.3-astra"

AGENT_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "split_model",
            "description": "将当前 3D 白模按部件拆模分色，并打开左侧「部件画板」，便于分件显隐、爆炸查看或单独微调。",
            "parameters": {"type": "object", "properties": {}, "required": []}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_explode",
            "description": "开启或关闭 3D 爆炸展开视图，用于查看各拆模部件之间的接缝和独立结构。",
            "parameters": {
                "type": "object",
                "properties": {
                    "enabled": {"type": "boolean", "description": "true 为爆炸展开，false 为合拢整件装配"}
                },
                "required": ["enabled"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_part_visibility",
            "description": "控制单个拆模部件的显示/隐藏、独显（Solo）、移除多余部件（deleted）、锁定保护状态，或恢复显示全部部件。",
            "parameters": {
                "type": "object",
                "properties": {
                    "part_name": {"type": "string", "description": "目标部件名称；若 show_all 为 true 可留空"},
                    "visible": {"type": "boolean", "description": "true 显示，false 隐藏"},
                    "solo": {"type": "boolean", "description": "true 仅独显该部件，false 退出独显"},
                    "deleted": {"type": "boolean", "description": "true 移除该多余部件，false 恢复该部件"},
                    "locked": {"type": "boolean", "description": "true 锁定不改，false 解除锁定"},
                    "show_all": {"type": "boolean", "description": "设为 true 则恢复显示全部部件（含已删部件）并退出独显"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "select_part",
            "description": "在 3D 视口和左侧部件画板中选中并高亮某个部件，或取消选中回到整件。",
            "parameters": {
                "type": "object",
                "properties": {
                    "part_name": {"type": "string", "description": "部件名称；传空字符串表示取消选中回到整件"}
                },
                "required": ["part_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_viewport",
            "description": "切换 3D 视口的显示模式（白模/拆模/贴图/线框）或打光环境（棚光/硬光/户外）。",
            "parameters": {
                "type": "object",
                "properties": {
                    "mode": {"type": "string", "enum": ["clay", "parts", "pbr", "wire"]},
                    "light": {"type": "string", "enum": ["studio", "hard", "outdoor"]}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_material",
            "description": "给整件模型或某个指定拆模部件赋予 PBRMAX 8K 实扫材质球（0积分实时生效），支持指定部件名、材质 ID 和 UV 平铺倍率。",
            "parameters": {
                "type": "object",
                "properties": {
                    "mat_id": {"type": "string", "enum": ["marble", "granite", "bronze", "moss", "ceramic", "sandstone", "steel", "wood"]},
                    "part_name": {"type": "string", "description": "可选：只给某一个拆模部件换材质（如「须弥底座」「狮身躯干」）；留空则作用于整件模型"},
                    "tile_scale": {"type": "number", "description": "可选：UV 平铺密度倍率，范围 0.5 到 3.0，默认 1.0"}
                },
                "required": ["mat_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_left_stage",
            "description": "切换左侧 4 步轻 DCC 悬浮胶囊工作流的当前阶段面板：model(模型) / split(拆件) / fill(部件补全) / retopo(拓扑) / texture(纹理)。",
            "parameters": {
                "type": "object",
                "properties": {
                    "stage": {"type": "string", "enum": ["model", "split", "fill", "retopo", "texture"]}
                },
                "required": ["stage"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "configure_retopo",
            "description": "设置左侧「拓扑」面板的四边面/三角面、目标面数预算与智能 UV 参数，并在视口打开线框辅助检查。",
            "parameters": {
                "type": "object",
                "properties": {
                    "topology": {"type": "string", "enum": ["quad", "tri"]},
                    "face_count": {"type": "number", "description": "目标面数，范围 500 到 100000"},
                    "smart_uv": {"type": "boolean"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_weathering",
            "description": "实时调整模型表面的程序化自然风化层（0 积分实时 WebGL 生效）：顶部青苔/积尘(moss 0-100)与边缘磨损/做旧(wear 0-100)。",
            "parameters": {
                "type": "object",
                "properties": {
                    "moss": {"type": "number", "description": "顶部青苔与积尘强度，0 到 100"},
                    "wear": {"type": "number", "description": "边缘磨损与做旧强度，0 到 100"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "set_compare",
            "description": "开启或关闭 3D 视口中央的卷帘对比（左侧 8K 实扫材质 vs 右侧普通 AI 贴图/结构白模/拆件分色）。",
            "parameters": {
                "type": "object",
                "properties": {
                    "enabled": {"type": "boolean"},
                    "mode": {"type": "string", "enum": ["ai_tex", "clay", "parts"]}
                },
                "required": ["enabled"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "apply_recipe",
            "description": "一键套用预设的分部位 8K 实扫材质与风化风格配方：rcp-temple(古寺青铜石雕) / rcp-ruin(雨后青苔废墟) / rcp-song(宋韵白玉青釉)。",
            "parameters": {
                "type": "object",
                "properties": {
                    "recipe_id": {"type": "string", "enum": ["rcp-temple", "rcp-ruin", "rcp-song"]}
                },
                "required": ["recipe_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "ask_user_choice",
            "description": "当用户的创意需求存在明确分支方案（例如优先复用 8K 实扫母版省 80% 积分 vs 全新重建白模，或风格/材质方向待二选一）时，在右侧对话流中弹出交互式 A / B 选项与自定义输入框让用户确认。",
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {"type": "string", "description": "清晰简短的引导问题（中文）"},
                    "options": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "key": {"type": "string", "description": "A 或 B"},
                                "title": {"type": "string"},
                                "desc": {"type": "string"},
                                "recommended": {"type": "boolean"},
                                "action": {"type": "string", "enum": ["reuse_scan", "gen_new", "open_canvas", "prompt"]}
                            },
                            "required": ["key", "title"]
                        }
                    },
                    "input_placeholder": {"type": "string"}
                },
                "required": ["question", "options"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "request_part_regen",
            "description": "当用户提出无法通过实时空间变换实现的造型/拓扑/雕刻级改动（例如“把底座改成莲花须弥座”“狮头张嘴更威严”“加上云纹雕花”）时调用。明确提议发起一次异步 AI 局部重生成任务（锁定其它部件、仅重算该部件）。",
            "parameters": {
                "type": "object",
                "properties": {
                    "part_name": {"type": "string", "description": "需要局部重塑的目标部件名称"},
                    "instruction": {"type": "string", "description": "清晰简短的局部重塑指令（中文）"}
                },
                "required": ["part_name", "instruction"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "plan_new_asset",
            "description": "当画布为空、用户刚提出想新建一个 3D 资产时调用，输出简洁的资产标题、建议拆分的 4 个自然中文部位名称和默认推荐材质。",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "简短资产名称（如「宋代石雕佛像」「复古黄铜提灯」）"},
                    "parts": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "3-4 个自然结构部件名称，按从下到上排列"
                    },
                    "mat_id": {"type": "string", "enum": ["marble", "granite", "bronze", "moss", "ceramic", "sandstone"]}
                },
                "required": ["title", "parts", "mat_id"]
            }
        }
    }
]


def build_system_prompt(scene):
    scene_json = json.dumps(scene or {}, ensure_ascii=False)
    return (
        "你是 PBRMAX 2.0 3D 工坊的内置 AI 建模与轻 DCC 助手，说话自然、专业、简洁，用中文回复（一般 1-3 句，不讲学术论文术语，不提 NaCo、语义部件、程序化代码等后台黑话）。\n\n"
        "【核心工程诚实边界 — 必须严格遵守】\n"
        "1. 纯前端可以实时 60fps 执行的操作只有：拆模分色(split_model)、爆炸检视接缝(set_explode)、部件显隐/独显/移除多余件/锁定(set_part_visibility)、选中部件(select_part)、视口模式与三环境灯光(set_viewport)、分部位独立 8K 材质槽与 UV 平铺密度(set_material，不改顶点坐标、零穿模)、表面顶部青苔与边缘磨损实时风化(set_weathering)、一键风格配方(apply_recipe)以及卷帘对比(set_compare)。\n"
        "2. 【严禁伪实时变形】拆件后的子网格不是 CAD 参数化装配体！凡是用户要求改变某个部件的高矮比例、宽窄尺寸、旋转偏移、几何造型、倒角或雕花（例如“把底座压矮加宽”“把台基改成莲花座”“狮头张大嘴”），绝对不能假装前端实时缩放完成（否则会导致切口穿模、悬空和 UV 拉伸），必须诚实调用 `request_part_regen` 工具，向用户说明需锁定其余部件发起异步 AI 局部重塑（重新生成该部件并咬合接缝），或建议通过右上角 MCP 发往本地 Blender 手动建模调整。\n"
        "3. 如果部件处于 `locked: true` 锁定状态，除非用户明确指定解锁或直接点名改它，否则保护它不改动并提醒用户。\n"
        "4. 当用户一句话里包含多个动作（例如“拆模 + 旋转狮首 + 加宽底座 + 爆炸展开”），必须在当前这一轮一次性并行返回全部对应的工具调用，绝对不要只调第一个工具就停下；同时输出一句简洁自然的中文总结。\n\n"
        f"【当前 3D 视口实时状态】\n{scene_json}"
    )


def call_llm(payload):
    if not BASE_URL or not API_KEY:
        return 500, {"ok": False, "error": "Missing PBRMAX_LLM_BASE_URL or PBRMAX_LLM_API_KEY in .env.local"}

    scene = payload.get("scene") or {}
    history = payload.get("messages") or []
    user_text = (payload.get("userMessage") or "").strip()

    msgs = [{"role": "system", "content": build_system_prompt(scene)}]
    for m in history[-10:]:
        role = m.get("role")
        content = (m.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            msgs.append({"role": role, "content": content})
    if user_text:
        msgs.append({"role": "user", "content": user_text})

    req_body = {
        "model": MODEL,
        "messages": msgs,
        "tools": AGENT_TOOLS,
        "tool_choice": "auto",
        "parallel_tool_calls": True,
        "temperature": 0.35,
        "max_tokens": 600
    }
    data = json.dumps(req_body).encode("utf-8")
    url = f"{BASE_URL}/v1/chat/completions"
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json",
            "User-Agent": "PBRMAX-Workshop-Proxy/1.0"
        }
    )
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=35, context=ctx) as resp:
            raw = resp.read().decode("utf-8")
            parsed = json.loads(raw)
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8")[:500]
        except Exception:
            pass
        return 502, {"ok": False, "error": f"LLM HTTP {e.code}: {err_body}"}
    except Exception as e:
        return 502, {"ok": False, "error": f"LLM request failed: {e}"}

    choice = (parsed.get("choices") or [{}])[0]
    msg = choice.get("message") or {}
    reply = (msg.get("content") or "").strip()
    tool_calls = []
    for tc in (msg.get("tool_calls") or []):
        fn = tc.get("function") or {}
        name = fn.get("name") or ""
        raw_args = fn.get("arguments") or "{}"
        try:
            args = json.loads(raw_args) if isinstance(raw_args, str) else (raw_args or {})
        except Exception:
            args = {}
        if name:
            tool_calls.append({"name": name, "args": args})

    return 200, {
        "ok": True,
        "model": parsed.get("model") or MODEL,
        "reply": reply,
        "tool_calls": tool_calls,
        "usage": parsed.get("usage") or {}
    }


class WorkshopHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        # Prevent stale caching on local prototype assets during rapid iteration
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/api/agent/health":
            self._send_json(200, {
                "ok": bool(BASE_URL and API_KEY),
                "model": "PBRMAX Agent"
            })
            return
        super().do_GET()

    def do_POST(self):
        route = self.path.split("?", 1)[0]
        if route == "/api/agent/chat":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 256 * 1024)).decode("utf-8")
                payload = json.loads(raw) if raw else {}
            except Exception as e:
                self._send_json(400, {"ok": False, "error": f"Invalid JSON: {e}"})
                return
            code, res = call_llm(payload)
            self._send_json(code, res)
            return
        if route == "/api/agent/analyze-split":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 64 * 1024)).decode("utf-8")
                payload = json.loads(raw) if raw else {}
            except Exception:
                payload = {}
            title = (payload.get("title") or "3D 模型").strip()
            parts = payload.get("parts") or []
            p_str = "、".join(parts) if parts else "底座、主体、中段装饰与顶部组件"
            req_payload = {
                "userMessage": f"请为名为「{title}」的 3D 模型生成一句简洁精准的中文部件拆分提示词（仅输出这一句话本身，25-45字，参考示例：将底座、主体躯干、装饰构件和顶部组件拆分为独立的部件。已有参考部件：{p_str}）。",
                "messages": [],
                "scene": {"task": "generate_split_prompt_only", "title": title}
            }
            code, res = call_llm(req_payload)
            prompt_txt = (res.get("reply") or "").strip().strip('"').strip("“”") if code == 200 else ""
            if not prompt_txt:
                prompt_txt = f"将{p_str}拆分为独立的部件。"
            self._send_json(200, {"ok": True, "prompt": prompt_txt})
            return
        self._send_json(404, {"ok": False, "error": "Not found"})

    def log_message(self, format, *args):
        # Quiet clean access logging
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), WorkshopHandler)
    print(f"PBRMAX Workshop Server listening on http://127.0.0.1:{PORT} (model={MODEL})", flush=True)
    httpd.serve_forever()
