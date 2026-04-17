import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';

const router = Router();

function getKnowledgePath() {
  const p = process.env.KNOWLEDGE_BASE_PATH || './data/knowledge';
  if (!fs.existsSync(p)) {
    fs.mkdirSync(p, { recursive: true });
  }
  return p;
}

// 配置文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, getKnowledgePath()),
  filename: (req, file, cb) => {
    // 使用原始文件名，处理中文编码
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, originalName);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB 限制

// GET /api/files - 获取文件列表
router.get('/', (req, res) => {
  const knowledgePath = getKnowledgePath();

  try {
    const files = fs.readdirSync(knowledgePath)
      .filter(f => !f.startsWith('.'))
      .map(f => {
        const filePath = path.join(knowledgePath, f);
        const stats = fs.statSync(filePath);
        return {
          name: f,
          size: stats.size,
          modified: stats.mtime.toISOString(),
          isDirectory: stats.isDirectory(),
        };
      })
      .filter(f => !f.isDirectory);

    res.json({ files });
  } catch (error) {
    res.status(500).json({ error: '读取文件列表失败' });
  }
});

// GET /api/files/:filename - 获取文件内容
router.get('/:filename', (req, res) => {
  const { filename } = req.params;
  const filePath = path.join(getKnowledgePath(), filename);

  // 防止路径遍历
  const resolved = path.resolve(filePath);
  const base = path.resolve(getKnowledgePath());
  if (!resolved.startsWith(base)) {
    return res.status(403).json({ error: '非法路径' });
  }

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件不存在' });
  }

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    res.json({ filename, content });
  } catch (error) {
    res.status(500).json({ error: '读取文件失败' });
  }
});

// POST /api/files/upload - 上传文件
router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '没有上传文件' });
  }

  res.json({
    file: {
      name: req.file.filename,
      size: req.file.size,
      modified: new Date().toISOString(),
    },
  });
});

// DELETE /api/files/:filename - 删除文件
router.delete('/:filename', (req, res) => {
  const { filename } = req.params;
  const filePath = path.join(getKnowledgePath(), filename);

  const resolved = path.resolve(filePath);
  const base = path.resolve(getKnowledgePath());
  if (!resolved.startsWith(base)) {
    return res.status(403).json({ error: '非法路径' });
  }

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件不存在' });
  }

  try {
    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: '删除文件失败' });
  }
});

export default router;
