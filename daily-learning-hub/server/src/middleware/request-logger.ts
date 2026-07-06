import { Request, Response, NextFunction } from 'express';
import { httpLogger } from '../utils/logger';

/**
 * Express 请求日志中间件
 * 记录每个 HTTP 请求的方法、路径、状态码和耗时
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const method = req.method;
  const url = req.originalUrl || req.url;

  // 请求开始日志
  httpLogger.info(`${method} ${url} ← ${req.ip || 'unknown'}`);

  // 响应完成后记录结果
  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';

    if (level === 'error') {
      httpLogger.error(`${method} ${url} → ${status} (${duration}ms)`);
    } else if (level === 'warn') {
      httpLogger.warn(`${method} ${url} → ${status} (${duration}ms)`);
    } else {
      httpLogger.info(`${method} ${url} → ${status} (${duration}ms)`);
    }
  });

  next();
}
