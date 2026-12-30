import { SyntheticEvent } from 'react';

interface SafeImageProps {
  src?: string | null;
  fallbackSrc: string;
  alt: string;
  className?: string;
}

function normalizeImageUrl(src: string) {
  const trimmed = src.trim();

  try {
    const url = new URL(trimmed);

    if (url.hostname.includes('drive.google.com')) {
      const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get('id');
      if (fileId) return `https://drive.google.com/uc?export=view&id=${fileId}`;
    }

    if (url.hostname.includes('dropbox.com')) {
      url.searchParams.set('raw', '1');
      url.searchParams.delete('dl');
      return url.toString();
    }
  } catch {
    return trimmed;
  }

  return trimmed;
}

export default function SafeImage({ src, fallbackSrc, alt, className }: SafeImageProps) {
  const imageSrc = src?.trim() ? normalizeImageUrl(src) : fallbackSrc;

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    if (image.src !== fallbackSrc) {
      image.src = fallbackSrc;
    }
  };

  return (
    <img
      src={imageSrc}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={handleError}
    />
  );
}
