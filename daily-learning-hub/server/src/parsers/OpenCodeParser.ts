import { PlatformParser, RawData, UnifiedMessage } from '../types';

interface OpenCodeSession {
  id: string;
  title: string;
  agent: string;
  model: string;
  time_created: number;
  time_updated: number;
}

interface OpenCodeMessage {
  id: string;
  session_id: string;
  time_created: number;
  data: string;
}

interface OpenCodePart {
  id: string;
  message_id: string;
  session_id: string;
  time_created: number;
  data: string;
}

interface OpenCodeSessionData {
  session: OpenCodeSession;
  messages: OpenCodeMessage[];
  partsByMessage: Map<string, OpenCodePart[]>;
}

interface OpenCodeRawData {
  sessions: OpenCodeSessionData[];
  totalSessions: number;
}

export class OpenCodeParser implements PlatformParser {
  readonly platform = 'opencode';
  readonly supportedContentTypes = ['json'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType !== 'json') {
      throw new Error(`Unsupported content type: ${raw.contentType}`);
    }

    const data = raw.raw as OpenCodeRawData;
    const allMessages: UnifiedMessage[] = [];

    for (const sessionData of data.sessions) {
      const messages = this.parseSession(sessionData, raw.sourceId);
      allMessages.push(...messages);
    }

    allMessages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return allMessages;
  }

  private parseSession(sessionData: OpenCodeSessionData, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];
    const { session, messages: dbMessages, partsByMessage } = sessionData;

    const model = this.parseModel(session.model);

    for (const dbMessage of dbMessages) {
      const messageData = this.parseMessageData(dbMessage.data);
      if (!messageData) continue;

      const role = messageData.role as 'user' | 'assistant';
      if (role !== 'user' && role !== 'assistant') continue;

      const parts = partsByMessage.get(dbMessage.id) || [];
      const content = this.extractContentFromParts(parts, role);

      if (content && content.trim().length > 0) {
        messages.push({
          sourceId,
          platform: this.platform,
          sessionId: session.id,
          timestamp: new Date(dbMessage.time_created),
          role,
          content: content.trim(),
          metadata: {
            model,
            sourceType: 'local_file',
            rawSize: content.length
          }
        });
      }
    }

    return messages;
  }

  /**
   * 解析 model 字段 — OpenCode 的 model 是 JSON 字符串
   * 例如：{"id":"kimi-k2.7-code-highspeed","providerID":"moonshotai-cn","variant":"default"}
   * 也可能是 null、空字符串、或纯文本
   */
  private parseModel(modelStr: string | null | undefined): string {
    if (!modelStr) return 'unknown';

    try {
      const parsed = JSON.parse(modelStr);
      if (typeof parsed === 'object' && parsed !== null) {
        // 优先取 id，其次取 modelID
        return parsed.id || parsed.modelID || modelStr;
      }
      return String(parsed);
    } catch {
      // 不是 JSON，直接当纯文本返回
      return modelStr;
    }
  }

  /**
   * 从 part 列表提取内容
   * 
   * part 类型分布：
   * - text: 普通文本内容
   * - reasoning: 推理/思考过程
   * - tool: 工具调用（读文件、写文件、搜索等）
   * - step-start / step-finish: 步骤标记
   * - compaction: 压缩摘要
   */
  private extractContentFromParts(parts: OpenCodePart[], role: 'user' | 'assistant'): string {
    const textParts: string[] = [];
    const toolParts: string[] = [];

    for (const part of parts) {
      try {
        const partData = JSON.parse(part.data);

        switch (partData.type) {
          case 'text': {
            if (partData.text) {
              textParts.push(this.cleanContent(partData.text));
            }
            break;
          }

          case 'reasoning': {
            if (partData.text && partData.text.trim().length > 0) {
              textParts.push(`💭 ${this.cleanContent(partData.text)}`);
            }
            break;
          }

          case 'tool': {
            const toolSummary = this.formatToolCall(partData);
            if (toolSummary) {
              toolParts.push(toolSummary);
            }
            break;
          }

          case 'compaction': {
            // 压缩摘要，通常是对早期对话的概括
            if (partData.text && partData.text.trim().length > 0) {
              textParts.push(`📋 ${this.cleanContent(partData.text)}`);
            }
            break;
          }

          // step-start / step-finish 是结构标记，跳过
          default:
            break;
        }
      } catch {
        // JSON 解析失败，跳过
      }
    }

    // 组合文本内容和工具调用
    const allParts: string[] = [];
    if (textParts.length > 0) {
      allParts.push(textParts.join('\n\n'));
    }
    if (toolParts.length > 0) {
      allParts.push(toolParts.join('\n'));
    }

    return allParts.join('\n\n');
  }

  /**
   * 格式化工具调用为可读文本
   * 
   * 示例 tool part data:
   * {
   *   "type": "tool",
   *   "tool": "read",
   *   "callID": "call_xxx",
   *   "state": {
   *     "status": "completed",
   *     "input": { "filePath": "C:\\..." },
   *     "output": "<path>...</path>...",
   *     "title": "Users\\Lenovo\\..."
   *   }
   * }
   */
  private formatToolCall(partData: any): string | null {
    const toolName = partData.tool;
    if (!toolName) return null;

    const state = partData.state;
    if (!state) return null;

    const status = state.status || 'unknown';
    const title = state.title || '';

    // 从 input 中提取简要描述
    const inputSummary = this.summarizeToolInput(toolName, state.input);
    // 从 output 中提取简要摘要
    const outputSummary = this.summarizeToolOutput(toolName, state.output);

    const parts: string[] = [];
    parts.push(`🔧 ${toolName}${title ? ` → ${title}` : ''}`);

    if (inputSummary) {
      parts.push(`   输入: ${inputSummary}`);
    }

    if (outputSummary && status === 'completed') {
      // 限制输出摘要长度，避免工具输出过长
      const truncated = outputSummary.length > 300
        ? outputSummary.substring(0, 300) + '...'
        : outputSummary;
      parts.push(`   输出: ${truncated}`);
    }

    if (status === 'failed' && state.error) {
      parts.push(`   ❌ 错误: ${state.error}`);
    }

    return parts.join('\n');
  }

  /**
   * 从工具输入参数中提取简要描述
   */
  private summarizeToolInput(toolName: string, input: any): string {
    if (!input) return '';

    // 常见工具的输入摘要
    switch (toolName) {
      case 'read':
        return input.filePath || input.file_path || '';
      case 'write':
        return input.filePath || input.file_path || '';
      case 'edit': {
        const file = input.filePath || input.file_path || '';
        return file ? `${file}` : '';
      }
      case 'bash':
        return input.command || input.description || '';
      case 'grep':
        return input.pattern || '';
      case 'glob':
        return input.pattern || '';
      case 'todowrite': {
        if (Array.isArray(input.todos)) {
          return `${input.todos.length} 个任务`;
        }
        return '';
      }
      default:
        // 通用：取第一个有值的字符串字段
        for (const key of Object.keys(input)) {
          const val = input[key];
          if (typeof val === 'string' && val.length > 0 && val.length < 200) {
            return val;
          }
        }
        return '';
    }
  }

  /**
   * 从工具输出中提取简要摘要
   */
  private summarizeToolOutput(toolName: string, output: any): string {
    if (!output) return '';

    // output 通常是字符串（XML 格式），提取纯文本摘要
    if (typeof output !== 'string') return '';

    // 移除 XML 标签，只保留文本内容
    let text = output
      .replace(/<path>[^<]*<\/path>/g, '')
      .replace(/<type>[^<]*<\/type>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n')
      .trim();

    return text;
  }

  private parseMessageData(data: string): any {
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  private cleanContent(content: string): string {
    if (!content) return '';

    // 移除 <system-reminder> 标签及其内容
    content = content.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder>/g, '');

    // 移除 <environment> 标签（OpenCode 注入的环境信息）
    content = content.replace(/<environment[^>]*>[\s\S]*?<\/environment>/g, '');

    // 移除空的 XML 标签
    content = content.replace(/<\/?[a-zA-Z_][^>]*>/g, '');

    // 移除多余空行（3+ → 2）
    content = content.replace(/\n{3,}/g, '\n\n');

    return content.trim();
  }
}
