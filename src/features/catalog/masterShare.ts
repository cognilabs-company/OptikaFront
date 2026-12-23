import type { CategoryRow } from '@/api/catalog'
import type { Rule } from '@/api/commission'

/**
 * The master rule a category falls under, found like the backend's RuleBook.find: the nearest category up the
 * parent chain that has a rule, then the general rule (no category). Branch rules are left out: a lab service is
 * edited for the whole company. null = no rule, the master gets nothing. `rules` are those in force today.
 */
export function findMasterRule(
  rules: readonly Rule[],
  categories: readonly Pick<CategoryRow, 'id' | 'parent_id'>[],
  categoryId: string,
): Rule | null {
  const parents = new Map(categories.map((c) => [c.id, c.parent_id ?? null]))
  const common = rules.filter((r) => r.role === 'master' && !r.branch_id && !r.doctor_id)
  const chain: (string | null)[] = []
  for (let c: string | null = categoryId; c && !chain.includes(c); c = parents.get(c) ?? null) chain.push(c)
  chain.push(null)
  for (const cat of chain) {
    const newest = common
      .filter((r) => (r.category_id ?? null) === cat)
      .sort((a, b) => (b.valid_from ?? '').localeCompare(a.valid_from ?? ''))[0]
    if (newest) return newest
  }
  return null
}
