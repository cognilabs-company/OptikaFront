/** The shortest and longest password. Letters, digits or both: nothing else is required (the backend's `Password`). */
export const PASSWORD_MIN = 4
const MAX = 64
/** The server's hash takes no more bytes than this; a Cyrillic letter is two. */
const MAX_BYTES = 72

/** Why the server would refuse this new password, or null. */
export function passwordProblem(v: string): string | null {
  if (v.length < PASSWORD_MIN) return `Kamida ${PASSWORD_MIN} ta belgi kiriting`
  if (v.length > MAX || new TextEncoder().encode(v).length > MAX_BYTES) return 'Parol juda uzun: qisqaroq parol tanlang'
  return null
}
