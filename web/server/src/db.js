import initSqlJs from 'sql.js';
import path from 'path';
import fs from 'fs';

let db;
let dbPath;

export async function initDatabase(dbFilePath) {
  dbPath = dbFilePath;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const SQL = await initSqlJs();

  // 如果数据库文件已存在，加载它
  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '新对话',
      user_id INTEGER NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content TEXT NOT NULL,
      username TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_conversations_is_public ON conversations(is_public)');
  db.run('CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id)');

  saveDb();
  return db;
}

export function saveDb() {
  if (db && dbPath) {
    const data = db.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  }
}

export function getDb() {
  if (!db) throw new Error('Database not initialized');
  return {
    // 兼容 better-sqlite3 的 prepare API
    prepare(sql) {
      return {
        run(...params) {
          db.run(sql, params);
          const rowid = getLastInsertRowid();
          const changes = db.getRowsModified();
          saveDb();
          return { lastInsertRowid: rowid, changes };
        },
        get(...params) {
          try {
            const stmt = db.prepare(sql);
            if (params.length > 0) stmt.bind(params);
            if (stmt.step()) {
              const row = stmt.getAsObject();
              stmt.free();
              return row;
            }
            stmt.free();
            return undefined;
          } catch (e) {
            console.error('DB get error:', e.message, sql, params);
            return undefined;
          }
        },
        all(...params) {
          try {
            const results = [];
            const stmt = db.prepare(sql);
            if (params.length > 0) stmt.bind(params);
            while (stmt.step()) {
              results.push(stmt.getAsObject());
            }
            stmt.free();
            return results;
          } catch (e) {
            console.error('DB all error:', e.message, sql, params);
            return [];
          }
        },
      };
    },
  };
}

function getLastInsertRowid() {
  const stmt = db.prepare('SELECT last_insert_rowid() as id');
  stmt.step();
  const row = stmt.getAsObject();
  stmt.free();
  return row.id;
}
