export const CREATE_TABLES_SQL = `
  -- 数据源配置表
  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('local_file', 'clipboard')),
    file_path TEXT,
    file_format TEXT CHECK (file_format IN ('json', 'sqlite', 'text', 'auto')),
    enabled INTEGER NOT NULL DEFAULT 1,
    tags TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error', 'paused')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- 对话记录表
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    session_id TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    message_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (source_id) REFERENCES sources(id)
  );

  -- 消息表
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    session_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    model TEXT,
    source_type TEXT NOT NULL CHECK (source_type IN ('local_file', 'clipboard')),
    raw_size INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    FOREIGN KEY (source_id) REFERENCES sources(id)
  );

  -- 知识片段表
  CREATE TABLE IF NOT EXISTS knowledge_fragments (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    domains TEXT NOT NULL,
    source_message_ids TEXT NOT NULL,
    embedding BLOB,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- QA 对表
  CREATE TABLE IF NOT EXISTS qa_pairs (
    id TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    source_platform TEXT NOT NULL,
    source_time TEXT NOT NULL,
    domains TEXT NOT NULL,
    importance TEXT NOT NULL CHECK (importance IN ('high', 'medium', 'low')),
    fragment_ids TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- 全局设置表
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- 知识缓存表（增量生成，避免重复 LLM 调用）
  CREATE TABLE IF NOT EXISTS knowledge_cache (
    content_hash TEXT PRIMARY KEY,
    domains TEXT NOT NULL,
    fragments TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- 创建索引
  CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
  CREATE INDEX IF NOT EXISTS idx_messages_source_id ON messages(source_id);
  CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
  CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
  CREATE INDEX IF NOT EXISTS idx_qa_pairs_source_time ON qa_pairs(source_time);
`;
