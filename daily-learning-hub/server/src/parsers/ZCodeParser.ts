import { PlatformParser, RawData, UnifiedMessage } from '../types';

interface ZCodeSession {
  id: string;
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
  data: string;
}

interface ZCodePart {
  id: string;
  message_id: string;
  session_id: string;
  time_created: number;
  data: string;
}

interface ZCodeSessionData {
  session: ZCodeSession;
  messages: ZCodeMessage[];
  partsByMessage: Map<string, ZCodePart[]>;
}

interface ZCodeRawData {
  sessions: ZCodeSessionData[];
  totalSessions: number;
}

export class ZCodeParser implements PlatformParser {
  readonly platform = 'zcode';
  readonly supportedContentTypes = ['json'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType !== 'json') {
      throw new Error(`Unsupported content type: ${raw.contentType}`);
    }

    const data = raw.raw as ZCodeRawData;
    const allMessages: UnifiedMessage[] = [];

    for (const sessionData of data.sessions) {
      const messages = this.parseSession(sessionData, raw.sourceId);
      allMessages.push(...messages);
    }

    // 按时间排序
    allMessages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return allMessages;
  }

  private parseSession(sessionData: ZCodeSessionData, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];
    const { session, messages: dbMessages, partsByMessage } = sessionData;

    const model = this.parseModel(session.model);

    for (const dbMessage of dbMessages) {
      const messageData = this.parseMessageData(dbMessage.data);
      if (!messageData) continue;

      const role = messageData.role as 'user' | 'assistant';
      if (role !== 'user' && role !== 'assistant') continue;

      // 获取消息的部分内容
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
   * 解析 model 字段 — ZCode 的 model 是 JSON 字符串
   * 例如：{"id":"claude-sonnet-4-20250514","providerID":"anthropic","variant":"default"}
   */
  private parseModel(modelStr: string | null | undefined): string {
    if (!modelStr) return 'unknown';

    try {
      const parsed = JSON.parse(modelStr);
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed.id || parsed.modelID || modelStr;
      }
      return String(parsed);
    } catch {
      return modelStr;
    }
  }

  /**
   * 从 parts 中提取内容，支持 text/reasoning/tool/compaction 类型
   */
  private extractContentFromParts(parts: ZCodePart[], role: 'user' | 'assistant'): string {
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
            if (partData.text && partData.text.trim().length > 0) {
              textParts.push(`📋 ${this.cleanContent(partData.text)}`);
            }
            break;
          }

          default:
            break;
        }
      } catch {
        // 忽略解析错误
      }
    }

    const allParts: string[] = [];
    if (textParts.length > 0) {
      allParts.push(textParts.join('\n\n'));
    }
    if (toolParts.length > 0) {
      allParts.push(toolParts.join('\n'));
    }

    return allParts.join('\n\n');
  }

  private formatToolCall(partData: any): string | null {
    const toolName = partData.tool;
    if (!toolName) return null;

    const state = partData.state;
    if (!state) return null;

    const status = state.status || 'unknown';
    const title = state.title || '';
    const inputSummary = this.summarizeToolInput(toolName, state.input);
    const outputSummary = this.summarizeToolOutput(toolName, state.output);

    const parts: string[] = [];
    parts.push(`🔧 ${toolName}${title ? ` → ${title}` : ''}`);

    if (inputSummary) {
      parts.push(`   输入: ${inputSummary}`);
    }

    if (outputSummary && status === 'completed') {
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

  private summarizeToolInput(toolName: string, input: any): string {
    if (!input) return '';

    switch (toolName) {
      case 'read':
        return input.filePath || input.file_path || '';
      case 'write':
        return input.filePath || input.file_path || '';
      case 'edit': {
        const file = input.filePath || input.file_path || '';
        return file;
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
        for (const key of Object.keys(input)) {
          const val = input[key];
          if (typeof val === 'string' && val.length > 0 && val.length < 200) {
            return val;
          }
        }
        return '';
    }
  }

  private summarizeToolOutput(toolName: string, output: any): string {
    if (!output) return '';
    if (typeof output !== 'string') return '';

    let text = output
      .replace(/<path>[^<]*<\/path>/g, '')
      .replace(/<type>[^<]*<\/type>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n')
      .trim();

    return text;
  }

  /**
   * 解析消息数据 JSON
   */
  private parseMessageData(data: string): any {
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /**
   * 清理内容，移除系统提示和标记
   */
  private cleanContent(content: string): string {
    // 移除 <system-reminder> 标签及其内容
    content = content.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder>/g, '');

    // 移除 <environment> 标签
    content = content.replace(/<environment[^>]*>[\s\S]*?<\/environment>/g, '');

    // 移除其他 XML 标签
    content = content.replace(/<\/?[^>]+>/g, '');

    // 移除多余的空行
    content = content.replace(/\n{3,}/g, '\n\n');

    return content.trim();
  }
}
