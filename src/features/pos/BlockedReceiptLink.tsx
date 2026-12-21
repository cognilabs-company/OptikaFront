/** Shown when the browser blocked the receipt tab: a real link the cashier can click (a click is never blocked). */
export function BlockedReceiptLink({ url }: { url: string }) {
  return (
    <p role="alert" className="text-sm text-danger">
      Chek oynasi bloklandi.{' '}
      <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-coat underline">
        Chekni ochish
      </a>
    </p>
  )
}
