const FLAKES = [
  { left: '4%', delay: '0s', duration: '11s', size: '12px', opacity: 0.45 },
  { left: '12%', delay: '2.5s', duration: '14s', size: '16px', opacity: 0.35 },
  { left: '22%', delay: '1s', duration: '12s', size: '10px', opacity: 0.5 },
  { left: '34%', delay: '4s', duration: '15s', size: '14px', opacity: 0.35 },
  { left: '46%', delay: '0.5s', duration: '13s', size: '12px', opacity: 0.4 },
  { left: '58%', delay: '3s', duration: '11.5s', size: '16px', opacity: 0.35 },
  { left: '69%', delay: '1.8s', duration: '14.5s', size: '11px', opacity: 0.45 },
  { left: '78%', delay: '5s', duration: '12.5s', size: '15px', opacity: 0.35 },
  { left: '88%', delay: '2.2s', duration: '13.5s', size: '12px', opacity: 0.45 },
  { left: '95%', delay: '3.6s', duration: '10.5s', size: '14px', opacity: 0.4 },
];

export const SnowfallOverlay = () => {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-10">
      {FLAKES.map((flake, idx) => (
        <span
          key={idx}
          className="winter-flake"
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            fontSize: flake.size,
            opacity: flake.opacity,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
};

export default SnowfallOverlay;
