import fs from 'fs';
import path from 'path';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { Level } from 'level';
import { doubaoLogger } from '../utils/logger';

export class DoubaoAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for DoubaoAdapter');
    }

    const rootPath = config.filePath;

    if (!fs.existsSync(rootPath)) {
      throw new Error(`Path does not exist: ${rootPath}`);
    }

    const levelDbDir = this.findChatDatabase(rootPath);
    if (!levelDbDir) {
      return this.createEmptyResult(config, '未找到豆包对话数据库。请确认路径指向 IndexedDB 目录。');
    }

    return this.readFromLevelDB(levelDbDir, config, since, until);
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) return false;
    if (!fs.existsSync(config.filePath)) return false;
    const levelDbDir = this.findChatDatabase(config.filePath);
    if (!levelDbDir) return false;

    // 检查目录中是否有今天被修改过的文件
    return this.hasTodayModifications(levelDbDir);
  }

  /**
   * 检查目录中是否有今天被修改过的文件
   */
  private hasTodayModifications(dirPath: string): boolean {
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).getTime();
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime();

      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        try {
          const fullPath = path.join(dirPath, entry.name);
          const stat = entry.isDirectory()
            ? fs.statSync(fullPath)  // 目录本身没 mtime 传播，递归查
            : fs.statSync(fullPath);

          if (!entry.isDirectory()) {
            if (stat.mtimeMs >= todayStart && stat.mtimeMs <= todayEnd) {
              return true;
            }
          } else {
            // 递归检查子目录
            if (this.hasTodayModifications(fullPath)) {
              return true;
            }
          }
        } catch {
          continue;
        }
      }
    } catch {
      return false;
    }
    return false;
  }

  private findChatDatabase(rootPath: string): string | null {
    // 标准路径: {rootPath}/User Data/Default/IndexedDB/chrome_doubao-chat_0.indexeddb.leveldb
    const possiblePaths = [
      path.join(rootPath, 'User Data', 'Default', 'IndexedDB', 'chrome_doubao-chat_0.indexeddb.leveldb'),
      path.join(rootPath, 'Default', 'IndexedDB', 'chrome_doubao-chat_0.indexeddb.leveldb'),
      path.join(rootPath, 'IndexedDB', 'chrome_doubao-chat_0.indexeddb.leveldb'),
      path.join(rootPath, 'chrome_doubao-chat_0.indexeddb.leveldb'),
    ];

    for (const dbPath of possiblePaths) {
      if (fs.existsSync(dbPath) && fs.existsSync(path.join(dbPath, 'CURRENT'))) {
        return dbPath;
      }
    }

    // 兜底：递归查找包含 CURRENT 文件的 .leveldb 目录
    return this.findLevelDbRecursive(rootPath);
  }

  private findLevelDbRecursive(dir: string, depth: number = 0): string | null {
    if (depth > 4) return null;

    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.name.endsWith('.leveldb') && fs.existsSync(path.join(fullPath, 'CURRENT'))) {
          return fullPath;
        }
        const found = this.findLevelDbRecursive(fullPath, depth + 1);
        if (found) return found;
      }
    } catch {
      // 忽略无权限目录
    }
    return null;
  }

  private async readFromLevelDB(
    dbDir: string,
    config: SourceConfig,
    since: Date,
    until: Date
  ): Promise<RawData> {
    const sinceMs = since.getTime();
    const untilMs = until.getTime();

    let db: Level<string, string> | null = null;
    const extractedSessions: ExtractedSession[] = [];

    try {
      db = new Level(dbDir, { valueEncoding: 'utf8' });

      // 遍历所有键值对
      for await (const [key, value] of db.iterator()) {
        try {
          const parsed = this.tryParseValue(key, value);
          if (parsed && this.isInTimeRange(parsed.timestamp, sinceMs, untilMs)) {
            this.addToSessions(extractedSessions, parsed);
          }
        } catch {
          // 忽略解析失败的条目
        }
      }

      if (extractedSessions.length === 0) {
        return this.createEmptyResult(config, '在时间范围内未提取到对话内容');
      }

      return {
        platform: config.platform,
        contentType: 'json',
        raw: {
          sessions: extractedSessions.map(s => ({
            sessionId: s.sessionId,
            title: s.title,
            messages: s.messages
          })),
          totalSessions: extractedSessions.length,
          message: `从 LevelDB 成功提取 ${extractedSessions.length} 个会话`
        },
        sourceId: config.id,
        capturedAt: new Date()
      };
    } catch (error) {
      doubaoLogger.error('LevelDB 读取失败:', error);
      return this.createEmptyResult(config, `读取失败: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (db) {
        try { await db.close(); } catch {}
      }
    }
  }

  private tryParseValue(key: string, value: string): ParsedEntry | null {
    // 尝试解析 JSON
    let data: any;
    try {
      data = JSON.parse(value);
    } catch {
      // 不是 JSON，尝试从 key 中提取信息
      return this.parseFromKey(key, value);
    }

    // 常见的豆包/字节跳动数据结构
    if (data && typeof data === 'object') {
      // 结构 1: { role: 'user'|'assistant', content: '...', ... }
      if (data.role && data.content) {
        return {
          sessionId: this.extractSessionId(key, data),
          role: data.role,
          content: data.content,
          timestamp: data.timestamp || data.time || data.create_time || Date.now(),
          title: data.title || data.session_title || '豆包对话'
        };
      }

      // 结构 2: { messages: [...] }
      if (Array.isArray(data.messages)) {
        return {
          sessionId: this.extractSessionId(key, data),
          role: 'system',
          content: JSON.stringify(data),
          timestamp: data.timestamp || Date.now(),
          title: data.title || '豆包对话'
        };
      }

      // 结构 3: 嵌套在 data 字段中
      if (data.data && typeof data.data === 'object') {
        return this.tryParseValue(key, JSON.stringify(data.data));
      }
    }

    return null;
  }

  private parseFromKey(key: string, value: string): ParsedEntry | null {
    // 从 key 中提取会话 ID 和时间信息
    // LevelDB key 通常格式: \x00\x01session_id\x00message_id
    const sessionIdMatch = key.match(/[a-f0-9]{8,}/);
    const sessionId = sessionIdMatch ? sessionIdMatch[0] : `session_${key.slice(0, 8)}`;

    return {
      sessionId,
      role: 'unknown',
      content: value.slice(0, 2000),
      timestamp: Date.now(),
      title: '豆包对话'
    };
  }

  private extractSessionId(key: string, data: any): string {
    return data.session_id || data.sessionId || data.conversation_id || data.conversationId ||
           key.match(/[a-f0-9]{8,}/)?.[0] || `session_${Date.now()}`;
  }

  private isInTimeRange(timestamp: number, since: number, until: number): boolean {
    // 处理秒/毫秒时间戳
    const ts = timestamp > 1e12 ? timestamp : timestamp * 1000;
    return ts >= since && ts <= until;
  }

  private addToSessions(sessions: ExtractedSession[], entry: ParsedEntry): void {
    let session = sessions.find(s => s.sessionId === entry.sessionId);
    if (!session) {
      session = {
        sessionId: entry.sessionId,
        title: entry.title,
        messages: []
      };
      sessions.push(session);
    }
    session.messages.push({
      role: entry.role,
      content: entry.content,
      timestamp: entry.timestamp
    });
  }

  private createEmptyResult(config: SourceConfig, message: string): RawData {
    return {
      platform: config.platform,
      contentType: 'json',
      raw: { sessions: [], totalSessions: 0, message },
      sourceId: config.id,
      capturedAt: new Date()
    };
  }
}

interface ParsedEntry {
  sessionId: string;
  role: string;
  content: string;
  timestamp: number;
  title: string;
}

interface ExtractedSession {
  sessionId: string;
  title: string;
  messages: Array<{
    role: string;
    content: string;
    timestamp: number;
  }>;
}