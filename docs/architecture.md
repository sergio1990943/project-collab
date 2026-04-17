# 详细架构文档

## 1. 系统角色

### 1.1 项目协同 Web 应用

负责所有面向用户的功能：

| 模块 | 职责 |
|------|------|
| 登录模块 | 接收用户名，创建/识别用户身份 |
| 知识库模块 | 展示文件列表、处理上传/删除、监听文件变动 |
| 对话模块 | 管理对话的创建、列表展示、公开/私有切换 |
| 消息模块 | 收发消息、调用 OpenClaw API、存储聊天记录 |

技术栈：
- **前端**：React + TypeScript + Vite
- **后端**：Node.js + Express
- **数据库**：SQLite（通过 better-sqlite3）

### 1.2 OpenClaw Gateway

作为 AI Agent 的运行环境：

- 接收 Web 应用的 HTTP 请求
- 调用背后的 AI 大模型（Claude / GPT / DeepSeek 等，取决于 OpenClaw 配置）
- Agent 拥有内置工具，可直接操作服务器文件系统
- 通过 Bearer Token 进行认证

### 1.3 共享知识库文件夹

- 一个服务器上的普通目录（如 `/data/knowledge/`）
- Web 应用通过 Node.js `fs` 模块读写
- OpenClaw Agent 通过内置 `read`/`write`/`edit`/`exec` 工具读写
- 两者操作的是同一个目录，保证数据一致

---

## 2. 数据库设计

### 2.1 用户表（users）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 自增主键 |
| username | TEXT UNIQUE | 用户名（登录标识） |
| created_at | DATETIME | 创建时间 |

### 2.2 对话表（conversations）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 自增主键 |
| title | TEXT | 对话标题 |
| user_id | INTEGER | 创建者 ID（关联 users） |
| is_public | BOOLEAN | 是否公开（0=私有，1=公开） |
| created_at | DATETIME | 创建时间 |
| updated_at | DATETIME | 最后更新时间 |

### 2.3 消息表（messages）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PRIMARY KEY | 自增主键 |
| conversation_id | INTEGER | 所属对话 ID（关联 conversations） |
| role | TEXT | 发送者角色：`user` / `assistant` |
| content | TEXT | 消息内容 |
| username | TEXT | 发送者用户名（用户消息时记录） |
| created_at | DATETIME | 发送时间 |

---

## 3. API 设计

### 3.1 Web 应用后端 API

#### 用户

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录（传入 username） |

#### 知识库

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/files` | 获取文件列表 |
| POST | `/api/files/upload` | 上传文件 |
| DELETE | `/api/files/:filename` | 删除文件 |
| GET | `/api/files/:filename` | 获取文件内容 |

#### 对话

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/conversations` | 获取对话列表（自己的全部 + 他人公开的） |
| POST | `/api/conversations` | 新建对话 |
| PATCH | `/api/conversations/:id` | 更新对话（切换公开/私有） |
| DELETE | `/api/conversations/:id` | 删除对话 |

#### 消息

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/conversations/:id/messages` | 获取某对话的消息列表 |
| POST | `/api/conversations/:id/messages` | 发送消息（后端转发给 OpenClaw，返回 Agent 回复） |

### 3.2 调用 OpenClaw 的方式

Web 后端 → OpenClaw Gateway：

```
POST http://127.0.0.1:18789/v1/chat/completions
Headers:
  Authorization: Bearer <OPENCLAW_TOKEN>
  Content-Type: application/json
  x-openclaw-session-key: agent:main:conv-<对话ID>    ← 关键：每个对话绑定一个 session
Body:
  {
    "model": "openclaw",
    "stream": true,
    "messages": [
      {
        "role": "system",
        "content": "你是一个项目协同助手。项目的共享知识库目录是 /data/knowledge/，请在这个目录下进行文件操作。不要访问其他目录。"
      },
      {"role": "user", "content": "用户的当前消息"}
    ]
  }
```

> ⚠️ **关于 system prompt**：OpenClaw 的 `/v1/chat/completions` 端点支持 `role: "system"`（也支持 `"developer"`）。
> 这些消息会被提取为 `extraSystemPrompt` 注入到 Agent 的系统提示中。
> 通过 system prompt 告诉 Agent 知识库目录路径，是让 Agent 知道文件在哪并在正确位置操作的关键方式。

> ⚠️ **关于消息历史**：`messages` 数组中只发送 **system prompt + 当前用户消息**，不要发完整的历史消息。
> OpenClaw 会在 session 内部自动维护对话历史（JSONL transcript），
> 如果我们把历史也传进去，会导致上下文重复，浪费 token。
> 我们的 SQLite 里的消息记录只用来做前端展示。

### 3.3 Session（上下文）管理

**核心原则：我们的每个「对话」= OpenClaw 的一个「session」**

| 概念 | 我们的系统 | OpenClaw 侧 |
|------|-----------|-------------|
| 一个对话 | conversations 表中的一行（ID=42） | session key = `agent:main:conv-42` |
| 对话内的记忆 | SQLite 中的消息记录 | OpenClaw session 中的上下文历史 |
| 新建对话 | 创建新的 conversation 记录 | 自动产生新 session（首次请求时创建） |

**实现方式**：通过 HTTP header `x-openclaw-session-key` 精确控制：

```
对话 ID=42 → x-openclaw-session-key: agent:main:conv-42
对话 ID=43 → x-openclaw-session-key: agent:main:conv-43
```

这样保证：
- 同一个对话内的多轮消息，Agent 能记住之前的上下文
- 不同对话之间完全隔离，互不干扰
- Agent 在对话 42 里记得自己操作过什么文件

---

## 4. 核心交互流程

### 4.1 登录

```
用户打开页面 → 输入用户名 → 后端查找或创建用户 → 返回用户信息 → 进入工作空间
```

### 4.2 查看知识库

```
前端请求 GET /api/files → 后端读取文件夹内容 → 返回文件列表 → 前端展示
```

### 4.3 与 Agent 对话

```
用户输入消息
  → 前端 POST /api/conversations/:id/messages
  → 后端将消息存入 SQLite
  → 后端只发送当前消息给 OpenClaw（session 内部自动保持历史）
  → 后端调用 OpenClaw /v1/chat/completions（stream: true, session-key: conv-{对话ID}）
  → 后端逐块将 Agent 回复推送给前端（SSE）
  → 前端实时展示 Agent 回复
  → 回复结束后存入 SQLite
  → 如 Agent 操作了文件，前端刷新知识库列表
```

### 4.4 对话可见性

```
用户新建对话时选择公开/私有
  → 存入 conversations 表的 is_public 字段
  → 其他用户请求对话列表时：
      返回 (自己的全部对话) + (他人 is_public=1 的对话)
  → 查看他人公开对话时：只读浏览，不能发消息
```

---

## 5. 已知限制与注意事项

| 问题 | 影响 | 应对方案 |
|------|------|---------|
| **workspace 非硬沙盒** | Agent 用绝对路径可访问服务器任意文件 | 禁用 exec/process 工具 + system prompt 约束。Demo 可接受，生产需启用 Docker 沙盒 |
| **Session 自动过期** | 默认凌晨 4 点重置，对话上下文会丢失 | 配置为 idle 模式，7 天超时 |
| **并发限制** | 默认仅 4 个并发，多人同时对话可能排队 | 配置 `maxConcurrent: 8` |
| **工具调用不可见** | HTTP API 只返回最终文本，不返回工具调用过程 | 界面上无法显示"Agent 正在操作文件"的实时状态，只能看到最终回复 |
| **消息历史双重管理** | OpenClaw session 和我们的 SQLite 各存一份 | OpenClaw 负责上下文，SQLite 只用于前端展示。不传历史给 API |
| **Session compaction** | 长对话会被自动摘要压缩，老消息细节丢失 | OpenClaw 自动处理，无需干预。SQLite 保留了完整记录供查看 |
