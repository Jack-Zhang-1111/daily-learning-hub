import { UnifiedMessage, KnowledgeFragment } from '../types';
import { MessageCleaner } from './cleaner';
import { SessionSplitter } from './splitter';
import { ClassifyExtractor } from './classify-extract';
import { Deduplicator } from './deduplicator';
import { pipelineLogger } from '../utils/logger';

export class ProcessingPipeline {
  private cleaner: MessageCleaner;
  private splitter: SessionSplitter;
  private classifyExtractor: ClassifyExtractor;
  private deduplicator: Deduplicator;

  constructor(
    private apiKey: string,
    private baseURL: string,
    private model: string
  ) {
    this.cleaner = new MessageCleaner();
    this.splitter = new SessionSplitter();
    this.classifyExtractor = new ClassifyExtractor(apiKey, baseURL, model);
    this.deduplicator = new Deduplicator();
  }

  async process(messages: UnifiedMessage[]): Promise<KnowledgeFragment[]> {
    pipelineLogger.info(`Processing pipeline started with ${messages.length} messages`);

    // Step 1: 消息去重（跨平台）
    pipelineLogger.info('Step 1: Deduplicating messages...');
    const uniqueMessages = await this.deduplicator.deduplicateMessages(messages);
    pipelineLogger.info(`After deduplication: ${uniqueMessages.length} messages`);

    // Step 2: 清洗
    pipelineLogger.info('Step 2: Cleaning messages...');
    const cleanedMessages = this.cleaner.clean(uniqueMessages);
    pipelineLogger.info(`Cleaned: ${cleanedMessages.length} messages remaining`);

    // Step 3: 切分
    pipelineLogger.info('Step 3: Splitting into sessions...');
    const sessions = this.splitter.split(cleanedMessages);
    pipelineLogger.info(`Split into ${sessions.length} sessions`);

    // Step 4: 合并分类+抽取（单次 LLM 调用，并发+批量化）
    pipelineLogger.info('Step 4: Combined classify + extract...');
    const results = await this.classifyExtractor.classifyAndExtract(
      sessions,
      5,  // concurrency: 5 个并发 LLM 请求
      3   // batchSize: 每个 prompt 包含最多 3 个会话
    );
    pipelineLogger.info(`Combined step complete: ${results.reduce((sum, r) => sum + r.fragments.length, 0)} fragments extracted`);

    // Step 5: 知识片段去重
    pipelineLogger.info('Step 5: Deduplicating fragments...');
    const allFragments = results.map(r => r.fragments).flat();
    const deduplicatedFragments = await this.deduplicator.deduplicate(allFragments);
    pipelineLogger.info(`After deduplication: ${deduplicatedFragments.length} unique fragments`);

    return deduplicatedFragments;
  }
}
