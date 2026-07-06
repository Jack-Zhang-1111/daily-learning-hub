// 统一消息模型
export interface UnifiedMessage {
  sourceId: string;
  platform: string;
  sessionId: string;
  timestamp: Date;
  role: 'user' | 'assistant';
  content: string;
  metadata: {
    model: string;
    sourceType: 'local_file' | 'clipboard';
    rawSize?: number;
  };
}

// 支持的平台类型
export type Platform = 'trae-solo' | 'workbuddy' | 'other';

// 数据源配置
export interface SourceConfig {
  id: string;
  name: string;
  platform: string;
  type: 'local_file' | 'clipboard';
  filePath?: string;
  fileFormat?: 'json' | 'sqlite' | 'text' | 'auto';
  enabled: boolean;
  tags?: string[];
  status: 'active' | 'error' | 'paused';
}

// 全局应用设置
export interface AppSettings {
  outputDir: string;
  llmApiKey: string;
  llmBaseURL: string;
  llmModel: string;
}

// QA 对
export interface QAPair {
  question: string;
  answer: string;
  sourcePlatform: string;
  sourceTime: string;
  domain: string[];
  importance: 'high' | 'medium' | 'low';
}

// 知识片段
export interface KnowledgeFragment {
  id: string;
  content: string;
  domain: string[];
  sourceMessageIds: string[];
  embedding?: number[];
}

// 采集适配器接口
export interface CollectionAdapter {
  adapterType: 'logfile' | 'clipboard';
  fetchRaw(config: SourceConfig, since: Date, until: Date): Promise<RawData>;
  healthCheck(config: SourceConfig): Promise<boolean>;
}

// 原始数据
export interface RawData {
  platform: string;
  contentType: 'json' | 'text' | 'sqlite_rows';
  raw: any;
  sourceId: string;
  capturedAt: Date;
}

// 平台解析器接口
export interface PlatformParser {
  readonly platform: string;
  parse(raw: RawData): UnifiedMessage[];
  readonly supportedContentTypes: string[];
}

// 处理层步骤
export type ProcessingStep = 
  | 'clean'
  | 'split'
  | 'classify'
  | 'extract'
  | 'deduplicate';

// 输出格式
export type OutputFormat = 'word' | 'markdown' | 'html' | 'pdf';

// API 响应
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// 处理进度
export interface ProcessingProgress {
  step: ProcessingStep;
  progress: number;
  total: number;
  message: string;
}
