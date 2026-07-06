import { UnifiedMessage, KnowledgeFragment } from '../types';
import { ClassifiedSession } from './classifier';
import { v4 as uuidv4 } from 'uuid';
import { extractorLogger } from '../utils/logger';

export class KnowledgeExtractor {
  private apiKey: string;
  private baseURL: string;
  private model: string;

  constructor(apiKey: string, baseURL: string, model: string) {
    this.apiKey = apiKey;
    this.baseURL = baseURL;
    this.model = model;
  }

  /**
   * 从分类后的会话中提取知识片段
   * LLM 提取核心知识片段，过滤纯闲聊
   */
  async extract(sessions: ClassifiedSession[]): Promise<KnowledgeFragment[]> {
    const fragments: KnowledgeFragment[] = [];
    const concurrency = 5;

    for (let i = 0; i < sessions.length; i += concurrency) {
      const batch = sessions.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(session => this.extractFromSession(session))
      );
      fragments.push(...batchResults.flat());
    }

    return fragments;
  }

  private async extractFromSession(session: ClassifiedSession): Promise<KnowledgeFragment[]> {
    // 准备会话内容
    const conversation = this.prepareConversation(session);

    // 调用 LLM 提取知识片段
    const prompt = `请从以下对话中提取有价值的知识片段。

要求：
1. 提取具体的、可复用的知识点
2. 过滤掉纯闲聊、寒暄、重复内容
3. 每个知识片段应该是一个独立的知识点
4. 保留原始语义，不要过度概括

对话内容：
${conversation}

请以 JSON 格式返回知识片段数组，格式如下：
[
  {
    "content": "知识片段内容",
    "importance": "high/medium/low"
  }
]

只返回 JSON，不要其他内容。`;

    try {
      const response = await this.callLLM(prompt);
      const fragments = this.parseFragments(response, session);
      return fragments;
    } catch (error) {
      extractorLogger.error('Extraction failed:', error);
      return [];
    }
  }

  private prepareConversation(session: ClassifiedSession): string {
    return session.messages
      .map(msg => {
        const role = msg.role === 'user' ? '用户' : 'AI';
        return `${role}: ${msg.content}`;
      })
      .join('\n\n');
  }

  private parseFragments(response: string, session: ClassifiedSession): KnowledgeFragment[] {
    try {
      // 提取 JSON 部分
      const jsonMatch = response.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return [];
      }

      const items = JSON.parse(jsonMatch[0]);
      
      return items.map((item: any) => ({
        id: uuidv4(),
        content: item.content,
        domain: session.domains,
        sourceMessageIds: session.messages.map(m => m.sessionId),
        embedding: undefined
      }));
    } catch (error) {
      extractorLogger.error('Failed to parse fragments:', error);
      return [];
    }
  }

  private async callLLM(prompt: string): Promise<string> {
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
            content: '你是一个知识提取助手，负责从对话中提取有价值的知识片段。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 2000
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
