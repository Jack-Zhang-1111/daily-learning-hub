import { UnifiedMessage } from '../types';

export interface MessageSession {
  sessionId: string;
  messages: UnifiedMessage[];
  startTime: Date;
  endTime: Date;
}

/**
 * 安全地将 timestamp 转为毫秒时间戳
 * 兼容 Date 对象、ISO 字符串、数字
 */
function toTimestamp(ts: Date | string | number): number {
  if (ts instanceof Date) {
    const n = ts.getTime();
    return isNaN(n) ? 0 : n;
  }
  if (typeof ts === 'number') {
    const n = new Date(ts).getTime();
    return isNaN(n) ? 0 : n;
  }
  if (typeof ts === 'string') {
    const n = new Date(ts).getTime();
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

/**
 * 安全地将 timestamp 转为 Date 对象
 */
function toDate(ts: Date | string | number): Date {
  if (ts instanceof Date) return ts;
  const d = new Date(ts as any);
  return isNaN(d.getTime()) ? new Date() : d;
}

export class SessionSplitter {
  split(messages: UnifiedMessage[]): MessageSession[] {
    const grouped = this.groupBySession(messages);

    const sessions: MessageSession[] = [];
    for (const [sessionId, sessionMessages] of Object.entries(grouped)) {
      const splitSessions = this.splitBySemanticBoundary(sessionId, sessionMessages);
      sessions.push(...splitSessions);
    }

    return sessions;
  }

  private groupBySession(messages: UnifiedMessage[]): Record<string, UnifiedMessage[]> {
    const grouped: Record<string, UnifiedMessage[]> = {};

    for (const message of messages) {
      const sessionId = message.sessionId;
      if (!grouped[sessionId]) {
        grouped[sessionId] = [];
      }
      grouped[sessionId].push(message);
    }

    return grouped;
  }

  private splitBySemanticBoundary(
    sessionId: string,
    messages: UnifiedMessage[]
  ): MessageSession[] {
    // 如果消息数量少，不需要切分
    if (messages.length <= 20) {
      return [{
        sessionId,
        messages,
        startTime: toDate(messages[0].timestamp),
        endTime: toDate(messages[messages.length - 1].timestamp)
      }];
    }

    // 按时间排序（安全比较）
    const sorted = [...messages].sort(
      (a, b) => toTimestamp(a.timestamp) - toTimestamp(b.timestamp)
    );

    // 基于语义边界切分
    const sessions: MessageSession[] = [];
    let currentSession: UnifiedMessage[] = [];
    let lastTimestamp = toTimestamp(sorted[0].timestamp);

    for (const message of sorted) {
      const currentTs = toTimestamp(message.timestamp);
      const timeDiff = currentTs - lastTimestamp;

      // 如果时间间隔超过 30 分钟，认为是新的话题
      if (timeDiff > 30 * 60 * 1000 && currentSession.length > 0) {
        sessions.push({
          sessionId: `${sessionId}_${sessions.length}`,
          messages: currentSession,
          startTime: toDate(currentSession[0].timestamp),
          endTime: toDate(currentSession[currentSession.length - 1].timestamp)
        });
        currentSession = [];
      }

      currentSession.push(message);
      lastTimestamp = currentTs;
    }

    // 添加最后一个会话
    if (currentSession.length > 0) {
      sessions.push({
        sessionId: `${sessionId}_${sessions.length}`,
        messages: currentSession,
        startTime: toDate(currentSession[0].timestamp),
        endTime: toDate(currentSession[currentSession.length - 1].timestamp)
      });
    }

    return sessions;
  }
}
