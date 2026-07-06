import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Source, Settings } from '../services/api';
import { sharedStyles, applyBtnHover, applyInputFocus } from '../components/ui/patterns';
import LogViewer from '../components/LogViewer';

interface SettingsPageProps {
  sources: Source[];
  settings: Settings | null;
  settingsForm: { llmApiKey: string; llmBaseURL: string; llmModel: string; outputDir: string };
  onSettingsFormChange: (form: { llmApiKey: string; llmBaseURL: string; llmModel: string; outputDir: string }) => void;
  onSaveSettings: () => void;
  onTestLLM: () => void;
  onCreateSource: (s: { name: string; platform: string; type: string; file_path?: string }) => void;
  onDeleteSource: (id: string) => void;
}

const PLATFORMS = [
  { id: 'trae-solo', label: 'Trae SOLO', icon: '🔷' },
  { id: 'workbuddy', label: 'WorkBuddy', icon: '💼' },
  { id: 'zcode',     label: 'ZCode',     icon: '🧩' },
  { id: 'kimi',      label: 'Kimi',      icon: '🌙' },
  { id: 'opencode',  label: 'OpenCode',  icon: '🔧' },
  { id: 'doubao',    label: '豆包',      icon: '🫘' },
  { id: 'chatgpt',   label: 'ChatGPT',   icon: '🤖' },
  { id: 'custom',    label: '自定义',    icon: '⚙️' },
];

const TYPE_MAP: Record<string, 'local_file' | 'clipboard'> = {
  'trae-solo': 'local_file', workbuddy: 'local_file', zcode: 'local_file', kimi: 'local_file', opencode: 'local_file', doubao: 'local_file',
  chatgpt: 'clipboard', custom: 'local_file',
};

export default function SettingsPage({
  sources, settings, settingsForm, onSettingsFormChange,
  onSaveSettings, onTestLLM, onCreateSource, onDeleteSource,
}: SettingsPageProps) {
  const [platform, setPlatform] = useState('trae-solo');
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [formError, setFormError] = useState('');
  const curType = TYPE_MAP[platform] || 'local_file';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault(); setFormError('');
    if (!name.trim()) { setFormError('请输入数据源名称'); return; }
    if (curType === 'local_file' && !path.trim()) { setFormError('请输入文件路径'); return; }
    onCreateSource({ name: name.trim(), platform, type: curType, file_path: curType === 'local_file' ? path.trim() : undefined });
    setName(''); setPath('');
  };

  /* ---------- 通用样式 ---------- */
  const inputStyle = sharedStyles.input('purple');
  const purpleHover = applyBtnHover('purple');
  const inputFocus = applyInputFocus('purple');
  const onFocus = inputFocus.onFocus;
  const onBlur  = inputFocus.onBlur;

  return (
    <motion.div className="flex flex-col" style={{ gap: '32px' }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      {/* ===== LLM 配置栏 ===== */}
      <div
        className="p-6 rounded-md"
        style={{ background: 'var(--panel-primary)', border: '1px solid var(--border-purple)' }}
      >
        <h2 style={sharedStyles.sectionTitle('purple')}>
          <span>🤖</span> LLM 配置
        </h2>
        <div className="flex flex-wrap items-end gap-4 mb-4">
          {/* API Key */}
          <div className="flex-1 min-w-[200px]">
            <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>API Key</label>
            <input type="password" value={settingsForm.llmApiKey}
              onChange={(e) => onSettingsFormChange({ ...settingsForm, llmApiKey: e.target.value })}
              placeholder="sk-..." style={inputStyle} onFocus={onFocus} onBlur={onBlur}
            />
          </div>
          {/* Base URL */}
          <div className="w-52">
            <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>Base URL</label>
            <input type="text" value={settingsForm.llmBaseURL}
              onChange={(e) => onSettingsFormChange({ ...settingsForm, llmBaseURL: e.target.value })}
              style={inputStyle} onFocus={onFocus} onBlur={onBlur}
            />
          </div>
          {/* 模型下拉 */}
          <div className="w-36">
            <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>模型</label>
            <select
              value={settingsForm.llmModel}
              onChange={(e) => onSettingsFormChange({ ...settingsForm, llmModel: e.target.value })}
              style={{ ...inputStyle, cursor: 'pointer', appearance: 'auto' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--tab-purple)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(160,106,255,0.2)')}
            >
              <option value="deepseek-chat">deepseek-chat</option>
              <option value="deepseek-reasoner">deepseek-reasoner</option>
              <option value="gpt-4o">gpt-4o</option>
              <option value="claude-3.5-sonnet">claude-3.5-sonnet</option>
            </select>
          </div>
          {/* 按钮组 */}
          <div className="flex gap-2">
            <button onClick={onSaveSettings}
              className="px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-all"
              style={sharedStyles.button('cyan')}
              {...applyBtnHover('cyan')}
            >
              保存设置
            </button>
            <button onClick={onTestLLM}
              className="px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-all"
              style={sharedStyles.button('purple')}
              {...purpleHover}
            >
              测试连接
            </button>
          </div>
        </div>
        {/* 输出路径 */}
        <div className="flex-1 min-w-[260px]">
          <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>📁 输出目录</label>
          <input type="text" value={settingsForm.outputDir}
            onChange={(e) => onSettingsFormChange({ ...settingsForm, outputDir: e.target.value })}
            placeholder={settings?.outputDir || '默认: server\\data\\output'}
            style={inputStyle} onFocus={onFocus} onBlur={onBlur}
          />
        </div>
      </div>

      {/* ===== 数据源管理（左右布局）===== */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* --- 左侧：添加数据源侧边栏 --- */}
        <div
          className="lg:w-96 shrink-0 p-6 rounded-md"
          style={sharedStyles.panelSecondary('purple')}
        >
          <h2 style={sharedStyles.sectionTitle('purple')}>
            <span>➕</span> 添加数据源
          </h2>
          <form onSubmit={handleAdd} className="space-y-4">
            {/* 平台选择按钮组 */}
            <div>
              <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--label)' }}>平台选择</label>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPlatform(p.id)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer"
                    style={{
                      background: platform === p.id ? 'var(--tab-purple)' : 'var(--input-bg)',
                      color: platform === p.id ? '#fff' : 'var(--inactive)',
                      opacity: platform === p.id ? 1 : 0.7,
                    }}
                    onMouseEnter={(e) => { if (platform !== p.id) { e.currentTarget.style.background = 'rgba(160,106,255,0.18)'; e.currentTarget.style.color = 'var(--tab-purple)'; } }}
                    onMouseLeave={(e) => { if (platform !== p.id) { e.currentTarget.style.background = 'var(--input-bg)'; e.currentTarget.style.color = 'var(--inactive)'; } }}
                  >
                    {p.icon} {p.label}
                  </button>
                ))}
              </div>
            </div>
            {/* 名称 */}
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>数据源名称</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)}
                placeholder="例如：我的 Trae 记录" style={inputStyle} onFocus={onFocus} onBlur={onBlur}
              />
            </div>
            {/* 路径 or 提示 */}
            {curType === 'local_file' ? (
              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: 'var(--label)' }}>日志文件路径</label>
                <input type="text" value={path} onChange={(e) => setPath(e.target.value)}
                  placeholder={platform === 'workbuddy' ? '%USERPROFILE%\\.workbuddy\\traces' : platform === 'zcode' ? '%USERPROFILE%\\.zcode' : platform === 'kimi' ? '%APPDATA%\\kimi-desktop' : platform === 'opencode' ? '%USERPROFILE%\\.local\\share\\opencode' : platform === 'doubao' ? '%LOCALAPPDATA%\\Doubao' : '%USERPROFILE%\\.trae\\history'}
                  style={inputStyle} onFocus={onFocus} onBlur={onBlur}
                />
                {platform === 'workbuddy' && (
                  <p className="text-xs mt-1" style={{ color: 'var(--hint)' }}>
                    💡 填入 .workbuddy 根目录或 traces 子目录均可，系统会自动识别
                  </p>
                )}
                {platform === 'zcode' && (
                  <p className="text-xs mt-1" style={{ color: 'var(--hint)' }}>
                    💡 ZCode 数据目录通常位于 ~/.zcode
                  </p>
                )}
                {platform === 'kimi' && (
                  <p className="text-xs mt-1" style={{ color: 'var(--hint)' }}>
                    💡 Kimi 数据目录通常位于 %APPDATA%/kimi-desktop
                  </p>
                )}
                {platform === 'doubao' && (
                  <div>
                    <p className="text-xs mt-1" style={{ color: 'var(--hint)' }}>
                      💡 豆包数据目录通常位于 %LOCALAPPDATA%/Doubao
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--warning)' }}>
                      ⚠️ 豆包对话存储在 IndexedDB 中，自动提取可能不完整。建议同时在「工作台」使用剪贴板粘贴
                    </p>
                  </div>
                )}
                {platform === 'opencode' && (
                  <div>
                    <p className="text-xs mt-1" style={{ color: 'var(--hint)' }}>
                      💡 OpenCode 数据目录通常位于 %USERPROFILE%/.local/share/opencode
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--warning)' }}>
                      ⚠️ 采集前请先关闭 OpenCode 应用，否则数据库被锁定无法读取
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-md text-xs" style={{ background: 'var(--input-bg)', color: 'var(--hint)' }}>
                💡 此平台通过剪贴板采集对话。在网页 AI 中全选复制后粘贴到工作台即可。
              </div>
            )}
            {formError && (
              <div className="text-xs px-3 py-2 rounded-md" style={{ background: 'rgba(255,107,107,0.1)', color: 'var(--danger)' }}>
                {formError}
              </div>
            )}
            {/* 校验并添加 */}
            <button type="submit"
              className="w-full py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-all duration-300 ripple-effect"
              style={sharedStyles.buttonGradient('purple')}
              {...purpleHover}
            >
              校验并添加
            </button>
          </form>
        </div>

        {/* --- 右侧：已添加数据源列表 --- */}
        <div className="flex-1">
          <h2 style={{ ...sharedStyles.sectionTitle('purple'), marginBottom: '16px' }}>
            <span>📡</span> 已添加的数据源
          </h2>
          {sources.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 rounded-md"
              style={{
                background: 'var(--panel-tertiary)',
                border: '1.5px dashed var(--border-purple)',
              }}
            >
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="mb-3 opacity-40">
                <rect x="8" y="8" width="32" height="32" rx="4" stroke="var(--tab-purple)" strokeWidth="1.5" />
                <line x1="24" y1="18" x2="24" y2="30" stroke="var(--tab-purple)" strokeWidth="1.5" />
                <line x1="18" y1="24" x2="30" y2="24" stroke="var(--tab-purple)" strokeWidth="1.5" />
              </svg>
              <p style={{ color: 'var(--hint)' }} className="mb-2">暂无数据源</p>
              <p className="text-xs" style={{ color: 'var(--hint)' }}>请在左侧添加你的第一个数据源</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sources.map((s) => (
                <motion.div key={s.id}
                  className="flex items-center gap-4 p-4 rounded-md transition-all duration-300 cursor-default"
                  style={{ background: 'var(--panel-tertiary)', border: '1px solid var(--border-purple)' }}
                  whileHover={{ y: -4, borderColor: 'rgba(160,106,255,0.5)', boxShadow: '0 6px 20px rgba(0,0,0,0.4)' }}
                >
                  <div className="w-10 h-10 rounded-md flex items-center justify-center text-lg shrink-0" style={{ background: 'var(--input-bg)' }}>
                    {PLATFORMS.find((p) => p.id === s.platform)?.icon || '📂'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm" style={{ color: 'var(--title)' }}>{s.name}</div>
                    <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--hint)' }}>
                      {PLATFORMS.find((p) => p.id === s.platform)?.label || s.platform}
                      {s.file_path ? ` · ${s.file_path}` : ' · 剪贴板'}
                    </div>
                  </div>
                  <div className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: s.enabled ? 'var(--success)' : 'var(--hint)', boxShadow: s.enabled ? '0 0 8px rgba(56,217,169,0.4)' : 'none' }}
                    title={s.enabled ? '已启用' : '已禁用'}
                  />
                  <button onClick={() => onDeleteSource(s.id)}
                    className="text-sm px-2 py-1 rounded-md transition-colors cursor-pointer"
                    style={{ color: 'var(--hint)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--hint)')}
                  >
                    删除
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      <LogViewer />
    </motion.div>
  );
}
