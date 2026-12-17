import { useState } from 'react';

export default function Avatar({ name, src, className = '' }: { name: string; src?: string; className?: string }) {
  const tone = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;
  const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  const [failedUrl, setFailedUrl] = useState<string>();
  const showImage = !!src && failedUrl !== src;
  return <span className={`avatar tone${tone} ${className}`.trim()} aria-label={name}>
    {showImage ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedUrl(src)} /> : initials}
  </span>;
}
