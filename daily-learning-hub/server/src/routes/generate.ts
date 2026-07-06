import { Router, Request, Response } from 'express';
import path from 'path';
import { getDatabase, generateId, getCurrentTimestamp } from '../db';
import { ProcessingPipeline } from '../processors/pipeline';
import { QAGenerator } from '../output/qa-generator';
import { WordRenderer } from '../output/word-renderer';
import { AppSettings, ProcessingProgress } from '../types';
import { generateLogger } from '../utils/logger';

const router = Router();

// 生成文档
router.post('/', async (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { conversationId, date } = req.body;

    // 获取设置
    const settingsRows = db.prepare('SELECT key, value FROM settings').all();
    const settings: any = {};
    settingsRows.forEach((row: any) => {
      try {
        settings[row.key] = JSON.parse(row.value);
      } catch {
        settings[row.key] = row.value;
      }
    });

    const apiKey = settings.llmApiKey;
    const baseURL = settings.llmBaseURL || 'https://api.deepseek.com/v1';
    const model = settings.llmModel || 'deepseek-chat';
    const outputDir = settings.outputDir || path.resolve(__dirname, '../../data/output');

    if (!apiKey) {
      generateLogger.warn('LLM API Key not configured');
      return res.status(400).json({
        success: false,
        error: 'LLM API Key not configured. Please set it in Settings.'
      });
    }

    // 获取消息
    let messages;
    if (conversationId) {
      messages = db.prepare(`
        SELECT * FROM messages 
        WHERE conversation_id = ?
        ORDER BY timestamp ASC
      `).all(conversationId);
    } else {
      // 获取指定日期的所有消息
      const targetDate = date || new Date().toISOString().split('T')[0];
      messages = db.prepare(`
        SELECT * FROM messages 
        WHERE DATE(timestamp) = ?
        ORDER BY timestamp ASC
      `).all(targetDate);
    }

    if (!messages || messages.length === 0) {
      generateLogger.warn('No messages found for generation');
      return res.status(400).json({
        success: false,
        error: 'No messages found for the specified criteria'
      });
    }

    generateLogger.info(`Processing ${messages.length} messages...`);

    // 将从数据库读取的消息的 timestamp 字符串转为 Date 对象
    const normalizedMessages = messages.map((msg: any) => ({
      ...msg,
      timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date()
    }));

    // 处理流水线
    const pipeline = new ProcessingPipeline(apiKey, baseURL, model);
    const fragments = await pipeline.process(normalizedMessages);

    generateLogger.info(`Generated ${fragments.length} knowledge fragments`);

    // 生成 QA 对（从消息中提取真实平台名）
    const platform = normalizedMessages[0]?.platform || 'unknown';
    const qaGenerator = new QAGenerator(apiKey, baseURL, model, platform);
    const qaPairs = await qaGenerator.generate(fragments);

    generateLogger.info(`Generated ${qaPairs.length} QA pairs`);

    // 保存到数据库
    const now = getCurrentTimestamp();
    
    // 保存知识片段
    const insertFragment = db.prepare(`
      INSERT INTO knowledge_fragments (id, content, domains, source_message_ids, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const fragment of fragments) {
      insertFragment.run(
        fragment.id,
        fragment.content,
        JSON.stringify(fragment.domain),
        JSON.stringify(fragment.sourceMessageIds),
        now
      );
    }

    // 保存 QA 对
    const insertQA = db.prepare(`
      INSERT INTO qa_pairs (id, question, answer, source_platform, source_time, domains, importance, fragment_ids, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const qa of qaPairs) {
      insertQA.run(
        generateId(),
        qa.question,
        qa.answer,
        qa.sourcePlatform,
        qa.sourceTime,
        JSON.stringify(qa.domain),
        qa.importance,
        null,
        now
      );
    }

    // 生成 Word 文档
    const renderer = new WordRenderer();
    const targetDate = date || new Date().toISOString().split('T')[0];
    const outputPath = await renderer.render(qaPairs, targetDate, outputDir);

    generateLogger.info(`Word document generated: ${outputPath}`);

    res.json({
      success: true,
      data: {
        fragmentCount: fragments.length,
        qaPairCount: qaPairs.length,
        outputPath,
        date: targetDate
      }
    });
  } catch (error: any) {
    generateLogger.error('Generation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 获取 QA 对列表
router.get('/qa-pairs', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { date } = req.query;

    let query = 'SELECT * FROM qa_pairs';
    const params: any[] = [];

    if (date) {
      query += ' WHERE DATE(source_time) = ?';
      params.push(date);
    }

    query += ' ORDER BY source_time DESC';

    const qaPairs = db.prepare(query).all(...params);

    // 解析 JSON 字段
    const formattedPairs = qaPairs.map((qa: any) => ({
      ...qa,
      domains: JSON.parse(qa.domains)
    }));

    res.json({
      success: true,
      data: formattedPairs
    });
  } catch (error: any) {
    generateLogger.error('Failed to get QA pairs:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 获取统计信息
router.get('/stats', (req: Request, res: Response) => {
  try {
    const db = getDatabase();

    const totalMessages = db.prepare('SELECT COUNT(*) as count FROM messages').get() as any;
    const totalConversations = db.prepare('SELECT COUNT(*) as count FROM conversations').get() as any;
    const totalQAPairs = db.prepare('SELECT COUNT(*) as count FROM qa_pairs').get() as any;
    const totalFragments = db.prepare('SELECT COUNT(*) as count FROM knowledge_fragments').get() as any;

    // 获取今日统计
    const today = new Date().toISOString().split('T')[0];
    const todayMessages = db.prepare('SELECT COUNT(*) as count FROM messages WHERE DATE(timestamp) = ?').get(today) as any;
    const todayQAPairs = db.prepare('SELECT COUNT(*) as count FROM qa_pairs WHERE DATE(source_time) = ?').get(today) as any;

    res.json({
      success: true,
      data: {
        total: {
          messages: totalMessages.count,
          conversations: totalConversations.count,
          qaPairs: totalQAPairs.count,
          fragments: totalFragments.count
        },
        today: {
          messages: todayMessages.count,
          qaPairs: todayQAPairs.count
        }
      }
    });
  } catch (error: any) {
    generateLogger.error('Failed to get stats:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
