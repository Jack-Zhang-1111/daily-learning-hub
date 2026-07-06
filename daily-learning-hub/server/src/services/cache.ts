import { createHash } from 'crypto';
import { getDatabase } from '../db';
import { ClassifyExtractResult } from '../processors/classify-extract';
import { KnowledgeFragment, QAPair } from '../types';
import { cacheLogger } from '../utils/logger';

/**
 * 增量缓存服务
 * 基于 content hash 缓存分类/抽取结果，避免对相同内容重复调用 LLM
 */
export class CacheService {
  /**
   * 计算消息内容的 hash
   * 将同一会话的所有消息内容排序后拼接，生成确定性 hash
   */
  hashMessages(contents: string[]): string {
    const sorted = [...contents].sort();
    const combined = sorted.join('\n---\n');
    return createHash('sha256').update(combined).digest('hex').substring(0, 32);
  }

  /**
   * 查询缓存：检查是否已有分类+抽取结果
   * 返回 null 表示缓存不存在，需要调用 LLM
   */
  getCachedResult(contentHash: string): ClassifyExtractResult | null {
    try {
      const db = getDatabase();
      const row = db.prepare(
        'SELECT domains, fragments FROM knowledge_cache WHERE content_hash = ?'
      ).get(contentHash) as any;

      if (!row) return null;

      const domains: string[] = JSON.parse(row.domains);
      const rawFragments: any[] = JSON.parse(row.fragments);
      const fragments: KnowledgeFragment[] = rawFragments.map(f => ({
        id: f.id,
        content: f.content,
        domain: f.domain,
        sourceMessageIds: f.sourceMessageIds || [],
        embedding: undefined
      }));

      cacheLogger.debug(`Cache hit for hash ${contentHash}: ${domains.join(',')}, ${fragments.length} fragments`);
      return { domains, fragments };
    } catch (error) {
      cacheLogger.warn('Cache read error:', error);
      return null;
    }
  }

  /**
   * 写入缓存：保存分类+抽取结果
   */
  setCachedResult(contentHash: string, result: ClassifyExtractResult): void {
    try {
      const db = getDatabase();
      db.prepare(`
        INSERT OR REPLACE INTO knowledge_cache (content_hash, domains, fragments, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `).run(
        contentHash,
        JSON.stringify(result.domains),
        JSON.stringify(result.fragments)
      );
      cacheLogger.debug(`Cache stored for hash ${contentHash}`);
    } catch (error) {
      cacheLogger.warn('Cache write error:', error);
    }
  }

  /**
   * 查询 QA 缓存（预留，当前版本 QA 缓存与 knowledge_cache 共用）
   * 后续如需独立 QA 缓存，可在此实现
   */
  getCachedQA(fragmentContents: string[]): QAPair[] | null {
    // QA 缓存当前通过 knowledge_cache 实现（classify-extract 层）
    // 这里预留接口供后续扩展
    return null;
  }

  /**
   * 清理过期缓存（保留最近 30 天）
   */
  cleanExpiredCache(): number {
    try {
      const db = getDatabase();
      const result = db.prepare(`
        DELETE FROM knowledge_cache 
        WHERE updated_at < datetime('now', '-30 days')
      `).run();
      cacheLogger.info(`Cleaned ${result.changes} expired cache entries`);
      return result.changes;
    } catch (error) {
      cacheLogger.warn('Cache cleanup error:', error);
      return 0;
    }
  }
}
