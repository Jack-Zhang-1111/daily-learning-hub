import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { OpenCodeAdapter } from './OpenCodeAdapter';
import { logFileAdapterLogger } from '../utils/logger';

/**
 * 通用文件日志适配器（fallback）
 * 
 * 自动检测数据源类型：
 * - 如果路径下有 opencode.db，委托给 OpenCodeAdapter
 * - 其他情况使用通用逻辑
 */
export class LogFileAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for LogFileAdapter');
    }

    const filePath = config.filePath;

    if (!fs.existsSync(filePath)) {
      throw new Error(`Path does not exist: ${filePath}`);
    }

    // 自动检测：如果是目录且包含 opencode.db，委托给 OpenCodeAdapter
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      const opencodeDb = path.join(filePath, 'opencode.db');
      if (fs.existsSync(opencodeDb)) {
        logFileAdapterLogger.info('Detected OpenCode database, delegating to OpenCodeAdapter');
        const adapter = new OpenCodeAdapter();
        return adapter.fetchRaw(config, since, until);
      }
    }

    // 如果指向的是 .db 文件
    if (filePath.endsWith('.db') || filePath.endsWith('.sqlite') || filePath.endsWith('.sqlite3')) {
      // 检测是否是 OpenCode 数据库
      if (this.isOpenCodeDatabase(filePath)) {
        logFileAdapterLogger.info('Detected OpenCode database file, delegating to OpenCodeAdapter');
        const adapter = new OpenCodeAdapter();
        return adapter.fetchRaw(config, since, until);
      }

      // 其他 SQLite 数据库：尝试通用查询
      return this.fetchFromGenericDb(filePath, config, since, until);
    }

    // JSON 文件
    if (filePath.endsWith('.json')) {
      return this.fetchFromJsonFile(filePath, config);
    }

    throw new Error(
      `不支持的文件格式: ${path.extname(filePath)}\n` +
      '支持的格式：.db（SQLite）、.json'
    );
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) return false;
    return fs.existsSync(config.filePath);
  }

  /**
   * 检测 SQLite 文件是否是 OpenCode 数据库
   */
  private isOpenCodeDatabase(dbPath: string): boolean {
    try {
      const db = new Database(dbPath, { readonly: true });
      try {
        const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='session'").get();
        return !!tables;
      } finally {
        db.close();
      }
    } catch {
      return false;
    }
  }

  /**
   * 通用 SQLite 数据库读取
   * 尝试查询常见的表结构
   */
  private async fetchFromGenericDb(
    dbPath: string,
    config: SourceConfig,
    since: Date,
    until: Date
  ): Promise<RawData> {
    let db: Database.Database;
    try {
      db = new Database(dbPath, { readonly: true });
    } catch (err: any) {
      if (err.message && (err.message.includes('BUSY') || err.message.includes('locked'))) {
        throw new Error('数据库被锁定，请关闭相关应用后再试。');
      }
      throw err;
    }

    try {
      // 尝试列出所有表
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all() as Array<{ name: string }>;

      const tableNames = tables.map(t => t.name);
      logFileAdapterLogger.info(`Tables in database: ${tableNames.join(', ')}`);

      // 返回空结果，提示用户选择正确的平台类型
      return {
        platform: config.platform,
        contentType: 'json',
        raw: {
          sessions: [],
          totalSessions: 0,
          message: `检测到数据库包含表: ${tableNames.join(', ')}。请选择正确的平台类型以获得更好的解析结果。`
        },
        sourceId: config.id,
        capturedAt: new Date()
      };
    } finally {
      db.close();
    }
  }

  /**
   * 从 JSON 文件读取
   */
  private async fetchFromJsonFile(filePath: string, config: SourceConfig): Promise<RawData> {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content);

      return {
        platform: config.platform,
        contentType: 'json',
        raw: data,
        sourceId: config.id,
        capturedAt: new Date()
      };
    } catch (err: any) {
      throw new Error(`无法解析 JSON 文件: ${err.message}`);
    }
  }
}
