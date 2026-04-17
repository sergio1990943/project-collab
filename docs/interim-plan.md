# 中间版本方案（过渡方案）

> 本文档记录当前开发阶段使用的临时方案，以及未来切换到正式版本（OpenClaw）时需要替换的部分。

---

## 当前状态

- **OpenClaw**：token 用完，暂时无法使用
- **替代方案**：使用火山引擎豆包 API 提供 AI 对话能力
- **目标**：先把核心链路跑通，等 OpenClaw 恢复后无缝切换

---

## 中间版本 vs 正式版本 对比

| 功能 | 中间版本（当前） | 正式版本（OpenClaw） | 需要改的地方 |
|------|----------------|---------------------|-------------|
| **AI 对话** | 火山引擎豆包 API | OpenClaw HTTP API | 后端：替换 API 调用地址和认证方式 |
| **流式响应** | 豆包 SSE 流式 | OpenClaw SSE 流式 | 格式兼容，改动很小 |
| **上下文管理** | 每次请求带完整历史消息 | 依赖 OpenClaw session（只发当前消息） | 后端：发消息逻辑从"带历史"改为"只发当前" |
| **Session 映射** | 不需要（无状态 API） | 每个对话 → 一个 OpenClaw session key | 后端：请求头加 `x-openclaw-session-key` |
| **Agent 操作文件** | ❌ 不支持（API 没有文件操作能力） | ✅ Agent 可自主读写文件 | 后端：无需改动，OpenClaw 自动支持 |
| **知识库读取** | 后端读文件内容 → 注入 system prompt | Agent 直接访问文件系统 | 后端：去掉 system prompt 注入逻辑 |
| **知识库管理** | 用户通过界面手动操作 | 用户手动 + Agent 自主操作 | 前端：知识库列表需要更频繁地刷新 |

---

## 具体需要替换的代码位置

### 1. 后端：AI API 调用（最核心的改动）

**文件**：`web/server/services/ai.js`（或类似位置）

中间版本：
```javascript
// 火山引擎豆包 API
const response = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
  headers: {
    'Authorization': `Bearer ${ARK_API_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: 'doubao-seed-2-0-lite-260215',
    stream: true,
    messages: fullHistory,  // 带完整历史
  }),
});
```

正式版本：
```javascript
// OpenClaw API
const response = await fetch('http://127.0.0.1:18789/v1/chat/completions', {
  headers: {
    'Authorization': `Bearer ${OPENCLAW_TOKEN}`,
    'Content-Type': 'application/json',
    'x-openclaw-session-key': `agent:main:conv-${conversationId}`,  // session 映射
  },
  body: JSON.stringify({
    model: 'openclaw',
    stream: true,
    messages: [
      {
        role: 'system',
        content: '你是一个项目协同助手。项目的共享知识库目录是 /data/knowledge/，请在这个目录下进行文件操作。不要访问其他目录。'
      },
      { role: 'user', content: currentMessage },  // 只发当前消息
    ],
  }),
});
```

> **关键实现要点**：OpenClaw 的 `/v1/chat/completions` 端点支持 `role: "system"` 消息（代码中同时支持 `"developer"` 角色）。
> 这些消息会被提取为 `extraSystemPrompt` 注入到 Agent 的系统提示中。
> 通过 system prompt 告诉 Agent 知识库目录路径，Agent 就会在该目录下使用 read/write/edit/exec 工具操作文件。
> 这是让 Agent "知道"文件在哪的唯一方式（无需配置 workspace，system prompt 更灵活）。
```

### 2. 后端：System Prompt 注入知识库内容

**文件**：`web/server/services/ai.js`

中间版本：
```javascript
// 读取知识库文件内容，注入到 system prompt
const files = readKnowledgeBaseFiles();
const systemPrompt = `你是一个项目助手。以下是项目知识库的内容：\n${files}`;
messages.unshift({ role: 'system', content: systemPrompt });
```

正式版本：
```javascript
// 不需要注入，OpenClaw Agent 直接访问文件系统
// 只需要在 OpenClaw 配置中设置 workspace 指向知识库目录
// 删除此段代码即可
```

### 3. 后端：环境变量

**文件**：`.env`

中间版本：
```env
AI_PROVIDER=volcengine
ARK_API_KEY=ab73d156-b687-4fbf-b896-ed7f085acefc
ARK_MODEL=doubao-seed-2-0-lite-260215
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
```

正式版本：
```env
AI_PROVIDER=openclaw
OPENCLAW_API_URL=http://127.0.0.1:18789
OPENCLAW_API_TOKEN=你的openclaw密码
KNOWLEDGE_BASE_PATH=/data/knowledge
```

### 4. 前端：无需改动

前端不直接调用 AI API，所有请求都经过我们的后端，所以切换 AI 提供商时**前端代码不需要任何改动**。

---

## 切换步骤清单（到时候照着做）

- [ ] 1. 在服务器上配置 OpenClaw（开启 HTTP API、设置 workspace）
- [ ] 2. 修改 `.env`，把 `AI_PROVIDER` 改为 `openclaw`
- [ ] 3. 修改 AI 调用服务：API 地址、认证方式、消息发送逻辑
- [ ] 4. 添加 session key 映射逻辑（对话 ID → OpenClaw session）
- [ ] 5. 去掉 system prompt 中的知识库内容注入
- [ ] 6. 测试 Agent 是否能自主操作知识库文件
- [ ] 7. 完成，删除本文档

---

## 不受影响的部分（切换时不用动）

- ✅ 用户系统（登录）
- ✅ 对话管理（创建、列表、公开/私有）
- ✅ 消息存储（SQLite）
- ✅ 知识库界面（文件列表、上传、删除）
- ✅ 前端所有界面和交互
- ✅ 数据库结构
