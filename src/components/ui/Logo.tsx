import { useState } from 'react';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  compact?: boolean;
}

export function Logo({ className, compact = false }: LogoProps) {
  const [src, setSrc] = useState('/logo.png');
  const [failed, setFailed] = useState(false);

  const handleError = () => {
    if (src === '/logo.png') {
      setSrc('https://www.legendaryone.in/logo.png');
    } else {
      setFailed(true);
    }
  };

  if (failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg bg-brand-600 text-white font-bold select-none',
          compact ? 'h-8 w-8 text-xs' : 'h-9 px-2.5 text-sm',
          className,
        )}
        aria-label="Legendary One"
      >
        LO
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Legendary One logo"
      onError={handleError}
      className={cn(
        'object-contain shrink-0',
        compact ? 'h-8 w-8' : 'h-8 w-8',
        className,
      )}
    />
  );
}
