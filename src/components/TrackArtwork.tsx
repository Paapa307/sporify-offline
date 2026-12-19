import { useState } from 'react';
import { Disc3 } from 'lucide-react';
import { DEFAULT_COVER_URL } from '../data/starterTracks';

interface TrackArtworkProps {
  src?: string;
  alt: string;
  className?: string;
}

export function TrackArtwork({ src, alt, className = 'w-10 h-10 rounded-md' }: TrackArtworkProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src && src.trim().length > 0 ? src : DEFAULT_COVER_URL;

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#1D2027] text-[#6C717F] shrink-0 overflow-hidden ${className}`}
        aria-label={alt}
      >
        <Disc3 className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#1D2027] shrink-0 ${className}`}
    />
  );
}
