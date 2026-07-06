import { motion } from 'framer-motion';

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  rounded?: string;
  className?: string;
}

export function Skeleton({ width = '100%', height = '20px', rounded = '6px', className = '' }: SkeletonProps) {
  return (
    <motion.div
      className={className}
      style={{
        width, height, borderRadius: rounded,
        background: 'linear-gradient(90deg, var(--input-bg) 25%, var(--panel-tertiary) 50%, var(--input-bg) 75%)',
        backgroundSize: '200% 100%',
      }}
      animate={{ backgroundPosition: ['200% 0', '-200% 0'] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
    />
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div
      className="p-5 rounded-lg space-y-3"
      style={{ background: 'var(--panel-primary)', border: '1px solid var(--border-primary)' }}
    >
      <Skeleton width="40%" height="16px" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={`${70 + Math.random() * 30}%`} height="12px" />
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} width="100%" height="52px" rounded="8px" />
      ))}
    </div>
  );
}
