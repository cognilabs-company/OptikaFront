import { useState } from 'react'

import { IconImage } from '@/components/icons'

const SIZES = {
  sm: { box: 'size-9 rounded-md', icon: 16 },
  lg: { box: 'size-40 rounded-lg sm:size-48', icon: 36 },
} as const

/** Product image thumbnail or placeholder icon when null or failed to load. */
export function ProductThumb({
  src,
  alt = '',
  size = 'sm',
  className = '',
}: {
  src: string | null | undefined
  alt?: string
  size?: keyof typeof SIZES
  className?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const show = Boolean(src) && failedSrc !== src
  const s = SIZES[size]

  if (!show) {
    return (
      <span
        aria-hidden={alt === '' ? true : undefined}
        className={`flex shrink-0 items-center justify-center border border-line-soft bg-paper text-muted ${s.box} ${className}`}
      >
        <IconImage size={s.icon} />
      </span>
    )
  }

  return (
    <img
      src={src ?? undefined}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src ?? null)}
      className={`shrink-0 border border-line-soft bg-paper object-cover ${s.box} ${className}`}
    />
  )
}
