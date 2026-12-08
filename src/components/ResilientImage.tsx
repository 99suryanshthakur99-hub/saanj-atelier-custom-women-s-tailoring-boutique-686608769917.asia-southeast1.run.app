import { useState } from 'react';
import { Scissors } from 'lucide-react';
import { isSafeImageSrc } from '../lib/media';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);
  const valid = isSafeImageSrc(src) && !failed;

  if (!valid) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#F3EFE8] to-[#E9E2D6] flex flex-col items-center justify-center p-4 text-center">
        <Scissors className="w-6 h-6 text-[#7C2D3B]/60 mb-2" />
        <span className="text-xs font-medium text-[#6B635B] line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src!}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
