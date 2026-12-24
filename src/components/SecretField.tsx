import type { ComponentProps } from 'react'

import { TextField } from '@/components/ui'

const canMask = CSS.supports('-webkit-text-security', 'disc')

/**
 * Where a NEW password is set. A real password input makes the browser offer a random one and keep it in its own
 * password manager (autocomplete="off" is ignored there), but staff choose one they remember and tills are shared.
 * So it is a text input drawn as dots; a browser that cannot draw them gets a real password input.
 */
export function SecretField({ shown = false, className = '', ...rest }: Omit<ComponentProps<typeof TextField>, 'type' | 'autoComplete'> & { shown?: boolean }) {
  return (
    <TextField
      type={shown || canMask ? 'text' : 'password'}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      className={`${shown ? '' : '[-webkit-text-security:disc]'} ${className}`}
      {...rest}
    />
  )
}
