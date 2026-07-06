import { UnifiedMessage } from '../types';

export class MessageCleaner {
  /**
   * 清洗消息
   * 移除系统提示词、工具调用日志、Markdown 标记等噪声
   */
  clean(messages: UnifiedMessage[]): UnifiedMessage[] {
    return messages
      .map(msg => this.cleanMessage(msg))
      .filter(msg => this.isValidMessage(msg));
  }

  private cleanMessage(message: UnifiedMessage): UnifiedMessage {
    let content = message.content;

    // 移除系统提示词
    content = this.removeSystemPrompts(content);

    // 移除工具调用日志
    content = this.removeToolCalls(content);

    // 移除 Markdown 标记
    content = this.removeMarkdownFormatting(content);

    // 移除多余空白
    content = this.removeExtraWhitespace(content);

    return {
      ...message,
      content
    };
  }

  private removeSystemPrompts(content: string): string {
    // 仅匹配内容最开头位置的系统提示模式（不带 m flag，避免误删行内内容）
    const systemPatterns = [
      /^\[System\]\s*/i,
      /^\[INST\]\s*/i,
      /^\[\/INST\]\s*/i,
      /^<<SYS>>\s*/i,
      /^<\/SYS>>\s*/i,
      /^You are a helpful assistant\.\s*/i,
      /^I am an AI assistant\.\s*/i
    ];

    let cleaned = content;
    for (const pattern of systemPatterns) {
      cleaned = cleaned.replace(pattern, '');
    }

    return cleaned;
  }

  private removeToolCalls(content: string): string {
    // 移除工具调用日志
    const toolPatterns = [
      /```tool_call[\s\S]*?```/g,
      /```tool_result[\s\S]*?```/g,
      /\[TOOL_CALL\][\s\S]*?\[\/TOOL_CALL\]/g,
      /\[TOOL_RESULT\][\s\S]*?\[\/TOOL_RESULT\]/g,
      /\{"type":\s*"tool_call"[\s\S]*?\}/g,
      /\{"type":\s*"tool_result"[\s\S]*?\}/g
    ];

    let cleaned = content;
    for (const pattern of toolPatterns) {
      cleaned = cleaned.replace(pattern, '');
    }

    return cleaned;
  }

  private removeMarkdownFormatting(content: string): string {
    // 移除 Markdown 格式标记，但保留内容
    let cleaned = content;

    // 移除标题标记
    cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');

    // 移除粗体和斜体标记
    cleaned = cleaned.replace(/\*\*\*(.*?)\*\*\*/g, '$1');
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*(.*?)\*/g, '$1');
    cleaned = cleaned.replace(/___(.*?)___/g, '$1');
    cleaned = cleaned.replace(/__(.*?)__/g, '$1');
    cleaned = cleaned.replace(/_(.*?)_/g, '$1');

    // 移除行内代码标记
    cleaned = cleaned.replace(/`([^`]+)`/g, '$1');

    // 移除代码块标记
    cleaned = cleaned.replace(/```[\w]*\n/g, '');
    cleaned = cleaned.replace(/```/g, '');

    // 移除链接标记
    cleaned = cleaned.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

    // 移除图片标记
    cleaned = cleaned.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');

    // 移除引用标记
    cleaned = cleaned.replace(/^>\s+/gm, '');

    // 移除列表标记
    cleaned = cleaned.replace(/^\s*[-*+]\s+/gm, '');
    cleaned = cleaned.replace(/^\s*\d+\.\s+/gm, '');

    return cleaned;
  }

  private removeExtraWhitespace(content: string): string {
    // 移除多余空白
    let cleaned = content;

    // 移除连续空行
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

    // 移除行首行尾空白
    cleaned = cleaned.replace(/^\s+$/gm, '');

    // 移除首尾空白
    cleaned = cleaned.trim();

    return cleaned;
  }

  private isValidMessage(message: UnifiedMessage): boolean {
    // 检查消息是否有效
    if (!message.content || message.content.trim().length === 0) {
      return false;
    }

    // 过滤太短的消息
    if (message.content.trim().length < 10) {
      return false;
    }

    // 过滤纯标点符号
    if (/^[^\w\u4e00-\u9fa5]+$/.test(message.content.trim())) {
      return false;
    }

    return true;
  }
}
