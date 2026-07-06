import { UnifiedMessage, KnowledgeFragment } from '../types';
import { MessageSession } from './splitter';
import { v4 as uuidv4 } from 'uuid';
import { classifyExtractLogger } from '../utils/logger';
import { CacheService } from '../services/cache';

export interface ClassifyExtractResult {
  domains: string[];
  fragments: KnowledgeFragment[];
}

const VALID_DOMAINS = [
  '编程', '设计', '写作', '科研', '数学',
  '语言学习', '工具使用', '其他'
];

/**
 * 合并 Classifier + Extractor 为单次 LLM 调用
 * 每个会话只需 1 次 LLM，同时完成分类和抽取
 * 支持批量化：多个会话合并到 1 个 prompt
 */
export class ClassifyExtractor {
  private apiKey: string;
  private baseURL: string;
  private model: string;
  private cacheService: CacheService;

  constructor(apiKey: string, baseURL: string, model: string) {
    this.apiKey = apiKey;
    this.baseURL = baseURL;
    this.model = model;
    this.cacheService = new CacheService();
  }

  /**
   * 对多个会话并行执行合并的分类+抽取
   * concurrency 控制同时发的 LLM 请求数
   * batchSize 控制每个 prompt 包含多少会话
   */
  async classifyAndExtract(
    sessions: MessageSession[],
    concurrency = 5,
    batchSize = 1
  ): Promise<ClassifyExtractResult[]> {
    // 查缓存：先检查哪些会话已有结果
    const results: ClassifyExtractResult[] = new Array(sessions.length);
    const uncachedIndices: number[] = [];
    const uncachedSessions: MessageSession[] = [];
    let cacheHits = 0;

    for (let i = 0; i < sessions.length; i++) {
      const contentHash = this.cacheService.hashMessages(
        sessions[i].messages.map(m => m.content)
      );
      const cached = this.cacheService.getCachedResult(contentHash);
      if (cached) {
        // 缓存命中：用缓存结果，但更新 sourceMessageIds（消息 ID 可能变化）
        results[i] = {
          domains: cached.domains,
          fragments: cached.fragments.map(f => ({
            ...f,
            sourceMessageIds: sessions[i].messages.map(m => m.sessionId)
          }))
        };
        cacheHits++;
      } else {
        uncachedIndices.push(i);
        uncachedSessions.push(sessions[i]);
      }
    }

    if (cacheHits > 0) {
      classifyExtractLogger.info(`Cache hits: ${cacheHits}/${sessions.length} sessions, ${uncachedSessions.length} need LLM`);
    }

    // 对未命中缓存的会话执行 LLM
    if (uncachedSessions.length > 0) {
      // 构建批次组：每个组包含 batchSize 个会话
      const batchGroups: MessageSession[][] = [];
      for (let i = 0; i < uncachedSessions.length; i += batchSize) {
        batchGroups.push(uncachedSessions.slice(i, i + batchSize));
      }

      // 并发执行批次，用全局索引跟踪映射位置
      let globalUncachedIdx = 0;

      for (let i = 0; i < batchGroups.length; i += concurrency) {
        const concurrentBatches = batchGroups.slice(i, i + concurrency);
        const batchResults = await Promise.all(
          concurrentBatches.map(batch => this.processBatch(batch))
        );

        // 将结果映射回原位置 + 写入缓存
        for (const batchResult of batchResults) {
          for (const result of batchResult) {
            const originalIdx = uncachedIndices[globalUncachedIdx];
            results[originalIdx] = result;

            // 写入缓存
            const contentHash = this.cacheService.hashMessages(
              uncachedSessions[globalUncachedIdx].messages.map(m => m.content)
            );
            this.cacheService.setCachedResult(contentHash, result);

            globalUncachedIdx++;
          }
        }
      }
    }

    classifyExtractLogger.info(
      `Combined classify+extract: ${sessions.length} sessions (${cacheHits} cached) → ${results.reduce((sum, r) => sum + r.fragments.length, 0)} fragments`
    );

    return results;
  }

  /**
   * 处理一批会话（batchSize=1 时退化为单会话，>1 时批量化）
   */
  private async processBatch(sessions: MessageSession[]): Promise<ClassifyExtractResult[]> {
    // 尝试批量调用，失败则逐个回退
    if (sessions.length > 1) {
      try {
        return await this.batchCallLLM(sessions);
      } catch (error) {
        classifyExtractLogger.warn('Batch call failed, falling back to individual:', error);
        // 回退到逐个处理
        return await Promise.all(sessions.map(s => this.singleCallLLM(s)));
      }
    }
    // 单会话直接调用
    const result = await this.singleCallLLM(sessions[0]);
    return [result];
  }

  /**
   * 单会话合并调用
   */
  private async singleCallLLM(session: MessageSession): Promise<ClassifyExtractResult> {
    const conversation = this.prepareConversation(session);
    const prompt = `请对以下对话同时完成两件事：
1. 领域分类：从 [编程, 设计, 写作, 科研, 数学, 语言学习, 工具使用, 其他] 中选择（可多选）
2. 提取知识片段：具体的、可复用的知识点，过滤纯闲聊和寒暄

对话：
${conversation}

严格返回 JSON：
{
  "domains": ["编程","工具使用"],
  "fragments": [
    {"content": "知识片段内容", "importance": "high"},
    ...
  ]
}

只返回 JSON，不要其他内容。`;

    try {
      const response = await this.callLLM(prompt, 2000);
      return this.parseResponse(response, session);
    } catch (error) {
      classifyExtractLogger.error('Single classify+extract failed:', error);
      return { domains: ['其他'], fragments: [] };
    }
  }

  /**
   * 批量会话合并调用：多个会话放入 1 个 prompt
   */
  private async batchCallLLM(sessions: MessageSession[]): Promise<ClassifyExtractResult[]> {
    const sessionBlocks = sessions.map((s, i) =>
      `=== 会话 ${i + 1} ===\n${this.prepareConversation(s)}`
    ).join('\n\n');

    const prompt = `请对以下 ${sessions.length} 个对话分别完成两件事：
1. 领域分类：从 [编程, 设计, 写作, 科研, 数学, 语言学习, 工具使用, 其他] 中选择（可多选）
2. 提取知识片段：具体的、可复用的知识点，过滤纯闲聊和寒暄

${sessionBlocks}

严格返回 JSON 数组，长度必须等于 ${sessions.length}，顺序与上面会话一一对应：
[
  {
    "domains": ["编程","工具使用"],
    "fragments": [
      {"content": "知识片段内容", "importance": "high"},
      ...
    ]
  },
  ...
]

只返回 JSON，不要其他内容。`;

    const response = await this.callLLM(prompt, sessions.length * 2000);
    return this.parseBatchResponse(response, sessions);
  }

  private prepareConversation(session: MessageSession): string {
    return session.messages
      .map(msg => {
        const role = msg.role === 'user' ? '用户' : 'AI';
        // 截断过长消息以节省 token
        const content = msg.content.length > 500
          ? msg.content.substring(0, 500) + '...'
          : msg.content;
        return `${role}: ${content}`;
      })
      .join('\n\n');
  }

  private parseResponse(response: string, session: MessageSession): ClassifyExtractResult {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return { domains: ['其他'], fragments: [] };
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const domains = this.validateDomains(parsed.domains || []);
      const fragments = this.buildFragments(parsed.fragments || [], session, domains);

      return { domains, fragments };
    } catch (error) {
      classifyExtractLogger.error('Failed to parse combined response:', error);
      return { domains: ['其他'], fragments: [] };
    }
  }

  private parseBatchResponse(
    response: string,
    sessions: MessageSession[]
  ): ClassifyExtractResult[] {
    try {
      const jsonMatch = response.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        // 回退到逐个解析
        return sessions.map(() => ({ domains: ['其他'], fragments: [] }));
      }

      const items = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(items)) {
        throw new Error('Response is not a JSON array');
      }

      const results: ClassifyExtractResult[] = [];
      for (let i = 0; i < Math.min(items.length, sessions.length); i++) {
        const item = items[i];
        const session = sessions[i];
        const domains = this.validateDomains(item.domains || []);
        const fragments = this.buildFragments(item.fragments || [], session, domains);
        results.push({ domains, fragments });
      }

      // 如果 LLM 返回的数量不足，补空结果
      while (results.length < sessions.length) {
        results.push({ domains: ['其他'], fragments: [] });
      }

      return results;
    } catch (error) {
      classifyExtractLogger.error('Failed to parse batch response:', error);
      throw error; // 让上层回退到逐个处理
    }
  }

  private validateDomains(domains: string[]): string[] {
    const valid = domains
      .flatMap((d: string) => d.split(/[,，、\s]+/))
      .map((d: string) => d.trim())
      .filter((d: string) => VALID_DOMAINS.includes(d));
    return valid.length > 0 ? [...new Set(valid)] : ['其他'];
  }

  private buildFragments(
    rawFragments: any[],
    session: MessageSession,
    domains: string[]
  ): KnowledgeFragment[] {
    return rawFragments
      .filter((f: any) => f.content && f.content.trim().length > 0)
      .map((f: any) => ({
        id: uuidv4(),
        content: f.content,
        domain: domains,
        sourceMessageIds: session.messages.map(m => m.sessionId),
        embedding: undefined
      }));
  }

  private async callLLM(prompt: string, maxTokens: number): Promise<string> {
    const url = `${this.baseURL}/chat/completions`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: '你是一个知识分析助手，负责对对话同时进行领域分类和知识片段提取。始终返回合法 JSON。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: maxTokens
      })
    });

    if (!response.ok) {
      const errorData = await response.json() as any;
      throw new Error(`LLM API error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json() as any;
    return data.choices[0]?.message?.content || '';
  }
}
