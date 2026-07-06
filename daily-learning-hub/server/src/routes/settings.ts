import { Router, Request, Response } from 'express';
import path from 'path';
import { getDatabase, getCurrentTimestamp } from '../db';
import { AppSettings, ApiResponse } from '../types';
import { settingsLogger } from '../utils/logger';

const router = Router();

// 默认设置
const DEFAULT_SETTINGS: AppSettings = {
  outputDir: path.resolve(__dirname, '../../data/output'),
  llmApiKey: '',
  llmBaseURL: 'https://api.deepseek.com/v1',
  llmModel: 'deepseek-chat'
};

// 获取设置
router.get('/', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const rows = db.prepare('SELECT key, value FROM settings').all();
    
    const settings: any = { ...DEFAULT_SETTINGS };
    rows.forEach((row: any) => {
      try {
        settings[row.key] = JSON.parse(row.value);
      } catch {
        settings[row.key] = row.value;
      }
    });

    res.json({
      success: true,
      data: settings
    });
  } catch (error: any) {
    settingsLogger.error('Failed to get settings:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 更新设置
router.put('/', (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const now = getCurrentTimestamp();
    const settings: Partial<AppSettings> = req.body;

    // 验证设置字段
    const validKeys = ['outputDir', 'llmApiKey', 'llmBaseURL', 'llmModel'];
    
    for (const [key, value] of Object.entries(settings)) {
      if (!validKeys.includes(key)) {
        continue;
      }

      const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
      
      db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?
      `).run(key, stringValue, now, stringValue, now);
    }

    // 返回更新后的设置
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const updatedSettings: any = { ...DEFAULT_SETTINGS };
    rows.forEach((row: any) => {
      try {
        updatedSettings[row.key] = JSON.parse(row.value);
      } catch {
        updatedSettings[row.key] = row.value;
      }
    });

    settingsLogger.info('Settings updated');

    res.json({
      success: true,
      data: updatedSettings
    });
  } catch (error: any) {
    settingsLogger.error('Failed to update settings:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 测试 LLM 连接
router.post('/test-llm', async (req: Request, res: Response) => {
  try {
    const { apiKey, baseURL, model } = req.body;
    
    if (!apiKey) {
      settingsLogger.warn('LLM test: API Key missing');
      return res.status(400).json({
        success: false,
        error: 'API Key is required'
      });
    }

    const testURL = baseURL || 'https://api.deepseek.com/v1';
    const testModel = model || 'deepseek-chat';

    settingsLogger.info(`Testing LLM connection: ${testURL} with model ${testModel}`);

    const response = await fetch(`${testURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: testModel,
        messages: [
          { role: 'user', content: 'Hello, this is a test message. Please respond with "OK".' }
        ],
        max_tokens: 10
      })
    });

    if (!response.ok) {
      const errorData = await response.json() as any;
      settingsLogger.error(`LLM test failed: HTTP ${response.status} - ${errorData.error?.message || response.statusText}`);
      throw new Error(errorData.error?.message || `HTTP ${response.status}`);
    }

    const data = await response.json() as any;
    const reply = data.choices?.[0]?.message?.content || '';

    settingsLogger.info('LLM connection test successful');

    res.json({
      success: true,
      data: {
        message: 'LLM connection successful',
        reply: reply.substring(0, 100)
      }
    });
  } catch (error: any) {
    settingsLogger.error('LLM test error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
