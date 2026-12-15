import { useRef } from 'react'

import { IconMoon, IconSun } from '@/components/icons'
import { toggleTheme, useTheme } from '@/lib/theme'

/** Sun / moon button: switches light and dark with the circular reveal. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const theme = useTheme()
  const ref = useRef<HTMLButtonElement>(null)
  const dark = theme === 'dark'
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => toggleTheme(ref.current)}
      aria-label={dark ? "Yorug' mavzuga o'tish" : "Qorong'i mavzuga o'tish"}
      title={dark ? "Yorug' mavzu" : "Qorong'i mavzu"}
      className={`flex size-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-coat-tint hover:text-coat ${className}`}
    >
      {dark ? <IconSun size={18} /> : <IconMoon size={18} />}
    </button>
  )
}
