import fs from 'fs';
import path from 'path';

// ─── 日志级别 ────────────────────────────────────────
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

// ─── 日志级别名称映射 ──────────────────────────────────
const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
};

// ─── ANSI 颜色 ────────────────────────────────────────
const COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '\x1b[36m',  // cyan
  [LogLevel.INFO]: '\x1b[32m',   // green
  [LogLevel.WARN]: '\x1b[33m',   // yellow
  [LogLevel.ERROR]: '\x1b[31m',  // red
};
const RESET = '\x1b[0m';
const BRIGHT = '\x1b[1m';
const DIM = '\x1b[2m';

// ─── 配置 ──────────────────────────────────────────────
const LOG_DIR = process.env.LOG_DIR || path.resolve(__dirname, '../../data/logs');
const CONSOLE_LEVEL = parseLevel(process.env.LOG_LEVEL || (process.env.NODE_ENV === 'development' ? 'DEBUG' : 'INFO'));
const FILE_LEVEL = parseLevel(process.env.LOG_FILE_LEVEL || 'INFO');
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILES = 7; // 保留7天日志

function parseLevel(val: string): LogLevel {
  const upper = val.toUpperCase();
  if (upper === 'DEBUG') return LogLevel.DEBUG;
  if (upper === 'WARN' || upper === 'WARNING') return LogLevel.WARN;
  if (upper === 'ERROR') return LogLevel.ERROR;
  return LogLevel.INFO;
}

// ─── 格式化 ──────────────────────────────────────────────
function formatTimestamp(): string {
  return new Date().toISOString();
}

function formatConsoleLine(level: LogLevel, module: string, message: string): string {
  const ts = formatTimestamp();
  const levelName = LEVEL_NAMES[level];
  const color = COLORS[level];
  const tag = module ? `[${module}]` : '';
  return `${DIM}${ts}${RESET} ${color}${BRIGHT}${levelName}${RESET} ${DIM}${tag}${RESET} ${message}`;
}

function formatFileLine(level: LogLevel, module: string, message: string): string {
  const ts = formatTimestamp();
  const levelName = LEVEL_NAMES[level];
  const tag = module ? `[${module}]` : '';
  return `${ts} ${levelName} ${tag} ${message}`;
}

// ─── 文件日志管理 ──────────────────────────────────────────
class FileLogWriter {
  private currentFile: string = '';
  private currentSize: number = 0;
  private writeStream: fs.WriteStream | null = null;

  constructor() {
    this.ensureLogDir();
    this.openCurrentFile();
  }

  private ensureLogDir(): void {
    if (!fs.existsSync(LOG_DIR)) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
    }
  }

  private getTodayFile(): string {
    const date = new Date().toISOString().split('T')[0];
    return path.join(LOG_DIR, `app-${date}.log`);
  }

  private openCurrentFile(): void {
    const file = this.getTodayFile();
    if (file !== this.currentFile) {
      if (this.writeStream) {
        this.writeStream.end();
      }
      this.currentFile = file;
      this.currentSize = fs.existsSync(file) ? fs.statSync(file).size : 0;
      this.writeStream = fs.createWriteStream(file, { flags: 'a' });
      this.cleanOldFiles();
    }
  }

  private cleanOldFiles(): void {
    try {
      const files = fs.readdirSync(LOG_DIR)
        .filter(f => f.startsWith('app-') && f.endsWith('.log'))
        .sort();

      while (files.length > MAX_FILES) {
        const oldest = files.shift()!;
        fs.unlinkSync(path.join(LOG_DIR, oldest));
      }
    } catch {
      // 清理失败不影响主流程
    }
  }

  write(line: string): void {
    this.openCurrentFile();

    // 检查文件大小，超过阈值时重命名并创建新文件
    if (this.currentSize > MAX_FILE_SIZE) {
      const backup = this.currentFile.replace('.log', `-${Date.now()}.log`);
      try {
        if (this.writeStream) this.writeStream.end();
        fs.renameSync(this.currentFile, backup);
        this.currentFile = this.getTodayFile();
        this.currentSize = 0;
        this.writeStream = fs.createWriteStream(this.currentFile, { flags: 'a' });
      } catch {
        // 重命名失败，继续写入当前文件
      }
    }

    if (this.writeStream) {
      this.writeStream.write(line + '\n');
      this.currentSize += line.length + 1;
    }
  }

  close(): void {
    if (this.writeStream) {
      this.writeStream.end();
      this.writeStream = null;
    }
  }
}

// ─── Logger 类 ──────────────────────────────────────────────
class Logger {
  private module: string;
  private static fileWriter: FileLogWriter | null = null;
  private static initialized = false;

  constructor(module: string) {
    this.module = module;
    if (!Logger.initialized) {
      Logger.fileWriter = new FileLogWriter();
      Logger.initialized = true;
    }
  }

  /** 创建子 logger（带模块标签） */
  child(subModule: string): Logger {
    return new Logger(subModule);
  }

  debug(message: string, ...args: any[]): void {
    this.log(LogLevel.DEBUG, message, args);
  }

  info(message: string, ...args: any[]): void {
    this.log(LogLevel.INFO, message, args);
  }

  warn(message: string, ...args: any[]): void {
    this.log(LogLevel.WARN, message, args);
  }

  error(message: string, ...args: any[]): void {
    this.log(LogLevel.ERROR, message, args);
  }

  private log(level: LogLevel, message: string, args: any[]): void {
    const formattedMessage = args.length > 0
      ? `${message} ${args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')}`
      : message;

    // 控制台输出
    if (level >= CONSOLE_LEVEL) {
      const consoleLine = formatConsoleLine(level, this.module, formattedMessage);
      if (level >= LogLevel.ERROR) {
        console.error(consoleLine);
      } else if (level >= LogLevel.WARN) {
        console.warn(consoleLine);
      } else {
        console.log(consoleLine);
      }
    }

    // 文件输出
    if (level >= FILE_LEVEL && Logger.fileWriter) {
      const fileLine = formatFileLine(level, this.module, formattedMessage);
      Logger.fileWriter.write(fileLine);
    }
  }

  /** 关闭文件日志写入器 */
  static close(): void {
    if (Logger.fileWriter) {
      Logger.fileWriter.close();
      Logger.fileWriter = null;
      Logger.initialized = false;
    }
  }
}

// ─── 导出预定义 Logger 实例 ──────────────────────────────────
export const logger = new Logger('App');
export const dbLogger = new Logger('DB');
export const pipelineLogger = new Logger('Pipeline');
export const collectLogger = new Logger('Collect');
export const generateLogger = new Logger('Generate');
export const sourceLogger = new Logger('Source');
export const settingsLogger = new Logger('Settings');

// 适配器 Logger
export const logFileAdapterLogger = new Logger('LogFileAdapter');
export const workBuddyLogger = new Logger('WorkBuddy');
export const zcodeLogger = new Logger('ZCode');
export const kimiLogger = new Logger('Kimi');
export const openCodeLogger = new Logger('OpenCode');
export const doubaoLogger = new Logger('Doubao');

// 处理器 Logger
export const cleanerLogger = new Logger('Cleaner');
export const splitterLogger = new Logger('Splitter');
export const classifierLogger = new Logger('Classifier');
export const extractorLogger = new Logger('Extractor');
export const classifyExtractLogger = new Logger('ClassifyExtract');
export const deduplicatorLogger = new Logger('Deduplicator');

// 输出层 Logger
export const qaGeneratorLogger = new Logger('QAGenerator');
export const wordRendererLogger = new Logger('WordRenderer');

// 服务层 Logger
export const cacheLogger = new Logger('Cache');
export const embeddingsLogger = new Logger('Embeddings');

// 请求日志 Logger
export const httpLogger = new Logger('HTTP');

export { Logger };
