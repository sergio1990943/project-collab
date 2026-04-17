# OpenClaw 配置指南

本文档说明如何配置已部署的 OpenClaw，使其能够被项目协同 Web 应用调用。

---

## 1. 需要做什么

OpenClaw 的 HTTP API（`/v1/chat/completions`）**默认是关闭的**，我们需要手动开启它，并设置认证 Token。

---

## 2. 修改配置文件

登录你的 Lighthouse 服务器，编辑 OpenClaw 配置文件：

```bash
vim ~/.openclaw/openclaw.json
```

添加或修改以下配置：

```json
{
  "gateway": {
    "port": 18789,
    "bind": "loopback",
    "auth": {
      "mode": "token",
      "token": "你的自定义密码"
    },
    "http": {
      "endpoints": {
        "chatCompletions": {
          "enabled": true
        }
      }
    }
  },
  "session": {
    "reset": {
      "mode": "idle",
      "idleMinutes": 10080
    }
  },
  "agents": {
    "defaults": {
      "workspace": "/data/knowledge",
      "maxConcurrent": 8,
      "tools": {
        "deny": ["exec", "process"]
      }
    }
  }
}
```

### 配置说明

| 字段 | 值 | 说明 |
|------|---|------|
| `gateway.port` | `18789` | Gateway 监听端口（默认值） |
| `gateway.bind` | `"loopback"` | 仅允许本机访问（安全，Web 应用在同一台机器） |
| `gateway.auth.mode` | `"token"` | 使用 Token 认证 |
| `gateway.auth.token` | 自定义字符串 | 所有 HTTP 请求需要带上这个 Token |
| `gateway.http.endpoints.chatCompletions.enabled` | `true` | **关键：开启 OpenAI 兼容 API** |
| `session.reset.mode` | `"idle"` | 改为空闲超时重置（默认是每天凌晨 4 点重置，会导致对话丢失上下文） |
| `session.reset.idleMinutes` | `10080` | 7 天无活动才重置 session |
| `agents.defaults.workspace` | `"/data/knowledge"` | Agent 的默认工作目录指向知识库 |
| `agents.defaults.maxConcurrent` | `8` | 最大并发请求数（默认仅 4，多用户时可能不够） |
| `agents.defaults.tools.deny` | `["exec", "process"]` | **安全：禁用 bash 命令执行**，Agent 只能用 read/write/edit 操作文件 |

> ⚠️ `bind` 设为 `"loopback"` 意味着只有本机可以访问 18789 端口。由于 Web 应用和 OpenClaw 在同一台服务器上，这是最安全的设置。

> ⚠️ **关于安全**：OpenClaw 的 workspace 不是严格沙盒，Agent 使用绝对路径仍可访问其他目录。禁用 `exec` 和 `process` 工具可以防止 Agent 执行任意命令，但 `read`/`write`/`edit` 工具理论上仍可操作其他路径。Demo 阶段可接受，生产环境建议启用 Docker 沙盒。

---

## 3. 重启 OpenClaw

修改配置后需要重启 Gateway：

```bash
# 如果用 systemd 管理
sudo systemctl restart openclaw

# 如果用 Docker
docker restart openclaw

# 如果是直接运行的进程
# 先停止，再启动
openclaw gateway
```

---

## 4. 验证配置

在服务器上执行以下命令，验证 API 是否正常：

```bash
curl -sS http://127.0.0.1:18789/v1/chat/completions \
  -H "Authorization: Bearer 你的自定义密码" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "openclaw",
    "messages": [{"role": "user", "content": "你好，请回复OK"}]
  }'
```

如果返回了 Agent 的回复（JSON 格式），说明配置成功。

### 测试流式响应

```bash
curl -N http://127.0.0.1:18789/v1/chat/completions \
  -H "Authorization: Bearer 你的自定义密码" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "openclaw",
    "stream": true,
    "messages": [{"role": "user", "content": "你好"}]
  }'
```

应该看到 SSE 格式的流式输出（`data: {...}`）。

### 测试文件操作

```bash
curl -sS http://127.0.0.1:18789/v1/chat/completions \
  -H "Authorization: Bearer 你的自定义密码" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "openclaw",
    "messages": [{"role": "user", "content": "请在 /data/knowledge/ 目录下创建一个文件叫 test.txt，内容写 hello world"}]
  }'
```

执行后检查文件是否创建成功：

```bash
cat /data/knowledge/test.txt
# 应输出: hello world
```

---

## 5. Web 应用需要的环境变量

配置完成后，Web 应用需要知道以下信息（将写入 `.env` 文件）：

```env
OPENCLAW_API_URL=http://127.0.0.1:18789
OPENCLAW_API_TOKEN=你的自定义密码
KNOWLEDGE_BASE_PATH=/data/knowledge
```

---

## 6. OpenClaw 内置工具一览

Agent 在对话中可以自主调用以下工具操作文件：

| 工具 | 功能 |
|------|------|
| `read` | 读取文件内容 |
| `write` | 写入/创建文件 |
| `edit` | 编辑已有文件的部分内容 |
| `exec` | 执行 shell 命令（如 `ls`、`mkdir`、`rm` 等） |

这些工具默认在 OpenClaw 的 workspace 目录下工作（`~/.openclaw/workspace`），可通过 system prompt 引导 Agent 操作指定目录。

---

## 7. 安全注意事项

- `bind: "loopback"` 确保 OpenClaw API 只能从本机访问，外部无法直接调用
- Auth Token 建议使用足够复杂的随机字符串
- 知识库目录的权限需确保 OpenClaw 进程和 Web 应用进程都有读写权限
- 生产环境建议配置 exec 工具的安全策略，限制 Agent 可执行的命令范围
