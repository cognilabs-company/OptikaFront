# Optika ERP: dizayn tizimi (frontend)

Qisqa qo'llanma: har bir ekran shu bo'laklardan yig'iladi. Tokenlar faqat `frontend/src/index.css` (`@theme`) da.
Brief: `docs/FRONTEND_DIZAYN_BRIEF.md` (6-bo'lim "Majburiy qoidalar" ustun turadi).

## Asosiy qoidalar
- Ranglar faqat tokenlar: `ink, muted, paper, surface, line, line-soft, field, coat*, ok*, danger*, warn*`. Hex yoki `bg-blue-500` yo'q.
- Raqam, pul, sana faqat `lib/format.ts` orqali (`1 250 000 so'm`, `14.12.2026 20:41`, `-1,25`). Jadvalda raqam `NUM` (o'ngga, tabular-nums).
- UI'da hech qachon soxta/demo matn yo'q: hamma qiymat API'dan. Ma'lumot yo'q bo'lsa `EmptyState`.
- Brauzer `confirm()`/`alert()` yo'q: `confirmAction()` (`lib/confirm.ts`) bizning modal (`ConfirmHost` root'da).
- Oddiy `<select>` va `type="date"` yo'q: `components/Select.tsx`, `components/DateField.tsx` (kk.oo.yyyy, kalendar).
- Har ekranda 4 holat: yuklanmoqda (`SkeletonRows`/`PageSpinner`), bo'sh (`EmptyState`), xato (`ErrorState` + qayta urinish), ma'lumot.
- Jadval qatorlari hover'da kattalashmaydi (faqat fon rangi). Faqat KPI kartalari (`StatCard to=`) hover'da kattalashib, tusga kiradi va o'z sahifasiga olib boradi.
- Burchaklar tokenlarda: `rounded-sm` 8px (holat belgilari, ro'yxat bandlari), `rounded-md` 12px (input, tugma), `rounded-lg` 20px (karta, KPI, jadval qutisi, popover), `rounded-xl` 24px (modal). Segment/chip filtrlar `rounded-full`. Holat belgilari pill emas.
- Soyalar: `shadow-card` (karta), `shadow-hover` (KPI hover), `shadow-pop` (popover, modal).
- Sanalar qo'lda o'zbekcha: `formatDate` "12 Iyun 2026", `formatDateTime` "12 Iyun 2026, 12:50", tor joyda `formatDateShort` "12 Iyn 2026", `formatDateTimeShort` "12 Iyn, 12:50". Intl ishlatilmaydi.
- Brauzer scrollbar'i yo'q (`index.css` yashiradi): aylanadigan joy `ScrollArea` (jadval qutisi ham), sahifa `DocumentScrollbar`.
- O'chirish tugmasi faqat `DeleteButton` (to'liq qizil). `<datalist>` o'rniga `SuggestInput`.
- Animatsiya: `animate-rise` (kartalar), `animate-grow-x` (grafik ustunlari), `CountUp` (butun sonlar). Pul summalari animatsiyasiz.

## Komponentlar (`frontend/src/components/`)
- `ui.tsx`: `Button` (primary / secondary / ghost / danger / destructive; size sm/md/lg; `icon`, `loading`), `TextField` (`hint`, `error`), `FIELD`/`LABEL` klasslari,
  `Alert` (tone danger/warn/ok/info), `Card` + `CardHeader`, `PageHeader` (crumbs, title, subtitle, actions), `EmptyState`, `ErrorState`,
  `Badge` (tone + nuqta), `StatCard` (KPI), `SkeletonRows`, `Spinner`/`PageSpinner`.
- `table.ts`: `WRAP`, `TABLE`, `TH` (44px), `TD` (56px), `NUM`; qutisi `<ScrollArea className={WRAP}>`.
- `ScrollArea.tsx` (`ScrollArea`, `DocumentScrollbar`), `SuggestInput.tsx`, `CountUp.tsx`, `ui.tsx` → `DeleteButton`.
- `Select.tsx`: `<Select label value onChange options={[{value,label,hint?}]} hideLabel? size? icon? />`.
- `DateField.tsx`: `<DateField label value(ISO) onChange(iso) min? max? ariaLabel? />`.
- `Tabs.tsx`: `LinkTabs` (marshrut tablari), `TabButton` + `TAB_BAR` (ekran ichidagi role=tab), mobil'da gorizontal aylanadi.
- `icons.tsx`: inline SVG ikonkalar (24 grid, 1.75 chiziq).
- `Modal.tsx`: forma oynasi (`open`, `onClose`, `title`, `footer`, size sm/md/lg/xl; telefonda pastdan chiqadi).
- `ui.tsx` qo'shimcha: `TextAreaField`, `Checkbox`, `DefinitionList` (detal sahifalari uchun "yorliq: qiymat").
- Yangi bo'lim marshrutlari: `features/<bo'lim>/routes.tsx` (`guard(perms, page)` `app/guard.tsx` dan), menyu `layout/nav.ts`.
- Javob turi sxemada yo'q endpointlar: zod bilan runtime tekshiriladi (masalan `api/kpi.ts`).

## Sahifa qolipi
```
<div className="flex flex-col gap-5 p-4 sm:p-6">
  <PageHeader crumbs={[...]} title="..." subtitle="..." actions={...} />
  <Card> filtrlar </Card>   // yoki filtrlar qatori
  <div className={WRAP}><table className={TABLE}>...</table></div>
</div>
```

## E2E
Testlar yorliq va rol bo'yicha topadi. Select uchun `pick(page, label, option)`, tasdiqlash modali uchun `answerConfirm(page)`
(`frontend/e2e/helpers.ts`). Matn o'zgarsa, testni ham yangilang.

## Mavzu (yorug' / qorong'i) — doimiy qoida
- Har ekran ikki mavzuda ishlaydi. Tokenlar bir xil nomda, `:root[data-theme='dark']` ularni qayta belgilaydi (`index.css`).
- `public/theme-init.js` birinchi chizishdan oldin mavzuni qo'yadi (saqlangan tanlov, bo'lmasa tizim sozlamasi).
- `ThemeToggle` (yuqori panelda va kirish sahifasida) `lib/theme.ts` → `toggleTheme`: View Transitions bilan aylana bo'lib ochiladi; qo'llab-quvvatlanmasa yoki reduced-motion bo'lsa oddiy almashadi. Tanlov `localStorage` (`optika-theme`).
- Komponentlarda faqat token: `bg-surface`, `text-ink`, `bg-scrim` (orqa qoplama), `hover:bg-coat-hover` (asosiy tugma), `bg-brand`/`text-on-brand`.

## Yuqori panel
Minimal: telefonda menyu tugmasi, o'ngda mavzu tugmasi va foydalanuvchi menyusi. Filial tanlash menyu (sidebar) tepasida.

## Menyu (sidebar)
- `layout/nav.ts`: bo'limlar; sahifalari bor bo'limda `children` (o'sha ro'yxat sahifa ichidagi tablarda ham ishlatiladi, shuning uchun ikkalasi bir xil).
- `layout/SidebarNav.tsx`: bo'lim ochiladi/yopiladi (balandlik animatsiyasi, burilgan chevron), joriy bo'lim o'zi ochiladi, tanlov saqlanadi (`optika-ui` → `navOpen`).
  Tor menyuda (planshet yoki yig'ilgan) sahifalar ikonka yonida chiqadigan panelda. Bola sahifalar ham ruxsat bo'yicha (`navChildVisible`).
