import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'chatbot.db');
const db = new Database(dbPath);

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );
`);

export default db;

// User functions
export function createUser(id: string, username: string, hashedPassword: string) {
  const stmt = db.prepare('INSERT INTO users (id, username, password) VALUES (?, ?, ?)');
  return stmt.run(id, username, hashedPassword);
}

export function getUserByUsername(username: string) {
  const stmt = db.prepare('SELECT * FROM users WHERE username = ?');
  return stmt.get(username) as { id: string; username: string; password: string } | undefined;
}

export function getUserById(id: string) {
  const stmt = db.prepare('SELECT id, username FROM users WHERE id = ?');
  return stmt.get(id) as { id: string; username: string } | undefined;
}

// Conversation functions
export function createConversation(id: string, userId: string, title: string) {
  const stmt = db.prepare('INSERT INTO conversations (id, user_id, title) VALUES (?, ?, ?)');
  return stmt.run(id, userId, title);
}

export function getConversationsByUser(userId: string) {
  const stmt = db.prepare('SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC');
  return stmt.all(userId) as Array<{ id: string; user_id: string; title: string; created_at: string; updated_at: string }>;
}

export function getConversation(id: string, userId: string) {
  const stmt = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?');
  return stmt.get(id, userId) as { id: string; user_id: string; title: string } | undefined;
}

export function updateConversationTitle(id: string, title: string) {
  const stmt = db.prepare('UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
  return stmt.run(title, id);
}

export function deleteConversation(id: string, userId: string) {
  const stmt = db.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?');
  return stmt.run(id, userId);
}

export function updateConversationTimestamp(id: string) {
  const stmt = db.prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?');
  return stmt.run(id);
}

// Message functions
export function addMessage(id: string, conversationId: string, role: string, content: string) {
  const stmt = db.prepare('INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, ?, ?)');
  return stmt.run(id, conversationId, role, content);
}

export function getMessagesByConversation(conversationId: string) {
  const stmt = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC');
  return stmt.all(conversationId) as Array<{ id: string; conversation_id: string; role: string; content: string; created_at: string }>;
}
