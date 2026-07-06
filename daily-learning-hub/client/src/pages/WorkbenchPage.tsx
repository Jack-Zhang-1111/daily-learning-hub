import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Source } from '../services/api';
import { sharedStyles, applyBtnHover, applyInputFocus } from '../components/ui/patterns';

interface WorkbenchPageProps {
  sources: Source[];
  onCollect: (sourceId: string) => Promise<{ messageCount: number } | undefined>;
  onGenerate: () => void;
  isGenerating: boolean;
  isCollecting?: boolean;
  lastCollectResult: string | null;
  lastGenerateResult: string | null;
  lastOutputPath: string | null;
  lastQAPairCount: number | null;
}

const downloadFormats = [
  { format: 'Word',      icon: '📄', ext: '.docx', color: 'var(--tab-cyan)' },
  { format: 'Markdown',  icon: '📝', ext: '.md',   color: 'var(--label)' },
  { format: 'HTML',      icon: '🌐', ext: '.html', color: 'var(--warning)' },
  { format: 'PDF',       icon: '📕', ext: '.pdf',  color: 'var(--danger)' },
];

export default function WorkbenchPage({
  sources, onCollect, onGenerate, isGenerating, isCollecting,
  lastCollectResult, lastGenerateResult, lastOutputPath, lastQAPairCount,
}: WorkbenchPageProps) {
  const [clipboardText, setClipboardText] = useState('');
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [parsingResult, setParsingResult] = useState<string | null>(null);
  const localSources = sources.filter((s) => s.type === 'local_file' && s.enabled);
  const totalMessages = lastCollectResult ? parseInt(lastCollectResult.match(/\d+/)?.[0] || '0') : 0;

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) { setClipboardText(text); parsePreview(text); }
    } catch { /* noop */ }
  };

  const handleCollect = async (srcId: string) => {
    setCollectingId(srcId);
    try {
      await onCollect(srcId);
    } finally {
      setCollectingId(null);
    }
  };

  const parsePreview = (text: string) => {
    if (!text.trim()) { setParsingResult(null); return; }
    const lines = text.split('\n').filter((l) => l.trim());
    const preview = lines.slice(0, 20).map((l) => {
      const t = l.trim().substring(0, 80);
      return t.length < l.trim().length ? t + '...' : t;
    }).join('\n');
    setParsingResult(preview + (lines.length > 20 ? `\n\n... 共 ${lines.length} 行` : ''));
  };

  const panelCard = sharedStyles.panel('cyan');
  const statCard = sharedStyles.statCard('cyan');
  const cyanHover = applyBtnHover('cyan');
  const inputFocus = applyInputFocus('cyan');

  return (
    <motion.div
      className="flex flex-col"
      style={{ gap: '32px' }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* ============================================================
          Dashboard 统计卡片行
          ============================================================ */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div style={statCard} whileHover={{ y: -2, borderColor: 'rgba(34,209,217,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
            style={{ background: 'rgba(34,209,217,0.12)' }}>📨</div>
          <div>
            <div style={sharedStyles.statValue('var(--tab-cyan)')}>{totalMessages || '—'}</div>
            <div style={sharedStyles.statLabel()}>今日采集消息数</div>
          </div>
        </motion.div>
        <motion.div style={statCard} whileHover={{ y: -2, borderColor: 'rgba(34,209,217,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
            style={{ background: 'rgba(34,209,217,0.12)' }}>🏷️</div>
          <div>
            <div style={sharedStyles.statValue('var(--title)')}>{sources.filter(s => s.enabled).length || '—'}</div>
            <div style={sharedStyles.statLabel()}>活跃数据源</div>
          </div>
        </motion.div>
        <motion.div style={statCard} whileHover={{ y: -2, borderColor: 'rgba(34,209,217,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
            style={{ background: 'rgba(34,209,217,0.12)' }}>📖</div>
          <div>
            <div style={sharedStyles.statValue('var(--label)')}>{lastQAPairCount ?? '—'}</div>
            <div style={sharedStyles.statLabel()}>上次生成 QA 对</div>
          </div>
        </motion.div>
      </div>

      {/* ============================================================
          居中主 CTA：生成学习总结（页面视觉重心）
          ============================================================ */}
      <div
        style={{
          ...panelCard,
          alignItems: 'center',
          textAlign: 'center',
          borderColor: 'var(--border-cyan)',
          padding: '32px 24px',
        }}
      >
        <div className="text-3xl mb-3">✨</div>
        <h2 className="text-lg font-bold mb-1" style={{ color: 'var(--title)' }}>生成学习总结</h2>
        <p className="text-sm mb-6" style={{ color: 'var(--hint)' }}>
          将采集到的对话内容通过 LLM 分析、分类、抽取，生成结构化 QA 学习文档
        </p>

        {lastGenerateResult && (
          <motion.div
            className="mb-5 px-4 py-2 rounded-md text-sm"
            style={{ background: 'rgba(34,209,217,0.1)', color: 'var(--tab-cyan)' }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          >
            {lastGenerateResult}
          </motion.div>
        )}

        <button
          onClick={onGenerate}
          disabled={isGenerating}
          className="px-12 py-4 rounded-md text-base font-bold cursor-pointer transition-all ripple-effect disabled:opacity-60 disabled:cursor-wait"
          style={sharedStyles.buttonGradient('cyan')}
          onMouseEnter={(e) => {
            if (!isGenerating) { e.currentTarget.style.transform = 'scale(1.03)'; e.currentTarget.style.boxShadow = '0 0 32px var(--glow-cyan)'; }
          }}
          onMouseLeave={(e) => {
            if (!isGenerating) { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = ''; }
          }}
        >
          {isGenerating ? '⏳ 生成中...' : '✨ 生成学习总结'}
        </button>
      </div>

      {/* ============================================================
          双卡片：本地采集 + 剪贴板（左右 6:4 栅格）
          ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-[6fr_4fr] gap-6 items-stretch">
        {/* ===== 左侧：本地日志采集 ===== */}
        <div style={panelCard}>
          <h2 style={sharedStyles.sectionTitle('cyan')}>
            <span>📁</span> 本地日志采集
          </h2>

          {localSources.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center py-12">
              <p className="text-sm text-left" style={{ color: 'var(--hint)' }}>暂无本地数据源</p>
              <p className="text-xs text-left mt-1" style={{ color: 'var(--hint)' }}>请先在「设置」中添加本地日志路径</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-2.5">
              {localSources.map((src) => (
                <div
                  key={src.id}
                  className="flex items-center gap-4 p-3.5 rounded-md transition-all"
                  style={{ background: 'var(--input-bg)' }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[15px] text-left" style={{ color: 'var(--title)' }}>{src.name}</div>
                    <div className="text-xs mt-0.5 truncate text-left" style={{ color: 'var(--hint)' }}>
                      {src.file_path || '本地路径'}
                    </div>
                  </div>
                  <button
                    onClick={() => handleCollect(src.id)}
                    disabled={collectingId === src.id || isCollecting}
                    className="px-4 py-2 rounded-md text-sm font-semibold cursor-pointer shrink-0 transition-all disabled:opacity-50 disabled:cursor-wait"
                    style={sharedStyles.button('cyan')}
                    {...cyanHover}
                  >
                    {collectingId === src.id ? '采集中...' : '采集'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {lastCollectResult && (
            <motion.div
              className="mt-4 p-3 rounded-md text-sm text-left"
              style={{ background: 'rgba(34,209,217,0.1)', color: 'var(--tab-cyan)' }}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            >
              {lastCollectResult}
            </motion.div>
          )}
        </div>

        {/* ===== 右侧：剪贴板粘贴 ===== */}
        <div style={panelCard}>
          <div className="flex items-center justify-between mb-4">
            <h2 style={{ ...sharedStyles.sectionTitle('cyan'), marginBottom: 0 }}>
              <span>📋</span> 剪贴板粘贴
            </h2>
            <button
              onClick={handlePasteFromClipboard}
              className="px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-all shrink-0"
              style={sharedStyles.buttonGhost('cyan')}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--tab-cyan)'; e.currentTarget.style.color = 'var(--tab-cyan)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-cyan)'; e.currentTarget.style.color = 'var(--label)'; }}
            >
              📎 读取剪贴板
            </button>
          </div>

          <textarea
            value={clipboardText}
            onChange={(e) => { setClipboardText(e.target.value); parsePreview(e.target.value); }}
            placeholder="在网页 AI 中 Ctrl+A 全选对话 → Ctrl+C 复制 → 粘贴到这里"
            className="w-full flex-1 min-h-[160px] p-3 rounded-md text-sm resize-none outline-none transition-all"
            style={sharedStyles.input('cyan')}
            {...inputFocus}
          />

          {parsingResult && (
            <div className="mt-3">
              <div className="text-xs mb-1.5 text-left" style={{ color: 'var(--hint)' }}>解析预览</div>
              <div
                className="p-3 rounded-md text-xs font-mono max-h-32 overflow-y-auto text-left"
                style={{ background: 'var(--input-bg)', color: 'var(--label)', whiteSpace: 'pre-wrap' }}
              >
                {parsingResult}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ============================================================
          下部：最近生成文档预览
          ============================================================ */}
      {lastOutputPath && (
        <motion.div
          style={panelCard}
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2 style={sharedStyles.sectionTitle('cyan')}>
            <span>📖</span> 最近生成的文档
          </h2>

          <div
            className="rounded-md p-6 mb-4 max-h-64 overflow-y-auto"
            style={{ background: 'var(--input-bg)', fontFamily: "'PingFang SC','Microsoft YaHei',sans-serif" }}
          >
            <div className="max-w-2xl mx-auto">
              <h1 className="text-lg font-bold mb-2 text-center" style={{ color: 'var(--tab-cyan)' }}>每日学习总结</h1>
              <p className="text-center text-sm mb-6" style={{ color: 'var(--hint)' }}>
                共 {lastQAPairCount || 0} 个问答对
              </p>
              <div className="space-y-4">
                <div className="p-4 rounded-md" style={{ background: 'var(--panel-primary)' }}>
                  <div className="text-[15px] font-semibold mb-1 text-left" style={{ color: 'var(--label)' }}>Q: 什么是闭包？</div>
                  <div className="text-sm text-left" style={{ color: 'var(--title)' }}>A: 闭包是指函数能够访问其外部作用域中变量的能力...</div>
                </div>
                <p className="text-center text-xs" style={{ color: 'var(--hint)' }}>
                  ... 共 {lastQAPairCount || 0} 个问答对 ...
                </p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-medium mb-2 text-left" style={{ color: 'var(--hint)' }}>下载格式</h3>
            <div className="flex gap-2 flex-wrap">
              {downloadFormats.map((f) => (
                <button
                  key={f.format}
                  className="px-4 py-2 rounded-md text-sm font-semibold cursor-pointer transition-all flex items-center gap-1.5"
                  style={{
                    background: 'var(--input-bg)', color: f.color,
                    border: '1px solid var(--border-cyan)',
                  }}
                  onClick={() => {
                    const extMap = { Word: 'docx', Markdown: 'md', HTML: 'html', PDF: 'pdf' };
                    window.open(`http://localhost:3001/api/generate/download/${extMap[f.format as keyof typeof extMap]}`, '_blank');
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(34,209,217,0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--input-bg)'; e.currentTarget.style.transform = 'translateY(0)'; }}
                >
                  {f.icon} {f.format}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
