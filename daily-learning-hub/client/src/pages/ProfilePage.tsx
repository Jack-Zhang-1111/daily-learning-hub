import { motion } from 'framer-motion';
import type { Source, Settings } from '../services/api';
import { sharedStyles } from '../components/ui/patterns';

interface ProfilePageProps {
  sources: Source[];
  settings: Settings | null;
  lastOutputPath: string | null;
  lastQAPairCount: number | null;
  onNavigate: (tab: 'workbench' | 'settings') => void;
}

export default function ProfilePage({ sources, settings, lastOutputPath, lastQAPairCount, onNavigate }: ProfilePageProps) {
  const hasLLM = !!(settings?.llmApiKey);
  const hasOutput = !!lastOutputPath;
  const hasSources = sources.length > 0;
  const total = sources.length;
  const enabled = sources.filter((s) => s.enabled).length;

  const cardStyle = sharedStyles.panel('orange');
  const statCardStyle = sharedStyles.statCard('orange');

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      {/* ================================================================
          空状态 — 分步骤引导体验（未配置任何信息时显示）
          ================================================================ */}
      {!hasLLM && total === 0 && !hasOutput ? (
        <div className="flex flex-col items-center" style={{ paddingTop: '16vh', paddingBottom: '20vh' }}>
          <div className="text-center max-w-lg">
            <div className="text-6xl mb-6 opacity-50">🚀</div>
            <h2 className="text-2xl font-bold mb-2" style={{ color: 'var(--title)' }}>欢迎使用学无止境</h2>
            <p className="text-sm mb-10" style={{ color: 'var(--hint)' }}>
              跨平台 AI 对话知识整合，每天 5 分钟回顾学习成果
            </p>

            {/* 三步引导卡片 */}
            <div className="grid gap-4 mb-8">
              <StepGuide
                num={1}
                title="配置 LLM"
                desc="填写 API Key 和模型，系统将用它来分析和总结对话"
                color="var(--tab-purple)"
                active={!hasLLM}
                onClick={() => onNavigate('settings')}
                btnLabel="去配置"
              />
              <StepGuide
                num={2}
                title="添加数据源"
                desc="添加 Trae、ZCode、ChatGPT 等平台的日志或剪贴板通道"
                color="var(--tab-purple)"
                active={hasLLM && !hasSources}
                onClick={() => onNavigate('settings')}
                btnLabel="去添加"
              />
              <StepGuide
                num={3}
                title="采集并生成"
                desc="在工作台采集对话 → AI 分析 → 一键生成 Word 学习文档"
                color="var(--tab-cyan)"
                active={hasLLM && hasSources && !hasOutput}
                onClick={() => onNavigate('workbench')}
                btnLabel="去工作台"
              />
            </div>

            <button onClick={() => onNavigate('settings')}
              className="px-8 py-3.5 rounded-md text-base font-bold cursor-pointer transition-all"
              style={sharedStyles.buttonGradient('orange')}
              onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 0 24px var(--glow-orange)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              ⚡ 开始配置
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col" style={{ gap: '32px' }}>
          {/* 头像行 */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full flex items-center justify-center text-xl shrink-0"
              style={{ background: 'var(--panel-primary)', border: '2px solid var(--border-orange)' }}
            >👤</div>
            <div>
              <h2 style={sharedStyles.sectionTitle('orange')}>我的配置概览</h2>
              <p className="text-xs" style={{ color: 'var(--hint)', marginTop: '-8px' }}>一目了然查看当前系统配置状态</p>
            </div>
          </div>

          {/* 三列 stat 卡片（统一尺寸） */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <motion.div style={statCardStyle} whileHover={{ y: -2, borderColor: 'rgba(255,159,67,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
              <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
                style={{ background: 'rgba(255,159,67,0.12)' }}>🤖</div>
              <div>
                <div style={sharedStyles.statValue(hasLLM ? 'var(--success)' : 'var(--danger)')}>
                  {hasLLM ? '已配置' : '未配置'}
                </div>
                <div style={sharedStyles.statLabel()}>LLM 状态</div>
              </div>
            </motion.div>

            <motion.div style={statCardStyle} whileHover={{ y: -2, borderColor: 'rgba(255,159,67,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
              <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
                style={{ background: 'rgba(255,159,67,0.12)' }}>📡</div>
              <div>
                <div style={sharedStyles.statValue('var(--title)')}>{enabled}/{total}</div>
                <div style={sharedStyles.statLabel()}>已启用 / 总数据源</div>
              </div>
            </motion.div>

            <motion.div style={statCardStyle} whileHover={{ y: -2, borderColor: 'rgba(255,159,67,0.4)', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' }}>
              <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
                style={{ background: 'rgba(255,159,67,0.12)' }}>📖</div>
              <div>
                <div style={sharedStyles.statValue('var(--tab-orange)')}>{lastQAPairCount ?? '—'}</div>
                <div style={sharedStyles.statLabel()}>生成 QA 对</div>
              </div>
            </motion.div>
          </div>

          {/* LLM 配置详情卡片 */}
          <motion.div style={cardStyle} whileHover={{ y: -2, borderColor: 'rgba(255,159,67,0.4)' }}>
            <h3 style={sharedStyles.sectionTitle('orange')}>
              <span>🤖</span> LLM 配置详情
            </h3>
            {hasLLM ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-xs mb-1" style={{ color: 'var(--hint)' }}>模型</div>
                  <div className="font-semibold" style={{ color: 'var(--title)' }}>{settings?.llmModel || '-'}</div>
                </div>
                <div>
                  <div className="text-xs mb-1" style={{ color: 'var(--hint)' }}>Base URL</div>
                  <div className="font-semibold text-xs truncate" style={{ color: 'var(--label)' }}>{settings?.llmBaseURL || '-'}</div>
                </div>
                <div>
                  <div className="text-xs mb-1" style={{ color: 'var(--hint)' }}>API Key</div>
                  <div className="font-semibold" style={{ color: 'var(--success)' }}>••••••••</div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <p className="text-sm" style={{ color: 'var(--hint)' }}>还没有配置 LLM</p>
                <button onClick={() => onNavigate('settings')}
                  className="px-4 py-2 rounded-md text-sm font-semibold cursor-pointer transition-all"
                  style={sharedStyles.button('orange')}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 0 14px var(--glow-orange)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = ''; }}
                >
                  去配置
                </button>
              </div>
            )}
          </motion.div>

          {/* 输出配置 + 快捷操作 双栏 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div style={cardStyle}>
              <h3 style={sharedStyles.sectionTitle('orange')}>
                <span>📁</span> 输出配置
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs mb-1" style={{ color: 'var(--hint)' }}>输出目录</div>
                  <div className="font-semibold text-xs truncate" style={{ color: 'var(--label)' }}>{settings?.outputDir || '未配置'}</div>
                </div>
                <div>
                  <div className="text-xs mb-1" style={{ color: 'var(--hint)' }}>文档总数</div>
                  <div className="font-semibold" style={{ color: 'var(--tab-orange)' }}>{hasOutput ? '1+' : '0'}</div>
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={sharedStyles.sectionTitle('orange')}>
                <span>⚡</span> 快捷操作
              </h3>
              <div className="flex flex-wrap gap-2.5">
                <QuickBtn color="var(--tab-cyan)" glow="var(--glow-cyan)" onClick={() => onNavigate('workbench')}>
                  💻 工作台
                </QuickBtn>
                <QuickBtn color="var(--tab-purple)" glow="var(--glow-purple)" onClick={() => onNavigate('settings')}>
                  ⚙️ 设置
                </QuickBtn>
                {!hasLLM && (
                  <QuickBtn color="var(--warning)" glow="rgba(240,192,96,0.3)" onClick={() => onNavigate('settings')}>
                    ⚠️ 配置 LLM
                  </QuickBtn>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

/* ---------- 分步引导组件 ---------- */

function StepGuide({ num, title, desc, color, active, onClick, btnLabel }: {
  num: number; title: string; desc: string; color: string; active: boolean; onClick: () => void; btnLabel: string;
}) {
  return (
    <motion.div
      className="flex items-center gap-4 p-4 rounded-lg text-left"
      style={{
        background: active ? `${color}12` : 'var(--panel-primary)',
        border: `1px solid ${active ? color : 'var(--border-primary)'}`,
        opacity: active ? 1 : 0.55,
      }}
      whileHover={active ? { scale: 1.02, borderColor: color } : {}}
    >
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
        style={{
          background: active ? color : 'var(--input-bg)',
          color: active ? '#0a1628' : 'var(--hint)',
        }}
      >
        {num}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold" style={{ color: active ? color : 'var(--hint)' }}>{title}</div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--hint)' }}>{desc}</div>
      </div>
      {active && (
        <button
          onClick={onClick}
          className="px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-all shrink-0"
          style={{ background: color, color: '#0a1628' }}
          onMouseEnter={(e) => (e.currentTarget.style.filter = 'brightness(1.2)')}
          onMouseLeave={(e) => (e.currentTarget.style.filter = '')}
        >
          {btnLabel}
        </button>
      )}
    </motion.div>
  );
}

/* ---------- 小工具组件 ---------- */

function QuickBtn({ children, color, glow, onClick }: { children: React.ReactNode; color: string; glow: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="px-5 py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-all duration-300 flex items-center gap-2"
      style={{ background: 'var(--input-bg)', color, border: `1px solid ${color}30` }}
      onMouseEnter={(e) => { e.currentTarget.style.background = `${color}15`; e.currentTarget.style.boxShadow = `0 0 12px ${glow}`; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--input-bg)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      {children}
    </button>
  );
}
