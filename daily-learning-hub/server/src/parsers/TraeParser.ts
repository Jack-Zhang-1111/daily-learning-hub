import { PlatformParser, RawData, UnifiedMessage } from '../types';

interface GitCommit {
  hash: string;
  message: string;
  date: string;
  author: string;
  diff: string;
}

interface GitRawData {
  sessionId: string;
  repoPath: string;
  commits: GitCommit[];
  totalCommits: number;
}

interface MultiSessionRawData {
  sessionId: string; // 'multi-session'
  repoPath: string;
  sessions: GitRawData[];
  totalCommits: number;
}

export class TraeParser implements PlatformParser {
  readonly platform = 'trae-solo';
  readonly supportedContentTypes = ['json'];

  parse(raw: RawData): UnifiedMessage[] {
    if (raw.contentType !== 'json') {
      throw new Error(`Unsupported content type: ${raw.contentType}`);
    }

    const data = raw.raw as any;

    // 情况 1：多 session 数据
    if (data.sessions && Array.isArray(data.sessions)) {
      const allMessages: UnifiedMessage[] = [];
      for (const session of data.sessions) {
        const messages = this.parseSingleSession(session, raw.sourceId);
        allMessages.push(...messages);
      }
      // 安全排序：过滤掉无效 timestamp
      allMessages.sort((a, b) => {
        const ta = a.timestamp instanceof Date ? a.timestamp.getTime() : 0;
        const tb = b.timestamp instanceof Date ? b.timestamp.getTime() : 0;
        return ta - tb;
      });
      return allMessages;
    }

    // 情况 2：单 session 数据
    if (data.commits && Array.isArray(data.commits)) {
      return this.parseSingleSession(data as GitRawData, raw.sourceId);
    }

    return [];
  }

  private parseSingleSession(session: GitRawData, sourceId: string): UnifiedMessage[] {
    const messages: UnifiedMessage[] = [];

    for (const commit of session.commits) {
      // 跳过 refresh 提交（内容重复）
      if (commit.message.includes('-refresh')) {
        continue;
      }

      const role = this.extractRole(commit.message);
      const content = this.extractContentFromDiff(commit.diff, commit.message);

      // 解析日期，确保是有效的 Date 对象
      const timestamp = this.parseDate(commit.date);

      if (content && content.trim().length > 0 && timestamp) {
        messages.push({
          sourceId,
          platform: this.platform,
          sessionId: session.sessionId,
          timestamp,
          role,
          content: content.trim(),
          metadata: {
            model: 'unknown',
            sourceType: 'local_file',
            rawSize: content.length
          }
        });
      }
    }

    messages.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return messages;
  }

  /**
   * 解析 Git 日期字符串为 Date 对象
   * simple-git 返回的日期格式可能是：
   * - ISO 字符串：2026-06-18T22:34:56.176Z
   * - 带时区：2026-06-18 22:34:56 +0800
   * - Unix 时间戳（数字或字符串）
   */
  private parseDate(dateStr: string | number | Date): Date | null {
    if (!dateStr) return null;

    // 如果已经是 Date 对象
    if (dateStr instanceof Date) {
      return isNaN(dateStr.getTime()) ? null : dateStr;
    }

    // 如果是数字（Unix 时间戳）
    if (typeof dateStr === 'number') {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? null : d;
    }

    // 处理字符串
    const str = String(dateStr).trim();

    // Unix 时间戳字符串
    if (/^\d+$/.test(str)) {
      const d = new Date(parseInt(str, 10));
      return isNaN(d.getTime()) ? null : d;
    }

    // Git 格式：2026-06-18 22:34:56 +0800 → 转 ISO
    const gitMatch = str.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})\s+([+-]\d{4})$/);
    if (gitMatch) {
      const [, date, time, tz] = gitMatch;
      // 转为 ISO 格式：2026-06-18T22:34:56+08:00
      const isoStr = `${date}T${time}${tz.slice(0, 3)}:${tz.slice(3)}`;
      const d = new Date(isoStr);
      return isNaN(d.getTime()) ? null : d;
    }

    // 标准 ISO 格式
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  }

  private extractRole(commitMessage: string): 'user' | 'assistant' {
    if (commitMessage.includes('before-chat-turn')) {
      return 'user';
    }
    if (commitMessage.includes('toolcall')) {
      return 'assistant';
    }
    return 'assistant';
  }

  private extractContentFromDiff(diff: string, commitMessage: string): string {
    if (!diff || diff.trim().length === 0) {
      return '';
    }

    const lines = diff.split('\n');
    const addedLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        const content = line.substring(1).trim();
        if (this.isMeaningfulContent(content)) {
          addedLines.push(content);
        }
      }
    }

    return addedLines.join('\n');
  }

  private isMeaningfulContent(content: string): boolean {
    if (!content || content.length < 5) return false;

    // 过滤纯路径
    if (content.match(/^[A-Z]:\\|^\/|^\.\/|^\.\.\/|^[a-z]+:/)) return false;

    // 过滤 Git 标记
    if (content.startsWith('@@') || content.startsWith('---') || content.startsWith('+++')) return false;

    // 过滤纯标点
    if (content.match(/^[^\w\u4e00-\u9fa5]+$/)) return false;

    return true;
  }
}
