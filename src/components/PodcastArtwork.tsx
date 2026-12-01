import React, { useState } from 'react';
import { Radio } from 'lucide-react';

interface PodcastArtworkProps {
  src?: string;
  alt: string;
  className?: string;
  iconSize?: number;
}

export const PodcastArtwork: React.FC<PodcastArtworkProps> = ({
  src,
  alt,
  className = 'w-16 h-16 rounded-xl',
  iconSize = 24,
}) => {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1C1E22] to-[#2A2D34] border border-[#2A2D34] text-[#4DA8FF] select-none shrink-0 overflow-hidden ${className}`}
        title={alt}
      >
        <Radio size={iconSize} className="opacity-85" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setHasError(true)}
      className={`object-cover bg-[#1C1E22] shrink-0 select-none ${className}`}
    />
  );
};
