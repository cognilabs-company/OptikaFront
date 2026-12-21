import { useState } from 'react'

import { IconImage } from '@/components/icons'

const SIZES = {
  xs: { box: 'size-8 rounded', px: 32, icon: 14 },
  sm: { box: 'size-9 rounded-md', px: 36, icon: 16 },
  lg: { box: 'size-40 rounded-lg sm:size-48', px: 192, icon: 36 },
} as const

/**
 * Product image thumbnail or same-size placeholder when null or failed to load.
 * Always renders on a white background with `object-contain` so product photos stay crisp in both light and dark themes.
 */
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
      width={s.px}
      height={s.px}
      loading="lazy"
      onError={() => setFailedSrc(src ?? null)}
      className={`shrink-0 border border-line-soft bg-white object-contain ${s.box} ${className}`}
    />
  )
}
