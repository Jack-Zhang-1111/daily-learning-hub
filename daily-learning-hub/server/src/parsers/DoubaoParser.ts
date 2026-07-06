import { PlatformParser, RawData, UnifiedMessage } from '../types';

interface DoubaoSessionData {
  sessionId: string;
  title: string;
  messages: DoubaoParsedMessage[];
}

interface DoubaoParsedMessage {
  role: string;
  content: string;
  timestamp: number;
}

interface DoubaoRawData {
  sessions: DoubaoSessionData[];
  totalSessions: number;
  message?: string;
}

export class DoubaoParser implements PlatformParser {
  readonly platform = 'doubao';
  readonly supportedContentTypes = ['json', 'text'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType === 'text') {
      return [];
    }

    const data = raw.raw as DoubaoRawData;
    const allMessages: UnifiedMessage[] = [];

    for (const sessionData of data.sessions) {
      const messages = this.parseSession(sessionData, raw.sourceId);
      allMessages.push(...messages);
    }

    allMessages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return allMessages;
  }

  private parseSession(sessionData: DoubaoSessionData, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];

    for (const msg of sessionData.messages) {
      // 角色校验
      const role = msg.role as 'user' | 'assistant';
      if (role !== 'user' && role !== 'assistant') continue;

      // 尝试从 content 中提取实际文本（可能嵌套 JSON）
      let content: string;
      try {
        const parsed = JSON.parse(msg.content);
        if (typeof parsed === 'object' && parsed !== null) {
          content = parsed.text || parsed.content || '';
          if (typeof content !== 'string') {
            content = JSON.stringify(content);
          }
        } else {
          content = String(msg.content);
        }
      } catch {
        content = msg.content;
      }

      if (!content || content.trim().length === 0) continue;

      // 解析时间戳（可能是秒或毫秒）
      const timestamp = this.parseTimestamp(msg.timestamp);

      messages.push({
        sourceId,
        platform: this.platform,
        sessionId: sessionData.sessionId,
        timestamp,
        role,
        content: this.cleanContent(content).trim(),
        metadata: {
          model: 'unknown',
          sourceType: 'local_file',
          rawSize: content.length
        }
      });
    }

    return messages;
  }

  /**
   * 解析时间戳，兼容秒和毫秒
   */
  private parseTimestamp(ts: number | undefined): Date {
    if (!ts) return new Date();
    // 如果时间戳 < 1e12，认为是秒级，转换为毫秒
    const ms = ts < 1e12 ? ts * 1000 : ts;
    return new Date(ms);
  }

  private cleanContent(content: string): string {
    content = content.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder>/g, '');
    content = content.replace(/<\/?[^>]+>/g, '');
    content = content.replace(/\n{3,}/g, '\n\n');
    return content.trim();
  }
}
