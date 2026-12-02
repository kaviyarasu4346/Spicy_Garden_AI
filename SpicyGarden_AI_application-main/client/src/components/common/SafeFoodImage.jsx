import { useState } from 'react';

const PLACEHOLDER_COLORS = [
  'from-primary/20 to-primary/5',
  'from-secondary/20 to-secondary/5',
  'from-amber-100 to-orange-50',
  'from-emerald-100 to-teal-50',
];

function getPlaceholderClass(name) {
  const hash = (name || '').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return PLACEHOLDER_COLORS[hash % PLACEHOLDER_COLORS.length];
}

export default function SafeFoodImage({ src, alt = 'Food item', className = '', style = {} }) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br ${getPlaceholderClass(alt)} ${className}`}
        style={style}
      >
        <span className="material-symbols-outlined text-on-surface-variant/30" style={{ fontSize: '40px' }}>
          restaurant
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      loading="lazy"
      onError={() => setHasError(true)}
    />
  );
}
