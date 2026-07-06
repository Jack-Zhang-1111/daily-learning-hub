import path from 'path';
import fs from 'fs';
import Database from 'better-sqlite3';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { openCodeLogger } from '../utils/logger';

interface OpenCodeSession {
  id: string;
  project_id: string;
  title: string;
  agent: string;
  model: string;
  cost: number;
  tokens_input: number;
  tokens_output: number;
  time_created: number;
  time_updated: number;
}

interface OpenCodeMessage {
  id: string;
  session_id: string;
  time_created: number;
  time_updated: number;
  data: string;
}

interface OpenCodePart {
  id: string;
  message_id: string;
  session_id: string;
  time_created: number;
  time_updated: number;
  data: string;
}

export class OpenCodeAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for OpenCodeAdapter');
    }

    const rootPath = config.filePath;

    if (!fs.existsSync(rootPath)) {
      throw new Error(`Path does not exist: ${rootPath}`);
    }

    const dbPath = this.findDatabase(rootPath);
    if (!dbPath) {
      throw new Error(`OpenCode database not found in: ${rootPath}\n请确认路径指向 OpenCode 数据目录（如 ~/.local/share/opencode）`);
    }

    openCodeLogger.info(`Reading OpenCode database: ${dbPath} (${since.toISOString()} ~ ${until.toISOString()})`);
    return this.fetchFromDatabase(dbPath, config, since, until);
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) return false;
    if (!fs.existsSync(config.filePath)) return false;
    const dbPath = this.findDatabase(config.filePath);
    return dbPath !== null;
  }

  /**
   * 查找 opencode.db 文件
   * 支持用户直接指向数据目录，或指向 db 文件本身
   */
  private findDatabase(rootPath: string): string | null {
    const possiblePaths = [
      path.join(rootPath, 'opencode.db'),
      // 用户可能指向了 db 文件本身
      rootPath.endsWith('opencode.db') ? rootPath : '',
      // 备选路径
      path.join(rootPath, 'data', 'opencode.db'),
    ].filter(Boolean);

    for (const dbPath of possiblePaths) {
      if (fs.existsSync(dbPath)) {
        return dbPath;
      }
    }

    return null;
  }

  private async fetchFromDatabase(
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
        throw new Error(
          'OpenCode 数据库被锁定，请先关闭 OpenCode 应用再采集。\n' +
          '提示：OpenCode 运行时会独占锁定数据库，关闭后才能读取对话数据。'
        );
      }
      if (err.message && err.message.includes('Expected structure')) {
        throw new Error(
          'OpenCode 数据目录结构异常，可能是版本不兼容。\n' +
          '建议：检查 OpenCode 版本是否最新，或尝试更新数据目录。\n' +
          '原错误: ' + err.message
        );
      }
      throw err;
    }

    try {
      // WAL 模式兼容：确保能读取到最新数据
      db.pragma('journal_mode = WAL');

      const sinceMs = since.getTime();
      const untilMs = until.getTime();

      // 查询 session：时间范围改为查找在该时间段内有活动的 session
      // 使用 time_updated >= since AND time_created <= until
      // 这样能捕获跨天的 session（前一天创建、今天更新）
      const sessions = db.prepare(`
        SELECT * FROM session
        WHERE time_updated >= ? AND time_created <= ?
          AND time_archived IS NULL
        ORDER BY time_updated DESC
      `).all(sinceMs, untilMs) as OpenCodeSession[];

      if (sessions.length === 0) {
        openCodeLogger.warn('No sessions found in time range');
        return {
          platform: config.platform,
          contentType: 'json',
          raw: { sessions: [], totalSessions: 0, message: '没有找到指定时间范围内的对话记录' },
          sourceId: config.id,
          capturedAt: new Date()
        };
      }

      const allSessionsData = [];

      for (const session of sessions) {
        // 查询该 session 在时间范围内的消息
        const messages = db.prepare(`
          SELECT * FROM message
          WHERE session_id = ? AND time_created >= ? AND time_created <= ?
          ORDER BY time_created ASC
        `).all(session.id, sinceMs, untilMs) as OpenCodeMessage[];

        if (messages.length === 0) continue;

        // 批量查询这些消息的 parts
        const messageIds = messages.map(m => m.id);
        const placeholders = messageIds.map(() => '?').join(',');
        const parts = db.prepare(`
          SELECT * FROM part
          WHERE message_id IN (${placeholders})
          ORDER BY time_created ASC
        `).all(...messageIds) as OpenCodePart[];

        const partsByMessage = new Map<string, OpenCodePart[]>();
        for (const part of parts) {
          if (!partsByMessage.has(part.message_id)) {
            partsByMessage.set(part.message_id, []);
          }
          partsByMessage.get(part.message_id)!.push(part);
        }

        allSessionsData.push({ session, messages, partsByMessage });
      }

      openCodeLogger.info(`Collected ${allSessionsData.length} sessions with data`);
      return {
        platform: config.platform,
        contentType: 'json',
        raw: { sessions: allSessionsData, totalSessions: allSessionsData.length },
        sourceId: config.id,
        capturedAt: new Date()
      };
    } finally {
      db.close();
    }
  }
}
