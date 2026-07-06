import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { CREATE_TABLES_SQL } from './schema';
import { dbLogger } from '../utils/logger';

const DB_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DB_DIR, 'conversations.db');

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    // 确保目录存在
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    // 创建数据库连接
    db = new Database(DB_PATH, {
      verbose: process.env.NODE_ENV === 'development'
        ? (sql: string) => dbLogger.debug(`SQL: ${sql}`)
        : undefined
    });

    // 启用 WAL 模式
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    // 创建表
    db.exec(CREATE_TABLES_SQL);

    dbLogger.info(`Database initialized at: ${DB_PATH}`);
  }

  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    dbLogger.info('Database connection closed');
  }
}

// 辅助函数：生成 UUID
export function generateId(): string {
  const { v4: uuidv4 } = require('uuid') as any;
  return uuidv4();
}

// 辅助函数：获取当前时间 ISO 字符串
export function getCurrentTimestamp(): string {
  return new Date().toISOString();
}
