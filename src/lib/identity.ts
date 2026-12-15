/**
 * Client state that belongs to one person (cart, customer PII, branch choice) registers a reset here.
 * Login, PIN switch and logout call `resetIdentityState()`, so the next person at the terminal starts clean.
 */
const resets = new Set<() => void>()

export function onIdentityChange(reset: () => void): void {
  resets.add(reset)
}

export function resetIdentityState(): void {
  for (const r of resets) r()
}
