import { useId } from "react";

interface LogoProps {
  size?: number;
  className?: string;
}

/** Exact rounded-square PhotoPeak icon from PhotoPeak Logo/photopeak-icon.svg */
export function PhotoPeakAppIcon({ size = 20, className }: LogoProps) {
  const uid = useId();
  const bgId = `pp-bg-${uid}`;
  const clipId = `pp-clip-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="PhotoPeak"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6AA6FF" />
          <stop offset="1" stopColor="#3563E0" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="16" y="16" width="224" height="224" rx="56" />
        </clipPath>
      </defs>
      <rect x="16" y="16" width="224" height="224" rx="56" fill={`url(#${bgId})`} />
      <g clipPath={`url(#${clipId})`}>
        <circle cx="180" cy="84" r="15" fill="#fff" opacity="0.92" />
        <path d="M120 240L178 138L240 240Z" fill="#fff" opacity="0.55" />
        <path d="M24 240L112 86L200 240Z" fill="#fff" />
        <path d="M112 86L129 150L148 240H200Z" fill="#CFE0FF" />
      </g>
    </svg>
  );
}

interface WordmarkProps {
  height?: number;
  className?: string;
}

/** Exact horizontal PhotoPeak logo matching photopeak-logo-dark.svg / photopeak-logo-light.svg */
export function PhotoPeakWordmark({ height = 36, className }: WordmarkProps) {
  const uid = useId();
  const bgId = `pp-wm-bg-${uid}`;
  const clipId = `pp-wm-clip-${uid}`;
  const width = Math.round((520 / 128) * height);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 520 128"
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label="PhotoPeak"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6AA6FF" />
          <stop offset="1" stopColor="#3563E0" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="8" y="8" width="112" height="112" rx="28" />
        </clipPath>
      </defs>
      <rect x="8" y="8" width="112" height="112" rx="28" fill={`url(#${bgId})`} />
      <g clipPath={`url(#${clipId})`}>
        <circle cx="90" cy="42" r="7.5" fill="#fff" opacity="0.92" />
        <path d="M60 120L89 69L120 120Z" fill="#fff" opacity="0.55" />
        <path d="M12 120L56 43L100 120Z" fill="#fff" />
        <path d="M56 43L64.5 75L74 120H100Z" fill="#CFE0FF" />
      </g>
      <text
        x="148"
        y="82"
        fontFamily="Inter, 'Segoe UI Variable', 'Segoe UI', Arial, sans-serif"
        fontSize="60"
        fontWeight="600"
        letterSpacing="-1.5"
        fill="var(--color-text-primary)"
      >
        Photo<tspan fill="var(--color-accent)">Peak</tspan>
      </text>
    </svg>
  );
}
