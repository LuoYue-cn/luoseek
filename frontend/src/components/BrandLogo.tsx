import { useState } from 'react';

interface BrandLogoProps {
  logo?: string;
  size?: number;
  className?: string;
}

function isImageLogo(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  );
}

export function BrandLogo({ logo, size = 32, className = '' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const trimmed = (logo || '').trim();

  if (trimmed && isImageLogo(trimmed) && !imgFailed) {
    return (
      <img
        src={trimmed}
        alt="Brand Logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        onError={() => setImgFailed(true)}
        className={`rounded-xl object-cover shrink-0 select-none ${className}`}
      />
    );
  }

  if (trimmed && !isImageLogo(trimmed) && trimmed.length <= 4) {
    return (
      <div
        style={{ width: size, height: size, fontSize: Math.round(size * 0.52) }}
        className={`rounded-xl bg-[#4D6BFE] text-white flex items-center justify-center font-semibold shrink-0 select-none shadow-sm ${className}`}
      >
        {trimmed}
      </div>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#4D6BFE" />
      <path
        d="M16 36.5C16 25.5 24 18 35.5 18C43.5 18 49 22.8 49 29.8C49 36.2 44.2 41 37.2 41.5L32.8 41.8C29.4 42 27 44.2 26.2 47.2C20.2 46 16 42.1 16 36.5Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      <path
        d="M25.5 31.2C25.5 27.6 28.4 24.8 32.2 24.8C35.8 24.8 38.6 27.3 38.6 30.8C38.6 34.1 36 36.6 32.3 36.6H25.5V31.2Z"
        fill="#4D6BFE"
      />
      <circle cx="43.5" cy="24.5" r="2.6" fill="#4D6BFE" />
    </svg>
  );
}
