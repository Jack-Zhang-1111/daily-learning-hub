import fs from 'fs';
import path from 'path';
import { CollectionAdapter, SourceConfig, RawData } from '../types';
import { workBuddyLogger } from '../utils/logger';

interface WorkBuddyTrace {
  trace: {
    traceId: string;
    name: string;
    workerPid: number;
    workerHostname: string;
    startedAt: string;
    endedAt: string;
    duration: number;
    status: string;
    spanCount: number;
    totalTokens: number;
    metadata: any;
    sessionId: string;
    agentName: string;
    modelInfo: {
      models: string[];
      totalInputTokens: number;
      totalOutputTokens: number;
      totalCachedTokens: number;
      lastCallInputTokens: number;
      callCount: number;
    };
  };
  spans: Array<{
    traceId: string;
    spanId: string;
    parentId: string | null;
    name: string;
    type: string;
    startedAt: string;
    endedAt: string;
    duration: number;
    status: string;
    error: string | null;
    toolInput?: string;
    toolOutput?: string;
  }>;
}

export class WorkBuddyAdapter implements CollectionAdapter {
  adapterType: 'logfile' = 'logfile';

  /**
   * WorkBuddy 数据目录结构：
   * ~/.workbuddy/traces/
   *   ├── {pid}/
   *   │   ├── trace_{id}.json
   *   │   └── ...
   *   └── ...
   *
   * 用户配置的 filePath 应直接指向 traces 目录（如 C:\Users\...\.workbuddy\traces）
   * 系统会扫描所有 PID 子目录中的 trace JSON 文件。
   */
  async fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData> {
    if (!config.filePath) {
      throw new Error('File path is required for WorkBuddyAdapter');
    }

    let tracesDir = config.filePath;

    // 检查路径是否存在
    if (!fs.existsSync(tracesDir)) {
      throw new Error(`Path does not exist: ${tracesDir}`);
    }

    const stat = fs.statSync(tracesDir);
    if (!stat.isDirectory()) {
      throw new Error(`Path is not a directory: ${tracesDir}`);
    }

    // 兼容：如果用户指向了 .workbuddy 根目录，自动追加 /traces
    const dirName = path.basename(tracesDir);
    if (dirName !== 'traces') {
      const candidate = path.join(tracesDir, 'traces');
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        tracesDir = candidate;
        workBuddyLogger.info(`Auto-detected traces subdirectory: ${tracesDir}`);
      }
    }

    return this.fetchFromTracesDir(tracesDir, config, since, until);
  }

  async healthCheck(config: SourceConfig): Promise<boolean> {
    if (!config.filePath) return false;

    let tracesDir = config.filePath;
    if (!fs.existsSync(tracesDir)) return false;

    const dirName = path.basename(tracesDir);
    if (dirName !== 'traces') {
      const candidate = path.join(tracesDir, 'traces');
      if (fs.existsSync(candidate)) tracesDir = candidate;
    }

    // 检查目录下是否有 PID 子目录
    try {
      const entries = fs.readdirSync(tracesDir, { withFileTypes: true });
      return entries.some(e => e.isDirectory() && /^\d+$/.test(e.name));
    } catch {
      return false;
    }
  }

  /**
   * 从 traces 目录扫描所有对话轨迹
   */
  private async fetchFromTracesDir(
    tracesDir: string,
    config: SourceConfig,
    since: Date,
    until: Date
  ): Promise<RawData> {
    workBuddyLogger.info(`Scanning traces directory: ${tracesDir}`);
    workBuddyLogger.info(`Time range: ${since.toISOString()} ~ ${until.toISOString()}`);

    // 扫描所有 PID 子目录
    let pidDirs: Array<{ pid: string; path: string }> = [];
    try {
      pidDirs = fs.readdirSync(tracesDir, { withFileTypes: true })
        .filter(d => d.isDirectory() && /^\d+$/.test(d.name))
        .map(d => ({
          pid: d.name,
          path: path.join(tracesDir, d.name)
        }));
    } catch (err) {
      throw new Error(`Failed to read traces directory: ${tracesDir}`);
    }

    if (pidDirs.length === 0) {
      workBuddyLogger.info('No PID directories found.');
      return this.emptyResult(config, '没有找到任何 PID 子目录');
    }

    workBuddyLogger.info(`Found ${pidDirs.length} PID directories`);

    // 收集所有符合条件的 trace 文件
    const allTraces: WorkBuddyTrace[] = [];
    const seenTraceIds = new Set<string>();  // traceId 去重

    for (const pidDir of pidDirs) {
      let traceFiles: string[] = [];
      try {
        traceFiles = fs.readdirSync(pidDir.path)
          .filter(f => f.endsWith('.json') && f.startsWith('trace_'))
          .map(f => path.join(pidDir.path, f));
      } catch {
        continue; // 跳过无法读取的目录
      }

      for (const traceFile of traceFiles) {
        try {
          // 用文件修改时间过滤（文件可能被多次更新）
          const fileStat = fs.statSync(traceFile);
          const fileMtime = fileStat.mtime;

          if (fileMtime < since || fileMtime > until) {
            continue; // 不在时间范围内
          }

          const content = fs.readFileSync(traceFile, 'utf-8');
          const trace: WorkBuddyTrace = JSON.parse(content);

          // 验证必要的字段
          if (!trace.trace || !trace.trace.traceId) {
            workBuddyLogger.warn(`Invalid trace file (no traceId): ${traceFile}`);
            continue;
          }

          // traceId 去重：同一个 traceId 只保留最新（文件修改时间最晚的）
          if (seenTraceIds.has(trace.trace.traceId)) {
            // 已存在，保留 mtime 更晚的（这里按遍历顺序，后来的覆盖先来的）
            // 移除旧版本，保留新版本
            const existingIdx = allTraces.findIndex(
              t => t.trace.traceId === trace.trace.traceId
            );
            if (existingIdx >= 0) {
              const existingFile = allTraces[existingIdx];
              // 比较 startedAt，保留更晚的
              if (trace.trace.startedAt > existingFile.trace.startedAt) {
                allTraces[existingIdx] = trace;
              }
            }
            continue;
          }

          seenTraceIds.add(trace.trace.traceId);
          allTraces.push(trace);
        } catch (error) {
          workBuddyLogger.warn(`Failed to parse trace file ${traceFile}:`, error);
        }
      }
    }

    workBuddyLogger.info(`Found ${allTraces.length} unique traces in time range`);

    if (allTraces.length === 0) {
      return this.emptyResult(config, '没有找到指定时间范围内的对话记录');
    }

    // 按时间排序
    allTraces.sort((a, b) =>
      new Date(a.trace.startedAt).getTime() - new Date(b.trace.startedAt).getTime()
    );

    return {
      platform: config.platform,
      contentType: 'json',
      raw: {
        traces: allTraces,
        totalTraces: allTraces.length
      },
      sourceId: config.id,
      capturedAt: new Date()
    };
  }

  /**
   * 返回空结果
   */
  private emptyResult(config: SourceConfig, message: string): RawData {
    return {
      platform: config.platform,
      contentType: 'json',
      raw: {
        traces: [],
        totalTraces: 0,
        message
      },
      sourceId: config.id,
      capturedAt: new Date()
    };
  }
}
