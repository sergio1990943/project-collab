import { Router } from 'express';
import { getDb } from '../db.js';
import { streamChat } from '../services/ai.js';

const router = Router({ mergeParams: true });

// GET /api/conversations/:id/messages - 获取消息列表
router.get('/', (req, res) => {
  const { id } = req.params;
  const { user_id } = req.query;

  const db = getDb();

  // 检查对话是否存在、是否有权查看
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }
  if (!conv.is_public && conv.user_id !== Number(user_id)) {
    return res.status(403).json({ error: '无权查看此对话' });
  }

  const messages = db.prepare(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC'
  ).all(id);

  res.json({ messages });
});

// POST /api/conversations/:id/messages - 发送消息（SSE 流式响应）
router.post('/', async (req, res) => {
  const { id } = req.params;
  const { content, user_id, username } = req.body;

  if (!content || !user_id) {
    return res.status(400).json({ error: '缺少 content 或 user_id' });
  }

  const db = getDb();

  // 检查对话是否存在、是否是创建者
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }
  if (conv.user_id !== Number(user_id)) {
    return res.status(403).json({ error: '只有创建者能在对话中发消息' });
  }

  // 设置 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  try {
    const generator = streamChat(Number(id), content, username);
    for await (const chunk of generator) {
      res.write(`data: ${JSON.stringify({ type: 'delta', content: chunk })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
  } catch (error) {
    console.error('AI stream error:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
  } finally {
    res.end();
  }
});

export default router;
