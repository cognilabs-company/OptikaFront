# Optika ERP: frontend

Optika do'konlari ERP tizimining veb-ilovasi: kassa, ombor, xarid, buxgalteriya, komissiya, ustaxona, hisobotlar.
React 19, Vite 8, TypeScript, TanStack Query, Tailwind 4. Backend alohida repoda: `Lapasov05/Optika`.

## Ishga tushirish
Node.js 20.19+ kerak. Avval backendni ishga tushiring (backend reposida `make run`, port 8020).

```bash
npm ci
npm run dev        # http://localhost:5173, /api so'rovlari backendga uzatiladi
```

Backend boshqa manzilda bo'lsa: `BACKEND_URL=http://127.0.0.1:8021 npm run dev`.
Brauzerda aynan `localhost` ni oching: sessiya cookie'si HTTPS'siz faqat shu manzilda ishlaydi.

## Buyruqlar
| Buyruq | Nima qiladi |
|---|---|
| `npm run build` | Production yig'ma (`dist/`) |
| `npm run lint` / `npx tsc -b --noEmit` | Kod va tur tekshiruvi |
| `npm run gen:api` | API turlarini backenddan yangilaydi (`src/api/schema.d.ts`, backend ishlab turishi kerak) |
| `npm run e2e` | Brauzer testlari. Faqat lokal demo baza bilan: testlar bazaga yozadi |

Backend API'si o'zgarsa `npm run gen:api` ni ishlating va `schema.d.ts` ni commit qiling. Uni qo'lda tahrirlamang.

## Tuzilma
```
src/api/         so'rovlar, turlar (schema.d.ts generatsiya qilinadi)
src/features/    bo'limlar (kassa, ombor, ustaxona ...)
src/components/  umumiy komponentlar, qoidalari: docs/DESIGN_SYSTEM.md
src/lib/         format, pul, ruxsatlar, mavzu
e2e/             Playwright testlari
```

## Vercel
`vercel.json`: `/api/*` so'rovlari `https://optika.api.cognilabs.org` ga uzatiladi, qolgani ilovaga tushadi.
Vercel loyihasida Root Directory bo'sh bo'lishi kerak: ilova endi repo ildizida.
