import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-xl font-semibold text-ink">Sahifa topilmadi</h1>
      <Link to="/" className="mt-2 inline-block text-sm text-coat underline">
        Bosh sahifaga qaytish
      </Link>
    </div>
  )
}
