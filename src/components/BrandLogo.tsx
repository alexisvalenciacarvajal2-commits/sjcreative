import React from 'react';

export const OFFICIAL_BRAND_LOGO_SRC = '/brand-logo.jfif';

interface BrandLogoProps {
  /** 'full' shows the circular SJ emblem + CREATIVE wordmark; 'mark' shows the circular SJ emblem */
  variant?: 'full' | 'mark';
  /** Adds a crisp white rounded container (ideal over dark petrol or colored headers) */
  framed?: boolean;
  /** Additional sizing / layout classes */
  className?: string;
  alt?: string;
}

/**
 * Official SJ Creative brand logo component.
 * Renders the official brand mark directly from the workspace asset,
 * cropped cleanly to eliminate empty canvas margins and blend seamlessly on light surfaces.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'full',
  framed = false,
  className = '',
  alt = 'SJ Creative',
}) => {
  if (variant === 'mark') {
    return (
      <div
        className={`relative aspect-square overflow-hidden shrink-0 select-none ${
          framed
            ? 'bg-white rounded-xl p-1 border border-[#D4E7EC] shadow-2xs'
            : ''
        } ${className}`}
      >
        <div className="relative w-full h-full overflow-hidden rounded-lg">
          <img
            src={OFFICIAL_BRAND_LOGO_SRC}
            alt={alt}
            draggable={false}
            className={`absolute left-1/2 -translate-x-1/2 top-[-12%] w-[205%] max-w-none h-auto pointer-events-none ${
              framed ? '' : 'mix-blend-multiply'
            }`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-[1.55/1] overflow-hidden shrink-0 select-none ${
        framed
          ? 'bg-white rounded-2xl px-2.5 py-2 border border-[#D4E7EC] shadow-2xs'
          : ''
      } ${className}`}
    >
      <div className="relative w-full h-full overflow-hidden">
        <img
          src={OFFICIAL_BRAND_LOGO_SRC}
          alt={alt}
          draggable={false}
          className={`w-full h-auto max-w-none -mt-[7.6%] pointer-events-none ${
            framed ? '' : 'mix-blend-multiply'
          }`}
        />
      </div>
    </div>
  );
};
