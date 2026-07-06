import fs from 'fs';
import path from 'path';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { kimiLogger } from '../utils/logger';

interface KimiSessionIndex {
  sessionId: string;
  sessionDir: string;
  workDir: string;
}

interface KimiSessionState {
  createdAt: string;
  updatedAt: string;
  title: string;
  isCustomTitle: boolean;
  agents: {
    [key: string]: {
      homedir: string;
      type: string;
      parentAgentId: string | null;
    };
  };
  custom: {
    owner: string;
    agentId: string;
    sessionKind: string;
    createdBy: string;
    stableSessionKey: string;
    conversationKey: string;
    traceId: string;
    workTag: string;
    workspacePath: string;
  };
  lastPrompt: string;
}

export class KimiAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  /**
   * Kimi 数据目录结构：
   * ~/.kimi-desktop/
   *   └── daimon-share/
   *       └── daimon/
   *           └── runtime/
   *               └── kimi-code/
   *                   └── home/
   *                       ├── session_index.jsonl  ← 会话索引
   *                       └── sessions/            ← 会话数据
   *                           └── {workspace}/
   *                               └── {session_id}/
   *                                   ├── state.json
   *                                   └── agents/main/wire.jsonl
   */
  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for KimiAdapter');
    }

    const rootPath = config.filePath;

    // 检查路径是否存在
    if (!fs.existsSync(rootPath)) {
      throw new Error(`Path does not exist: ${rootPath}`);
    }

    // 查找 Kimi 数据目录
    const kimiHomePath = this.findKimiHome(rootPath);
    if (!kimiHomePath) {
      throw new Error(`Kimi data directory not found in: ${rootPath}`);
    }

    return this.fetchFromKimiHome(kimiHomePath, config, since, until);
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) {
      return false;
    }

    if (!fs.existsSync(config.filePath)) {
      return false;
    }

    const kimiHomePath = this.findKimiHome(config.filePath);
    if (!kimiHomePath) {
      return false;
    }

    // 检查今日是否有更新的会话
    const indexPath = path.join(kimiHomePath, 'session_index.jsonl');
    if (!fs.existsSync(indexPath)) {
      return false;
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    try {
      const indexContent = fs.readFileSync(indexPath, 'utf-8');
      const sessionIndices = indexContent
        .split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line));

      for (const sessionIndex of sessionIndices) {
        const statePath = path.join(sessionIndex.sessionDir, 'state.json');
        if (fs.existsSync(statePath)) {
          const state = JSON.parse(fs.readFileSync(statePath, 'utf-8'));
          const updatedAt = new Date(state.updatedAt);
          if (updatedAt >= todayStart) {
            return true;
          }
        }
      }
    } catch {
      return false;
    }

    return false;
  }

  /**
   * 查找 Kimi 数据目录
   */
  private findKimiHome(rootPath: string): string | null {
    const possiblePaths = [
      path.join(rootPath, 'daimon-share', 'daimon', 'runtime', 'kimi-code', 'home'),
      path.join(rootPath, 'runtime', 'kimi-code', 'home'),
      path.join(rootPath, 'kimi-code', 'home'),
      path.join(rootPath, 'home'),
    ];

    for (const homePath of possiblePaths) {
      if (fs.existsSync(homePath) && fs.existsSync(path.join(homePath, 'sessions'))) {
        return homePath;
      }
    }

    return null;
  }

  /**
   * 从 Kimi 数据目录读取对话数据
   */
  private async fetchFromKimiHome(
    kimiHomePath: string,
    config: SourceConfig,
    since: Date,
    until: Date
  ): Promise<RawData> {
    kimiLogger.info(`Reading Kimi data from: ${kimiHomePath}`);
    kimiLogger.info(`Time range: ${since.toISOString()} ~ ${until.toISOString()}`);

    // 读取会话索引
    const indexPath = path.join(kimiHomePath, 'session_index.jsonl');
    if (!fs.existsSync(indexPath)) {
      return {
        platform: config.platform,
        contentType: 'json',
        raw: {
          sessions: [],
          totalSessions: 0,
          message: 'Session index not found'
        },
        sourceId: config.id,
        capturedAt: new Date()
      };
    }

    const indexContent = fs.readFileSync(indexPath, 'utf-8');
    const sessionIndices: KimiSessionIndex[] = indexContent
      .split('\n')
      .filter(line => line.trim())
      .map(line => JSON.parse(line));

    kimiLogger.info(`Found ${sessionIndices.length} sessions in index`);

    // 收集所有会话数据
    const allSessionsData = [];

    for (const sessionIndex of sessionIndices) {
      const sessionData = this.readSessionData(sessionIndex, since, until);
      if (sessionData) {
        allSessionsData.push(sessionData);
      }
    }

    kimiLogger.info(`Collected data from ${allSessionsData.length} sessions`);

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
  }

  /**
   * 读取单个会话的数据
   */
  private readSessionData(
    sessionIndex: KimiSessionIndex,
    since: Date,
    until: Date
  ): any | null {
    const { sessionId, sessionDir } = sessionIndex;

    // 读取会话状态
    const statePath = path.join(sessionDir, 'state.json');
    if (!fs.existsSync(statePath)) {
      return null;
    }

    const state: KimiSessionState = JSON.parse(fs.readFileSync(statePath, 'utf-8'));

    // 检查时间范围
    const updatedAt = new Date(state.updatedAt);
    if (updatedAt < since || updatedAt > until) {
      return null;
    }

    // 读取 wire.jsonl 文件
    const mainAgent = state.agents?.main;
    if (!mainAgent) {
      return null;
    }

    const wirePath = path.join(mainAgent.homedir, 'wire.jsonl');
    if (!fs.existsSync(wirePath)) {
      return null;
    }

    const wireContent = fs.readFileSync(wirePath, 'utf-8');
    const wireLines = wireContent.split('\n').filter(line => line.trim());

    return {
      sessionId,
      state,
      wireLines
    };
  }
}
