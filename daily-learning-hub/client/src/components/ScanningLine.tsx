export default function ScanningLine() {
  return (
    <div
      className="relative w-full h-px mt-3 mb-1 overflow-hidden"
      style={{ background: 'rgba(160,106,255,0.2)' /* 极光紫底 */ }}
    >
      <div
        className="absolute top-0 h-full animate-scan-line"
        style={{
          width: '80px',
          background: 'linear-gradient(90deg, transparent, var(--tab-cyan), var(--tab-purple), transparent)',
          filter: 'blur(1px)',
        }}
      />
    </div>
  );
}
