import { PlatformParser, RawData, UnifiedMessage } from '../types';

interface KimiSessionState {
  createdAt: string;
  updatedAt: string;
  title: string;
  custom: {
    workspacePath: string;
  };
}

interface KimiSessionData {
  sessionId: string;
  state: KimiSessionState;
  wireLines: string[];
}

interface KimiRawData {
  sessions: KimiSessionData[];
  totalSessions: number;
}

export class KimiParser implements PlatformParser {
  readonly platform = 'kimi';
  readonly supportedContentTypes = ['json'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType !== 'json') {
      throw new Error(`Unsupported content type: ${raw.contentType}`);
    }

    const data = raw.raw as KimiRawData;
    const allMessages: UnifiedMessage[] = [];

    for (const sessionData of data.sessions) {
      const messages = this.parseSession(sessionData, raw.sourceId);
      allMessages.push(...messages);
    }

    // 按时间排序
    allMessages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return allMessages;
  }

  private parseSession(sessionData: KimiSessionData, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];
    const { sessionId, state, wireLines } = sessionData;

    // 解析 wire.jsonl 中的消息
    for (const line of wireLines) {
      try {
        const data = JSON.parse(line);

        // 处理用户消息
        if (data.type === 'context.append_message' && data.message?.role === 'user') {
          const content = this.extractContent(data.message.content);
          if (content && content.trim().length > 0) {
            messages.push({
              sourceId,
              platform: this.platform,
              sessionId,
              timestamp: new Date(data.time),
              role: 'user',
              content: content.trim(),
              metadata: {
                model: 'unknown',
                sourceType: 'local_file',
                rawSize: content.length
              }
            });
          }
        }

        // 处理助手消息（content.part 类型）
        if (data.type === 'context.append_loop_event' && data.event?.type === 'content.part') {
          const part = data.event.part;
          if (part?.type === 'text' && part.text) {
            messages.push({
              sourceId,
              platform: this.platform,
              sessionId,
              timestamp: new Date(data.time),
              role: 'assistant',
              content: this.cleanContent(part.text).trim(),
              metadata: {
                model: 'unknown',
                sourceType: 'local_file',
                rawSize: part.text.length
              }
            });
          }
        }
      } catch {
        // 忽略解析错误
      }
    }

    return messages;
  }

  /**
   * 提取消息内容
   */
  private extractContent(content: any): string {
    if (!content) return '';

    // 如果是字符串，直接返回
    if (typeof content === 'string') {
      return this.cleanContent(content);
    }

    // 如果是数组，提取所有文本内容
    if (Array.isArray(content)) {
      const textParts: string[] = [];
      for (const item of content) {
        if (item.type === 'text' && item.text) {
          textParts.push(this.cleanContent(item.text));
        }
      }
      return textParts.join('\n');
    }

    return '';
  }

  /**
   * 清理内容，移除系统提示和标记
   */
  private cleanContent(content: string): string {
    // 移除 <system-reminder> 标签及其内容
    content = content.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder>/g, '');

    // 移除 <plugin_session_start> 标签及其内容
    content = content.replace(/<plugin_session_start[^>]*>[\s\S]*?<\/plugin_session_start>/g, '');

    // 移除其他 XML 标签
    content = content.replace(/<\/?[^>]+>/g, '');

    // 移除多余的空行
    content = content.replace(/\n{3,}/g, '\n\n');

    return content.trim();
  }
}
