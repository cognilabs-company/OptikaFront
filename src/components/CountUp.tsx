import { useEffect, useState } from 'react'

/** A whole count that counts up from 0 when it first appears (a small, tasteful cue; instant with reduced motion). */
export function CountUp({ value, ms = 600 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || value === 0) {
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    const start = performance.now()
    let id = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      setShown(Math.round(value * (1 - (1 - k) ** 3)))
      if (k < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [value, ms])
  return <span className="tabular-nums">{shown}</span>
}
