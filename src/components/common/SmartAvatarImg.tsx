import React from 'react';
import { getCorsSafeUrl, getDriveThumbnailUrl } from '../../lib/utils';

interface SmartAvatarImgProps {
  src?: string | null;
  alt: string;
  fallback?: React.ReactNode;
  className?: string;
  size?: number;
}

export const SmartAvatarImg: React.FC<SmartAvatarImgProps> = ({
  src,
  alt,
  fallback,
  className = 'w-full h-full object-cover',
  size = 400
}) => {
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    setAttempt(0);
  }, [src]);

  const primaryUrl = React.useMemo(() => getCorsSafeUrl(src), [src]);
  const thumbnailUrl = React.useMemo(() => getDriveThumbnailUrl(src, size), [src, size]);

  const activeUrl = React.useMemo(() => {
    if (attempt === 0) return primaryUrl;
    if (attempt === 1 && thumbnailUrl && thumbnailUrl !== primaryUrl) return thumbnailUrl;
    return '';
  }, [attempt, primaryUrl, thumbnailUrl]);

  if (!activeUrl) {
    return <>{fallback ?? (alt ? alt.charAt(0).toUpperCase() : 'A')}</>;
  }

  return (
    <img
      src={activeUrl}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        setAttempt(prev => (prev === 0 && thumbnailUrl && thumbnailUrl !== primaryUrl ? 1 : 2));
      }}
    />
  );
};
