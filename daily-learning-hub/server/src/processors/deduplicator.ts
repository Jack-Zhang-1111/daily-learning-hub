import { KnowledgeFragment, UnifiedMessage } from '../types';
import { getEmbeddings, cosineSimilarity } from '../services/embeddings';
import { deduplicatorLogger } from '../utils/logger';

export class Deduplicator {
  /**
   * 对原始消息进行去重（在管道最前端执行）
   * 先用精确匹配再用 Embedding 相似度，保留较长/较详细的版本
   */
  async deduplicateMessages(messages: UnifiedMessage[]): Promise<UnifiedMessage[]> {
    if (messages.length <= 1) {
      return messages;
    }

    // Step 1: 精确匹配去重（快速，O(n)）
    const exactUnique: UnifiedMessage[] = [];
    const seenContent = new Map<string, UnifiedMessage>();

    for (const msg of messages) {
      const key = msg.content.trim();
      const existing = seenContent.get(key);
      if (!existing) {
        seenContent.set(key, msg);
        exactUnique.push(msg);
      } else if (msg.content.length > existing.content.length) {
        // 保留更详细的版本
        const idx = exactUnique.indexOf(existing);
        exactUnique[idx] = msg;
        seenContent.set(key, msg);
      }
    }

    if (exactUnique.length <= 1) {
      return exactUnique;
    }

    // Step 2: Embedding 相似度去重（语义级别）
    deduplicatorLogger.info(`Exact dedup: ${messages.length} → ${exactUnique.length}, running embedding dedup...`);

    try {
      const contents = exactUnique.map(m => m.content.substring(0, 500)); // 截断长文本
      const embeddings = await getEmbeddings(contents);

      const n = embeddings.length;
      const removed = new Set<number>();
      const result: UnifiedMessage[] = [];

      for (let i = 0; i < n; i++) {
        if (removed.has(i)) continue;

        const group: number[] = [i];
        for (let j = i + 1; j < n; j++) {
          if (removed.has(j)) continue;
          if (cosineSimilarity(embeddings[i], embeddings[j]) > 0.92) {
            group.push(j);
            removed.add(j);
          }
        }

        // 保留最详细的版本
        const bestIdx = group.reduce((best, idx) =>
          exactUnique[idx].content.length > exactUnique[best].content.length ? idx : best
        , group[0]);
        result.push(exactUnique[bestIdx]);
      }

      deduplicatorLogger.info(`Embedding dedup: ${exactUnique.length} → ${result.length}`);
      return result;
    } catch (error) {
      // Embedding 失败时回退到 Jaccard
      deduplicatorLogger.warn('Embedding dedup failed, falling back to Jaccard:', error);
      return this.jaccardDeduplicateMessages(messages);
    }
  }

  /**
   * Jaccard 回退去重（消息级别）
   */
  private jaccardDeduplicateMessages(messages: UnifiedMessage[]): Promise<UnifiedMessage[]> {
    // 同步方法包装为 Promise
    return Promise.resolve(this.syncJaccardDeduplicateMessages(messages));
  }

  private syncJaccardDeduplicateMessages(messages: UnifiedMessage[]): UnifiedMessage[] {
    const unique: UnifiedMessage[] = [];
    const processed = new Set<number>();

    for (let i = 0; i < messages.length; i++) {
      if (processed.has(i)) continue;

      const current = messages[i];
      const duplicates: number[] = [i];

      for (let j = i + 1; j < messages.length; j++) {
        if (processed.has(j)) continue;

        const contentA = current.content.trim();
        const contentB = messages[j].content.trim();

        if (contentA === contentB) {
          duplicates.push(j);
          continue;
        }

        if (this.calculateJaccardSimilarity(contentA, contentB) > 0.85) {
          duplicates.push(j);
        }
      }

      if (duplicates.length > 1) {
        const keep = duplicates
          .map(idx => messages[idx])
          .sort((a, b) => b.content.length - a.content.length)[0];
        unique.push(keep);
        duplicates.forEach(idx => processed.add(idx));
      } else {
        unique.push(current);
        processed.add(i);
      }
    }

    return unique;
  }

  /**
   * 对知识片段进行去重
   * 使用 Embedding 语义相似度（更准确），Jaccard 作为回退
   */
  async deduplicate(fragments: KnowledgeFragment[]): Promise<KnowledgeFragment[]> {
    if (fragments.length <= 1) {
      return fragments;
    }

    deduplicatorLogger.info(`Deduplicating ${fragments.length} fragments with embeddings...`);

    try {
      const contents = fragments.map(f => f.content.substring(0, 500));
      const embeddings = await getEmbeddings(contents);

      const n = embeddings.length;
      const removed = new Set<number>();
      const result: KnowledgeFragment[] = [];

      for (let i = 0; i < n; i++) {
        if (removed.has(i)) continue;

        const groupIndices: number[] = [i];
        for (let j = i + 1; j < n; j++) {
          if (removed.has(j)) continue;
          if (cosineSimilarity(embeddings[i], embeddings[j]) > 0.85) {
            groupIndices.push(j);
            removed.add(j);
          }
        }

        if (groupIndices.length > 1) {
          result.push(this.mergeFragments(groupIndices.map(idx => fragments[idx])));
        } else {
          result.push(fragments[i]);
        }
      }

      deduplicatorLogger.info(`Fragment dedup: ${fragments.length} → ${result.length}`);
      return result;
    } catch (error) {
      deduplicatorLogger.warn('Embedding dedup for fragments failed, falling back to Jaccard:', error);
      return this.jaccardDeduplicateFragments(fragments);
    }
  }

  /**
   * Jaccard 回退去重（片段级别）
   */
  private jaccardDeduplicateFragments(fragments: KnowledgeFragment[]): KnowledgeFragment[] {
    const unique: KnowledgeFragment[] = [];
    const processed = new Set<number>();

    for (let i = 0; i < fragments.length; i++) {
      if (processed.has(i)) continue;

      const current = fragments[i];
      const duplicates: number[] = [i];

      for (let j = i + 1; j < fragments.length; j++) {
        if (processed.has(j)) continue;
        if (this.calculateJaccardSimilarity(current.content, fragments[j].content) > 0.85) {
          duplicates.push(j);
        }
      }

      if (duplicates.length > 1) {
        unique.push(this.mergeFragments(duplicates.map(idx => fragments[idx])));
        duplicates.forEach(idx => processed.add(idx));
      } else {
        unique.push(current);
        processed.add(i);
      }
    }

    return unique;
  }

  /**
   * 计算 Jaccard 相似度
   */
  private calculateJaccardSimilarity(text1: string, text2: string): number {
    const tokens1 = this.tokenize(text1);
    const tokens2 = this.tokenize(text2);

    const set1 = new Set(tokens1);
    const set2 = new Set(tokens2);

    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
  }

  private tokenize(text: string): string[] {
    const cleaned = text.replace(/[^\w\u4e00-\u9fa5]/g, ' ');
    return cleaned
      .split(/\s+/)
      .filter(token => token.length > 0);
  }

  /**
   * 合并多个相似的知识片段
   * 保留最完整的版本，合并领域标签和来源
   */
  private mergeFragments(fragments: KnowledgeFragment[]): KnowledgeFragment {
    const sorted = [...fragments].sort(
      (a, b) => b.content.length - a.content.length
    );
    const longest = sorted[0];

    const allDomains = new Set<string>();
    for (const fragment of fragments) {
      for (const domain of fragment.domain) {
        allDomains.add(domain);
      }
    }

    const allSourceIds = new Set<string>();
    for (const fragment of fragments) {
      for (const id of fragment.sourceMessageIds) {
        allSourceIds.add(id);
      }
    }

    return {
      id: longest.id,
      content: longest.content,
      domain: Array.from(allDomains),
      sourceMessageIds: Array.from(allSourceIds),
      embedding: longest.embedding
    };
  }
}
