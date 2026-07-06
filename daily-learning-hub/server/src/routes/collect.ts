import fs from 'fs';
import { Router, Request, Response } from 'express';
import { getDatabase, generateId, getCurrentTimestamp } from '../db';
import { LogFileAdapter } from '../adapters/LogFileAdapter';
import { WorkBuddyAdapter } from '../adapters/WorkBuddyAdapter';
import { ZCodeAdapter } from '../adapters/ZCodeAdapter';
import { KimiAdapter } from '../adapters/KimiAdapter';
import { OpenCodeAdapter } from '../adapters/OpenCodeAdapter';
import { DoubaoAdapter } from '../adapters/DoubaoAdapter';
import { TraeParser } from '../parsers/TraeParser';
import { WorkBuddyParser } from '../parsers/WorkBuddyParser';
import { ZCodeParser } from '../parsers/ZCodeParser';
import { KimiParser } from '../parsers/KimiParser';
import { OpenCodeParser } from '../parsers/OpenCodeParser';
import { DoubaoParser } from '../parsers/DoubaoParser';
import { UnifiedMessage, ApiResponse } from '../types';
import { collectLogger } from '../utils/logger';

const router = Router();

// 执行采集
router.post('/', async (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { sourceId, since, until } = req.body;

    if (!sourceId) {
      collectLogger.warn('Collection request missing sourceId');
      return res.status(400).json({
        success: false,
        error: 'sourceId is required'
      });
    }

    // 获取数据源配置
    const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(sourceId) as any;
    if (!source) {
      collectLogger.warn(`Source not found: ${sourceId}`);
      return res.status(404).json({
        success: false,
        error: 'Source not found'
      });
    }

    if (!source.enabled) {
      collectLogger.warn(`Source is disabled: ${sourceId}`);
      return res.status(400).json({
        success: false,
        error: 'Source is disabled'
      });
    }

    collectLogger.info(`Starting collection for source: ${source.name} (${source.platform})`);

    // 根据平台创建适配器
    let adapter;
    if (source.platform === 'workbuddy') {
      adapter = new WorkBuddyAdapter();
    } else if (source.platform === 'zcode') {
      adapter = new ZCodeAdapter();
    } else if (source.platform === 'kimi') {
      adapter = new KimiAdapter();
    } else if (source.platform === 'opencode') {
      adapter = new OpenCodeAdapter();
    } else if (source.platform === 'doubao') {
      adapter = new DoubaoAdapter();
    } else {
      adapter = new LogFileAdapter();
    }
    
    // 健康检查（是否真的有今日数据变动）
    const isHealthy = await adapter.healthCheck({
      id: source.id,
      name: source.name,
      platform: source.platform,
      type: source.type,
      filePath: source.file_path,
      fileFormat: source.file_format,
      enabled: Boolean(source.enabled),
      tags: source.tags ? JSON.parse(source.tags) : [],
      status: source.status
    });

    if (!isHealthy) {
      // 先确认数据源目录是否存在（物理不可访问）
      const pathExists = source.file_path && fs.existsSync(source.file_path);
      if (!pathExists) {
        collectLogger.error(`Source path not found: ${source.file_path}`);
        db.prepare('UPDATE sources SET status = ? WHERE id = ?').run('error', sourceId);
        return res.status(400).json({
          success: false,
          error: '数据源路径不存在，请检查配置。'
        });
      }

      // 路径存在但今日无数据变动 → Blank
      collectLogger.info(`Source ${source.name}: no data changes today (Blank)`);
      db.prepare('UPDATE sources SET status = ? WHERE id = ?').run('active', sourceId);
      return res.json({
        success: true,
        blank: true,
        data: {
          conversationId: null,
          messageCount: 0,
          startTime: null,
          endTime: null
        }
      });
    }

    // 获取原始数据
    // 默认采集"今天" 0:00 - 23:59:59（本地时间），而非过去24小时
    const today = new Date();
    const sinceDate = since 
      ? new Date(since) 
      : new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0);
    const untilDate = until 
      ? new Date(until) 
      : new Date();  // 默认到当前时刻，而非 23:59:59

    const rawData = await adapter.fetchRaw(
      {
        id: source.id,
        name: source.name,
        platform: source.platform,
        type: source.type,
        filePath: source.file_path,
        fileFormat: source.file_format,
        enabled: Boolean(source.enabled),
        tags: source.tags ? JSON.parse(source.tags) : [],
        status: source.status
      },
      sinceDate,
      untilDate
    );

    collectLogger.info(`Raw data fetched, platform: ${rawData.platform}, contentType: ${rawData.contentType}`);

    // 根据平台创建解析器
    let parser;
    if (rawData.platform === 'workbuddy') {
      parser = new WorkBuddyParser();
    } else if (rawData.platform === 'zcode') {
      parser = new ZCodeParser();
    } else if (rawData.platform === 'kimi') {
      parser = new KimiParser();
    } else if (rawData.platform === 'opencode') {
      parser = new OpenCodeParser();
    } else if (rawData.platform === 'doubao') {
      parser = new DoubaoParser();
    } else {
      parser = new TraeParser();
    }
    
    // 解析消息
    const messages = parser.parse(rawData);
    collectLogger.info(`Parsed ${messages.length} messages`);

    // 二次过滤：严格只保留 sinceDate ~ untilDate 范围内的消息（兜底，防止时区/边界问题）
    const filteredMessages = messages.filter(msg => {
      const t = msg.timestamp.getTime();
      return t >= sinceDate.getTime() && t <= untilDate.getTime();
    });
    collectLogger.info(`After time filter: ${filteredMessages.length} messages`);

    // 健康检查通过了（今日有数据变动），但未采集到任何消息 → 适配器异常
    if (filteredMessages.length === 0 && isHealthy) {
      collectLogger.error(`Health check passed but 0 messages collected for ${source.name} — adapter parse failure`);
      db.prepare('UPDATE sources SET status = ? WHERE id = ?').run('error', sourceId);
      return res.status(500).json({
        success: false,
        error: '数据源今日有改动但未采集到任何消息，请检查适配器是否正确。'
      });
    }

    // 存储到数据库
    const conversationId = generateId();
    const now = getCurrentTimestamp();

    // 创建对话记录
    db.prepare(`
      INSERT INTO conversations (id, source_id, platform, session_id, start_time, end_time, message_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      conversationId,
      sourceId,
      source.platform,
      rawData.sourceId,
      filteredMessages.length > 0 ? filteredMessages[0].timestamp.toISOString() : now,
      filteredMessages.length > 0 ? filteredMessages[filteredMessages.length - 1].timestamp.toISOString() : now,
      filteredMessages.length,
      now
    );

    // 插入消息
    const insertMessage = db.prepare(`
      INSERT INTO messages (id, conversation_id, source_id, platform, session_id, timestamp, role, content, model, source_type, raw_size, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((msgs: UnifiedMessage[]) => {
      for (const msg of msgs) {
        insertMessage.run(
          generateId(),
          conversationId,
          sourceId,
          msg.platform,
          msg.sessionId,
          msg.timestamp.toISOString(),
          msg.role,
          msg.content,
          msg.metadata.model,
          msg.metadata.sourceType,
          msg.metadata.rawSize || null,
          now
        );
      }
    });

    insertMany(filteredMessages);

    // 更新数据源状态
    db.prepare('UPDATE sources SET status = ?, updated_at = ? WHERE id = ?').run('active', now, sourceId);

    collectLogger.info(`Collection completed: ${filteredMessages.length} messages saved for source ${source.name}`);

    res.json({
      success: true,
      data: {
        conversationId,
        messageCount: filteredMessages.length,
        startTime: filteredMessages.length > 0 ? filteredMessages[0].timestamp.toISOString() : null,
        endTime: filteredMessages.length > 0 ? filteredMessages[filteredMessages.length - 1].timestamp.toISOString() : null
      }
    });
  } catch (error: any) {
    collectLogger.error('Collection error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 获取采集历史
router.get('/history', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const conversations = db.prepare(`
      SELECT c.*, s.name as source_name 
      FROM conversations c
      LEFT JOIN sources s ON c.source_id = s.id
      ORDER BY c.created_at DESC
      LIMIT 50
    `).all();

    res.json({
      success: true,
      data: conversations
    });
  } catch (error: any) {
    collectLogger.error('Failed to get collection history:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 获取对话消息
router.get('/conversations/:id/messages', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const messages = db.prepare(`
      SELECT * FROM messages 
      WHERE conversation_id = ?
      ORDER BY timestamp ASC
    `).all(req.params.id);

    res.json({
      success: true,
      data: messages
    });
  } catch (error: any) {
    collectLogger.error('Failed to get conversation messages:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
