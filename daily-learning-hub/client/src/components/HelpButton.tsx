import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function HelpButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {/* 帮助按钮 — 右上角固定 */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed flex items-center justify-center rounded-full cursor-pointer transition-all duration-300 z-40"
        style={{
          top: '20px', right: '20px',
          width: '36px', height: '36px',
          background: 'var(--panel-primary)',
          border: '1px solid rgba(160,106,255,0.25)',
          color: 'var(--label)', fontSize: '16px', fontWeight: 'bold',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--tab-purple)';
          e.currentTarget.style.color = '#fff';
          e.currentTarget.style.boxShadow = '0 0 14px var(--glow-purple)';
          e.currentTarget.style.borderColor = 'var(--tab-purple)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'var(--panel-primary)';
          e.currentTarget.style.color = 'var(--label)';
          e.currentTarget.style.boxShadow = 'none';
          e.currentTarget.style.borderColor = 'rgba(160,106,255,0.25)';
        }}
        title="使用帮助"
      >
        ?
      </button>

      {/* 帮助弹窗 */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-8"
            style={{ background: 'rgba(5,10,20,0.8)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
          >
            <motion.div
              className="rounded-xl p-8 max-w-lg w-full max-h-[80vh] overflow-y-auto"
              style={{ background: 'var(--panel-primary)', border: '1px solid rgba(160,106,255,0.2)' }}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold" style={{ color: 'var(--title)' }}>💡 使用帮助</h2>
                <button onClick={() => setIsOpen(false)}
                  className="text-xl cursor-pointer transition-colors"
                  style={{ color: 'var(--hint)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--title)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--hint)')}
                >✕</button>
              </div>

              {/* 功能介绍 */}
              <section className="mb-6">
                <h3 className="text-sm font-semibold mb-2" style={{ color: 'var(--tab-purple)' }}>📖 页面功能介绍</h3>
                <p className="text-sm leading-relaxed mb-3" style={{ color: 'var(--title)' }}>
                  学无止境是一个跨平台 AI 对话知识整合工具，帮助你从各种 AI 平台的对话记录中自动提取学习要点，生成结构化的每日学习总结文档。
                </p>
                <div className="space-y-1.5">
                  {[
                    { s: '1', t: '添加数据源：在「设置」中配置你的 AI 对话平台路径', c: 'var(--tab-cyan)' },
                    { s: '2', t: '采集对话：在「工作台」中点击采集，系统自动读取并解析', c: 'var(--tab-purple)' },
                    { s: '3', t: '一键生成：点击生成按钮，LLM 自动提取知识并生成 QA 对', c: 'var(--success)' },
                    { s: '4', t: '下载文档：支持 Word / Markdown / HTML / PDF 格式导出', c: 'var(--tab-orange)' },
                  ].map((item) => (
                    <div key={item.s} className="flex items-start gap-2 text-sm" style={{ color: 'var(--hint)' }}>
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                        style={{ background: `${item.c}20`, color: item.c }}>{item.s}</span>
                      <span>{item.t}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* 配置模板 */}
              <section>
                <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--tab-purple)' }}>🛠️ 配置模板</h3>
                <div className="p-4 rounded-md mb-3" style={{ background: 'var(--input-bg)', border: '1px solid rgba(160,106,255,0.15)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-lg">🔷</span>
                    <span className="text-sm font-semibold" style={{ color: 'var(--title)' }}>Trae SOLO</span>
                  </div>
                  <table className="w-full text-sm" style={{ color: 'var(--hint)' }}>
                    <tbody>
                      <tr style={{ borderBottom: '1px solid rgba(160,106,255,0.1)' }}>
                        <td className="py-2 pr-4 font-medium" style={{ color: 'var(--label)', width: '100px' }}>平台选择</td>
                        <td className="py-2">Trae SOLO</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(160,106,255,0.1)' }}>
                        <td className="py-2 pr-4 font-medium" style={{ color: 'var(--label)' }}>数据源名称</td>
                        <td className="py-2">我的 Trae 记录</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 font-medium" style={{ color: 'var(--label)' }}>日志文件路径</td>
                        <td className="py-2">
                          <code className="text-xs px-1.5 py-0.5 rounded break-all"
                            style={{ background: 'var(--panel-primary)', color: 'var(--tab-purple)' }}>
                            %USERPROFILE%\.trae\history
                          </code>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs" style={{ color: 'var(--hint)' }}>更多平台的配置模板将持续更新...</p>
              </section>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
