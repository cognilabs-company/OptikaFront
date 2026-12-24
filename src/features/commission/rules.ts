import type { Rule } from '@/api/commission'
import type { Category } from '@/api/types'

/** One rule as the list shows it: the version in force, its history and the versions planned after it. */
export interface RuleGroup {
  key: string
  cur: Rule
  versions: Rule[] // newest first
  /** the nearest version that starts after `cur` (a rate change planned for a later day) */
  later: Rule | undefined
  state: RuleState
}

/** lastDay: it still works today, not tomorrow; ending: an end date is set further ahead. */
export type RuleState = 'active' | 'lastDay' | 'ending' | 'planned' | 'stopped'

const from = (r: Rule) => r.valid_from ?? ''
const inForce = (r: Rule, on: string) => from(r) <= on && (!r.valid_to || r.valid_to >= on)

function stateOf(r: Rule, today: string): RuleState {
  if (from(r) > today) return 'planned'
  if (!r.valid_to) return 'active'
  if (r.valid_to < today) return 'stopped'
  return r.valid_to === today ? 'lastDay' : 'ending'
}

/** Versions of one rule share role, doctor, category and branch. Stopped rules go last. */
export function groupRules(rules: Rule[], today: string): RuleGroup[] {
  const map = new Map<string, Rule[]>()
  for (const r of rules) {
    const k = `${r.role}|${r.doctor_id ?? ''}|${r.category_id ?? ''}|${r.branch_id ?? ''}`
    map.set(k, [...(map.get(k) ?? []), r])
  }
  const out: RuleGroup[] = []
  for (const [key, list] of map) {
    const versions = list.sort((a, b) => from(b).localeCompare(from(a)))
    const cur = versions.find((v) => inForce(v, today)) ?? versions[0]
    if (!cur) continue
    const later = versions.filter((v) => from(v) > from(cur)).at(-1)
    // a version that ends only because the next one takes over is not "ending"
    out.push({ key, cur, versions, later, state: later && from(cur) <= today ? 'active' : stateOf(cur, today) })
  }
  const last = (g: RuleGroup) => Number(g.state === 'stopped')
  return out.sort((a, b) => last(a) - last(b) || a.key.localeCompare(b.key))
}

/** The version that ended the day before this one began. */
export function versionBefore(group: RuleGroup, rule: Rule, dayBefore: string): Rule | undefined {
  return group.versions.find((v) => v.id !== rule.id && v.valid_to === dayBefore)
}

/** What pays instead of a rule once it is gone. `branchIds` is empty when it is the same everywhere. */
export interface NextRate {
  rule: Rule | null
  branchIds: string[]
}

/**
 * The backend's `RuleBook._find`: the nearest category up the tree wins, then the branch's own rule, then the newest.
 * `doctorId` null looks among the common rules only.
 */
function find(rules: Rule[], parents: Map<string, string | null>, like: Rule, branchId: string | null, doctorId: string | null, on: string) {
  const chain: (string | null)[] = []
  let c = like.category_id ?? null
  while (c !== null && !chain.includes(c)) {
    chain.push(c)
    c = parents.get(c) ?? null
  }
  chain.push(null)
  for (const cat of chain) {
    const fits = rules.filter(
      (r) =>
        r.role === like.role &&
        (r.doctor_id ?? null) === doctorId &&
        (r.category_id ?? null) === cat &&
        inForce(r, on) &&
        (!r.branch_id || r.branch_id === branchId),
    )
    const best = fits.sort((a, b) => Number(!a.branch_id) - Number(!b.branch_id) || from(b).localeCompare(from(a)))[0]
    if (best) return best
  }
  return null
}

/**
 * The rates that take over from `rule` on a day, one entry per different answer.
 * null = the common doctor rules, each category by its own (a personal rate with no other personal one behind it).
 */
export function ratesAfter(rule: Rule, rules: Rule[], categories: Category[], branchIds: string[], on: string): NextRate[] | null {
  const parents = new Map(categories.map((c) => [c.id, c.parent_id ?? null]))
  const doctor = rule.doctor_id ?? null
  const rest = rules.filter((r) => r.id !== rule.id)
  const withRule = [...rest, { ...rule, valid_to: null }]
  const all: (string | null)[] = rule.branch_id ? [rule.branch_id] : branchIds.length > 0 ? branchIds : [null]
  // a branch with its own rate for this category never used this rule: nothing changes there
  const used = all.filter((b) => find(withRule, parents, rule, b, doctor, on)?.id === rule.id)
  const out: NextRate[] = []
  for (const b of used.length > 0 ? used : all) {
    const next = find(rest, parents, rule, b, doctor, on)
    if (doctor && !next) return null
    const same = out.find((o) => o.rule?.id === next?.id)
    if (same) same.branchIds.push(b ?? '')
    else out.push({ rule: next, branchIds: [b ?? ''] })
  }
  return out.length === 1 ? out.map((o) => ({ ...o, branchIds: [] })) : out
}
