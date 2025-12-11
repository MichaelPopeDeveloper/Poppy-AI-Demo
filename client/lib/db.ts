// Hybrid database layer - uses SQLite locally, Vercel Postgres in production
const isVercel = process.env.VERCEL === '1' || !!process.env.POSTGRES_URL;

export interface Chat {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  chat_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

// Generate a title from the first message
export function generateTitleFromMessage(content: string): string {
  const title = content.slice(0, 50).trim();
  return title.length < content.length ? `${title}...` : title;
}

// ============ SQLite Implementation (Local Development) ============
let sqliteDb: any = null;

function getSqliteDb() {
  if (sqliteDb) return sqliteDb;

  // Dynamic import to avoid loading in production
  const Database = require('better-sqlite3');
  const path = require('path');
  const { mkdirSync } = require('fs');

  const dbPath = path.join(process.cwd(), 'data', 'poppy.db');

  try {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  } catch {}

  sqliteDb = new Database(dbPath);

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT 'New Chat',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
    )
  `);

  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id)`);

  return sqliteDb;
}

// SQLite implementations
function sqliteCreateChat(id: string, title: string = 'New Chat'): Chat {
  const db = getSqliteDb();
  db.prepare(`INSERT INTO chats (id, title) VALUES (?, ?)`).run(id, title);
  return sqliteGetChat(id)!;
}

function sqliteGetChat(id: string): Chat | null {
  const db = getSqliteDb();
  return db.prepare('SELECT * FROM chats WHERE id = ?').get(id) as Chat | null;
}

function sqliteGetAllChats(): Chat[] {
  const db = getSqliteDb();
  return db.prepare('SELECT * FROM chats ORDER BY updated_at DESC').all() as Chat[];
}

function sqliteUpdateChatTitle(id: string, title: string): Chat | null {
  const db = getSqliteDb();
  db.prepare(`UPDATE chats SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(title, id);
  return sqliteGetChat(id);
}

function sqliteDeleteChat(id: string): boolean {
  const db = getSqliteDb();
  db.prepare('DELETE FROM messages WHERE chat_id = ?').run(id);
  const result = db.prepare('DELETE FROM chats WHERE id = ?').run(id);
  return result.changes > 0;
}

function sqliteTouchChat(id: string): void {
  const db = getSqliteDb();
  db.prepare('UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);
}

function sqliteAddMessage(chatId: string, messageId: string, role: string, content: string): Message {
  const db = getSqliteDb();
  db.prepare(`INSERT INTO messages (id, chat_id, role, content) VALUES (?, ?, ?, ?)`).run(messageId, chatId, role, content);
  sqliteTouchChat(chatId);
  return sqliteGetMessage(messageId)!;
}

function sqliteGetMessage(id: string): Message | null {
  const db = getSqliteDb();
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as Message | null;
}

function sqliteGetMessages(chatId: string): Message[] {
  const db = getSqliteDb();
  return db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC').all(chatId) as Message[];
}

function sqliteDeleteMessage(id: string): boolean {
  const db = getSqliteDb();
  const result = db.prepare('DELETE FROM messages WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============ Vercel Postgres Implementation (Production) ============
let pgInitialized = false;

async function initPg() {
  if (pgInitialized) return;

  const { sql } = await import('@vercel/postgres');

  await sql`
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT 'New Chat',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id)`;

  pgInitialized = true;
}

async function pgCreateChat(id: string, title: string = 'New Chat'): Promise<Chat> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  await sql`INSERT INTO chats (id, title) VALUES (${id}, ${title})`;
  return (await pgGetChat(id))!;
}

async function pgGetChat(id: string): Promise<Chat | null> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  const result = await sql`SELECT * FROM chats WHERE id = ${id}`;
  return result.rows[0] as Chat | null;
}

async function pgGetAllChats(): Promise<Chat[]> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  const result = await sql`SELECT * FROM chats ORDER BY updated_at DESC`;
  return result.rows as Chat[];
}

async function pgUpdateChatTitle(id: string, title: string): Promise<Chat | null> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  await sql`UPDATE chats SET title = ${title}, updated_at = CURRENT_TIMESTAMP WHERE id = ${id}`;
  return pgGetChat(id);
}

async function pgDeleteChat(id: string): Promise<boolean> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  await sql`DELETE FROM messages WHERE chat_id = ${id}`;
  const result = await sql`DELETE FROM chats WHERE id = ${id}`;
  return (result.rowCount ?? 0) > 0;
}

async function pgTouchChat(id: string): Promise<void> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  await sql`UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ${id}`;
}

async function pgAddMessage(chatId: string, messageId: string, role: string, content: string): Promise<Message> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  await sql`INSERT INTO messages (id, chat_id, role, content) VALUES (${messageId}, ${chatId}, ${role}, ${content})`;
  await pgTouchChat(chatId);
  return (await pgGetMessage(messageId))!;
}

async function pgGetMessage(id: string): Promise<Message | null> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  const result = await sql`SELECT * FROM messages WHERE id = ${id}`;
  return result.rows[0] as Message | null;
}

async function pgGetMessages(chatId: string): Promise<Message[]> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  const result = await sql`SELECT * FROM messages WHERE chat_id = ${chatId} ORDER BY created_at ASC`;
  return result.rows as Message[];
}

async function pgDeleteMessage(id: string): Promise<boolean> {
  await initPg();
  const { sql } = await import('@vercel/postgres');
  const result = await sql`DELETE FROM messages WHERE id = ${id}`;
  return (result.rowCount ?? 0) > 0;
}

// ============ Exported Functions (Auto-select based on environment) ============

export async function createChat(id: string, title: string = 'New Chat'): Promise<Chat> {
  if (isVercel) return pgCreateChat(id, title);
  return sqliteCreateChat(id, title);
}

export async function getChat(id: string): Promise<Chat | null> {
  if (isVercel) return pgGetChat(id);
  return sqliteGetChat(id);
}

export async function getAllChats(): Promise<Chat[]> {
  if (isVercel) return pgGetAllChats();
  return sqliteGetAllChats();
}

export async function updateChatTitle(id: string, title: string): Promise<Chat | null> {
  if (isVercel) return pgUpdateChatTitle(id, title);
  return sqliteUpdateChatTitle(id, title);
}

export async function deleteChat(id: string): Promise<boolean> {
  if (isVercel) return pgDeleteChat(id);
  return sqliteDeleteChat(id);
}

export async function touchChat(id: string): Promise<void> {
  if (isVercel) return pgTouchChat(id);
  return sqliteTouchChat(id);
}

export async function addMessage(chatId: string, messageId: string, role: string, content: string): Promise<Message> {
  if (isVercel) return pgAddMessage(chatId, messageId, role, content);
  return sqliteAddMessage(chatId, messageId, role, content);
}

export async function getMessage(id: string): Promise<Message | null> {
  if (isVercel) return pgGetMessage(id);
  return sqliteGetMessage(id);
}

export async function getMessages(chatId: string): Promise<Message[]> {
  if (isVercel) return pgGetMessages(chatId);
  return sqliteGetMessages(chatId);
}

export async function deleteMessage(id: string): Promise<boolean> {
  if (isVercel) return pgDeleteMessage(id);
  return sqliteDeleteMessage(id);
}
