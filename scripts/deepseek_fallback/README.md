# DeepSeek fallback for Codex CLI

**Status**: 实现了 plumbing，但 DeepSeek 公开 API 不支持 vision，所以 vision-heavy 任务（PDF 棋盘图入库）走不通。

## 文件
- `codex_deepseek_proxy.py` — 把 OpenAI Responses API 转 DeepSeek chat/completions
- `start_proxy.sh` — 启动脚本（读 ~/.hermes/.env 里的 DEEPSEEK_API_KEY）

## 启动
```bash
bash scripts/deepseek_fallback/start_proxy.sh
# 验证: curl http://127.0.0.1:9876/v1/models
```

## Codex 调用
```bash
DEEPSEEK_API_KEY="..." codex exec \
    --sandbox workspace-write \
    --add-dir /home/harrison/projects/Chess \
    --skip-git-repo-check \
    -c model="deepseek-chat" \
    -c model_provider="deepseek" \
    "<prompt>"
```

需要配合 `~/.codex/auth.json` 切到 apikey 模式 (auth_mode=apikey + OPENAI_API_KEY 任意非空) — Codex CLI 在 ChatGPT auth 模式下会硬编码走 api.openai.com，不读 OPENAI_BASE_URL。

## 已修的关键 bug
1. **Responses API 工具 name 层级**：Codex 发 `tool.name` 在顶层，不是 `tool.function.name` — proxy `responses_tools_to_chat_tools` 改成读顶层 name。
2. **Auth mode 切换**：auth.json 必须 `auth_mode=apikey` + `OPENAI_API_KEY="any"`（不验证）才能让 Codex 用 `model_provider=deepseek` 自定义路径。
3. **DEEPSEEK_API_KEY 环境变量**：Codex config.toml 的 `env_key = "DEEPSEEK_API_KEY"` 必须 export 到子进程。

## 已知限制
- **DeepSeek 公开 API 不支持 image_url input** — vision-heavy 任务（如 PDF 棋盘图 FEN 提取）跑不通
- 没有真 OpenAI Responses API 的 multi-tool state, parallel tools, code-interpreter 等高级功能
- 模型 metadata 退到 fallback（警告 "Model metadata for deepseek-chat not found"） — Codex 性能/UX 受影响

## 决策
等 Codex OpenAI Pro 限额恢复后（~7-20 06:06 EEST），优先用 OpenAI 跑 vision-heavy 任务。
DeepSeek fallback 适合：纯文本 code refactor / data pipeline / test generation 等不需要 vision 的工作。
