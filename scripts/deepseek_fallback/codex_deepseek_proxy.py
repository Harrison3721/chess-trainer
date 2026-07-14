#!/usr/bin/env python3
"""OpenAI Responses API → DeepSeek chat completions proxy.

Lets codex CLI talk to DeepSeek by translating `/v1/responses` calls
into `/v1/chat/completions` calls.

Endpoints exposed:
    POST /v1/responses              → translate + forward
    GET  /v1/models                 → tiny static catalog

Run:
    DEEPSEEK_API_KEY=***  python3 codex_deepseek_proxy.py [PORT]

Default port: 9876
"""
from __future__ import annotations

import json
import os
import sys
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import urllib.request
import urllib.error


DEEPSEEK_BASE = "https://api.deepseek.com/v1"
PORT = int(os.environ.get("PORT", "9876"))


def deepseek_headers() -> dict:
    return {
        "Authorization": f"Bearer {os.environ['DEEPSEEK_API_KEY']}",
        "Content-Type": "application/json",
    }


def call_deepseek(payload: dict, stream: bool = False) -> urllib.request.Request:
    url = f"{DEEPSEEK_BASE}/chat/completions"
    body = json.dumps(payload).encode("utf-8")
    return urllib.request.Request(
        url, data=body, method="POST", headers=deepseek_headers()
    )


# ---------- Responses API payload → chat.completions messages ----------
def responses_input_to_messages(input_data: Any, instructions: str | None) -> list:
    """Convert Responses API `input` + `instructions` to chat.completions messages.

    Responses API `input` may be:
    - str: treated as user message
    - list[dict]: items with `role` and `content` (string or list of parts)
    """
    msgs: list[dict] = []

    if instructions:
        msgs.append({"role": "system", "content": instructions})

    if isinstance(input_data, str):
        msgs.append({"role": "user", "content": input_data})
        return msgs

    if not isinstance(input_data, list):
        return msgs

    for item in input_data:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        # Responses API uses content arrays
        content = item.get("content")

        if isinstance(content, str):
            text = content
        elif isinstance(content, list):
            parts = []
            for part in content:
                if not isinstance(part, dict):
                    continue
                ptype = part.get("type")
                if ptype in ("input_text", "text", "output_text"):
                    parts.append({"type": "text", "text": part.get("text", "")})
                elif ptype == "input_image":
                    # DeepSeek vision doesn't accept base64 through OpenAI format;
                    # we send URL when present, else skip silently.
                    image_url = part.get("image_url") or part.get("url")
                    if image_url:
                        parts.append({"type": "image_url", "image_url": {"url": image_url}})
            if not parts:
                continue
            # If single text part, flatten
            if len(parts) == 1 and parts[0].get("type") == "text":
                text = parts[0]["text"]
            else:
                text = parts
        else:
            text = ""

        if role in ("user", "assistant", "system", "developer"):
            if role == "developer":
                role = "system"
            msgs.append({"role": role, "content": text})

    return msgs


def responses_tools_to_chat_tools(tools: list | None) -> list | None:
    if not tools:
        return None
    out = []
    seen_names: set[str] = set()
    for idx, t in enumerate(tools):
        if not isinstance(t, dict):
            continue
        if t.get("type") == "function":
            # Responses API: name & params directly on the tool dict, not in .function subobject
            name = t.get("name") or f"tool_{idx}"
            orig_name = name
            suffix = 1
            while name in seen_names:
                suffix += 1
                name = f"{orig_name}_{suffix}"
            seen_names.add(name)
            params = t.get("parameters") or t.get("function", {}).get("parameters")
            if not isinstance(params, dict) or "type" not in params:
                params = {"type": "object", "properties": {}, "required": []}
            description = t.get("description", "") or ""
            out.append({
                "type": "function",
                "function": {
                    "name": name,
                    "description": description,
                    "parameters": params,
                },
            })
        # ignore non-function tools (web_search, file_search, mcp, etc.) - DeepSeek unknown
    return out or None


# ---------- chat.completions response → Responses API response ----------
def chat_to_responses_response(chat_resp: dict, model: str) -> dict:
    """Build a non-streamed Responses API Response object."""
    choices = chat_resp.get("choices", [])
    if not choices:
        raise ValueError("DeepSeek returned no choices")

    message = choices[0].get("message", {})
    content_text = message.get("content") or ""
    tool_calls = message.get("tool_calls") or []

    output_items: list[dict] = []
    if tool_calls:
        for tc in tool_calls:
            fn = tc.get("function", {})
            output_items.append({
                "type": "function_call",
                "id": tc.get("id") or f"fc_{uuid.uuid4().hex[:24]}",
                "call_id": tc.get("id") or f"call_{uuid.uuid4().hex[:24]}",
                "name": fn.get("name", ""),
                "arguments": fn.get("arguments", ""),
            })
    if content_text or not output_items:
        output_items.append({
            "type": "message",
            "id": f"msg_{uuid.uuid4().hex[:24]}",
            "role": "assistant",
            "status": "completed",
            "content": [{
                "type": "output_text",
                "text": content_text,
                "annotations": [],
            }],
        })

    usage = chat_resp.get("usage", {})
    return {
        "id": chat_resp.get("id") or f"resp_{uuid.uuid4().hex[:24]}",
        "object": "response",
        "created_at": chat_resp.get("created") or int(time.time()),
        "status": "completed",
        "background": False,
        "error": None,
        "incomplete_details": None,
        "instructions": None,
        "metadata": {},
        "model": model,
        "output": output_items,
        "service_tier": "default",
        "user": None,
        "usage": {
            "input_tokens": usage.get("prompt_tokens", 0),
            "input_tokens_details": {"cached_tokens": 0},
            "output_tokens": usage.get("completion_tokens", 0),
            "output_tokens_details": {"reasoning_tokens": 0},
            "total_tokens": usage.get("total_tokens", 0),
        },
    }


def _sse(data: dict) -> bytes:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n".encode("utf-8")


def stream_chat_to_responses(chat_resp_obj, model: str, response_id: str, created: int):
    """Wrap a DeepSeek streaming chat.completions response into Responses SSE events."""
    # chat_resp_obj: iterator of bytes (urllib response)
    buffer = b""
    tool_call_buffers = {}  # idx -> {name, arguments_chunks}
    text_buf = []
    text_done = False

    # 1. response.created
    yield _sse({
        "type": "response.created",
        "response": {
            "id": response_id,
            "object": "response",
            "created_at": created,
            "status": "in_progress",
            "model": model,
            "output": [],
        },
    })

    text_item_id = f"msg_{uuid.uuid4().hex[:24]}"
    yielded_text_item = False
    yielded_tool_call_items = {}

    for raw in chat_resp_obj:
        if not raw:
            continue
        try:
            chunk = json.loads(raw.decode("utf-8"))
        except Exception:
            continue
        choice = (chunk.get("choices") or [{}])[0]
        delta = choice.get("delta", {})
        finish = choice.get("finish_reason")

        # Text delta
        if delta.get("content"):
            new_text = delta["content"]
            text_buf.append(new_text)
            if not yielded_text_item:
                yielded_text_item = True
                yield _sse({
                    "type": "response.output_item.added",
                    "output_index": 0,
                    "item": {
                        "type": "message",
                        "id": text_item_id,
                        "role": "assistant",
                        "status": "in_progress",
                        "content": [],
                    },
                })
                yield _sse({
                    "type": "response.content_part.added",
                    "item_id": text_item_id,
                    "output_index": 0,
                    "content_index": 0,
                    "part": {"type": "output_text", "text": "", "annotations": []},
                })
            yield _sse({
                "type": "response.output_text.delta",
                "item_id": text_item_id,
                "output_index": 0,
                "content_index": 0,
                "delta": new_text,
            })

        # Tool call delta
        for tc in delta.get("tool_calls") or []:
            idx = tc.get("index", 0)
            tc_id = tc.get("id")
            fn = tc.get("function", {})
            if idx not in yielded_tool_call_items:
                # New tool call
                call_id = tc_id or f"call_{uuid.uuid4().hex[:24]}"
                output_idx = len(yielded_tool_call_items)
                yielded_tool_call_items[idx] = {
                    "call_id": call_id,
                    "name": fn.get("name", ""),
                    "args_buf": "",
                    "item_id": f"fc_{uuid.uuid4().hex[:24]}",
                    "output_index": output_idx + (1 if yielded_text_item else 0),
                }
                yield _sse({
                    "type": "response.output_item.added",
                    "output_index": yielded_tool_call_items[idx]["output_index"],
                    "item": {
                        "type": "function_call",
                        "id": yielded_tool_call_items[idx]["item_id"],
                        "call_id": call_id,
                        "name": yielded_tool_call_items[idx]["name"],
                        "arguments": "",
                        "status": "in_progress",
                    },
                })
            state = yielded_tool_call_items[idx]
            if fn.get("name"):
                state["name"] = fn["name"]
            if fn.get("arguments"):
                state["args_buf"] += fn["arguments"]
                yield _sse({
                    "type": "response.function_call_arguments.delta",
                    "item_id": state["item_id"],
                    "output_index": state["output_index"],
                    "delta": fn["arguments"],
                })

        if finish:
            # Close text
            if yielded_text_item and not text_done:
                text_done = True
                yield _sse({
                    "type": "response.output_text.done",
                    "item_id": text_item_id,
                    "output_index": 0,
                    "content_index": 0,
                    "text": "".join(text_buf),
                })
                yield _sse({
                    "type": "response.content_part.done",
                    "item_id": text_item_id,
                    "output_index": 0,
                    "content_index": 0,
                    "part": {"type": "output_text", "text": "".join(text_buf), "annotations": []},
                })
                yield _sse({
                    "type": "response.output_item.done",
                    "output_index": 0,
                    "item": {
                        "type": "message",
                        "id": text_item_id,
                        "role": "assistant",
                        "status": "completed",
                        "content": [{"type": "output_text", "text": "".join(text_buf), "annotations": []}],
                    },
                })
            for idx, state in yielded_tool_call_items.items():
                yield _sse({
                    "type": "response.function_call_arguments.done",
                    "item_id": state["item_id"],
                    "output_index": state["output_index"],
                    "arguments": state["args_buf"],
                })
                yield _sse({
                    "type": "response.output_item.done",
                    "output_index": state["output_index"],
                    "item": {
                        "type": "function_call",
                        "id": state["item_id"],
                        "call_id": state["call_id"],
                        "name": state["name"],
                        "arguments": state["args_buf"],
                        "status": "completed",
                    },
                })
            usage = chunk.get("usage") or {}
            completed_resp = {
                "id": response_id,
                "object": "response",
                "created_at": created,
                "status": "completed",
                "model": model,
                "output": [],
                "usage": {
                    "input_tokens": usage.get("prompt_tokens", 0),
                    "input_tokens_details": {"cached_tokens": 0},
                    "output_tokens": usage.get("completion_tokens", 0),
                    "output_tokens_details": {"reasoning_tokens": 0},
                    "total_tokens": usage.get("total_tokens", 0),
                },
            }
            yield _sse({"type": "response.completed", "response": completed_resp})
            yield b"data: [DONE]\n\n"
            return


# ---------- HTTP handler ----------
class ProxyHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        sys.stderr.write(f"[proxy] {self.address_string()} - {format % args}\n")

    def _send_json(self, status: int, body: dict):
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path.startswith("/v1/models"):
            # Codex expects {models: [...]} with `slug` not `id`
            catalog = {
                "models": [
                    {
                        "slug": "deepseek-chat",
                        "display_name": "DeepSeek Chat",
                        "description": "DeepSeek V4 chat (vision-capable).",
                        "supported_reasoning_levels": [],
                        "shell_type": "shell_command",
                        "visibility": "list",
                        "supported_in_api": True,
                        "priority": 1,
                        "service_tiers": [],
                        "base_instructions": "You are a helpful assistant.",
                        "default_reasoning_summary": "none",
                        "support_verbosity": False,
                        "supports_reasoning_summary_parameter": False,
                        "supports_reasoning_summaries": False,
                        "include_skills_usage_instructions": False,
                        "supports_image_detail_original": False,
                        "supports_parallel_tool_calls": True,
                        "supports_search_tool": False,
                        "use_responses_lite": False,
                        "experimental_supported_tools": [],
                        "input_modalities": ["text", "image"],
                        "effective_context_window_percent": 95,
                        "truncation_policy": {"mode": "tokens", "limit": 90000},
                        "additional_speed_tiers": [],
                    }
                ]
            }
            self._send_json(200, catalog)
            return
        self._send_json(404, {"error": {"message": "not found", "type": "not_found"}})

    def do_POST(self):
        if not self.path.startswith("/v1/responses"):
            self._send_json(404, {"error": {"message": "not found", "type": "not_found"}})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            body_raw = self.rfile.read(length) if length else b""
            req = json.loads(body_raw or b"{}")
        except Exception as e:
            self._send_json(400, {"error": {"message": f"bad request: {e}", "type": "bad_request"}})
            return

        # Debug log: print number of tools received
        tools_count = len(req.get("tools", [])) if isinstance(req.get("tools"), list) else 0
        if tools_count:
            tool_names = [t.get("function", {}).get("name") if isinstance(t, dict) else None for t in req["tools"]]
            sys.stderr.write(f"[proxy] /v1/responses tools={tools_count} names={tool_names}\n")
            if tools_count > 0 and req["tools"]:
                sys.stderr.write(f"[proxy] first tool raw: {json.dumps(req['tools'][0])[:400]}\n")
            sys.stderr.flush()

        stream = bool(req.get("stream"))
        model = req.get("model", "deepseek-chat")
        instructions = req.get("instructions")
        input_data = req.get("input")
        tools = req.get("tools")

        messages = responses_input_to_messages(input_data, instructions)
        chat_tools = responses_tools_to_chat_tools(tools)

        chat_payload = {
            "model": model,
            "messages": messages,
            "stream": False,  # we translate streaming ourselves
            "temperature": req.get("temperature"),
            "top_p": req.get("top_p"),
            "max_tokens": req.get("max_output_tokens"),
        }
        # strip None values
        chat_payload = {k: v for k, v in chat_payload.items() if v is not None}
        if chat_tools:
            chat_payload["tools"] = chat_tools
            if req.get("tool_choice"):
                chat_payload["tool_choice"] = req["tool_choice"]

        if not stream:
            try:
                http_req = call_deepseek(chat_payload, stream=False)
                with urllib.request.urlopen(http_req, timeout=300) as resp:
                    chat_resp = json.loads(resp.read())
            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8", errors="replace")
                sys.stderr.write(f"[proxy] DeepSeek error: {e.code} {err_body[:500]}\n")
                self._send_json(e.code, {"error": {"message": err_body, "type": "upstream_error"}})
                return
            except Exception as e:
                self._send_json(502, {"error": {"message": str(e), "type": "upstream_error"}})
                return

            resp_obj = chat_to_responses_response(chat_resp, model)
            self._send_json(200, resp_obj)
            return

        # Stream: do internal non-streamed DeepSeek call (DeepSeek streams are chat.format events;
        # to keep this proxy simple we only translate non-stream into streamed Responses SSE).
        try:
            http_req = call_deepseek(chat_payload, stream=False)
            with urllib.request.urlopen(http_req, timeout=300) as resp:
                chat_resp = json.loads(resp.read())
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            self._send_json(e.code, {"error": {"message": err_body, "type": "upstream_error"}})
            return
        except Exception as e:
            self._send_json(502, {"error": {"message": str(e), "type": "upstream_error"}})
            return

        # Synthesize SSE events from non-streamed response.
        response_id = chat_resp.get("id") or f"resp_{uuid.uuid4().hex[:24]}"
        created = chat_resp.get("created") or int(time.time())

        # We need to drive the events from final result. Use generator.
        def gen():
            choice = (chat_resp.get("choices") or [{}])[0]
            msg = choice.get("message", {})
            text = msg.get("content") or ""
            tcs = msg.get("tool_calls") or []
            usage = chat_resp.get("usage", {})

            # response.created
            yield _sse({
                "type": "response.created",
                "response": {
                    "id": response_id, "object": "response",
                    "created_at": created, "status": "in_progress",
                    "model": model, "output": [],
                },
            })

            output_index = 0
            if tcs:
                for tc in tcs:
                    fn = tc.get("function", {})
                    fc_id = tc.get("id") or f"call_{uuid.uuid4().hex[:24]}"
                    item_id = f"fc_{uuid.uuid4().hex[:24]}"
                    yield _sse({
                        "type": "response.output_item.added",
                        "output_index": output_index,
                        "item": {
                            "type": "function_call", "id": item_id, "call_id": fc_id,
                            "name": fn.get("name", ""), "arguments": "",
                            "status": "in_progress",
                        },
                    })
                    yield _sse({
                        "type": "response.function_call_arguments.delta",
                        "item_id": item_id, "output_index": output_index,
                        "delta": fn.get("arguments", ""),
                    })
                    yield _sse({
                        "type": "response.function_call_arguments.done",
                        "item_id": item_id, "output_index": output_index,
                        "arguments": fn.get("arguments", ""),
                    })
                    yield _sse({
                        "type": "response.output_item.done",
                        "output_index": output_index,
                        "item": {
                            "type": "function_call", "id": item_id, "call_id": fc_id,
                            "name": fn.get("name", ""),
                            "arguments": fn.get("arguments", ""),
                            "status": "completed",
                        },
                    })
                    output_index += 1

            text_item_id = f"msg_{uuid.uuid4().hex[:24]}"
            if text or not tcs:
                yield _sse({
                    "type": "response.output_item.added",
                    "output_index": output_index,
                    "item": {
                        "type": "message", "id": text_item_id, "role": "assistant",
                        "status": "in_progress", "content": [],
                    },
                })
                yield _sse({
                    "type": "response.content_part.added",
                    "item_id": text_item_id, "output_index": output_index,
                    "content_index": 0,
                    "part": {"type": "output_text", "text": "", "annotations": []},
                })
                yield _sse({
                    "type": "response.output_text.delta",
                    "item_id": text_item_id, "output_index": output_index,
                    "content_index": 0, "delta": text,
                })
                yield _sse({
                    "type": "response.output_text.done",
                    "item_id": text_item_id, "output_index": output_index,
                    "content_index": 0, "text": text,
                })
                yield _sse({
                    "type": "response.content_part.done",
                    "item_id": text_item_id, "output_index": output_index,
                    "content_index": 0,
                    "part": {"type": "output_text", "text": text, "annotations": []},
                })
                yield _sse({
                    "type": "response.output_item.done",
                    "output_index": output_index,
                    "item": {
                        "type": "message", "id": text_item_id, "role": "assistant",
                        "status": "completed",
                        "content": [{"type": "output_text", "text": text, "annotations": []}],
                    },
                })
                output_index += 1

            yield _sse({
                "type": "response.completed",
                "response": {
                    "id": response_id, "object": "response",
                    "created_at": created, "status": "completed",
                    "model": model, "output": [],
                    "usage": {
                        "input_tokens": usage.get("prompt_tokens", 0),
                        "input_tokens_details": {"cached_tokens": 0},
                        "output_tokens": usage.get("completion_tokens", 0),
                        "output_tokens_details": {"reasoning_tokens": 0},
                        "total_tokens": usage.get("total_tokens", 0),
                    },
                },
            })
            yield b"data: [DONE]\n\n"

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        for chunk in gen():
            try:
                self.wfile.write(chunk)
                self.wfile.flush()
            except BrokenPipeError:
                break


def main():
    if "DEEPSEEK_API_KEY" not in os.environ:
        print("❌ DEEPSEEK_API_KEY 未设置", file=sys.stderr)
        sys.exit(1)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), ProxyHandler)
    print(f"🚀 Codex↔DeepSeek proxy listening on http://127.0.0.1:{PORT}", file=sys.stderr)
    sys.stderr.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
