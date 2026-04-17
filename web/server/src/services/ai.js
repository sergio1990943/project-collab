import OpenAI from 'openai';
import { getDb } from '../db.js';
import fs from 'fs';
import path from 'path';

const AI_PROVIDER = process.env.AI_PROVIDER || 'volcengine';

// 根据 provider 创建不同的客户端
function createClient() {
  if (AI_PROVIDER === 'openclaw') {
    return new OpenAI({
      apiKey: process.env.OPENCLAW_API_TOKEN,
      baseURL: process.env.OPENCLAW_API_URL + '/v1',
    });
  }
  // 默认火山引擎
  return new OpenAI({
    apiKey: process.env.ARK_API_KEY,
    baseURL: process.env.ARK_BASE_URL,
  });
}

const client = createClient();

function getModel() {
  return AI_PROVIDER === 'openclaw' ? 'openclaw' : process.env.ARK_MODEL;
}

// 中间版本：读取知识库文件内容注入 system prompt
// OpenClaw 版本不需要，Agent 自己能读文件
function buildSystemPrompt(knowledgeBasePath) {
  if (AI_PROVIDER === 'openclaw') {
    return '你是一个项目协同助手，帮助团队成员解答问题、分析资料、提供建议。\n\n' +
      '项目的共享知识库目录是 /data/knowledge/，请在这个目录下进行文件操作。不要访问其他目录。\n' +
      '当用户询问知识库相关问题时，请先读取该目录下的文件来获取信息。';
  }

  // 火山引擎版本：手动注入知识库内容
  let prompt = '你是一个项目协同助手，帮助团队成员解答问题、分析资料、提供建议。\n\n';

  if (knowledgeBasePath && fs.existsSync(knowledgeBasePath)) {
    const files = fs.readdirSync(knowledgeBasePath).filter(f => !f.startsWith('.'));
    if (files.length > 0) {
      prompt += '## 项目知识库文件列表\n';
      prompt += files.map(f => `- ${f}`).join('\n');
      prompt += '\n\n';

      const textExtensions = ['.txt', '.md', '.json', '.csv', '.js', '.ts', '.py', '.html', '.css'];
      for (const file of files) {
        const ext = path.extname(file).toLowerCase();
        if (textExtensions.includes(ext)) {
          try {
            const filePath = path.join(knowledgeBasePath, file);
            let content = fs.readFileSync(filePath, 'utf-8');
            if (content.length > 5000) {
              content = content.slice(0, 5000) + '\n...(内容过长，已截断)';
            }
            prompt += `## 文件: ${file}\n\`\`\`\n${content}\n\`\`\`\n\n`;
          } catch (e) {
            // 跳过无法读取的文件
          }
        }
      }
    }
  }

  return prompt;
}

// 构建请求 headers（OpenClaw 需要 session key）
function buildExtraHeaders(conversationId) {
  if (AI_PROVIDER === 'openclaw') {
    return { 'x-openclaw-session-key': `agent:main:conv-${conversationId}` };
  }
  return {};
}

export async function* streamChat(conversationId, userMessage, username) {
  const db = getDb();

  // 存储用户消息
  db.prepare(
    'INSERT INTO messages (conversation_id, role, content, username) VALUES (?, ?, ?, ?)'
  ).run(conversationId, 'user', userMessage, username);

  db.prepare(
    'UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).run(conversationId);

  // 构建 messages 数组
  const systemPrompt = buildSystemPrompt(process.env.KNOWLEDGE_BASE_PATH);

  let messages;
  if (AI_PROVIDER === 'openclaw') {
    // OpenClaw：只发 system prompt + 当前消息，session 内部维护历史
    messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ];
  } else {
    // 火山引擎：发完整历史
    const history = db.prepare(
      'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC'
    ).all(conversationId);
    messages = [
      { role: 'system', content: systemPrompt },
      ...history.map(m => ({ role: m.role, content: m.content })),
    ];
  }

  // 调用 AI API（流式）
  const stream = await client.chat.completions.create({
    model: getModel(),
    messages,
    stream: true,
  }, {
    headers: buildExtraHeaders(conversationId),
  });

  let fullContent = '';

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) {
      fullContent += delta;
      yield delta;
    }
  }

  // 存储 assistant 回复
  if (fullContent) {
    db.prepare(
      'INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)'
    ).run(conversationId, 'assistant', fullContent);

    db.prepare(
      'UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(conversationId);
  }
}
