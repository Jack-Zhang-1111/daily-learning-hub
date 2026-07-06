import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getDatabase, closeDatabase } from './db';
import sourceRoutes from './routes/sources';
import collectRoutes from './routes/collect';
import generateRoutes from './routes/generate';
import settingsRoutes from './routes/settings';
import logsRoutes from './routes/logs';
import { requestLogger } from './middleware/request-logger';
import { logger } from './utils/logger';

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// 请求日志中间件
app.use(requestLogger);

// 初始化数据库
getDatabase();

// 路由
app.use('/api/sources', sourceRoutes);
app.use('/api/collect', collectRoutes);
app.use('/api/generate', generateRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/logs', logsRoutes);

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 错误处理中间件
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal server error'
  });
});

// 启动服务器
app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`);
  logger.info('API endpoints:');
  logger.info('  - GET  /api/health');
  logger.info('  - GET  /api/sources');
  logger.info('  - POST /api/sources');
  logger.info('  - POST /api/collect');
  logger.info('  - POST /api/generate');
  logger.info('  - GET  /api/settings');
  logger.info('  - PUT  /api/settings');
});

// 优雅关闭
process.on('SIGINT', () => {
  logger.info('Shutting down gracefully (SIGINT)...');
  closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', () => {
  logger.info('Shutting down gracefully (SIGTERM)...');
  closeDatabase();
  process.exit(0);
});

export default app;
