import { KnowledgeFragment, QAPair } from '../types';
import { qaGeneratorLogger } from '../utils/logger';

export class QAGenerator {
  private apiKey: string;
  private baseURL: string;
  private model: string;
  private defaultPlatform: string;

  constructor(apiKey: string, baseURL: string, model: string, defaultPlatform: string = 'unknown') {
    this.apiKey = apiKey;
    this.baseURL = baseURL;
    this.model = model;
    this.defaultPlatform = defaultPlatform;
  }

  /**
   * 从知识片段批量生成 QA 对
   * 每批多个 fragment 合并为一个 prompt，减少 LLM 调用次数
   */
  async generate(
    fragments: KnowledgeFragment[],
    batchSize = 5,
    concurrency = 5
  ): Promise<QAPair[]> {
    const qaPairs: QAPair[] = [];

    for (let i = 0; i < fragments.length; i += batchSize * concurrency) {
      const batchGroup: KnowledgeFragment[][] = [];
      for (let j = 0; j < concurrency; j++) {
        const start = i + j * batchSize;
        const batch = fragments.slice(start, start + batchSize);
        if (batch.length > 0) {
          batchGroup.push(batch);
        }
      }

      const results = await Promise.all(
        batchGroup.map(batch => this.generateBatch(batch).catch(error => {
          qaGeneratorLogger.error('Batch QA generation failed, falling back to individual:', error);
          return this.generateIndividually(batch, this.defaultPlatform);
        }))
      );

      qaPairs.push(...results.flat());
    }

    return qaPairs;
  }

  private async generateBatch(fragments: KnowledgeFragment[]): Promise<QAPair[]> {
    if (fragments.length === 0) {
      return [];
    }

    const prompt = this.buildBatchPrompt(fragments);
    const response = await this.callLLM(prompt, fragments.length * 600);
    return this.parseBatchQAPairs(response, fragments);
  }

  private async generateIndividually(fragments: KnowledgeFragment[], _platform?: string): Promise<QAPair[]> {
    const results: QAPair[] = [];
    for (const fragment of fragments) {
      const qa = await this.generateFromFragment(fragment);
      if (qa) {
        results.push(qa);
      }
    }
    return results;
  }

  private buildBatchPrompt(fragments: KnowledgeFragment[]): string {
    const fragmentBlocks = fragments
      .map((fragment, index) => {
        return `--- 片段 ${index + 1} ---
领域：${fragment.domain.join(', ')}
内容：${fragment.content}`;
      })
      .join('\n\n');

    return `请将以下 ${fragments.length} 个知识片段分别转化为问答格式。

${fragmentBlocks}

请严格返回 JSON 数组，数组长度必须等于 ${fragments.length}，顺序与上面片段一一对应，格式如下：
[
  {
    "question": "问题内容",
    "answer": "答案内容",
    "importance": "high/medium/low"
  },
  ...
]

只返回 JSON，不要其他内容。`;
  }

  private async generateFromFragment(fragment: KnowledgeFragment): Promise<QAPair | null> {
    const prompt = `请将以下知识片段转化为问答格式。

知识片段：
${fragment.content}

领域：${fragment.domain.join(', ')}

要求：
1. 问题应该是用户可能会问的实际问题
2. 答案应该基于知识片段，完整且有帮助
3. 问题要简洁明了
4. 答案要详细但不冗长

请以 JSON 格式返回，格式如下：
{
  "question": "问题内容",
  "answer": "答案内容",
  "importance": "high/medium/low"
}

只返回 JSON，不要其他内容。`;

    try {
      const response = await this.callLLM(prompt, 600);
      const qa = this.parseQAPair(response, fragment);
      return qa;
    } catch (error) {
      qaGeneratorLogger.error('QA generation failed for fragment:', fragment.id, error);
      return null;
    }
  }

  private parseBatchQAPairs(response: string, fragments: KnowledgeFragment[]): QAPair[] {
    try {
      const jsonMatch = response.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error('No JSON array found in response');
      }

      const items = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(items)) {
        throw new Error('Response is not a JSON array');
      }

      const qaPairs: QAPair[] = [];
      for (let i = 0; i < Math.min(items.length, fragments.length); i++) {
        const item = items[i];
        const fragment = fragments[i];
        if (item.question && item.answer) {
          qaPairs.push({
            question: item.question,
            answer: item.answer,
            sourcePlatform: this.defaultPlatform,
            sourceTime: new Date().toISOString(),
            domain: fragment.domain,
            importance: item.importance || 'medium'
          });
        }
      }

      return qaPairs;
    } catch (error) {
      qaGeneratorLogger.error('Failed to parse batch QA pairs:', error);
      throw error;
    }
  }

  private parseQAPair(response: string, fragment: KnowledgeFragment): QAPair | null {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return null;
      }

      const item = JSON.parse(jsonMatch[0]);

      return {
        question: item.question,
        answer: item.answer,
        sourcePlatform: this.defaultPlatform,
        sourceTime: new Date().toISOString(),
        domain: fragment.domain,
        importance: item.importance || 'medium'
      };
    } catch (error) {
      qaGeneratorLogger.error('Failed to parse QA pair:', error);
      return null;
    }
  }

  private async callLLM(prompt: string, maxTokens: number): Promise<string> {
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
            content: '你是一个知识整理助手，负责将知识片段转化为问答格式。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.5,
        max_tokens: maxTokens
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
