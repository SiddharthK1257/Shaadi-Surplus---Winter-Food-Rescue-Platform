import { useEffect, useRef, useState } from 'react';

export const IntroVideoOverlay = ({ open, onComplete }) => {
  const [fading, setFading] = useState(false);
  const videoRef = useRef(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      finishedRef.current = false;
      setFading(false);
      return;
    }

    finishedRef.current = false;
    setFading(false);

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {
        // Fallback timer still completes transition cleanly if autoplay is restricted
      });
    }

    const fallbackTimer = setTimeout(() => {
      triggerFinish();
    }, 3900);

    return () => clearTimeout(fallbackTimer);
  }, [open]);

  const triggerFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFading(true);
    setTimeout(() => {
      onComplete?.();
    }, 450);
  };

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Winter Opening Animation"
    >
      <video
        ref={videoRef}
        src="/winter-intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={triggerFinish}
        className="absolute inset-0 w-full h-full object-cover"
      />

      <div className="relative z-10 text-center px-6 max-w-xl mx-auto">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-md border border-sky-200/40 shadow-2xl mb-5">
          <img
            src="/logo.png"
            onError={(e) => {
              e.currentTarget.src = '/logo.svg';
            }}
            alt="Shaadi Surplus Logo"
            className="w-14 h-14 object-contain rounded-xl"
          />
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight drop-shadow-lg">
          Shaadi Surplus
        </h1>
        <p className="mt-2 text-sm sm:text-base text-sky-100/90 font-medium tracking-wide">
          Winter Warmth • AI-Powered Food Rescue
        </p>
      </div>

      <button
        type="button"
        onClick={triggerFinish}
        className="absolute bottom-6 right-6 z-20 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-sky-200/40 text-sky-50 text-xs font-semibold tracking-wide transition-colors"
      >
        Skip Intro →
      </button>
    </div>
  );
};

export default IntroVideoOverlay;
