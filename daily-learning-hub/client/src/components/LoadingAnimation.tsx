import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';

interface LoadingAnimationProps {
  visible: boolean;
}

export default function LoadingAnimation({ visible }: LoadingAnimationProps) {
  const [showClosing, setShowClosing] = useState(false);

  useEffect(() => {
    if (!visible) {
      setShowClosing(true);
      const timer = setTimeout(() => setShowClosing(false), 1800);
      return () => clearTimeout(timer);
    }
    setShowClosing(false);
  }, [visible]);

  return (
    <AnimatePresence>
      {(visible || showClosing) && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(5,10,20,0.92)', backdropFilter: 'blur(4px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="text-center">
            <div className="relative w-48 h-44 mx-auto mb-8" style={{ perspective: '900px' }}>
              <Book isClosing={showClosing && !visible} />
            </div>

            <motion.p
              className="text-xl font-semibold tracking-wide"
              style={{ color: 'var(--tab-cyan)' }}
              key={visible ? 'loading' : 'done'}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
            >
              {visible ? '正在生成学习总结...' : '文档生成完成'}
            </motion.p>
            <motion.p
              className="text-sm mt-2"
              style={{ color: 'var(--hint)' }}
              key={visible ? 'sub' : 'sub-done'}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35, delay: 0.08 }}
            >
              {visible ? 'AI 正在整理对话、抽取知识点、生成 QA 对' : '正在关闭文档...'}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Book({ isClosing }: { isClosing: boolean }) {
  return (
    <div
      className="absolute inset-0"
      style={{
        transformStyle: 'preserve-3d',
        transform: isClosing ? 'rotateX(8deg) scale(0.92)' : 'rotateX(12deg)',
        transition: 'transform 1.4s cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      {/* 左封面 / 封底 */}
      <div
        className="absolute rounded-md shadow-lg"
        style={{
          left: '10px',
          top: '10px',
          width: '108px',
          height: '140px',
          background: 'linear-gradient(135deg, #2a1a4a 0%, #1a2748 100%)',
          transform: 'rotateY(-8deg)',
          transformOrigin: 'right center',
          border: '1px solid rgba(160,106,255,0.25)',
          boxShadow: '0 0 20px rgba(160,106,255,0.15)',
        }}
      />

      {/* 左页（静态底页） */}
      <div
        className="absolute rounded-sm"
        style={{
          left: '18px',
          top: '16px',
          width: '96px',
          height: '128px',
          background: 'linear-gradient(90deg, #f0f2f5 0%, #ffffff 100%)',
          transform: 'rotateY(-8deg)',
          transformOrigin: 'right center',
          opacity: 0.95,
        }}
      >
        <PageLines left />
      </div>

      {/* 右封面 — 可关闭 */}
      <motion.div
        className="absolute rounded-md shadow-lg"
        style={{
          left: '118px',
          top: '10px',
          width: '108px',
          height: '140px',
          background: 'linear-gradient(135deg, #1a2748 0%, #2a1a4a 100%)',
          transformOrigin: 'left center',
          border: '1px solid rgba(34,209,217,0.25)',
          boxShadow: '0 0 20px rgba(34,209,217,0.15)',
        }}
        animate={{
          rotateY: isClosing ? -178 : -8,
        }}
        transition={{ duration: 1.4, ease: [0.4, 0, 0.2, 1] }}
      />

      {/* 右页（静态底页） */}
      <div
        className="absolute rounded-sm"
        style={{
          left: '122px',
          top: '16px',
          width: '96px',
          height: '128px',
          background: 'linear-gradient(90deg, #ffffff 0%, #f0f2f5 100%)',
          transform: 'rotateY(-8deg)',
          transformOrigin: 'left center',
          opacity: 0.95,
        }}
      >
        <PageLines />
      </div>

      {/* 书脊 */}
      <div
        className="absolute"
        style={{
          left: '112px',
          top: '10px',
          width: '12px',
          height: '140px',
          background: 'linear-gradient(90deg, #1a2748, #2a1a4a, #1a2748)',
          transform: 'translateZ(-2px) rotateY(0deg)',
          borderRadius: '2px',
        }}
      />

      {/* 翻动页 — 持续循环 */}
      {!isClosing && (
        <>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="absolute rounded-sm"
              style={{
                left: '122px',
                top: '16px',
                width: '96px',
                height: '128px',
                background: 'linear-gradient(90deg, #ffffff 0%, #f0f2f5 100%)',
                transformOrigin: 'left center',
                transformStyle: 'preserve-3d',
                animation: `flip-page 2.4s ease-in-out ${i * 0.8}s infinite`,
                opacity: 0.9,
                boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
              }}
            >
              <PageLines />
            </div>
          ))}
        </>
      )}

      {/* 关闭后露出的文档图标 */}
      {isClosing && (
        <motion.div
          className="absolute flex items-center justify-center rounded-md"
          style={{
            left: '85px',
            top: '30px',
            width: '70px',
            height: '90px',
            background: 'var(--panel-primary)',
            border: '1px solid var(--border-cyan)',
            boxShadow: '0 0 24px var(--glow-cyan)',
          }}
          initial={{ opacity: 0, scale: 0.8, rotateY: 0 }}
          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
        >
          <svg width="32" height="40" viewBox="0 0 40 48" fill="none">
            <path d="M4 0H28L36 8V44C36 46.2 34.2 48 32 48H4C1.8 48 0 46.2 0 44V4C0 1.8 1.8 0 4 0Z" fill="var(--tab-cyan)" opacity="0.85" />
            <path d="M28 0V8H36L28 0Z" fill="var(--tab-purple)" />
            <line x1="8" y1="16" x2="28" y2="16" stroke="var(--title)" strokeWidth="1.5" opacity="0.7" />
            <line x1="8" y1="22" x2="28" y2="22" stroke="var(--title)" strokeWidth="1.5" opacity="0.7" />
            <line x1="8" y1="28" x2="22" y2="28" stroke="var(--title)" strokeWidth="1.5" opacity="0.7" />
          </svg>
        </motion.div>
      )}

      <style>{`
        @keyframes flip-page {
          0% { transform: rotateY(-8deg); }
          40% { transform: rotateY(-95deg); }
          100% { transform: rotateY(-188deg); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

function PageLines({ left }: { left?: boolean }) {
  return (
    <div className="p-3 h-full flex flex-col justify-center" style={{ gap: '10px' }}>
      <div style={{ height: '3px', borderRadius: '2px', background: left ? 'var(--tab-purple)' : 'var(--tab-cyan)', opacity: 0.25, width: '40%' }} />
      <div style={{ height: '2px', borderRadius: '1px', background: 'var(--hint)', opacity: 0.2, width: '100%' }} />
      <div style={{ height: '2px', borderRadius: '1px', background: 'var(--hint)', opacity: 0.2, width: '90%' }} />
      <div style={{ height: '2px', borderRadius: '1px', background: 'var(--hint)', opacity: 0.2, width: '95%' }} />
      <div style={{ height: '2px', borderRadius: '1px', background: 'var(--hint)', opacity: 0.2, width: '70%' }} />
      <div style={{ height: '2px', borderRadius: '1px', background: 'var(--hint)', opacity: 0.2, width: '85%' }} />
    </div>
  );
}
