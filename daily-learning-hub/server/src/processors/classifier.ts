import { UnifiedMessage } from '../types';
import { MessageSession } from './splitter';
import { classifierLogger } from '../utils/logger';

export interface ClassifiedSession extends MessageSession {
  domains: string[];
}

export class DomainClassifier {
  private apiKey: string;
  private baseURL: string;
  private model: string;

  constructor(apiKey: string, baseURL: string, model: string) {
    this.apiKey = apiKey;
    this.baseURL = baseURL;
    this.model = model;
  }

  /**
   * 对会话进行领域分类
   * 使用 LLM 打标签：编程 / 设计 / 写作 / 科研 / 数学 / 语言学习 / 工具使用 / 其他
   */
  async classify(sessions: MessageSession[]): Promise<ClassifiedSession[]> {
    const classified: ClassifiedSession[] = [];
    const concurrency = 5;

    for (let i = 0; i < sessions.length; i += concurrency) {
      const batch = sessions.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(async session => {
          const domains = await this.classifySession(session);
          return {
            ...session,
            domains
          };
        })
      );
      classified.push(...batchResults);
    }

    return classified;
  }

  private async classifySession(session: MessageSession): Promise<string[]> {
    // 准备会话摘要
    const summary = this.prepareSessionSummary(session);

    // 调用 LLM 进行分类
    const prompt = `请对以下对话内容进行领域分类。

可选的领域标签：
- 编程
- 设计
- 写作
- 科研
- 数学
- 语言学习
- 工具使用
- 其他

对话摘要：
${summary}

请返回该对话涉及的领域标签（可以多个），用逗号分隔。只返回标签，不要其他内容。

示例输出：编程,工具使用`;

    try {
      const response = await this.callLLM(prompt);
      const domains = this.parseDomains(response);
      return domains.length > 0 ? domains : ['其他'];
    } catch (error) {
      classifierLogger.error('Classification failed:', error);
      return ['其他'];
    }
  }

  private prepareSessionSummary(session: MessageSession): string {
    // 取前 10 条消息作为摘要
    const sampleMessages = session.messages.slice(0, 10);
    
    return sampleMessages
      .map(msg => {
        const role = msg.role === 'user' ? '用户' : 'AI';
        const content = msg.content.substring(0, 200);
        return `${role}: ${content}...`;
      })
      .join('\n');
  }

  private parseDomains(response: string): string[] {
    const validDomains = [
      '编程', '设计', '写作', '科研', '数学', 
      '语言学习', '工具使用', '其他'
    ];

    const domains = response
      .split(/[,，、\s]+/)
      .map(d => d.trim())
      .filter(d => validDomains.includes(d));

    return [...new Set(domains)];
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
            content: '你是一个文本分类助手，负责对对话内容进行领域分类。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 100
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
