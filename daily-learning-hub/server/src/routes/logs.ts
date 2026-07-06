import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

const router = Router();

const LOG_DIR = process.env.LOG_DIR || path.resolve(__dirname, '../../data/logs');

// 获取日志
router.get('/', (req: Request, res: Response) => {
  try {
    const date = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const logFile = path.join(LOG_DIR, `app-${date}.log`);

    if (!fs.existsSync(logFile)) {
      return res.json({ lines: [], date, available: false });
    }

    const content = fs.readFileSync(logFile, 'utf-8');
    const allLines = content.split('\n').filter(Boolean);
    const maxLines = parseInt(req.query.maxLines as string) || 200;
    const lines = allLines.slice(-maxLines);

    res.json({ lines, date, available: true, total: allLines.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message, lines: [] });
  }
});

// 获取可用日志日期列表
router.get('/dates', (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(LOG_DIR)) {
      return res.json({ dates: [] });
    }

    const dates = fs.readdirSync(LOG_DIR)
      .filter(f => f.startsWith('app-') && f.endsWith('.log'))
      .map(f => f.replace('app-', '').replace('.log', ''))
      .sort()
      .reverse();

    res.json({ dates });
  } catch (error: any) {
    res.status(500).json({ error: error.message, dates: [] });
  }
});

export default router;
