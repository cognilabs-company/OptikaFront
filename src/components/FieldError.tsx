/** Why a field is refused, under a field that is not one of the shared ones (a table cell, a search box). */
export function FieldError({ id, className = '', children }: { id: string; className?: string; children: string }) {
  return (
    <span id={id} className={`block text-xs text-danger ${className}`}>
      {children}
    </span>
  )
}
