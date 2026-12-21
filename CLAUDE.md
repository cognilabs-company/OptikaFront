# OptikaFront

Frontend of the Optika ERP + POS (Ko'z Nuri Optika). Backend lives in `../Optika/backend` (FastAPI);
its `../Optika/CLAUDE.md` "Frontend" section holds the full UI rules. The user writes in Uzbek: answer in Uzbek.

## Stack
React 19 · Vite · TS strict · TanStack Query · react-router-dom 7 · zustand (UI state only) · axios · Tailwind 4

## Commands
- `npx tsc -b --noEmit` and `npm run lint`: run both after every change (they are the definition of done)
- `npm run dev`: the user usually already runs it on :5173 (a second one fails on Vite's lock): attach to it
- `npm run gen:api` needs the backend on :8020. Without it, dump the spec offline:
  `cd ../Optika/backend && uv run python -c "import json,sys; from app.main import app; json.dump(app.openapi(), open(sys.argv[1],'w'))" <out.json>`
  then `npx openapi-typescript <out.json> -o src/api/schema.d.ts`
- Local demo logins: `../Optika/docs/LOCAL_DEMO.md` (e.g. `demo.admin`). Local DB: docker `optika_db` (user/db `optika`)

## Where things are
- `src/api/<area>.ts`: TanStack hooks; `schema.d.ts` GENERATED (never read whole, grep it); `types.ts` aliases
- `src/features/pos/`: kassa. `SaleView` (layout) · `CartTable` · `ProductSearch` · `Checkout` (pay + `Done`) ·
  `PrescriptionPanel` (usta/shifokor/sotuvchi modal + `LabServicesPanel`) · `cartStore` (zustand cart) · `OrderDetail`
- `src/features/catalog/`: ERP katalog; tabs in `tabs.ts`, routes in `routes.tsx`, lazy pages in `lazy.ts`
- `src/api/lab.ts`: lab services = categories with `kind === 'lab'` (whole subtree); master gets 80%
- `src/lib/receiptPrinter.ts`: receipt via local print agent 127.0.0.1:9100, HTML tab fallback
- Shared UI: `src/components/` (ui.tsx: Button, Alert, Badge, TextField…; Modal; Select; ScrollArea; icons)
- Money/format: `lib/money.ts`, `lib/format.ts`; toasts `lib/toast.ts`; confirm dialog `lib/confirm.ts`

## Rules
- No raw colours, no native select/date/confirm/scrollbars (use Select, DateField, confirmAction, ScrollArea)
- API shapes only from `schema.d.ts` via `types.ts`. Server data in TanStack Query, no fetch in useEffect
- Light and dark theme both

## Environment gotchas (Windows)
- Source files use **CRLF**: multi-line exact-match edits from scripts must normalise `\r\n` first
- `python` is not on PATH: use `node` for scripted edits (`uv run python` works inside `../Optika/backend`)
- Git: work goes straight to `main` (Vercel deploys from main); commit/push only when asked
