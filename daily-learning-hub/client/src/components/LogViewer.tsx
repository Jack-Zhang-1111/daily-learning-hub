import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';
import { sharedStyles } from './ui/patterns';

export default function LogViewer() {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.getLogs(undefined, 300);
      setLines(result.lines);
    } catch (e: any) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadLogs();
  }, [open]);

  return (
    <div style={sharedStyles.panel('purple')}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between cursor-pointer"
        style={{ background: 'none', border: 'none', padding: 0 }}
      >
        <h3 style={sharedStyles.sectionTitle('purple')}>
          <span>📋</span> 运行日志
        </h3>
        <span style={{ fontSize: '18px', color: 'var(--hint)', transition: 'transform 0.3s', display: 'inline-block', transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          ▼
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between mb-3 mt-1">
              <p className="text-xs" style={{ color: 'var(--hint)' }}>
                {lines.length > 0 ? `显示最近 ${lines.length} 行` : '今日无日志'}
              </p>
              <button
                onClick={loadLogs}
                disabled={loading}
                className="px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-all disabled:opacity-50"
                style={{
                  background: 'var(--input-bg)',
                  color: 'var(--tab-purple)',
                  border: '1px solid var(--border-purple)',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--tab-purple)'; e.currentTarget.style.boxShadow = '0 0 8px var(--glow-purple)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-purple)'; e.currentTarget.style.boxShadow = 'none'; }}
              >
                {loading ? '刷新中...' : '🔄 刷新'}
              </button>
            </div>

            {error && (
              <div className="text-xs mb-2 p-2 rounded" style={{ background: 'rgba(255,107,107,0.1)', color: 'var(--danger)' }}>
                {error}
              </div>
            )}

            <div
              className="w-full rounded-md overflow-auto"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--border-primary)',
                maxHeight: '400px',
                fontFamily: "'Cascadia Code','Fira Code','Consolas',monospace",
                fontSize: '12px',
                lineHeight: '1.7',
              }}
            >
              {lines.length === 0 && !loading ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--hint)' }}>暂无日志</div>
              ) : (
                lines.map((line, i) => (
                  <div
                    key={i}
                    className="px-3 py-0.5 hover:brightness-110"
                    style={{
                      color: pickColor(line),
                      background: i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'transparent',
                      whiteSpace: 'pre',
                    }}
                  >
                    {line}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function pickColor(line: string): string {
  if (line.includes('ERROR') || line.includes('error')) return 'var(--danger)';
  if (line.includes('WARN')) return 'var(--warning)';
  if (line.includes('Pipeline') || line.includes('Classify') || line.includes('LLM') || line.includes('QA')) return 'var(--tab-cyan)';
  if (line.includes('Cache') || line.includes('Embedding')) return 'var(--tab-purple)';
  if (line.includes('DB') || line.includes('SQL')) return 'var(--success)';
  return 'var(--label)';
}
