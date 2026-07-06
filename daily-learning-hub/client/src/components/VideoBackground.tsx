export default function VideoBackground() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      {/* Video */}
      <video
        autoPlay
        muted
        loop
        playsInline
        className="absolute inset-0 w-full h-full object-cover"
        style={{ opacity: 0.55 }}
        src="/starry-sky.mp4"
      />

      {/* Dark overlay to ensure text readability */}
      <div
        className="absolute inset-0"
        style={{
          background: `
            linear-gradient(
              180deg,
              rgba(5, 10, 20, 0.55) 0%,
              rgba(8, 16, 30, 0.45) 50%,
              rgba(10, 20, 38, 0.6) 100%
            )
          `,
        }}
      />
    </div>
  );
}
