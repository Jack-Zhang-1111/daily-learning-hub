import path from 'path';
import Database from 'better-sqlite3';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { zcodeLogger } from '../utils/logger';

interface ZCodeSession {
  id: string;
  project_id: string;
  workspace_id: string;
  title: string;
  directory: string;
  model: string;
  time_created: number;
  time_updated: number;
}

interface ZCodeMessage {
  id: string;
  session_id: string;
  time_created: number;
  data: string; // JSON string
}

interface ZCodePart {
  id: string;
  message_id: string;
  session_id: string;
  time_created: number;
  data: string; // JSON string
}

export class ZCodeAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  /**
   * ZCode 数据目录结构：
   * ~/.zcode/
   *   └── cli/
   *       └── db/
   *           └── db.sqlite       ← SQLite 数据库
   *
   * 数据库表结构：
   * - session: 会话信息
   * - message: 消息记录
   * - part: 消息部分内容
   */
  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for ZCodeAdapter');
    }

    const rootPath = config.filePath;

    // 检查路径是否存在
    const fs = require('fs');
    if (!fs.existsSync(rootPath)) {
      throw new Error(`Path does not exist: ${rootPath}`);
    }

    // 查找数据库文件
    const dbPath = this.findDatabase(rootPath);
    if (!dbPath) {
      throw new Error(`ZCode database not found in: ${rootPath}`);
    }

    return this.fetchFromDatabase(dbPath, config, since, until);
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) {
      return false;
    }

    const fs = require('fs');
    if (!fs.existsSync(config.filePath)) {
      return false;
    }

    const dbPath = this.findDatabase(config.filePath);
    if (!dbPath) {
      return false;
    }

    // 检查今日是否有更新的会话
    const db = new Database(dbPath, { readonly: true });
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayMs = todayStart.getTime();
      
      const result = db.prepare(
        'SELECT COUNT(*) as count FROM session WHERE time_updated >= ?'
      ).get(todayMs) as { count: number };
      
      return result.count > 0;
    } finally {
      db.close();
    }
  }

  /**
   * 查找 ZCode 数据库文件
   */
  private findDatabase(rootPath: string): string | null {
    const fs = require('fs');
    const possiblePaths = [
      path.join(rootPath, 'cli', 'db', 'db.sqlite'),
      path.join(rootPath, 'db', 'db.sqlite'),
      path.join(rootPath, 'db.sqlite'),
    ];

    for (const dbPath of possiblePaths) {
      if (fs.existsSync(dbPath)) {
        return dbPath;
      }
    }

    return null;
  }

  /**
   * 从数据库读取对话数据
   */
  private async fetchFromDatabase(
    dbPath: string,
    config: SourceConfig,
    since: Date,
    until: Date
  ): Promise<RawData> {
    zcodeLogger.info(`Reading ZCode database: ${dbPath}`);
    zcodeLogger.info(`Time range: ${since.toISOString()} ~ ${until.toISOString()}`);

    const db = new Database(dbPath, { readonly: true });

    try {
      // 转换时间为毫秒时间戳
      const sinceMs = since.getTime();
      const untilMs = until.getTime();

      // 查询时间范围内的会话
      const sessions = db.prepare(`
        SELECT * FROM session 
        WHERE time_updated >= ? AND time_created <= ?
        ORDER BY time_updated DESC
      `).all(sinceMs, untilMs) as ZCodeSession[];

      zcodeLogger.info(`Found ${sessions.length} sessions in time range`);

      if (sessions.length === 0) {
        return {
          platform: config.platform,
          contentType: 'json',
          raw: {
            sessions: [],
            totalSessions: 0,
            message: '没有找到指定时间范围内的对话记录'
          },
          sourceId: config.id,
          capturedAt: new Date()
        };
      }

      // 收集所有会话的数据
      const allSessionsData = [];

      for (const session of sessions) {
        // 查询会话的消息
        const messages = db.prepare(`
          SELECT * FROM message 
          WHERE session_id = ? AND time_created >= ? AND time_created <= ?
          ORDER BY time_created ASC
        `).all(session.id, sinceMs, untilMs) as ZCodeMessage[];

        if (messages.length === 0) continue;

        // 查询消息的部分内容
        const messageIds = messages.map(m => m.id);
        const placeholders = messageIds.map(() => '?').join(',');
        const parts = db.prepare(`
          SELECT * FROM part 
          WHERE message_id IN (${placeholders})
          ORDER BY time_created ASC
        `).all(...messageIds) as ZCodePart[];

        // 按 message_id 分组 parts
        const partsByMessage = new Map<string, ZCodePart[]>();
        for (const part of parts) {
          if (!partsByMessage.has(part.message_id)) {
            partsByMessage.set(part.message_id, []);
          }
          partsByMessage.get(part.message_id)!.push(part);
        }

        allSessionsData.push({
          session,
          messages,
          partsByMessage
        });
      }

      zcodeLogger.info(`Collected data from ${allSessionsData.length} sessions`);

      return {
        platform: config.platform,
        contentType: 'json',
        raw: {
          sessions: allSessionsData,
          totalSessions: allSessionsData.length
        },
        sourceId: config.id,
        capturedAt: new Date()
      };
    } finally {
      db.close();
    }
  }
}
