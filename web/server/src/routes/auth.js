import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

// POST /api/auth/login - 登录（输入用户名即可）
router.post('/login', (req, res) => {
  const { username } = req.body;

  if (!username || typeof username !== 'string' || username.trim().length === 0) {
    return res.status(400).json({ error: '用户名不能为空' });
  }

  const trimmed = username.trim();
  if (trimmed.length > 20) {
    return res.status(400).json({ error: '用户名不能超过 20 个字符' });
  }

  const db = getDb();

  // 查找或创建用户
  let user = db.prepare('SELECT * FROM users WHERE username = ?').get(trimmed);
  if (!user) {
    const result = db.prepare('INSERT INTO users (username) VALUES (?)').run(trimmed);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  }

  res.json({ user });
});

export default router;
