import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import VideoBackground from './components/VideoBackground';
import TabBar from './components/TabBar';
import HelpButton from './components/HelpButton';
import LoadingAnimation from './components/LoadingAnimation';
import WorkbenchPage from './pages/WorkbenchPage';
import SettingsPage from './pages/SettingsPage';
import ProfilePage from './pages/ProfilePage';
import { SkeletonCard } from './components/ui/Skeleton';
import { api, type Source, type Settings } from './services/api';

type TabId = 'workbench' | 'settings' | 'profile';

const TABS = [
  { id: 'workbench' as TabId, label: '工作台', icon: '💻', color: '#22d1d9' },
  { id: 'settings'  as TabId, label: '设置',   icon: '⚙️', color: '#a06aff' },
  { id: 'profile'   as TabId, label: '我的',   icon: '👤', color: '#ff9f43' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('workbench');
  const [sources, setSources] = useState<Source[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isCollecting, setIsCollecting] = useState(false);
  const [lastGenerateResult, setLastGenerateResult] = useState<string | null>(null);
  const [lastCollectResult, setLastCollectResult] = useState<string | null>(null);
  const [lastOutputPath, setLastOutputPath] = useState<string | null>(null);
  const [lastQAPairCount, setLastQAPairCount] = useState<number | null>(null);

  const [settingsForm, setSettingsForm] = useState({
    llmApiKey: '',
    llmBaseURL: 'https://api.deepseek.com/v1',
    llmModel: 'deepseek-chat',
    outputDir: '',
  });

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  }, []);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [srcs, stgs] = await Promise.all([api.getSources(), api.getSettings()]);
        setSources(srcs);
        setSettings(stgs);
        setSettingsForm({
          llmApiKey: stgs.llmApiKey || '',
          llmBaseURL: stgs.llmBaseURL || 'https://api.deepseek.com/v1',
          llmModel: stgs.llmModel || 'deepseek-chat',
          outputDir: stgs.outputDir || '',
        });
        setError(null);
      } catch (err: any) {
        if (err.message?.includes('Failed to fetch') || err.message?.includes('NetworkError')) {
          setError('无法连接到后端服务，请确保后端已在 http://localhost:3001 启动');
        } else {
          setError(err.message || '加载数据失败');
        }
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleCreateSource = async (source: { name: string; platform: string; type: string; file_path?: string }) => {
    try {
      const created = await api.createSource({ ...source, enabled: true } as Partial<Source>);
      setSources((prev) => [...prev, created]);
      showMessage('success', `数据源 "${created.name}" 添加成功`);
    } catch (err: any) {
      showMessage('error', err.message || '添加数据源失败');
    }
  };

  const handleDeleteSource = async (id: string) => {
    try {
      await api.deleteSource(id);
      setSources((prev) => prev.filter((s) => s.id !== id));
      showMessage('success', '数据源已删除');
    } catch (err: any) {
      showMessage('error', err.message || '删除数据源失败');
    }
  };

  const handleCollect = async (sourceId: string) => {
    if (isCollecting) return; // 防止重复提交
    try {
      setIsCollecting(true);
      const result = await api.collect(sourceId);
      const text = `采集完成：获取到 ${result.messageCount} 条消息`;
      setLastCollectResult(text);
      showMessage('success', text);
      return result;
    } catch (err: any) {
      showMessage('error', err.message || '采集失败');
    } finally {
      setIsCollecting(false);
    }
  };

  const handleGenerate = async () => {
    if (isGenerating) return; // 防止重复提交
    try {
      setIsGenerating(true);
      setLastGenerateResult(null);
      const result = await api.generate();
      const text = `生成成功！${result.qaPairCount} 个问答对已保存至 ${result.outputPath}`;
      setLastGenerateResult(text);
      setLastOutputPath(result.outputPath);
      setLastQAPairCount(result.qaPairCount);
      showMessage('success', text);
    } catch (err: any) {
      setLastGenerateResult(null);
      showMessage('error', err.message || '生成失败');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSettings = async () => {
    try {
      await api.updateSettings(settingsForm);
      showMessage('success', 'LLM 设置保存成功');
    } catch (err: any) {
      showMessage('error', err.message || '保存设置失败');
    }
  };

  const handleTestLLM = async () => {
    if (!settingsForm.llmApiKey) {
      showMessage('error', '请先填写 API Key');
      return;
    }
    try {
      const result = await api.testLLM(settingsForm.llmApiKey, settingsForm.llmBaseURL, settingsForm.llmModel);
      showMessage('success', `LLM 连接成功！回复: ${result.reply || 'OK'}`);
    } catch (err: any) {
      showMessage('error', err.message || 'LLM 连接测试失败');
    }
  };

  if (error && loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'transparent' }}>
        <VideoBackground />
        <div
          className="relative z-10 text-center p-8 rounded-xl max-w-md"
          style={{ background: 'var(--panel-primary)' }}
        >
          <div className="text-4xl mb-4">🔌</div>
          <h1 className="text-xl font-bold mb-2" style={{ color: 'var(--danger)' }}>连接失败</h1>
          <p className="text-sm mb-6" style={{ color: 'var(--hint)' }}>{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2 rounded-md text-sm font-medium cursor-pointer transition-all"
            style={{ background: 'var(--tab-cyan)', color: '#0a1628' }}
            onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 0 14px var(--glow-cyan)')}
            onMouseLeave={(e) => (e.currentTarget.style.boxShadow = 'none')}
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col relative" style={{ background: 'transparent' }}>
      <VideoBackground />
      <HelpButton />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* ================================================================
            Header — 单行：品牌名(左) + Tab导航(中) + 帮助(右)，56px 高
            ================================================================ */}
        <header
          className="w-full shrink-0"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: '56px',
            padding: '0 32px',
            borderBottom: '1px solid var(--border-primary)',
            marginTop: '24px',
          }}
        >
          {/* 品牌名 */}
          <h1
            className="font-bold tracking-wide select-none shrink-0"
            style={{
              fontSize: '2.125rem',
              background: 'linear-gradient(135deg, var(--tab-cyan) 0%, var(--tab-purple) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            学无止境
          </h1>

          {/* Tab 导航 */}
          <TabBar tabs={TABS} activeTab={activeTab} onTabChange={(id) => setActiveTab(id as TabId)} />

          {/* 帮助按钮占位（HelpButton 用 fixed 定位，这里只占空间） */}
          <div style={{ width: '28px' }} />
        </header>

        {/* ============ 主内容区 ============ */}
        <main className="flex-1" style={{ padding: '40px 32px 40px 64px' }}>
          <div className="max-w-6xl mx-auto h-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
                className="h-full"
              >
                {loading && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 py-4">
                    <SkeletonCard lines={2} />
                    <SkeletonCard lines={3} />
                    <SkeletonCard lines={2} />
                  </div>
                )}

                  {!loading && activeTab === 'workbench' && (
                  <WorkbenchPage
                    sources={sources}
                    onCollect={handleCollect}
                    onGenerate={handleGenerate}
                    isGenerating={isGenerating}
                    isCollecting={isCollecting}
                    lastCollectResult={lastCollectResult}
                    lastGenerateResult={lastGenerateResult}
                    lastOutputPath={lastOutputPath}
                    lastQAPairCount={lastQAPairCount}
                  />
                )}

                {!loading && activeTab === 'settings' && (
                  <SettingsPage
                    sources={sources}
                    settings={settings}
                    settingsForm={settingsForm}
                    onSettingsFormChange={setSettingsForm}
                    onSaveSettings={handleSaveSettings}
                    onTestLLM={handleTestLLM}
                    onCreateSource={handleCreateSource}
                    onDeleteSource={handleDeleteSource}
                  />
                )}

                {!loading && activeTab === 'profile' && (
                  <ProfilePage
                    sources={sources}
                    settings={settings}
                    lastOutputPath={lastOutputPath}
                    lastQAPairCount={lastQAPairCount}
                    onNavigate={setActiveTab}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* ============ Toast 消息 ============ */}
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -20, x: '-50%' }}
            className="fixed top-6 left-1/2 z-50 px-6 py-3 rounded-lg text-sm font-medium shadow-lg"
            style={{
              background: message.type === 'success'
                ? 'rgba(34,209,217,0.12)'
                : 'rgba(255,107,107,0.12)',
              color: message.type === 'success' ? 'var(--tab-cyan)' : 'var(--danger)',
              border: `1px solid ${message.type === 'success' ? 'var(--tab-cyan)' : 'var(--danger)'}`,
              backdropFilter: 'blur(12px)',
            }}
          >
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      <LoadingAnimation visible={isGenerating} />
    </div>
  );
}
