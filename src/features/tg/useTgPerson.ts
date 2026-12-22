import { useOutletContext } from 'react-router-dom'

import type { TgMe } from '@/api/tg'

/** The signed-in employee (TgApp draws the screens only once it is known). */
export const useTgPerson = () => useOutletContext<TgMe>()

/** Cards in more than one branch: every job and sum then says which branch it is. */
export const inManyBranches = (me: TgMe) => new Set(me.cards.map((c) => c.branch_id)).size > 1
