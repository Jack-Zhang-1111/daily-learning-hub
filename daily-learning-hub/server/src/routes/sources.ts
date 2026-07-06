import { Router, Request, Response } from 'express';
import { getDatabase, generateId, getCurrentTimestamp } from '../db';
import { SourceConfig, ApiResponse } from '../types';
import { sourceLogger } from '../utils/logger';

const router = Router();

// 获取所有数据源
router.get('/', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const sources = db.prepare('SELECT * FROM sources ORDER BY created_at DESC').all();
    
    // 解析 tags JSON
    const formattedSources = sources.map((source: any) => ({
      ...source,
      tags: source.tags ? JSON.parse(source.tags) : [],
      enabled: Boolean(source.enabled)
    }));

    res.json({
      success: true,
      data: formattedSources
    });
  } catch (error: any) {
    sourceLogger.error('Failed to get sources:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 获取单个数据源
router.get('/:id', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id);

    if (!source) {
      sourceLogger.warn(`Source not found: ${req.params.id}`);
      return res.status(404).json({
        success: false,
        error: 'Source not found'
      });
    }

    const formattedSource = {
      ...(source as any),
      tags: (source as any).tags ? JSON.parse((source as any).tags) : [],
      enabled: Boolean((source as any).enabled)
    };

    res.json({
      success: true,
      data: formattedSource
    });
  } catch (error: any) {
    sourceLogger.error('Failed to get source:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 创建数据源
router.post('/', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { name, platform, type, fileFormat, tags } = req.body;
    const filePath = req.body.file_path ?? req.body.filePath;

    // 验证必填字段
    if (!name || !platform || !type) {
      sourceLogger.warn('Create source: missing required fields');
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: name, platform, type'
      });
    }

    const id = generateId();
    const now = getCurrentTimestamp();

    db.prepare(`
      INSERT INTO sources (id, name, platform, type, file_path, file_format, tags, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(
      id,
      name,
      platform,
      type,
      filePath || null,
      fileFormat || 'auto',
      tags ? JSON.stringify(tags) : null,
      now,
      now
    );

    const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(id);

    sourceLogger.info(`Source created: ${name} (${platform}), id=${id}`);

    res.status(201).json({
      success: true,
      data: source
    });
  } catch (error: any) {
    sourceLogger.error('Failed to create source:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 更新数据源
router.put('/:id', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { name, platform, type, fileFormat, enabled, tags } = req.body;
    const filePath = req.body.file_path ?? req.body.filePath;
    const now = getCurrentTimestamp();

    const existing = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id);
    if (!existing) {
      sourceLogger.warn(`Update source: not found - ${req.params.id}`);
      return res.status(404).json({
        success: false,
        error: 'Source not found'
      });
    }

    db.prepare(`
      UPDATE sources 
      SET name = ?, platform = ?, type = ?, file_path = ?, file_format = ?, 
          enabled = ?, tags = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name || (existing as any).name,
      platform || (existing as any).platform,
      type || (existing as any).type,
      filePath !== undefined ? filePath : (existing as any).file_path,
      fileFormat || (existing as any).file_format,
      enabled !== undefined ? (enabled ? 1 : 0) : (existing as any).enabled,
      tags ? JSON.stringify(tags) : (existing as any).tags,
      now,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id);

    sourceLogger.info(`Source updated: ${req.params.id}`);

    res.json({
      success: true,
      data: updated
    });
  } catch (error: any) {
    sourceLogger.error('Failed to update source:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 删除数据源
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    
    const existing = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id);
    if (!existing) {
      sourceLogger.warn(`Delete source: not found - ${req.params.id}`);
      return res.status(404).json({
        success: false,
        error: 'Source not found'
      });
    }

    // 删除相关的消息和对话
    db.prepare('DELETE FROM messages WHERE source_id = ?').run(req.params.id);
    db.prepare('DELETE FROM conversations WHERE source_id = ?').run(req.params.id);
    db.prepare('DELETE FROM sources WHERE id = ?').run(req.params.id);

    sourceLogger.info(`Source deleted: ${req.params.id}`);

    res.json({
      success: true,
      data: { message: 'Source deleted successfully' }
    });
  } catch (error: any) {
    sourceLogger.error('Failed to delete source:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
