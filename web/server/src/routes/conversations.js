import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

// GET /api/conversations?user_id=xx - 获取对话列表
router.get('/', (req, res) => {
  const { user_id } = req.query;
  if (!user_id) {
    return res.status(400).json({ error: '缺少 user_id 参数' });
  }

  const db = getDb();

  // 自己的全部对话 + 他人的公开对话
  const conversations = db.prepare(`
    SELECT c.*, u.username as creator_name
    FROM conversations c
    JOIN users u ON c.user_id = u.id
    WHERE c.user_id = ? OR c.is_public = 1
    ORDER BY c.updated_at DESC
  `).all(user_id);

  res.json({ conversations });
});

// POST /api/conversations - 新建对话
router.post('/', (req, res) => {
  const { user_id, title, is_public } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: '缺少 user_id' });
  }

  const db = getDb();
  const result = db.prepare(
    'INSERT INTO conversations (user_id, title, is_public) VALUES (?, ?, ?)'
  ).run(user_id, title || '新对话', is_public ? 1 : 0);

  const conversation = db.prepare(`
    SELECT c.*, u.username as creator_name
    FROM conversations c
    JOIN users u ON c.user_id = u.id
    WHERE c.id = ?
  `).get(result.lastInsertRowid);

  res.json({ conversation });
});

// PATCH /api/conversations/:id - 更新对话（切换公开/私有、改标题）
router.patch('/:id', (req, res) => {
  const { id } = req.params;
  const { title, is_public, user_id } = req.body;

  const db = getDb();

  // 只有创建者能修改
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }
  if (conv.user_id !== Number(user_id)) {
    return res.status(403).json({ error: '只有创建者能修改对话' });
  }

  if (title !== undefined) {
    db.prepare('UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(title, id);
  }
  if (is_public !== undefined) {
    db.prepare('UPDATE conversations SET is_public = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(is_public ? 1 : 0, id);
  }

  const updated = db.prepare(`
    SELECT c.*, u.username as creator_name
    FROM conversations c
    JOIN users u ON c.user_id = u.id
    WHERE c.id = ?
  `).get(id);

  res.json({ conversation: updated });
});

// DELETE /api/conversations/:id - 删除对话
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const { user_id } = req.query;

  const db = getDb();

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }
  if (conv.user_id !== Number(user_id)) {
    return res.status(403).json({ error: '只有创建者能删除对话' });
  }

  db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
  res.json({ success: true });
});

export default router;
