import { PlatformParser, RawData, UnifiedMessage } from '../types';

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

interface WorkBuddyChatMessage {
  role: string;
  content: string | Array<{ type: string; text?: string }>;
}

interface WorkBuddyCompletionChoice {
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
  }>;
}

interface WorkBuddyRawData {
  traces: WorkBuddyTrace[];
  totalTraces: number;
}

export class WorkBuddyParser implements PlatformParser {
  readonly platform = 'workbuddy';
  readonly supportedContentTypes = ['json'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType !== 'json') {
      throw new Error(`Unsupported content type: ${raw.contentType}`);
    }

    const data = raw.raw as WorkBuddyRawData;
    // 用 Set 去重：避免同一条消息被多次提取
    const seenKeys = new Set<string>();
    const allMessages: UnifiedMessage[] = [];

    for (const trace of data.traces) {
      const messages = this.parseTrace(trace, raw.sourceId);
      for (const msg of messages) {
        // traceId + role + content hash → 唯一键
        const dedupKey = `${trace.trace.traceId}_${msg.role}_${this.hashContent(msg.content)}`;
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          allMessages.push(msg);
        }
      }
    }

    // 按时间排序
    allMessages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return allMessages;
  }

  /**
   * 解析单个 trace，从每个 generation span 提取一对 user/assistant 消息
   */
  private parseTrace(trace: WorkBuddyTrace, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];
    const model = trace.trace.modelInfo?.models?.[0] || 'auto';
    // sessionId 可能不存在（旧版本 trace），用 traceId 作为后备
    const sessionId = trace.trace.sessionId || trace.trace.traceId;

    for (const span of trace.spans) {
      if (span.type !== 'generation') continue;
      if (!span.toolInput) continue;

      const spanStartedAt = span.startedAt || trace.trace.startedAt;

      // ── 1. 从 toolInput 提取用户消息 ──
      // toolInput 是完整对话上下文的 JSON 数组
      // 提取最后一条 <user_query> 中的内容（当前轮次的用户提问）
      const userContent = this.extractUserQuery(span.toolInput);
      if (userContent) {
        messages.push({
          sourceId,
          platform: this.platform,
          sessionId,
          timestamp: new Date(spanStartedAt),
          role: 'user',
          content: userContent,
          metadata: {
            model,
            sourceType: 'local_file',
            rawSize: userContent.length
          }
        });
      }

      // ── 2. 从 toolOutput 提取 AI 回复 ──
      // toolOutput 是 OpenAI chat completion 格式的 JSON 字符串
      const assistantContent = this.extractAssistantReply(span.toolOutput);
      if (assistantContent) {
        // AI 回复时间用 span 结束时间
        const assistantTimestamp = span.endedAt || spanStartedAt;
        messages.push({
          sourceId,
          platform: this.platform,
          sessionId,
          timestamp: new Date(assistantTimestamp),
          role: 'assistant',
          content: assistantContent,
          metadata: {
            model,
            sourceType: 'local_file',
            rawSize: assistantContent.length
          }
        });
      }
    }

    return messages;
  }

  /**
   * 从 toolInput（完整对话上下文）中提取当前轮次的用户提问
   * 
   * toolInput 格式：JSON 字符串 → 消息数组
   * 每条消息的 content 可能包含 <user_query>...</user_query> 标签
   * 
   * 注意：系统提示中包含 "...denoted by the <user_query> tag." 这样的文本，
   * 其中的 <user_query> 没有对应的关闭标签，但可能与后续消息中的 </user_query> 
   * 被非贪婪正则错误匹配。因此需要取最后一个有效匹配并过滤系统提示文本。
   */
  private extractUserQuery(toolInput: string): string {
    try {
      const messages: WorkBuddyChatMessage[] = JSON.parse(toolInput);
      if (!Array.isArray(messages)) return '';

      // 从后往前找最后一条用户消息
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i];
        if (msg.role !== 'user') continue;

        const content = this.flattenContent(msg.content);
        const query = this.extractLastValidQuery(content);
        if (query) return query;
      }
    } catch {
      // JSON 解析失败，尝试正则直接从文本提取
      return this.extractLastValidQuery(toolInput);
    }
    return '';
  }

  /**
   * 从文本中提取最后一个有效的 <user_query> 内容
   * 使用 matchAll 获取所有配对，取最后一个，并过滤系统提示文本
   */
  private extractLastValidQuery(text: string): string {
    // 使用 matchAll 获取所有 <user_query>...</user_query> 配对
    const matches = [...text.matchAll(/<user_query>([\s\S]*?)<\/user_query>/g)];
    if (matches.length === 0) return '';

    // 从后往前找第一个有效匹配（非系统提示文本）
    for (let i = matches.length - 1; i >= 0; i--) {
      const captured = matches[i][1];
      if (this.isValidUserQuery(captured)) {
        return this.cleanContent(captured);
      }
    }

    return '';
  }

  /**
   * 判断提取的内容是否是有效的用户提问（而非系统提示文本）
   */
  private isValidUserQuery(content: string): boolean {
    if (!content || content.trim().length === 0) return false;
    
    // 系统提示的典型特征：
    // - 非常长的文本（> 50000 字符通常是嵌入的系统提示）
    // - 包含特定的系统提示开头
    // - 包含 "Here's what you're good at" 等 WorkBuddy 系统提示特征
    const systemMarkers = [
      'This conversation is powered by',
      'Your main goal is to follow',
      "Here's what you're good at",
      'When the user directly asks about you',
      '**IMPORTANT**: ".workbuddy" folder',
      'You have the local filesystem',
    ];

    // 长度检查：用户提问通常不会超过 50000 字符
    if (content.length > 50000) return false;

    // 系统提示特征检查
    for (const marker of systemMarkers) {
      if (content.includes(marker)) return false;
    }

    return true;
  }

  /**
   * 从 toolOutput 中提取 AI 的文本回复
   * 
   * toolOutput 格式：
   * [{"choices": [{"message": {"role": "assistant", "content": "回复文本"}}]}]
   */
  private extractAssistantReply(toolOutput: string | undefined): string {
    if (!toolOutput || toolOutput.trim() === '') return '';

    try {
      const parsed = JSON.parse(toolOutput);
      if (!Array.isArray(parsed) || parsed.length === 0) return '';

      const firstCompletion = parsed[0] as WorkBuddyCompletionChoice;
      if (!firstCompletion.choices || firstCompletion.choices.length === 0) return '';

      const message = firstCompletion.choices[0].message;
      if (message && message.content && message.content.trim().length > 0) {
        return this.cleanContent(message.content);
      }
    } catch {
      // JSON 解析失败，尝试正则提取 content 字段
      const contentMatch = toolOutput.match(/"content"\s*:\s*"([\s\S]*?)"\s*[,\}]]/);
      if (contentMatch) {
        const content = contentMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
        return this.cleanContent(content);
      }
    }
    return '';
  }

  /**
   * 将可能为字符串或数组的消息 content 展平为纯文本
   */
  private flattenContent(content: string | Array<{ type: string; text?: string }>): string {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      const parts: string[] = [];
      for (const item of content) {
        if (item.type === 'text' && item.text) {
          parts.push(item.text);
        }
      }
      return parts.join('\n');
    }
    return '';
  }

  /**
   * 清理消息内容：移除系统标签和多余空白
   */
  private cleanContent(content: string): string {
    if (!content) return '';

    // 移除 <system-reminder> 标签及其内容
    content = content.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder>/g, '');

    // 移除各种 XML 标签（但保留 <user_query> 内的内容已在 extractUserQuery 中处理）
    content = content.replace(/<\/?[a-zA-Z_][^>]*>/g, '');

    // 移除多余空行（3+ → 2）
    content = content.replace(/\n{3,}/g, '\n\n');

    // 移除首尾空白
    return content.trim();
  }

  /**
   * 简单的字符串哈希（用于去重）
   */
  private hashContent(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return hash.toString(36);
  }
}
