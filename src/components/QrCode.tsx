import { useMemo } from 'react'
import { encode } from 'uqr'

/** A QR code drawn in the browser (the text never leaves the page). Dark on light in both themes. */
export function QrCode({ text, label, className = 'size-40' }: { text: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 3 })
    const path = qr.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
    return { size: qr.size, path }
  }, [text])
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={`rounded-md bg-qr-paper ${className}`}>
      <path d={path} className="fill-qr-ink" />
    </svg>
  )
}
