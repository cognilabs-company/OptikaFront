import { useMutation } from '@tanstack/react-query'

import { api } from '@/api/client'
import { errorMessage } from '@/api/errors'
import type { Branch, Company, Exam } from '@/api/types'
import { IconPrinter } from '@/components/icons'
import { Button } from '@/components/ui'
import { examSheetHtml } from '@/features/exams/examSheet'
import { printHtml } from '@/lib/printHtml'
import { toast } from '@/lib/toast'

/** The exam is read afresh, so the paper has what is saved now. The shop's own details are not worth failing for. */
async function printExam(id: string): Promise<void> {
  const [exam, company] = await Promise.all([
    api.get<Exam>(`/exams/${id}`).then((r) => r.data),
    api.get<Company>('/company').then(
      (r) => r.data.name,
      () => '',
    ),
  ])
  const branch = await api.get<Branch>(`/branches/${exam.branch_id}`).then(
    (r) => r.data,
    () => null,
  )
  await printHtml(examSheetHtml(exam, company, branch))
}

/** Prints the prescription from where the user is: the print dialog opens at once, no other window. */
export function ExamPrintButton({
  exam,
  look = 'md',
}: {
  exam: Pick<Exam, 'id' | 'number'>
  /** `link`: a line of text that names the exam, for the narrow places of the till */
  look?: 'link' | 'sm' | 'md'
}) {
  const print = useMutation({ mutationFn: printExam, onError: (e) => toast.error(errorMessage(e)) })
  const run = () => print.mutate(exam.id)
  if (look === 'link')
    return (
      <button
        type="button"
        disabled={print.isPending}
        onClick={run}
        className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat disabled:opacity-55"
      >
        <IconPrinter size={14} />
        {exam.number}: chop etish
      </button>
    )
  return (
    <Button
      variant="secondary"
      size={look}
      icon={<IconPrinter size={look === 'sm' ? 14 : 16} />}
      loading={print.isPending}
      onClick={run}
    >
      Chop etish
    </Button>
  )
}
