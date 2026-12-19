# Optika ERP: backendda bor, frontendda yo'q bo'limlar

> **Kim uchun:** ekranlarni yasaydigan frontend dasturchi.
>
> **Hujjatda nima bor:** har bo'lim uchun:
> - qanday ekranlar kerak;
> - ular qanday ishlashi kerak (biznes qoidalari);
> - to'liq API ro'yxati (ruxsat, parametr, body va javob bilan).
>
> **Qanday yaratilgan:** API jadvallari va oxiridagi "ma'lumot turlari" ilovasi backend kodidan avtomatik yaratilgan (15.12.2026, jami 200 endpoint). Shuning uchun ular kod bilan bir xil.
>
> **Qo'shimcha hujjatlar:**
> - umumiy dizayn tavsifi: `docs/FRONTEND_DIZAYN_BRIEF.md`;
> - loyiha holati: `docs/HOLAT.md`;
> - jonli API hujjati: `make run`, so'ng http://127.0.0.1:8020/docs (Swagger, "Try it out" bilan).

---

## 0. Hamma ekranlar uchun umumiy qoidalar

**Ulanish.**
- Barcha yo'llar `/api/v1` ostida. Frontend'da `src/api/client.ts` (axios) bu prefiksni o'zi qo'yadi, shuning uchun jadvaldagi yo'lni shundayligicha yozing: `api.get('/treasury/accounts')`.
- Dev'da Vite `/api` so'rovlarini backend'ga (`:8020`) uzatadi.

**Avtorizatsiya.**
- Login qilinganda backend httpOnly cookie qo'yadi. JS tokenni ko'rmaydi va saqlamaydi.
- Har so'rovda `X-Requested-With` sarlavhasi bo'lishi shart (CSRF himoyasi). `client.ts` buni allaqachon qiladi.
- Foydalanuvchi va uning ruxsatlari: `GET /auth/me`, frontend'da `useMe()`.

**Ruxsatlar.**
- Jadvaldagi "Ruxsat" ustuni backend talab qiladigan ruxsatni ko'rsatadi:
  - `a | b`: ikkalasidan **bittasi** yetarli;
  - `a, b`: **ikkalasi** kerak.
- Tugma, menyu va ustunlarni `lib/permissions.ts` dagi `hasPerm(me, 'x')` bilan yashiring. Backend baribir tekshiradi va ruxsat bo'lmasa 403 qaytaradi.
- **Tannarx va marja** faqat `cost.view` bilan ko'rinadi. Ruxsat bo'lmasa, backend bu maydonlarni `null` qaytaradi yoki umuman yubormaydi. Ustunni yashiring, `0` deb ko'rsatmang.

**Filial cheklovi.**
- Foydalanuvchi faqat o'z filiallarini ko'radi; `me.branch_ids = null` bo'lsa, hamma filialni.
- Ro'yxatlarda tanlangan filialni `branch_id` bilan yuboring (`lib/currentBranch.ts` → `useCurrentBranch()`).
- Boshqa filialdagi yozuv ochilsa, backend 403 beradi.

**Xatolar.**
- Har qanday xato quyidagi ko'rinishda keladi: `{"error": {"code", "message", "details"}}`.
- `message` o'zbekcha va foydalanuvchiga ko'rsatishga tayyor. Uni `api/errors.ts` → `errorMessage(err)` orqali chiqaring.

| Kod | Ma'nosi | Ekranda nima qilish kerak |
|---|---|---|
| 401 | Kirilmagan | Login sahifasiga o'tkazish |
| 403 | Ruxsat yo'q | Xabarni ko'rsatish |
| 404 | Topilmadi | Xabarni ko'rsatish |
| 409 | Holat ziddiyati (masalan, "tasdiqlangan hujjatni tahrirlab bo'lmaydi") | Ma'lumotni qayta yuklash |
| 422 | Validatsiya | `details` ichida maydon bo'yicha xatolar keladi, ularni maydon yonida ko'rsating |
| 429 | Juda ko'p urinish | `Retry-After` sarlavhasidagi vaqtni kutish |

**Sahifalash (pagination).**
- Ro'yxatlar `Page<T> = {items, total, limit, offset}` ko'rinishida keladi.
- Parametrlar: `limit` (odatda 50, maksimum 200) va `offset`.
- Tayyor komponent: `components/Pager.tsx`. Sahifa raqami va filtrlar URL'da saqlansin (`lib/urlParams.ts`).

**Pul va raqamlar.**
- Pul (`decimal`) JSON'da **satr** bo'lib keladi (`"1250000.00"`). Uni `number`ga aylantirib hisoblamang.
- Hisob-kitob uchun `lib/money.ts` (`toTiyin`/`fromTiyin`, BigInt) ishlatiladi.
- Ko'rsatish faqat `lib/format.ts` orqali: `formatMoney` → `1 250 000 so'm`. Sanalar uchun `formatDate`/`formatDateTime`.
- Yuborishda pulni satr qilib jo'nating.

**Sanalar.**
- `date` formati `YYYY-MM-DD`, `date-time` formati ISO.
- Davr filtrlarida `date_from` va `date_to`, ikkalasi ham chegarasi bilan hisoblanadi.
- Davr tanlash uchun tayyor qism bor: `features/reports/usePeriod.ts` + `Filters.tsx`. Bugun / Shu oy / O'tgan oy tugmalari bilan.

**Excel va chop etish.**
- `?format=xlsx` parametri qo'yilgan endpointlar Excel fayl qaytaradi. `?format=html` qo'yilganlari chop etishga tayyor sahifa qaytaradi.
- HTML'ni yangi oynada oching (`target="_blank"`). Excel'ni `features/reports` dagi kabi blob qilib yuklab oling.

**TypeScript turlari.**
- Backend o'zgargach `npm run gen:api` ishga tushiring: `src/api/schema.d.ts` qayta yaratiladi.
- Turlarni `src/api/types.ts` da alias qiling. Javob turlarini qo'lda yozmang.

**Javob turi e'lon qilinmagan endpointlar.** Quyidagi 13 ta endpointning javob turi sxemada e'lon qilinmagan. Ularning tuzilishi pastda tegishli bo'limlarda yozilgan.
- `/accounting/profit-loss`;
- `/accounting/partner-statement`;
- `/commission/history`;
- `/kpi/*` (5 ta);
- `/treasury/accounts/{aid}/statement`;
- `/treasury/reports/cash-flow`;
- `/treasury/reports/income-expense`;
- `/crm/lenses`;
- `GET /pos/sessions/{sid}/cash`.

Bu ekranlarni boshlashdan oldin backendga `response_model` qo'shish kerak, shunda turlar ham `schema.d.ts` ga tushadi. Bu backend ishi, uni bizdan so'rang.

**Belgilar.**
- Jadvalda yo'l yonidagi **✓** bu endpointni hozirgi frontend allaqachon ishlatayotganini bildiradi. Tayyor hook'ni `src/api/*.ts` dan qidiring.
- Parametr yonidagi `*` majburiy degani.

**Har bir yangi ekran uchun.**
- 4 holat bo'lishi kerak: yuklanmoqda, bo'sh, xato va ma'lumot.
- Tasdiqlash, bekor qilish, storno va to'lov kabi amallardan oldin tasdiqlash oynasi chiqsin.
- Forma o'zgartirilgan bo'lsa, chiqishda ogohlantirish chiqsin (`lib/unsaved.ts` → `useUnsavedGuard`).
- Tekshiruvlar: `npx tsc -b --noEmit`, `npm run lint`, keyin `npm run e2e`.

---

## Ekranlar ro'yxati (muhimlik tartibida)

| # | Bo'lim | Kim uchun | Menyu |
|---|---|---|---|
| 1 | Bosh sahifa (dashboard) | Hamma (rolga qarab) | Bosh sahifa |
| 2 | Mijozlar va shifokorlar | Kassir, optometrist, menejer, call-center | Mijozlar |
| 3 | Ustaxona | Usta, kassir, menejer | Ustaxona |
| 4 | Katalog | Admin, menejer, omborchi | Katalog |
| 5 | Xarid | Omborchi, buxgalter | Xarid |
| 6 | Buxgalteriya | Buxgalter | Buxgalteriya |
| 7 | G'aznachilik | G'aznachi, buxgalter, kassir (cheklangan) | G'aznachilik |
| 8 | Komissiya va KPI | Menejer, buxgalter, sotuvchi (o'zini) | Komissiya |
| 9 | Call-center (CRM) | Call-center operatori | Call-center |
| 10 | Sozlamalar | Admin | Sozlamalar |
| 11 | Mavjud ekranlarga qo'shimchalar | — | — |



---

## 1. Bosh sahifa (dashboard)

Hozir bosh sahifada faqat bo'limlarga havolalar bor. U o'rniga rolga qarab bugungi holat ko'rinadigan bo'lishi kerak. Dashboard'ning o'z endpointi yo'q: boshqa bo'limlarning endpointlari ishlatiladi. Har bir blok faqat ruxsati borlarga ko'rinadi.

| Blok | Kimga | Ma'lumot manbai |
|---|---|---|
| Bugungi tushum (filial × kun), to'lov turlari bo'yicha | `kpi.read_all` (menejer) | `GET /kpi/branches?date_from=bugun&date_to=bugun` |
| Sotuvchilar reytingi (bugun yoki shu oy), reja % | `kpi.read_all`; `kpi.read_own` bo'lsa faqat o'zi | `GET /kpi/sellers` |
| Ochiq smenalar | `pos.sell` | `GET /pos/sessions?status=open`. Filial bo'yicha filtr yo'q: kassalar ro'yxatidan (`GET /pos/registers?branch_id=`) `register_id` olib, filialniki ajratiladi |
| Tayyor bo'lgan, mijoz olib ketmagan buyurtmalar | `pos.sell` | `GET /pos/orders?status=preorder_ready&branch_id=` |
| Ustaxonada kechikayotgan ishlar | `workshop.read` | `GET /workshop/jobs?branch_id=` (`due_date` bugundan oldin, status `ready`/`delivered` emas) |
| Bugun qo'ng'iroq qilinadigan linza mijozlari | `crm.reminder.read` | `GET /crm/lenses?bucket=today` → `total` |
| Kassa va bank qoldiqlari | `treasury.read` | `GET /treasury/accounts?branch_id=` |
| Yuborilmagan xabarlar (failed) | `crm.reminder.read` | `GET /crm/notifications?status=failed` |

**Javob tuzilishi:**
- `GET /kpi/branches` qatori: `{branch_id, branch, date, orders, sales, returns, net_sales, margin, avg_check, payments: {cash, card, credit, other}}`. `margin` faqat `cost.view` bo'lsa keladi.
- `GET /kpi/sellers` qatori: `{employee_id, name, branch_id, orders, returns, net_sales, margin, discounts, items, avg_check, commission, target, target_pct}`.

Har blok bosilganda tegishli bo'limga o'tadi. Bloklar 60 soniyada bir yangilansin (TanStack Query `refetchInterval`).



---

## 2. Mijozlar va shifokorlar

Mijoz hozir faqat kassada (qidirish va yaratish) va ko'rik formasida tanlanadi. Mijozlarning alohida bo'limi yo'q.

**Ekranlar:**
1. **Mijozlar ro'yxati** (`/customers`):
   - qidiruv: ism yoki telefonning istalgan qismi (`q`);
   - filtrlar: tuman (`district_id`), tug'ilgan kun oralig'i (`birthday_from`/`birthday_to`, tabriklash uchun);
   - ustunlar: F.I.Sh., telefon, yoshi, nasiya limiti, Telegram ulanganmi (`telegram_chat_id` bor-yo'qligi);
   - qarz ro'yxatda kelmaydi, u mijoz kartochkasida alohida so'rov bilan olinadi.
2. **Mijoz kartochkasi** (`/customers/:id`), tablar bilan:
   - **Ma'lumot:** tahrirlash forma. Telefon `+998…` ko'rinishiga keltiriladi va yagona bo'lishi kerak: dublikat bo'lsa backend 409 qaytaradi. Viloyat va tuman, til (uz/ru/tg), jins, tug'ilgan kun.
   - **Nasiya:** limit faqat `customer.credit` bilan o'zgartiriladi. Joriy qarz `GET /pos/customers/{cid}/debt`. Qarzni to'lash kassada bor (`pay-debt`, ochiq smena kerak).
   - **Xaridlar:** `GET /pos/orders?customer_id=`.
   - **Ko'riklar:** `GET /customers/{cid}/exams`. Har birida chop etish va ochish havolasi.
   - **Linzalar va qo'ng'iroqlar:** `GET /crm/lenses?q=<telefon>` va `GET /crm/customers/{cid}/calls`.
3. **Shifokorlar** (`/doctors`, `doctor.manage`):
   - tashqi, mijozni yo'naltiradigan shifokorlar;
   - qaysi filiallarda ishlashi (`branch_ids`), klinika, faol/nofaol;
   - nofaol shifokorni kassada tanlab bo'lmaydi.
4. **Viloyat va tumanlar ma'lumotnomasi:** `org.settings.manage`. Sozlamalar ichida kichik jadval bo'lishi yetarli.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/regions` | Viloyat: ro'yxat | customer.read |  | — | [RegionOut](#regionout)[] |
| POST | `/regions` | Yangi viloyat | org.settings.manage |  | [RegionIn](#regionin) | [RegionOut](#regionout) |
| GET | `/districts` | Tuman: ro'yxat | customer.read | `region_id`: uuid \| null | — | [DistrictOut](#districtout)[] |
| POST | `/districts` | Yangi tuman | org.settings.manage |  | [DistrictIn](#districtin) | [DistrictOut](#districtout) |
| PUT | `/districts/{did}` | Tumanni tahrirlash | org.settings.manage |  | [DistrictIn](#districtin) | [DistrictOut](#districtout) |
| GET | `/customers` ✓ | Mijoz: ro'yxat | customer.read | `q`: string \| null<br>`district_id`: uuid \| null<br>`birthday_from`: date \| null<br>`birthday_to`: date \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[CustomerOut](#customerout)&gt; |
| POST | `/customers` ✓ | Yangi mijoz | customer.manage |  | [CustomerIn](#customerin) | [CustomerOut](#customerout) |
| GET | `/customers/{cid}` | Mijoz: bittasi | customer.read |  | — | [CustomerOut](#customerout) |
| PATCH | `/customers/{cid}` | Mijozni tahrirlash | customer.manage |  | [CustomerUpdate](#customerupdate) | [CustomerOut](#customerout) |
| GET | `/customers/{cid}/exams` ✓ | Ko'rik: ro'yxat | exam.read |  | — | [ExamOut](#examout)[] |
| GET | `/doctors` ✓ | Shifokor: ro'yxat | customer.read \| exam.read | `branch_id`: uuid \| null<br>`q`: string \| null<br>`active`: boolean \| null | — | [DoctorOut](#doctorout)[] |
| POST | `/doctors` ✓ | Yangi shifokor | doctor.manage |  | [DoctorIn](#doctorin) | [DoctorOut](#doctorout) |
| PUT | `/doctors/{did}` | Shifokorni tahrirlash | doctor.manage |  | [DoctorIn](#doctorin) | [DoctorOut](#doctorout) |
| GET | `/pos/customers/{cid}/debt` ✓ | Mijozning nasiya qarzi | pos.sell |  | — | [DebtOut](#debtout) |
| POST | `/pos/customers/{cid}/pay-debt` ✓ | Nasiya qarzini to'lash | pos.sell |  | [DebtPayIn](#debtpayin) | [PaymentOut](#paymentout) |
| GET | `/crm/customers/{cid}/calls` | Qo'ng'iroqlar tarixi: ro'yxat | crm.reminder.read | `limit`: integer<br>`offset`: integer | — | Page&lt;[CallLogOut](#calllogout)&gt; |



---

## 3. Ustaxona (ko'zoynak yig'ish)

Kassada oldindan buyurtma qilinganda ustaxona ishi **avtomatik yaratiladi** (raqami `WJ-…`). Usta uni holatma-holat o'tkazadi. Ish "tayyor" bo'lganda mijozga avtomatik Telegram yoki SMS ketadi va buyurtma `preorder_ready` holatiga o'tadi.

**Ekran: kanban taxta** (`/workshop`).
- **Ustunlar** (statuslar):
  - Yangi (`new`);
  - Ishda (`in_progress`);
  - Tovar yo'q (`out_of_stock`);
  - Maxsus buyurtma (`special_order`);
  - Tayyor (`ready`);
  - Topshirildi (`delivered`);
  - Bekor (`cancelled`).
- **Ruxsat etilgan o'tishlar:** boshqa o'tishga backend 409 beradi, shuning uchun noto'g'ri tugma umuman ko'rinmasin.
  - Yangi → Ishda / Tovar yo'q / Maxsus buyurtma / Bekor;
  - Ishda → Tayyor / Tovar yo'q / Maxsus buyurtma / Bekor;
  - Tovar yo'q yoki Maxsus buyurtma → Ishda / Tayyor / Bekor;
  - Tayyor → Topshirildi / Ishda (qaytadan ishlash).
- **Karta ichida:**
  - ish raqami, buyurtma raqami, mijoz, muddat (`due_date`);
  - retsept: `exam_id` bo'lsa, `GET /exams/{id}` dan OD/OS jadvali;
  - usta (`master_id`, xodimlar ro'yxatidan tanlanadi), izoh.
- **Muddat:** `due_date` o'tgan bo'lsa, karta qizil bilan ajratiladi. Ustaning o'rtacha bajarish vaqti `GET /kpi/masters` da.
- **Filtrlar:** filial, usta, holat.
- **Qurilma:** planshetda ham qulay bo'lsin, kartalar katta bo'lsin.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/workshop/jobs` | Ustaxona ishi: ro'yxat | workshop.read | `branch_id`: uuid \| null<br>`status`: 'new' \| 'in_progress' \| 'out_of_stock' \| 'special_order' \| 'ready' \| 'delivered' \| 'cancelled' \| null<br>`master_id`: uuid \| null<br>`active`: boolean<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[JobOut](#jobout)&gt; |
| POST | `/workshop/jobs/{jid}/status` | Holatni o'zgartirish | workshop.update |  | [JobStatusIn](#jobstatusin) | [JobOut](#jobout) |



---

## 4. Katalog

**Ekranlar:**
1. **Kategoriyalar daraxti:**
   - turlari: ramka, oyna, kontakt linza, eritma, xizmat, laboratoriya, aksessuar, quyosh ko'zoynagi va boshqa (`CategoryKind`);
   - daraxt ko'rinishida chiqadi, otasini tanlash mumkin.
2. **Mahsulotlar ro'yxati:** qidiruv, kategoriya, turi (ombor, xizmat yoki sarf), faol/nofaol. Brend bo'yicha filtr API'da yo'q.
3. **Mahsulot formasi:**
   - nom, kategoriya, brend, o'lchov birligi, turi, sotuv narxi, MXIK kodi, markirovka;
   - lot (partiya) kuzatuvi, linza muddati (`expiry_days`; kontakt linza uchun, eslatmalar shunga qarab ketadi);
   - "Ko'rik xizmati" belgisi.
   - **Atributlar** (`attribute_lines`). Masalan: rang × jins. Saqlanganda variantlar **avtomatik** yaratiladi. Qiymat olib tashlansa, variant o'chirilmaydi, nofaol bo'ladi.
   - **Oyna parametrlari** (`lens_spec`, oyna kategoriyasi uchun): indeks 1.49–1.74, dizayn (`LensDesign`), qoplama, diapazon.
   - **Variantlar jadvali:** shtrix-kod, SKU, narx farqi (`price_extra`), faol. Variant `PATCH /catalog/variants/{vid}` bilan tahrirlanadi.
4. **Shtrix-kodlar:**
   - EAN-13 avtomatik yaratiladi (prefiks 200): `POST /catalog/products/generate-barcodes`;
   - qo'lda kiritilgan kod tekshiriladi va takrorlanmasligi kerak.
5. **Narxlar ro'yxati** (`price.manage`):
   - global yoki filialga tegishli bo'ladi;
   - qoidalari: variant, mahsulot yoki kategoriya uchun qat'iy narx yoki chegirma %, minimal miqdor, sana oralig'i;
   - narx tanlash tartibi: filial ro'yxati → global → mahsulotning bazaviy narxi; ro'yxat ichida variant > mahsulot > eng yaqin kategoriya.
6. **Narx yorliqlari:**
   - `POST /catalog/labels` HTML qaytaradi (40×30 yoki 55×20 mm, SVG shtrix-kod, chegirma bo'lsa eski narx chizilgan);
   - ekranda variantlar va soni tanlanadi, keyin "Chop etish" bosiladi.
7. **Ma'lumotnomalar:** brendlar, o'lchov birliklari, atributlar va ularning qiymatlari.

Tannarx (`avg_cost`) faqat `cost.view` bilan ko'rinadi.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/catalog/uoms` | O'lchov birligi: ro'yxat | catalog.read |  | — | [UomOut](#uomout)[] |
| POST | `/catalog/uoms` | Yangi o'lchov birligi | catalog.manage |  | [UomIn](#uomin) | [UomOut](#uomout) |
| GET | `/catalog/brands` | Brend: ro'yxat | catalog.read |  | — | [BrandOut](#brandout)[] |
| POST | `/catalog/brands` | Yangi brend | catalog.manage |  | [BrandIn](#brandin) | [BrandOut](#brandout) |
| GET | `/catalog/categories` ✓ | Kategoriya: ro'yxat | catalog.read | `pos_only`: boolean | — | [CategoryOut (catalog)](#app__modules__catalog__schemas__categoryout)[] |
| POST | `/catalog/categories` ✓ | Yangi kategoriya | catalog.manage |  | [CategoryIn (catalog)](#app__modules__catalog__schemas__categoryin) | [CategoryOut (catalog)](#app__modules__catalog__schemas__categoryout) |
| PUT | `/catalog/categories/{cid}` | Kategoriyani tahrirlash | catalog.manage |  | [CategoryIn (catalog)](#app__modules__catalog__schemas__categoryin) | [CategoryOut (catalog)](#app__modules__catalog__schemas__categoryout) |
| GET | `/catalog/attributes` | Atributlar (rang, o'lcham…) ro'yxati | catalog.read |  | — | [AttributeOut](#attributeout)[] |
| POST | `/catalog/attributes` | Yangi atribut | catalog.manage |  | [AttributeIn](#attributein) | [AttributeOut](#attributeout) |
| PUT | `/catalog/attributes/{aid}` | Atributni tahrirlash | catalog.manage |  | [AttributeIn](#attributein) | [AttributeOut](#attributeout) |
| GET | `/catalog/products` | Mahsulot: ro'yxat | catalog.read | `q`: string \| null<br>`category_id`: uuid \| null<br>`type`: 'stock' \| 'service' \| 'consumable' \| null<br>`active`: boolean \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[ProductOut](#productout)&gt; |
| POST | `/catalog/products` | Yangi mahsulot | catalog.manage |  | [ProductIn](#productin) | [ProductOut](#productout) |
| GET | `/catalog/products/{pid}` | Mahsulot: bittasi | catalog.read |  | — | [ProductOut](#productout) |
| PATCH | `/catalog/products/{pid}` | Mahsulotni tahrirlash | catalog.manage |  | [ProductUpdate](#productupdate) | [ProductOut](#productout) |
| POST | `/catalog/products/generate-barcodes` | Shtrix-kodsiz variantlarga EAN-13 yaratish | catalog.manage |  | — | object |
| GET | `/catalog/variants` ✓ | Variant: ro'yxat | catalog.read | `q`: string \| null<br>`category_id`: uuid \| null<br>`branch_id`: uuid \| null<br>`active`: boolean \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[VariantOut](#variantout)&gt; |
| GET | `/catalog/barcode/{code}` ✓ | Skaner: shtrix-kod → mahsulot | catalog.read | `branch_id`: uuid \| null | — | [VariantOut](#variantout) |
| PATCH | `/catalog/variants/{vid}` | Variantni tahrirlash | catalog.manage |  | [VariantUpdate](#variantupdate) | [VariantOut](#variantout) |
| GET | `/catalog/pricelists` | Narxlar ro'yxatlari | catalog.read |  | — | [PriceListOut](#pricelistout)[] |
| POST | `/catalog/pricelists` | Yangi narxlar ro'yxati | price.manage |  | [PriceListIn](#pricelistin) | [PriceListOut](#pricelistout) |
| PUT | `/catalog/pricelists/{plid}` | Narxlar ro'yxatini tahrirlash | price.manage |  | [PriceListIn](#pricelistin) | [PriceListOut](#pricelistout) |
| POST | `/catalog/labels` | Narx yorliqlari (40x30 / 55x20) | catalog.read |  | [LabelRequest](#labelrequest) | HTML (chop etish) |



---

## 5. Xarid

**Ekranlar:**
1. **Yetkazib beruvchilar:** nom, INN, telefon, asosiy valyuta, to'lov muddati (kun). Qarzlar: `GET /suppliers-balances`.
2. **Xarid buyurtmalari ro'yxati:**
   - raqam `PO-…`;
   - holatlar: qoralama → tasdiqlangan → qisman qabul → qabul qilindi / bekor (`POStatus`).
3. **Xarid buyurtmasi formasi:**
   - yetkazib beruvchi, filial, valyuta va kurs (bo'sh qoldirilsa CBU kursi olinadi), sana, kutilgan sana;
   - qatorlar: variant, soni, narx (valyutada).
   - **Xizmat turidagi mahsulot qo'shilmaydi**, backend 422 beradi.
   - Qoralama tahrirlanadi, tasdiqlangani tahrirlanmaydi.
4. **Qabul** (`purchase.receive`):
   - qisman qabul mumkin, har qatorda kelgan soni kiritiladi;
   - buyurtmadagidan ko'p qabul qilib bo'lmaydi;
   - lot kuzatiladigan mahsulot uchun partiya va muddat kiritiladi;
   - har qabulning o'z kursi bo'lishi mumkin;
   - qabul hujjatlari: `GET /purchase-orders/{id}/receipts` (`RC-…`).
5. **Qaytarish:** yetkazib beruvchiga qaytarish (`RT-…`), FIFO bo'yicha.
6. **ГТД (bojxona deklaratsiyasi):**
   - xarid buyurtmasiga bog'lanadi;
   - boj, aksiz, QQS, yig'im kiritiladi, QQS qaytariladimi yo'qmi belgilanadi;
   - tasdiqlanganda xarajat tannarxga taqsimlanadi (landed cost).
7. **Chop etish:** `GET /purchase-orders/{id}/print` (HTML).

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/suppliers` | Yetkazib beruvchi: ro'yxat | purchase.read | `q`: string \| null<br>`active`: boolean \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[SupplierOut](#supplierout)&gt; |
| POST | `/suppliers` | Yangi yetkazib beruvchi | purchase.manage |  | [SupplierIn](#supplierin) | [SupplierOut](#supplierout) |
| PUT | `/suppliers/{sid}` | Yetkazib beruvchini tahrirlash | purchase.manage |  | [SupplierIn](#supplierin) | [SupplierOut](#supplierout) |
| GET | `/suppliers-balances` | Yetkazib beruvchilarga qarz | purchase.read \| accounting.read | `branch_id`: uuid \| null | — | [SupplierBalance](#supplierbalance)[] |
| GET | `/purchase-orders` | Xarid buyurtmasi: ro'yxat | purchase.read | `status`: 'draft' \| 'confirmed' \| 'partial' \| 'received' \| 'cancelled' \| null<br>`supplier_id`: uuid \| null<br>`branch_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[POOut](#poout)&gt; |
| POST | `/purchase-orders` | Yangi xarid buyurtmasi | purchase.manage |  | [POIn](#poin) | [POOut](#poout) |
| GET | `/purchase-orders/{po_id}` | Xarid buyurtmasi: bittasi | purchase.read |  | — | [POOut](#poout) |
| PATCH | `/purchase-orders/{po_id}` | Xarid buyurtmasini tahrirlash | purchase.manage |  | [POUpdate](#poupdate) | [POOut](#poout) |
| POST | `/purchase-orders/{po_id}/confirm` | Tasdiqlash | purchase.manage |  | — | [POOut](#poout) |
| POST | `/purchase-orders/{po_id}/cancel` | Bekor qilish | purchase.manage |  | — | [POOut](#poout) |
| POST | `/purchase-orders/{po_id}/receive` | Qabul qilish | purchase.receive |  | [ReceiveIn (purchase)](#app__modules__purchase__schemas__receivein) | [ReceiptOut](#receiptout) |
| POST | `/purchase-orders/{po_id}/return` | Qaytarish | purchase.manage |  | [ReturnIn](#returnin) | [ReceiptOut](#receiptout) |
| GET | `/purchase-orders/{po_id}/receipts` | Qabul hujjatlari: ro'yxat | purchase.read |  | — | [ReceiptOut](#receiptout)[] |
| GET | `/customs` | ГТД (bojxona deklaratsiyalari) ro'yxati | purchase.read | `po_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[DeclOut](#declout)&gt; |
| POST | `/customs` | ГТД yaratish | purchase.manage |  | [DeclIn](#declin) | [DeclOut](#declout) |
| POST | `/customs/{did}/confirm` | ГТД tasdiqlash: landed cost tannarxga qo'shiladi | purchase.manage |  | — | [DeclOut](#declout) |
| GET | `/purchase-orders/{po_id}/print` | Xarid buyurtmasi (chop etish) | purchase.read |  | — | HTML (chop etish) |



---

## 6. Buxgalteriya

Har bir sotuv, to'lov, ombor va pul harakati provodkani **avtomatik** yozadi. Bu bo'lim asosan **hisobotlar** va qo'lda provodka kiritish uchun. Hammasi filial bo'yicha cheklangan.

**Ekranlar:**
1. **Hisoblar rejasi:**
   - 40 ta hisob (NSBU, Ko'z Nuri kodlari): kod, nom, turi (`AccountType`), reconcile, faol;
   - tahrirlash `accounting.manage` bilan.
2. **Provodkalar jurnali:**
   - filtrlar: jurnal (sale, purchase, cash, bank, stock, general), sana, filial, holat (`draft` / `posted` / `cancelled`);
   - qator ochilganda debet/kredit qatorlari ko'rinadi.
   - **Storno:** `POST /accounting/entries/{id}/reverse`. Ikki marta storno qilib bo'lmaydi.
3. **Qo'lda provodka:**
   - qatorlar: hisob, debet, kredit, filial, hamkor;
   - **debet = kredit** bo'lmasa saqlanmaydi, buni ekranda jonli ko'rsating;
   - qoralama yoki darhol o'tkazish (`post`).
4. **Aylanma-saldo vedomost** (`/accounting/trial-balance`): sana oralig'i, filial. Har hisob bo'yicha boshlang'ich qoldiq, aylanma va oxirgi qoldiq.
5. **Hamkorlar qoldig'i** (`/accounting/partner-balances`):
   - hisob tanlanadi: 4010 mijozlar, 6010 yetkazib beruvchilar, 6990 komissiya;
   - kim kimga qancha qarz ekani ko'rinadi.
6. **Akt sverki** (`/accounting/partner-statement`):
   - parametrlar: hisob, hamkor turi va id, davr;
   - `?format=html` bilan chop etiladigan sahifa qaytaradi;
   - javob: `{opening, lines: [{date, number, ref, debit, credit, balance}], debit, credit, closing}`.
7. **Foyda va zarar** (`/accounting/profit-loss`):
   - parametrlar: davr, filial;
   - javob: `{date_from, date_to, sections: [{key, title, accounts[]}], total: {...}, branches: [{branch_id, branch, ...}]}`;
   - `total` va har filial maydonlari: `revenue, cogs, selling, admin, commission, other_income, other_expense, tax, unclassified, gross_profit, operating_profit, net_profit, gross_margin_pct`;
   - ko'rinishi: ustunlarda filiallar va "Jami", qatorlarda moddalar.
8. **Valyuta kurslari:** kunlik kurslar CBU'dan avtomatik olinadi. Qo'lda kiritish `accounting.manage` bilan.
9. **Filiallararo qarzlar:** `GET /transfers/balances`. Bu ombor o'tkazmalaridan yig'ilgan qarzlar (4110 hisobi).

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/accounting/accounts` | Hisob: ro'yxat | accounting.read |  | — | [AccountOut](#accountout)[] |
| POST | `/accounting/accounts` | Yangi hisob | accounting.manage |  | [AccountIn](#accountin) | [AccountOut](#accountout) |
| PUT | `/accounting/accounts/{aid}` | Hisobni tahrirlash | accounting.manage |  | [AccountIn](#accountin) | [AccountOut](#accountout) |
| GET | `/accounting/journals` | Jurnal: ro'yxat | accounting.read |  | — | [JournalOut](#journalout)[] |
| POST | `/accounting/journals` | Yangi jurnal | accounting.manage |  | [JournalIn](#journalin) | [JournalOut](#journalout) |
| GET | `/accounting/entries` | Provodka: ro'yxat | accounting.read | `journal_id`: uuid \| null<br>`branch_id`: uuid \| null<br>`date_from`: date \| null<br>`date_to`: date \| null<br>`source_type`: string \| null<br>`source_id`: uuid \| null<br>`account`: string \| null<br>`status`: 'draft' \| 'posted' \| 'cancelled' \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[EntryOut](#entryout)&gt; |
| POST | `/accounting/entries` | Qo'lda provodka | accounting.manage |  | [EntryIn](#entryin) | [EntryOut](#entryout) |
| GET | `/accounting/entries/{eid}` | Provodka: bittasi | accounting.read |  | — | [EntryOut](#entryout) |
| POST | `/accounting/entries/{eid}/post` | Provodkani o'tkazish | accounting.manage |  | — | [EntryOut](#entryout) |
| POST | `/accounting/entries/{eid}/reverse` | Storno | accounting.manage |  | — | [EntryOut](#entryout) |
| GET | `/accounting/trial-balance` | Aylanma-saldo vedomost | accounting.read | `date_from`: date \| null<br>`date_to`: date \| null<br>`branch_id`: uuid \| null | — | [TrialRow](#trialrow)[] |
| GET | `/accounting/partner-balances` | Hamkorlar bo'yicha qoldiq (4010, 6010, 6990…) | accounting.read | `account`*: string<br>`partner_type`*: string<br>`branch_id`: uuid \| null | — | [PartnerBalance](#partnerbalance)[] |
| GET | `/accounting/rates` | Valyuta kursi: ro'yxat | accounting.read | `currency`: string \| null | — | [RateOut](#rateout)[] |
| POST | `/accounting/rates` | Yangi valyuta kursi | accounting.manage |  | [RateIn](#ratein) | [RateOut](#rateout) |
| GET | `/accounting/partner-statement` | Akt sverki (JSON yoki ?format=html) | accounting.read | `account`*: string<br>`partner_type`*: string<br>`partner_id`*: uuid<br>`date_from`*: date<br>`date_to`*: date<br>`format`: string<br>`branch_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/accounting/profit-loss` | Foyda va zarar (filiallar bo'yicha) | accounting.read | `date_from`*: date<br>`date_to`*: date<br>`branch_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/transfers/balances` | Filiallararo qarzlar (o'tkazmalar bo'yicha) | accounting.read \| treasury.read |  | — | [InterBranchBalance](#interbranchbalance)[] |



---

## 7. G'aznachilik

**Ekranlar:**
1. **Hisoblar va qoldiqlar** (`GET /treasury/accounts`):
   - turlari: naqd kassa, seyf, bank, terminal, hamyon (`FinAccountType`);
   - filial yoki kompaniya hisobi, valyutasi va qoldig'i;
   - kartalar yoki jadval ko'rinishida.
2. **Kassa kitobi** (`/treasury/accounts/{id}/statement`):
   - davr bo'yicha;
   - javob: `{account, currency, opening, in, out, closing, lines: [{date, number, ref, source_type, in, out, balance}]}`.
3. **Daromad va xarajatlar** (`TRX-…`):
   - holatlar: qoralama → tasdiqlangan → bekor (storno);
   - forma: daromad yoki xarajat, hisob (qayerdan yoki qayerga), sana, hamkor (yetkazib beruvchiga to'lovda majburiy), kurs, izoh;
   - **qatorlar:** toifa (21 ta: ijara, oylik, reklama, 1% YTT…), filial, summa;
   - **Kassir rejimi** (`treasury.cashier`): kassir faqat qoralama yaratadi va faqat o'zinikini ko'radi. G'aznachi tasdiqlaydi (`treasury.confirm`).
   - **Mablag' yetmasa,** backend 422 beradi. Xabarni ko'rsating.
4. **O'tkazmalar** (`FT-…`):
   - hisobdan hisobga o'tkazish;
   - **valyuta ayirboshlash:** `amount` beriladigan summa, `amount_to` olinadigan summa; kurs farqi avtomatik hisoblanadi;
   - komissiya (`fee`);
   - **filiallararo qarzni yopish:** `settle=true`, eng eski qarzdan boshlab yopiladi;
   - tasdiqlash faqat `treasury.confirm` bilan; ruxsat bo'lmasa `confirm=false` bilan qoralama saqlanadi.
5. **Toifalar ma'lumotnomasi:** `treasury.manage`.
6. **Hisobotlar:**
   - **Pul harakati** (`/treasury/reports/cash-flow`): `{date_from, date_to, in, out, net, rows: [{source, name, in, out, net}]}`. Manbalar: POS sotuvi, g'aznachilik va boshqalar.
   - **Daromad va xarajat** (`/treasury/reports/income-expense?by=category|branch|month`): qatorlar `[{type, key, name, amount, count}]`, `type` = income yoki expense.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/treasury/accounts` | Hisoblar va qoldiqlar | treasury.read \| treasury.cashier | `branch_id`: uuid \| null<br>`active`: boolean \| null | — | [FinAccountOut](#finaccountout)[] |
| POST | `/treasury/accounts` | Yangi hisob | treasury.manage |  | [FinAccountIn](#finaccountin) | [FinAccountOut](#finaccountout) |
| PUT | `/treasury/accounts/{aid}` | Hisobni tahrirlash | treasury.manage |  | [FinAccountIn](#finaccountin) | [FinAccountOut](#finaccountout) |
| GET | `/treasury/accounts/{aid}/statement` | Kassa kitobi (hisob ko'chirmasi) | treasury.read | `date_from`*: date<br>`date_to`*: date | — | tuzilishi yuqorida, matnda |
| GET | `/treasury/categories` | Kategoriya: ro'yxat | treasury.read \| treasury.cashier | `type`: 'income' \| 'expense' \| null<br>`active`: boolean \| null | — | [CategoryOut (treasury)](#app__modules__treasury__schemas__categoryout)[] |
| POST | `/treasury/categories` | Yangi kategoriya | treasury.manage |  | [CategoryIn (treasury)](#app__modules__treasury__schemas__categoryin) | [CategoryOut (treasury)](#app__modules__treasury__schemas__categoryout) |
| PUT | `/treasury/categories/{cid}` | Kategoriyani tahrirlash | treasury.manage |  | [CategoryIn (treasury)](#app__modules__treasury__schemas__categoryin) | [CategoryOut (treasury)](#app__modules__treasury__schemas__categoryout) |
| GET | `/treasury/transactions` | Daromad/xarajat: ro'yxat | treasury.read \| treasury.cashier (kassir faqat o'zinikini ko'radi) | `type`: 'income' \| 'expense' \| null<br>`status`: 'draft' \| 'confirmed' \| 'cancelled' \| null<br>`fin_account_id`: uuid \| null<br>`category_id`: uuid \| null<br>`date_from`: date \| null<br>`date_to`: date \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[TxOut](#txout)&gt; |
| POST | `/treasury/transactions` | Daromad/xarajat | treasury.transaction \| treasury.cashier (kassir: faqat qoralama) |  | [TxIn](#txin) | [TxOut](#txout) |
| GET | `/treasury/transactions/{tid}` | Daromad/xarajat: bittasi | treasury.read \| treasury.cashier |  | — | [TxOut](#txout) |
| POST | `/treasury/transactions/{tid}/confirm` | Tasdiqlash | treasury.confirm |  | — | [TxOut](#txout) |
| POST | `/treasury/transactions/{tid}/cancel` | Bekor qilish | treasury.transaction (tasdiqlanganini: treasury.confirm) |  | — | [TxOut](#txout) |
| GET | `/treasury/transfers` | O'tkazma: ro'yxat | treasury.read | `status`: 'draft' \| 'confirmed' \| 'cancelled' \| null<br>`account_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | [Page&lt;TransferOut&gt;](#app__core__pagination__page_transferout___2) |
| POST | `/treasury/transfers` | O'tkazma / ayirboshlash / qarz to'lash | treasury.transaction \| treasury.cashier; confirm=true uchun treasury.confirm |  | [TransferIn (treasury)](#app__modules__treasury__schemas__transferin) | [TransferOut (treasury)](#app__modules__treasury__schemas__transferout) |
| POST | `/treasury/transfers/{tid}/confirm` | Tasdiqlash | treasury.confirm |  | — | [TransferOut (treasury)](#app__modules__treasury__schemas__transferout) |
| POST | `/treasury/transfers/{tid}/cancel` | Bekor qilish | treasury.confirm |  | — | [TransferOut (treasury)](#app__modules__treasury__schemas__transferout) |
| GET | `/treasury/reports/cash-flow` | Pul harakati (manba/toifa bo'yicha) | treasury.read | `date_from`*: date<br>`date_to`*: date<br>`branch_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/treasury/reports/income-expense` | Daromad va xarajat (toifa / filial / oy) | treasury.read | `date_from`*: date<br>`date_to`*: date<br>`by`: string | — | tuzilishi yuqorida, matnda |



---

## 8. Komissiya va KPI

Komissiya sotuvdan oladiganlar uchun hisoblanadi: yo'naltirgan **shifokor**, **usta** va **sotuvchi**.

**Ekranlar:**
1. **Qoidalar:**
   - har qoida: rol (doctor, master yoki seller) × kategoriya × filial, %, baza (summa yoki marja), amal qilish sanalari;
   - **versiyalanadi:** foiz `POST /commission/rules/{id}/change` bilan o'zgartiriladi va yangi versiya yaratiladi; eski sotuvlar eski foizda qoladi;
   - versiyalar tarixini ko'rsating.
2. **Hisoblash:**
   - `POST /commission/runs`: `dry_run=true` faqat ko'rib chiqadi, `false` haqiqatda yozadi;
   - tunda o'zi ishlaydi, qayta ishga tushirsa natija o'zgarmaydi;
   - yopilgan oylarni qayta hisoblab bo'lmaydi;
   - hisoblashlar tarixi: `GET /commission/runs`.
3. **Hisoblanganlar va qoldiqlar:** `GET /commission/accruals` va `GET /commission/balances` (kimga qancha qarzmiz).
4. **To'lov** (`CP-…`):
   - kimga (shifokor yoki xodim), filial, summa, kassa yoki bank hisobi;
   - qoldiqdan ko'p to'lab bo'lmaydi, kassada mablag' tekshiriladi.
5. **Komissiya tarixi** (`/commission/history`):
   - shaxs bo'yicha hisoblangan va to'langan summalar;
   - `?format=html` chop etish uchun;
   - javob akt sverki bilan bir xil (`opening, lines, debit, credit, closing`), lekin musbat summa "unga qarzmiz" degani.
6. **KPI** (davr bo'yicha):
   - **Sotuvchilar:** `GET /kpi/sellers`, kunlik `GET /kpi/sellers/daily` (`{employee_id, name, date, orders, net_sales, margin}`). Reja bajarilishi % progress bilan ko'rsatilsin.
   - **Shifokorlar:** `GET /kpi/doctors` → `{doctor_id, name, orders, net_sales, exams, commission, conversion_pct}`.
   - **Ustalar:** `GET /kpi/masters` → `{employee_id, name, jobs_done, avg_hours, late}`.
   - **Filiallar:** `GET /kpi/branches` (1-bo'limga qarang).
   - `kpi.read_own` bo'lsa, xodim faqat o'zini ko'radi. Marja faqat `cost.view` bilan ko'rinadi.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/commission/rules` | Komissiya qoidasi: ro'yxat | commission.read | `role`: 'doctor' \| 'master' \| 'seller' \| null<br>`active_on`: date \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[RuleOut](#ruleout)&gt; |
| POST | `/commission/rules` | Yangi komissiya qoidasi | commission.rules |  | [RuleIn](#rulein) | [RuleOut](#ruleout) |
| POST | `/commission/rules/{rid}/change` | Foizni o'zgartirish (yangi versiya) | commission.rules |  | [RuleChange](#rulechange) | [RuleOut](#ruleout) |
| POST | `/commission/runs` | Hisoblash (dry_run=true: ko'rib chiqish) | commission.run |  | [RunIn](#runin) | [RunOut](#runout) |
| GET | `/commission/runs` | Hisoblashlar tarixi | commission.read | `limit`: integer<br>`offset`: integer | — | Page&lt;[RunListOut](#runlistout)&gt; |
| GET | `/commission/accruals` | Hisoblangan komissiya: ro'yxat | commission.read | `order_id`: uuid \| null<br>`beneficiary_id`: uuid \| null<br>`run_id`: uuid \| null<br>`role`: 'doctor' \| 'master' \| 'seller' \| null<br>`date_from`: date \| null<br>`date_to`: date \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[AccrualOut](#accrualout)&gt; |
| GET | `/commission/balances` | Qoldiq: ro'yxat | commission.read | `beneficiary_type`: string \| null<br>`branch_id`: uuid \| null | — | [BalanceOut](#balanceout)[] |
| POST | `/commission/payouts` | Yangi komissiya to'lovi | commission.pay |  | [PayoutIn](#payoutin) | [PayoutOut](#payoutout) |
| GET | `/commission/payouts` | Komissiya to'lovi: ro'yxat | commission.read | `beneficiary_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[PayoutOut](#payoutout)&gt; |
| GET | `/commission/history` | Komissiya tarixi (JSON yoki ?format=html) | commission.read | `beneficiary_type`*: string<br>`beneficiary_id`*: uuid<br>`date_from`*: date<br>`date_to`*: date<br>`format`: string | — | tuzilishi yuqorida, matnda |
| GET | `/kpi/sellers` | Sotuvchilar KPI | kpi.read_all; kpi.read_own: faqat o'zi | `date_from`*: date<br>`date_to`*: date<br>`employee_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/kpi/sellers/daily` | Xodim × kun | kpi.read_all; kpi.read_own: faqat o'zi | `date_from`*: date<br>`date_to`*: date<br>`employee_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/kpi/doctors` | Shifokorlar: tekshiruv, sotuv, konversiya | kpi.read_all | `date_from`*: date<br>`date_to`*: date | — | tuzilishi yuqorida, matnda |
| GET | `/kpi/masters` | Masterlar: bajarilgan ishlar, o'rtacha vaqt, kechikish | kpi.read_all; kpi.read_own: faqat o'zi | `date_from`*: date<br>`date_to`*: date<br>`employee_id`: uuid \| null | — | tuzilishi yuqorida, matnda |
| GET | `/kpi/branches` | Kunlik tushum (filial × kun) | kpi.read_all | `date_from`*: date<br>`date_to`*: date | — | tuzilishi yuqorida, matnda |



---

## 9. Call-center (CRM)

**Ekranlar:**
1. **Linza eslatmalari** (`GET /crm/lenses`):
   - kontakt linza sotilganda u avtomatik reestrga yoziladi; muddati mijozga topshirilgan kundan boshlab hisoblanadi;
   - **tablar** (`bucket`): Bugun (`today`), Ertaga (`tomorrow`), Hafta (`week`), Muddati o'tgan (`overdue`), Aloqa qilinmagan (`not_contacted`), Omborda bor (`in_stock`), Hammasi (`all`);
   - qidiruv (`q`), filial, holat (`LensStatus`);
   - javob: `{total, items: [{id, customer_id, customer, phone, telegram, product, variant_id, eye, qty, branch_id, purchased_on, expiry_date, days_left, status, call_status, call_note, next_call_date, reminder_status, in_stock_qty, responsible_id}]}`;
   - ko'rinishi: qator — mijoz, telefon (bosilsa `tel:` havolasi), mahsulot, qolgan kun (rangli), Telegram belgisi, omborda bormi.
2. **Qo'ng'iroq natijasi** (`POST /crm/lenses/{id}/call`):
   - natija (`CallStatus`): qo'ng'iroq qilindi, javob bermadi, rad etdi, keyinga qoldirildi, noto'g'ri raqam;
   - izoh, keyingi qo'ng'iroq sanasi;
   - `close=true` yopadi, ya'ni boshqa eslatilmaydi;
   - mijozning qo'ng'iroqlar tarixi: `GET /crm/customers/{cid}/calls`.
3. **Xabarlar navbati** (`GET /crm/notifications`):
   - mijozlarga yuborilgan Telegram va SMS xabarlar: linza eslatmasi, buyurtma tayyor;
   - holatlar: kutilmoqda, yuborildi, xato (`OutboxStatus`);
   - xato bo'lganlarini "Qayta yuborish" tugmasi bilan yuborish mumkin.
4. **FAQ (savol-javob)** (`crm.faq.manage`):
   - Telegram botda ko'rinadigan savollar, 3 tilda (uz/ru/tg);
   - tartib raqami, faol/nofaol.
5. **Avtomatik vazifalarni qo'lda ishga tushirish** (`POST /crm/jobs/{name}`, admin): masalan, eslatmalarni hozir yuborish. Sozlamalar ichida kichik blok bo'lishi yetarli.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/crm/lenses` | Call-center: kontakt linza muddatlari | crm.reminder.read | `bucket`: string<br>`branch_id`: uuid \| null<br>`q`: string \| null<br>`status`: 'active' \| 'replaced' \| 'returned' \| 'closed' \| null<br>`limit`: integer<br>`offset`: integer | — | tuzilishi yuqorida, matnda |
| POST | `/crm/lenses/{lid}/call` | Qo'ng'iroq natijasi | crm.reminder.manage |  | [CallIn](#callin) | — |
| GET | `/crm/faq` | Savol-javob: ro'yxat | crm.reminder.read | `active`: boolean \| null | — | [FaqOut](#faqout)[] |
| POST | `/crm/faq` | Yangi savol-javob | crm.faq.manage |  | [FaqIn](#faqin) | [FaqOut](#faqout) |
| PUT | `/crm/faq/{fid}` | Savol-javobni tahrirlash | crm.faq.manage |  | [FaqIn](#faqin) | [FaqOut](#faqout) |
| DELETE | `/crm/faq/{fid}` | Savol-javobni o'chirish | crm.faq.manage |  | — | — |
| GET | `/crm/notifications` | Xabar: ro'yxat | crm.reminder.read | `status`: 'pending' \| 'sent' \| 'failed' \| null<br>`kind`: string \| null<br>`customer_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[NotificationOut](#notificationout)&gt; |
| POST | `/crm/notifications/{nid}/retry` | Qayta yuborish | crm.reminder.manage |  | — | [NotificationOut](#notificationout) |
| POST | `/crm/jobs/{name}` | Avtomatik vazifani qo'lda ishga tushirish | org.settings.manage | `day`: date \| null | — | — |



---

## 10. Sozlamalar (admin)

**Ekranlar:**
1. **Kompaniya:** nom, rekvizitlar (`PUT /company`).
2. **Filiallar:**
   - kod, nom, telefon, manzil, koordinata (xarita), ish vaqti, hub belgisi, botda ko'rsatilsinmi;
   - yangi filial yaratilganda ombor, lokatsiya va 5 ta pul hisobi avtomatik yaratiladi.
3. **Foydalanuvchilar:**
   - login, parol, rollar, filiallar, standart filial, faol;
   - xodim kartasiga bog'lanadi.
4. **Rollar:**
   - ruxsatlar to'plami; `GET /permissions` jami 52 ta ruxsatni tavsifi bilan beradi;
   - ruxsatlarni bo'lim bo'yicha guruhlab, checkbox qilib ko'rsating;
   - `pos.*` bo'limning hammasini, `*` umuman hammasini bildiradi.
5. **Xodimlar:**
   - F.I.Sh., lavozim (`Position`), filial;
   - **PIN** (4 xonali, kassada tez kirish uchun), sotuvchi komissiya %, oylik KPI rejasi.
6. **Kassalar** (`pos.config.manage`):
   - filial, ombor, narxlar ro'yxati, chegirma limiti %;
   - keyinroq topshirishga ruxsat, manfiy qoldiqqa ruxsat;
   - oldindan buyurtma: yoqilganmi, minimal % yoki summa;
   - chek matni, to'lov usullari.
7. **To'lov usullari:** naqd, karta, nasiya, boshqa (`MethodType`) va ularning hisoblari.
8. **Lokatsiyalar:** filial omboridagi joylar (`internal` va boshqalar).
9. **Umumiy sozlamalar** (`GET/PUT /settings`, kalit → qiymat; global yoki filial bo'yicha):

| Kalit | Ma'nosi |
|---|---|
| `catalog.auto_barcode` | Yangi variantga shtrix-kod avtomatik berilsinmi |
| `commission.seller_base` | Sotuvchi komissiyasi bazasi: `amount` yoki `margin` |
| `commission.lock_date` | Shu sanagacha komissiya qayta hisoblanmaydi |
| `commission.auto_lock_months` | Nechta oy ochiq qoladi (standart 2; 0 = o'chiq) |
| `crm.lens_reminder_days` | Linza muddati tugashidan necha kun oldin eslatish (standart 3) |
| `report.daily_revenue_chat_id` | Kunlik tushum hisoboti yuboriladigan Telegram chat |

10. **Audit jurnali** (`GET /audit`, `audit.read`): kim, qachon, nimani nimaga o'zgartirgani. Filtrlar: obyekt turi (`entity`), obyekt (`entity_id`), foydalanuvchi (`user_id`). Sana bo'yicha filtr API'da yo'q.

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| GET | `/company` | Kompaniya ma'lumoti | kirgan har kim |  | — | [CompanyOut](#companyout) |
| PUT | `/company` | Kompaniyani tahrirlash | org.settings.manage |  | [CompanyIn](#companyin) | [CompanyOut](#companyout) |
| GET | `/branches` ✓ | Filial: ro'yxat | org.branch.read | `active`: boolean \| null | — | [BranchOut](#branchout)[] |
| POST | `/branches` ✓ | Yangi filial | org.branch.manage |  | [BranchIn](#branchin) | [BranchOut](#branchout) |
| GET | `/branches/{branch_id}` | Filial: bittasi | org.branch.read |  | — | [BranchOut](#branchout) |
| PATCH | `/branches/{branch_id}` | Filialni tahrirlash | org.branch.manage |  | [BranchUpdate](#branchupdate) | [BranchOut](#branchout) |
| GET | `/locations` ✓ | Lokatsiya: ro'yxat | stock.read \| org.branch.read | `branch_id`: uuid \| null | — | [LocationOut](#locationout)[] |
| POST | `/locations` ✓ | Yangi lokatsiya | org.branch.manage |  | [LocationIn](#locationin) | [LocationOut](#locationout) |
| GET | `/permissions` | Ruxsatlar: ro'yxat | org.user.manage |  | — | object |
| GET | `/roles` | Rol: ro'yxat | org.user.manage |  | — | [RoleOut](#roleout)[] |
| POST | `/roles` | Yangi rol | org.user.manage |  | [RoleIn](#rolein) | [RoleOut](#roleout) |
| PUT | `/roles/{role_id}` | Rolni tahrirlash | org.user.manage |  | [RoleIn](#rolein) | [RoleOut](#roleout) |
| GET | `/users` | Foydalanuvchi: ro'yxat | org.user.manage | `q`: string \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[UserOut](#userout)&gt; |
| POST | `/users` | Yangi foydalanuvchi | org.user.manage |  | [UserIn](#userin) | [UserOut](#userout) |
| PATCH | `/users/{user_id}` | Foydalanuvchini tahrirlash | org.user.manage |  | [UserUpdate](#userupdate) | [UserOut](#userout) |
| GET | `/employees` ✓ | Xodim: ro'yxat | org.branch.read | `branch_id`: uuid \| null<br>`position`: string \| null<br>`active`: boolean \| null<br>`q`: string \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[EmployeeOut](#employeeout)&gt; |
| POST | `/employees` ✓ | Yangi xodim | org.employee.manage |  | [EmployeeIn](#employeein) | [EmployeeOut](#employeeout) |
| PATCH | `/employees/{emp_id}` | Xodimni tahrirlash | org.employee.manage |  | [EmployeeUpdate](#employeeupdate) | [EmployeeOut](#employeeout) |
| GET | `/settings` | Sozlama: ro'yxat | org.settings.manage |  | — | [SettingOut](#settingout)[] |
| PUT | `/settings` | Sozlamani tahrirlash | org.settings.manage |  | [SettingIn](#settingin) | [SettingOut](#settingout) |
| GET | `/audit` | Audit jurnali: ro'yxat | audit.read | `entity`: string \| null<br>`entity_id`: string \| null<br>`user_id`: uuid \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[AuditOut](#auditout)&gt; |
| GET | `/pos/methods` | To'lov usuli: ro'yxat | pos.sell |  | — | [MethodOut](#methodout)[] |
| POST | `/pos/methods` | Yangi to'lov usuli | pos.config.manage |  | [MethodIn](#methodin) | [MethodOut](#methodout) |
| PUT | `/pos/methods/{mid}` | To'lov usulini tahrirlash | pos.config.manage |  | [MethodIn](#methodin) | [MethodOut](#methodout) |
| GET | `/pos/registers` ✓ | Kassalar ro'yxati | pos.sell | `branch_id`: uuid \| null | — | [RegisterOut](#registerout)[] |
| POST | `/pos/registers` ✓ | Yangi kassa | pos.config.manage |  | [RegisterIn](#registerin) | [RegisterOut](#registerout) |
| PUT | `/pos/registers/{rid}` | Kassani tahrirlash | pos.config.manage |  | [RegisterIn](#registerin) | [RegisterOut](#registerout) |



---

## 11. Mavjud ekranlarga qo'shimchalar

- **Kassa → buyurtma kartasi:**
  - yakunlangan buyurtmada shifokor, sotuvchi yoki yo'llanma turini o'zgartirish (`PATCH /pos/orders/{oid}/meta`, `pos.order.read_all`);
  - komissiya shunga qarab qayta hisoblanadi;
  - o'zgarish audit jurnaliga yoziladi.
- **Ko'rik formasi:**
  - kontakt linza moslash (`contact_lenses`, har ko'z uchun: SPH, CYL, AXIS, B.C, DIA);
  - keratometriya (K1/K2, shox parda diametri, dominant ko'z), `ExamEyeIn` ichida.
  - Backend bularni qabul qiladi, formada hali maydonlari yo'q. **Diqqat:** `PATCH /exams/{eid}` ko'z qatorlarini **to'liq almashtiradi**, shuning uchun saqlashda formada ko'rinmagan maydonlarni ham qayta yuboring (hozirgi kod shunday qiladi).
- **Ombor:** harakatlar ro'yxatiga hujjatga o'tish havolasi (sotuv, o'tkazma, xarid).

### API

| Metod | Yo'l | Nima qiladi | Ruxsat | Parametrlar (* majburiy) | Body | Javob |
|---|---|---|---|---|---|---|
| PATCH | `/exams/{eid}` ✓ | Ko'rikni tahrirlash (faqat qoralama) | exam.manage |  | [ExamUpdate](#examupdate) | [ExamOut](#examout) |
| GET | `/exams/{eid}/print` | Ko'rikni chop etish (HTML) | exam.read |  | — | HTML (chop etish) |
| GET | `/stock/moves` ✓ | Ombor harakatlari | stock.read | `variant_id`: uuid \| null<br>`branch_id`: uuid \| null<br>`move_type`: 'purchase' \| 'purchase_return' \| 'sale' \| 'sale_return' \| 'transfer_out' \| 'transfer_in' \| 'transfer_loss' \| 'adjust' \| 'opening' \| 'scrap' \| 'internal' \| null<br>`source_type`: string \| null<br>`source_id`: uuid \| null<br>`date_from`: date \| null<br>`date_to`: date \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[MoveOut](#moveout)&gt; |
| GET | `/stock/lots` | Partiyalar (lot) ro'yxati | stock.read | `variant_id`*: uuid<br>`q`: string \| null<br>`limit`: integer<br>`offset`: integer | — | Page&lt;[LotOut](#lotout)&gt; |
| POST | `/stock/scrap` ✓ | Spisanie (tovarni hisobdan chiqarish) | stock.adjust |  | [ScrapIn](#scrapin) | [MoveOut](#moveout)[] |
| PATCH | `/pos/orders/{oid}/meta` | Shifokor/sotuvchi/tashxis (yakunlangandan keyin ham) | pos.order.read_all |  | [OrderMetaIn](#ordermetain) | [OrderOut](#orderout) |


---

## Ilova: ma'lumot turlari (body va javoblar)

Maydon nomidan keyingi `*` majburiy degani. `decimal` JSON'da **satr** bo'lib keladi (`"1250000.00"`). TypeScript turlarini qo'lda yozmang: `npm run gen:api` ularni `src/api/schema.d.ts` ga yaratadi, `src/api/types.ts` da alias qiling.


<a id="accountin"></a>

### AccountIn

- `code*`: string
- `name*`: string
- `type*`: 'asset' | 'liability' | 'equity' | 'income' | 'expense'
- `parent_id`: uuid | null
- `is_active`: boolean


<a id="accountout"></a>

### AccountOut

- `code*`: string
- `name*`: string
- `type*`: 'asset' | 'liability' | 'equity' | 'income' | 'expense'
- `parent_id`: uuid | null
- `is_active`: boolean
- `id*`: uuid


<a id="accrualout"></a>

### AccrualOut

- `id*`: uuid
- `run_id*`: uuid
- `role*`: 'doctor' | 'master' | 'seller'
- `beneficiary_type*`: string
- `beneficiary_id*`: uuid
- `branch_id*`: uuid
- `order_id*`: uuid
- `order_line_id*`: uuid
- `order_date*`: date
- `base_amount*`: string
- `pct*`: string
- `amount*`: string


<a id="allocationout"></a>

### AllocationOut

- `transfer_id*`: uuid
- `amount*`: string


<a id="attributein"></a>

### AttributeIn

- `name*`: string
- `creates_variant`: boolean
- `sort`: integer
- `values`: [AttributeValueIn](#attributevaluein)[]


<a id="attributelinein"></a>

### AttributeLineIn

- `attribute_id*`: uuid
- `value_ids*`: uuid[]


<a id="attributelineout"></a>

### AttributeLineOut

- `attribute_id*`: uuid
- `attribute*`: [AttributeOut](#attributeout)
- `values*`: [AttributeValueOut](#attributevalueout)[]


<a id="attributeout"></a>

### AttributeOut

- `id*`: uuid
- `name*`: string
- `creates_variant*`: boolean
- `sort*`: integer
- `values*`: [AttributeValueOut](#attributevalueout)[]


<a id="attributevaluein"></a>

### AttributeValueIn

- `name*`: string
- `sort`: integer


<a id="attributevalueout"></a>

### AttributeValueOut

- `name*`: string
- `sort`: integer
- `id*`: uuid


<a id="auditout"></a>

### AuditOut

- `id*`: integer
- `user_id*`: uuid | null
- `employee_id*`: uuid | null
- `entity*`: string
- `entity_id*`: string | null
- `action*`: string
- `diff*`: object
- `created_at*`: date-time


<a id="balanceout"></a>

### BalanceOut

- `beneficiary_type*`: string
- `beneficiary_id*`: uuid
- `name*`: string
- `branch_id*`: uuid | null
- `accrued*`: string
- `paid*`: string
- `balance*`: string


<a id="branchin"></a>

### BranchIn

- `code*`: string
- `name*`: string
- `phone`: string | null
- `phone2`: string | null
- `address`: string | null
- `lat`: number | string | null
- `lon`: number | string | null
- `working_hours`: string | null
- `is_hub`: boolean
- `show_in_bot`: boolean


<a id="branchout"></a>

### BranchOut

- `id*`: uuid
- `company_id*`: uuid
- `code*`: string
- `name*`: string
- `phone*`: string | null
- `phone2*`: string | null
- `address*`: string | null
- `lat*`: string | null
- `lon*`: string | null
- `working_hours*`: string | null
- `is_hub*`: boolean
- `show_in_bot*`: boolean
- `is_active*`: boolean
- `warehouses`: [WarehouseOut](#warehouseout)[]


<a id="branchupdate"></a>

### BranchUpdate

- `name`: string | null
- `phone`: string | null
- `phone2`: string | null
- `address`: string | null
- `lat`: number | string | null
- `lon`: number | string | null
- `working_hours`: string | null
- `is_hub`: boolean | null
- `show_in_bot`: boolean | null
- `is_active`: boolean | null


<a id="brandin"></a>

### BrandIn

- `name*`: string


<a id="brandout"></a>

### BrandOut

- `name*`: string
- `id*`: uuid


<a id="callin"></a>

### CallIn

- `status*`: 'none' | 'called' | 'no_answer' | 'refused' | 'postponed' | 'wrong_number'
- `note`: string | null
- `next_call_date`: date | null
- `close`: boolean. Yozuvni yopish (endi qo'ng'iroq kerak emas)


<a id="calllogout"></a>

### CallLogOut

- `id*`: uuid
- `customer_id*`: uuid
- `lens_purchase_id*`: uuid | null
- `user_id*`: uuid | null
- `status*`: 'none' | 'called' | 'no_answer' | 'refused' | 'postponed' | 'wrong_number'
- `note*`: string | null
- `created_at*`: date-time


<a id="companyin"></a>

### CompanyIn

- `name*`: string
- `inn`: string | null
- `currency`: string
- `address`: string | null
- `phone`: string | null


<a id="companyout"></a>

### CompanyOut

- `name*`: string
- `inn`: string | null
- `currency`: string
- `address`: string | null
- `phone`: string | null
- `id*`: uuid


<a id="customerin"></a>

### CustomerIn

- `full_name*`: string
- `phone`: string | null
- `phone2`: string | null
- `birth_date`: date | null
- `gender`: 'm' | 'f' | null
- `district_id`: uuid | null
- `city`: string | null
- `address`: string | null
- `inn`: string | null
- `home_branch_id`: uuid | null
- `lang`: 'uz' | 'ru' | 'tg'
- `credit_limit`: number | string
- `note`: string | null


<a id="customerout"></a>

### CustomerOut

- `full_name*`: string
- `phone`: string | null
- `phone2`: string | null
- `birth_date`: date | null
- `gender`: 'm' | 'f' | null
- `district_id`: uuid | null
- `city`: string | null
- `address`: string | null
- `inn`: string | null
- `home_branch_id`: uuid | null
- `lang`: 'uz' | 'ru' | 'tg'
- `credit_limit`: string
- `note`: string | null
- `id*`: uuid
- `telegram_chat_id*`: integer | null
- `telegram_username*`: string | null
- `is_active*`: boolean
- `created_at*`: date-time
- `age*`: integer | null


<a id="customerupdate"></a>

### CustomerUpdate

- `full_name`: string | null
- `phone`: string | null
- `phone2`: string | null
- `birth_date`: date | null
- `gender`: 'm' | 'f' | null
- `district_id`: uuid | null
- `city`: string | null
- `address`: string | null
- `inn`: string | null
- `home_branch_id`: uuid | null
- `lang`: 'uz' | 'ru' | 'tg' | null
- `credit_limit`: number | string | null
- `note`: string | null
- `is_active`: boolean | null


<a id="debtout"></a>

### DebtOut

- `customer_id*`: uuid
- `debt*`: string
- `credit_limit*`: string


<a id="debtpayin"></a>

### DebtPayIn

- `session_id*`: uuid
- `method_id*`: uuid
- `amount*`: number | string


<a id="declin"></a>

### DeclIn

- `number*`: string
- `po_id*`: uuid
- `date`: date | null
- `cbu_rate`: number | string | null
- `fee`: number | string
- `vat_recoverable`: boolean
- `lines*`: [DeclLineIn](#decllinein)[]


<a id="decllinein"></a>

### DeclLineIn

- `variant_id*`: uuid
- `qty*`: number | string
- `customs_value*`: number | string
- `duty_pct`: number | string
- `excise_pct`: number | string
- `vat_pct`: number | string


<a id="decllineout"></a>

### DeclLineOut

- `variant_id*`: uuid
- `qty*`: string
- `customs_value*`: string
- `duty_pct`: string
- `excise_pct`: string
- `vat_pct`: string
- `customs_value_uzs*`: string
- `duty*`: string
- `excise*`: string
- `vat*`: string
- `fee_share*`: string
- `landed*`: string


<a id="declout"></a>

### DeclOut

- `id*`: uuid
- `number*`: string
- `po_id*`: uuid
- `date*`: date
- `cbu_rate*`: string
- `fee*`: string
- `vat_recoverable*`: boolean
- `status*`: 'draft' | 'confirmed' | 'cancelled'
- `total_duty*`: string
- `total_excise*`: string
- `total_vat*`: string
- `total_landed*`: string
- `lines*`: [DeclLineOut](#decllineout)[]


<a id="districtin"></a>

### DistrictIn

- `region_id`: uuid | null
- `name*`: string
- `sort`: integer
- `is_active`: boolean


<a id="districtout"></a>

### DistrictOut

- `region_id`: uuid | null
- `name*`: string
- `sort`: integer
- `is_active`: boolean
- `id*`: uuid


<a id="doctorin"></a>

### DoctorIn

- `full_name*`: string
- `phone`: string | null
- `clinic`: string | null
- `note`: string | null
- `is_active`: boolean
- `branch_ids`: uuid[]


<a id="doctorout"></a>

### DoctorOut

- `id*`: uuid
- `full_name*`: string
- `phone*`: string | null
- `clinic*`: string | null
- `note*`: string | null
- `is_active*`: boolean
- `branch_ids`: uuid[]


<a id="employeein"></a>

### EmployeeIn

- `branch_id*`: uuid
- `user_id`: uuid | null
- `full_name*`: string
- `phone`: string | null
- `position`: 'seller' | 'master' | 'optometrist' | 'consultant' | 'cashier' | 'manager' | 'stock' | 'accountant' | 'other'
- `pin`: string | null
- `seller_commission_pct`: number | string
- `kpi_monthly_target`: number | string


<a id="employeeout"></a>

### EmployeeOut

- `id*`: uuid
- `branch_id*`: uuid
- `user_id*`: uuid | null
- `full_name*`: string
- `phone*`: string | null
- `position*`: 'seller' | 'master' | 'optometrist' | 'consultant' | 'cashier' | 'manager' | 'stock' | 'accountant' | 'other'
- `seller_commission_pct*`: string
- `kpi_monthly_target*`: string
- `is_active*`: boolean
- `has_pin`: boolean


<a id="employeeupdate"></a>

### EmployeeUpdate

- `branch_id`: uuid | null
- `user_id`: uuid | null
- `full_name`: string | null
- `phone`: string | null
- `position`: 'seller' | 'master' | 'optometrist' | 'consultant' | 'cashier' | 'manager' | 'stock' | 'accountant' | 'other' | null
- `pin`: string | null
- `seller_commission_pct`: number | string | null
- `kpi_monthly_target`: number | string | null
- `is_active`: boolean | null


<a id="entryin"></a>

### EntryIn

- `journal`: string
- `date`: date | null
- `branch_id`: uuid | null
- `ref`: string | null
- `post`: boolean
- `lines*`: [LineIn (accounting)](#app__modules__accounting__schemas__linein)[]


<a id="entryout"></a>

### EntryOut

- `id*`: uuid
- `number*`: string
- `journal_id*`: uuid
- `branch_id*`: uuid | null
- `date*`: date
- `ref*`: string | null
- `source_type*`: string | null
- `source_id*`: uuid | null
- `status*`: 'draft' | 'posted' | 'cancelled'
- `reversed_entry_id*`: uuid | null
- `lines*`: [LineOut](#lineout)[]


<a id="examcontactlensin"></a>

### ExamContactLensIn

- `eye*`: 'OD' | 'OS'
- `sph`: number | string | null
- `cyl`: number | string | null
- `axis`: integer | null
- `bc`: number | string | null
- `dia`: number | string | null


<a id="examcontactlensout"></a>

### ExamContactLensOut

- `eye*`: 'OD' | 'OS'
- `sph`: string | null
- `cyl`: string | null
- `axis`: integer | null
- `bc`: string | null
- `dia`: string | null


<a id="exameyein"></a>

### ExamEyeIn

- `eye*`: 'OD' | 'OS'
- `sph`: number | string | null
- `cyl`: number | string | null
- `axis`: integer | null
- `add_power`: number | string | null
- `pd_far`: number | string | null
- `pd_near`: number | string | null
- `va_far`: string | null
- `va_near`: string | null
- `k1`: number | string | null
- `k2`: number | string | null
- `corneal_diameter`: number | string | null
- `dominant`: boolean


<a id="exameyeout"></a>

### ExamEyeOut

- `eye*`: 'OD' | 'OS'
- `sph`: string | null
- `cyl`: string | null
- `axis`: integer | null
- `add_power`: string | null
- `pd_far`: string | null
- `pd_near`: string | null
- `va_far`: string | null
- `va_near`: string | null
- `k1`: string | null
- `k2`: string | null
- `corneal_diameter`: string | null
- `dominant`: boolean


<a id="examout"></a>

### ExamOut

- `id*`: uuid
- `number*`: string
- `customer_id*`: uuid
- `branch_id*`: uuid
- `order_id*`: uuid | null
- `optometrist_id*`: uuid | null
- `consultant_id*`: uuid | null
- `master_id*`: uuid | null
- `doctor_id*`: uuid | null
- `exam_at*`: date-time
- `diagnosis_type*`: 'inarodka' | 'retsept' | 'eye_disease' | 'recheck'
- `status*`: 'draft' | 'confirmed' | 'cancelled'
- `segment_height*`: string | null
- `vertex_distance*`: string | null
- `recommendation*`: string | null
- `legacy_ref*`: string | null
- `eyes*`: [ExamEyeOut](#exameyeout)[]
- `contact_lenses*`: [ExamContactLensOut](#examcontactlensout)[]
- `created_at*`: date-time
- `customer_name`: string | null
- `customer_phone`: string | null
- `doctor_name`: string | null
- `optometrist_name`: string | null


<a id="examref"></a>

### ExamRef

- `id*`: uuid
- `number*`: string
- `status*`: 'draft' | 'confirmed' | 'cancelled'


<a id="examupdate"></a>

### ExamUpdate

- `optometrist_id`: uuid | null
- `consultant_id`: uuid | null
- `master_id`: uuid | null
- `doctor_id`: uuid | null
- `exam_at`: date-time | null
- `diagnosis_type`: 'inarodka' | 'retsept' | 'eye_disease' | 'recheck' | null
- `segment_height`: number | string | null
- `vertex_distance`: number | string | null
- `recommendation`: string | null
- `eyes`: [ExamEyeIn](#exameyein)[] | null
- `contact_lenses`: [ExamContactLensIn](#examcontactlensin)[] | null


<a id="faqin"></a>

### FaqIn

- `title_uz*`: string
- `title_ru`: string | null
- `title_tg`: string | null
- `answer_uz`: string | null
- `answer_ru`: string | null
- `answer_tg`: string | null
- `url`: string | null
- `sequence`: integer
- `is_active`: boolean


<a id="faqout"></a>

### FaqOut

- `title_uz*`: string
- `title_ru`: string | null
- `title_tg`: string | null
- `answer_uz`: string | null
- `answer_ru`: string | null
- `answer_tg`: string | null
- `url`: string | null
- `sequence`: integer
- `is_active`: boolean
- `id*`: uuid


<a id="finaccountin"></a>

### FinAccountIn

- `name*`: string
- `type*`: 'cash' | 'safe' | 'bank' | 'card' | 'wallet'
- `branch_id`: uuid | null
- `gl_account*`: string
- `currency`: string
- `is_default`: boolean
- `allow_negative`: boolean
- `is_active`: boolean
- `user_ids`: uuid[]


<a id="finaccountout"></a>

### FinAccountOut

- `id*`: uuid
- `name*`: string
- `type*`: 'cash' | 'safe' | 'bank' | 'card' | 'wallet'
- `branch_id*`: uuid | null
- `gl_account*`: string
- `currency*`: string
- `is_default*`: boolean
- `allow_negative*`: boolean
- `is_active*`: boolean
- `user_ids`: uuid[]
- `balance`: string | null
- `balance_currency`: string | null


<a id="interbranchbalance"></a>

### InterBranchBalance

- `debtor_branch_id*`: uuid
- `creditor_branch_id*`: uuid
- `amount*`: string


<a id="jobout"></a>

### JobOut

- `id*`: uuid
- `number*`: string
- `order_id*`: uuid
- `branch_id*`: uuid
- `master_id*`: uuid | null
- `exam_id*`: uuid | null
- `status*`: 'new' | 'in_progress' | 'out_of_stock' | 'special_order' | 'ready' | 'delivered' | 'cancelled'
- `due_date*`: date | null
- `started_at*`: date-time | null
- `ready_at*`: date-time | null
- `delivered_at*`: date-time | null
- `note*`: string | null
- `created_at*`: date-time


<a id="jobstatusin"></a>

### JobStatusIn

- `status*`: 'new' | 'in_progress' | 'out_of_stock' | 'special_order' | 'ready' | 'delivered' | 'cancelled'
- `master_id`: uuid | null
- `note`: string | null


<a id="journalin"></a>

### JournalIn

- `code*`: string
- `name*`: string
- `type*`: 'sale' | 'purchase' | 'cash' | 'bank' | 'stock' | 'general'
- `branch_id`: uuid | null
- `is_active`: boolean


<a id="journalout"></a>

### JournalOut

- `code*`: string
- `name*`: string
- `type*`: 'sale' | 'purchase' | 'cash' | 'bank' | 'stock' | 'general'
- `branch_id`: uuid | null
- `is_active`: boolean
- `id*`: uuid


<a id="labelitem"></a>

### LabelItem

- `variant_id*`: uuid
- `copies`: integer


<a id="labelrequest"></a>

### LabelRequest

- `format`: string
- `branch_id`: uuid | null
- `items*`: [LabelItem](#labelitem)[]


<a id="lensspecin"></a>

### LensSpecIn

- `refractive_index`: number | string | null
- `design`: 'single' | 'bifocal' | 'progressive' | 'astigmatic' | 'office'
- `coating`: string | null
- `sph_min`: number | string | null
- `sph_max`: number | string | null
- `cyl_max`: number | string | null


<a id="lensspecout"></a>

### LensSpecOut

- `refractive_index`: string | null
- `design`: 'single' | 'bifocal' | 'progressive' | 'astigmatic' | 'office'
- `coating`: string | null
- `sph_min`: string | null
- `sph_max`: string | null
- `cyl_max`: string | null


<a id="lineout"></a>

### LineOut

- `account_id*`: uuid
- `account_code*`: string
- `account_name*`: string
- `branch_id*`: uuid | null
- `partner_type*`: string | null
- `partner_id*`: uuid | null
- `label*`: string | null
- `debit*`: string
- `credit*`: string


<a id="locationin"></a>

### LocationIn

- `warehouse_id*`: uuid
- `parent_id`: uuid | null
- `name*`: string
- `usage`: 'internal' | 'transit' | 'supplier' | 'customer' | 'inventory' | 'scrap'


<a id="locationout"></a>

### LocationOut

- `id*`: uuid
- `warehouse_id*`: uuid | null
- `branch_id*`: uuid | null
- `parent_id*`: uuid | null
- `name*`: string
- `full_name*`: string
- `usage*`: 'internal' | 'transit' | 'supplier' | 'customer' | 'inventory' | 'scrap'
- `code*`: string | null
- `is_active*`: boolean


<a id="lotout"></a>

### LotOut

- `id*`: uuid
- `variant_id*`: uuid
- `name*`: string
- `expiry_date*`: date | null


<a id="methodin"></a>

### MethodIn

- `name*`: string
- `type*`: 'cash' | 'card' | 'credit' | 'other'
- `gl_account*`: string
- `is_active`: boolean


<a id="methodout"></a>

### MethodOut

- `name*`: string
- `type*`: 'cash' | 'card' | 'credit' | 'other'
- `gl_account*`: string
- `is_active`: boolean
- `id*`: uuid


<a id="moveout"></a>

### MoveOut

- `id*`: uuid
- `move_type*`: 'purchase' | 'purchase_return' | 'sale' | 'sale_return' | 'transfer_out' | 'transfer_in' | 'transfer_loss' | 'adjust' | 'opening' | 'scrap' | 'internal'
- `source_type*`: string | null
- `source_id*`: uuid | null
- `variant_id*`: uuid
- `lot_id*`: uuid | null
- `from_location_id*`: uuid
- `to_location_id*`: uuid
- `qty*`: string
- `unit_cost`: string | null
- `value`: string | null
- `branch_id*`: uuid | null
- `note*`: string | null
- `done_at*`: date-time
- `variant_name`: string
- `barcode`: string | null
- `from_location`: string
- `to_location`: string


<a id="notificationout"></a>

### NotificationOut

- `id*`: uuid
- `kind*`: string
- `channel*`: 'telegram' | 'sms'
- `customer_id*`: uuid | null
- `to*`: string
- `text*`: string
- `status*`: 'pending' | 'sent' | 'failed'
- `attempts*`: integer
- `error*`: string | null
- `created_at*`: date-time
- `sent_at*`: date-time | null


<a id="orderlineout"></a>

### OrderLineOut

- `id*`: uuid
- `variant_id*`: uuid
- `lot_id*`: uuid | null
- `eye*`: string | null
- `qty*`: string
- `qty_delivered*`: string
- `qty_returned*`: string
- `list_price*`: string
- `discount_pct*`: string
- `subtotal*`: string
- `unit_cost`: string | null
- `margin`: string | null
- `variant_name`: string | null


<a id="ordermetain"></a>

### OrderMetaIn

- `doctor_id`: uuid | null
- `doctor_status`: 'none' | 'checked' | 'cancelled' | null
- `diagnosis_type`: 'inarodka' | 'retsept' | 'eye_disease' | 'recheck' | null
- `seller_id`: uuid | null


<a id="orderout"></a>

### OrderOut

- `id*`: uuid
- `number*`: string
- `order_type*`: 'sale' | 'return'
- `status*`: 'draft' | 'preorder_open' | 'preorder_ready' | 'paid' | 'cancelled'
- `branch_id*`: uuid
- `register_id*`: uuid
- `session_id*`: uuid | null
- `customer_id*`: uuid | null
- `customer_name`: string | null
- `customer_phone`: string | null
- `seller_id*`: uuid | null
- `doctor_id*`: uuid | null
- `doctor_name`: string | null
- `diagnosis_type*`: 'inarodka' | 'retsept' | 'eye_disease' | 'recheck' | null
- `doctor_status*`: 'none' | 'checked' | 'cancelled'
- `exams`: [ExamRef](#examref)[]
- `delivery_status*`: 'pending' | 'partial' | 'delivered'
- `ship_later*`: boolean
- `is_preorder*`: boolean
- `expected_date*`: date | null
- `return_of_id*`: uuid | null
- `amount_total*`: string
- `discount_total*`: string
- `paid_total*`: string
- `deposit_total*`: string
- `due_amount*`: string
- `cost_total`: string | null
- `margin`: string | null
- `note*`: string | null
- `created_at*`: date-time
- `completed_at*`: date-time | null
- `lines*`: [OrderLineOut](#orderlineout)[]
- `payments*`: [PaymentOut](#paymentout)[]
- `change`: string | null


<a id="poin"></a>

### POIn

- `supplier_id*`: uuid
- `branch_id*`: uuid
- `currency`: string | null
- `rate`: number | string | null. Bo'sh bo'lsa CBU kursi olinadi
- `order_date`: date | null
- `expected_date`: date | null
- `note`: string | null
- `lines*`: [POLineIn](#polinein)[]


<a id="polinein"></a>

### POLineIn

- `variant_id*`: uuid
- `qty*`: number | string
- `unit_price*`: number | string


<a id="polineout"></a>

### POLineOut

- `id*`: uuid
- `variant_id*`: uuid
- `qty*`: string
- `qty_received*`: string
- `qty_returned*`: string
- `unit_price*`: string


<a id="poout"></a>

### POOut

- `id*`: uuid
- `number*`: string
- `supplier_id*`: uuid
- `branch_id*`: uuid
- `dest_location_id*`: uuid
- `currency*`: string
- `rate*`: string
- `status*`: 'draft' | 'confirmed' | 'partial' | 'received' | 'cancelled'
- `order_date*`: date
- `expected_date*`: date | null
- `amount_total*`: string
- `note*`: string | null
- `lines*`: [POLineOut](#polineout)[]


<a id="poupdate"></a>

### POUpdate

- `rate`: number | string | null
- `expected_date`: date | null
- `note`: string | null
- `lines`: [POLineIn](#polinein)[] | null


<a id="page_accrualout_"></a>

### Page_AccrualOut_

- `items*`: [AccrualOut](#accrualout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_auditout_"></a>

### Page_AuditOut_

- `items*`: [AuditOut](#auditout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_calllogout_"></a>

### Page_CallLogOut_

- `items*`: [CallLogOut](#calllogout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_customerout_"></a>

### Page_CustomerOut_

- `items*`: [CustomerOut](#customerout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_declout_"></a>

### Page_DeclOut_

- `items*`: [DeclOut](#declout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_employeeout_"></a>

### Page_EmployeeOut_

- `items*`: [EmployeeOut](#employeeout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_entryout_"></a>

### Page_EntryOut_

- `items*`: [EntryOut](#entryout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_jobout_"></a>

### Page_JobOut_

- `items*`: [JobOut](#jobout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_lotout_"></a>

### Page_LotOut_

- `items*`: [LotOut](#lotout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_moveout_"></a>

### Page_MoveOut_

- `items*`: [MoveOut](#moveout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_notificationout_"></a>

### Page_NotificationOut_

- `items*`: [NotificationOut](#notificationout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_poout_"></a>

### Page_POOut_

- `items*`: [POOut](#poout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_payoutout_"></a>

### Page_PayoutOut_

- `items*`: [PayoutOut](#payoutout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_productout_"></a>

### Page_ProductOut_

- `items*`: [ProductOut](#productout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_ruleout_"></a>

### Page_RuleOut_

- `items*`: [RuleOut](#ruleout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_runlistout_"></a>

### Page_RunListOut_

- `items*`: [RunListOut](#runlistout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_supplierout_"></a>

### Page_SupplierOut_

- `items*`: [SupplierOut](#supplierout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_txout_"></a>

### Page_TxOut_

- `items*`: [TxOut](#txout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_userout_"></a>

### Page_UserOut_

- `items*`: [UserOut](#userout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="page_variantout_"></a>

### Page_VariantOut_

- `items*`: [VariantOut](#variantout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="partnerbalance"></a>

### PartnerBalance

- `partner_id*`: uuid | null
- `balance*`: string


<a id="paymentout"></a>

### PaymentOut

- `id*`: uuid
- `method_id*`: uuid
- `kind*`: 'payment' | 'deposit' | 'refund' | 'debt_payment'
- `amount*`: string
- `paid_at*`: date-time
- `session_id*`: uuid


<a id="payoutin"></a>

### PayoutIn

- `beneficiary_type*`: string
- `beneficiary_id*`: uuid
- `branch_id*`: uuid
- `amount*`: number | string
- `account`: string. Kassa/bank hisobi (50xx/51xx)
- `fin_account_id`: uuid | null. G'aznachilik hisobi (berilsa account o'rniga)
- `date`: date
- `note`: string | null


<a id="payoutout"></a>

### PayoutOut

- `beneficiary_type*`: string
- `beneficiary_id*`: uuid
- `branch_id*`: uuid
- `amount*`: string
- `account`: string. Kassa/bank hisobi (50xx/51xx)
- `fin_account_id`: uuid | null. G'aznachilik hisobi (berilsa account o'rniga)
- `date`: date
- `note`: string | null
- `id*`: uuid
- `number*`: string


<a id="priceitemin"></a>

### PriceItemIn

- `variant_id`: uuid | null
- `product_id`: uuid | null
- `category_id`: uuid | null
- `fixed_price`: number | string | null
- `discount_pct`: number | string | null
- `min_qty`: number | string
- `date_from`: date | null
- `date_to`: date | null


<a id="priceitemout"></a>

### PriceItemOut

- `variant_id`: uuid | null
- `product_id`: uuid | null
- `category_id`: uuid | null
- `fixed_price`: string | null
- `discount_pct`: string | null
- `min_qty`: string
- `date_from`: date | null
- `date_to`: date | null
- `id*`: uuid


<a id="pricelistin"></a>

### PriceListIn

- `name*`: string
- `branch_id`: uuid | null
- `is_default`: boolean
- `is_active`: boolean
- `items`: [PriceItemIn](#priceitemin)[]


<a id="pricelistout"></a>

### PriceListOut

- `id*`: uuid
- `name*`: string
- `branch_id*`: uuid | null
- `is_default*`: boolean
- `is_active*`: boolean
- `items*`: [PriceItemOut](#priceitemout)[]


<a id="productin"></a>

### ProductIn

- `name*`: string
- `category_id*`: uuid
- `brand_id`: uuid | null
- `uom_id`: uuid | null
- `type`: 'stock' | 'service' | 'consumable'
- `track_lot`: boolean
- `mxik_code`: string | null
- `package_code`: string | null
- `marking`: string | null
- `is_exam_service`: boolean
- `expiry_days`: integer | null
- `sale_price`: number | string
- `label_discount_price`: number | string | null
- `description`: string | null
- `attribute_lines`: [AttributeLineIn](#attributelinein)[]
- `lens_spec`: [LensSpecIn](#lensspecin) | null
- `barcode`: string | null
- `sku`: string | null


<a id="productout"></a>

### ProductOut

- `name*`: string
- `category_id*`: uuid
- `brand_id`: uuid | null
- `uom_id`: uuid | null
- `type`: 'stock' | 'service' | 'consumable'
- `track_lot`: boolean
- `mxik_code`: string | null
- `package_code`: string | null
- `marking`: string | null
- `is_exam_service`: boolean
- `expiry_days`: integer | null
- `sale_price`: string
- `label_discount_price`: string | null
- `description`: string | null
- `id*`: uuid
- `is_active*`: boolean
- `attribute_lines*`: [AttributeLineOut](#attributelineout)[]
- `lens_spec*`: [LensSpecOut](#lensspecout) | null
- `variants*`: [VariantBrief](#variantbrief)[]


<a id="productupdate"></a>

### ProductUpdate

- `name`: string | null
- `category_id`: uuid | null
- `brand_id`: uuid | null
- `uom_id`: uuid | null
- `track_lot`: boolean | null
- `mxik_code`: string | null
- `package_code`: string | null
- `marking`: string | null
- `is_exam_service`: boolean | null
- `expiry_days`: integer | null
- `sale_price`: number | string | null
- `label_discount_price`: number | string | null
- `description`: string | null
- `is_active`: boolean | null
- `attribute_lines`: [AttributeLineIn](#attributelinein)[] | null
- `lens_spec`: [LensSpecIn](#lensspecin) | null


<a id="ratein"></a>

### RateIn

- `currency*`: string
- `date*`: date
- `rate*`: number | string


<a id="rateout"></a>

### RateOut

- `currency*`: string
- `date*`: date
- `rate*`: string
- `source*`: string


<a id="receiptlineout"></a>

### ReceiptLineOut

- `po_line_id*`: uuid
- `variant_id*`: uuid
- `lot_id*`: uuid | null
- `qty*`: string
- `unit_cost_uzs*`: string


<a id="receiptout"></a>

### ReceiptOut

- `id*`: uuid
- `number*`: string
- `po_id*`: uuid
- `is_return*`: boolean
- `date*`: date
- `rate*`: string
- `value_uzs*`: string
- `note*`: string | null
- `lines*`: [ReceiptLineOut](#receiptlineout)[]


<a id="receivelinein"></a>

### ReceiveLineIn

- `po_line_id*`: uuid
- `qty*`: number | string
- `lot_name`: string | null
- `lot_expiry`: date | null


<a id="regionin"></a>

### RegionIn

- `name*`: string


<a id="regionout"></a>

### RegionOut

- `name*`: string
- `id*`: uuid


<a id="registerin"></a>

### RegisterIn

- `branch_id*`: uuid
- `name*`: string
- `price_list_id`: uuid | null
- `cash_control`: boolean
- `allow_manual_discount`: boolean
- `max_discount_pct`: number | string
- `ship_later`: boolean
- `show_stock_qty`: boolean
- `hide_out_of_stock`: boolean
- `allow_negative_stock`: boolean
- `preorder_enabled`: boolean
- `preorder_min_pct`: number | string
- `preorder_min_amount`: number | string
- `receipt_header`: string | null
- `receipt_footer`: string | null
- `method_ids`: uuid[]
- `is_active`: boolean


<a id="registerout"></a>

### RegisterOut

- `id*`: uuid
- `branch_id*`: uuid
- `name*`: string
- `stock_location_id*`: uuid
- `price_list_id*`: uuid | null
- `cash_control*`: boolean
- `allow_manual_discount*`: boolean
- `max_discount_pct*`: string
- `ship_later*`: boolean
- `show_stock_qty*`: boolean
- `hide_out_of_stock*`: boolean
- `allow_negative_stock*`: boolean
- `preorder_enabled*`: boolean
- `preorder_min_pct*`: string
- `preorder_min_amount*`: string
- `receipt_header*`: string | null
- `receipt_footer*`: string | null
- `is_active*`: boolean
- `methods*`: [MethodOut](#methodout)[]


<a id="returnin"></a>

### ReturnIn

- `note`: string | null
- `lines*`: [ReturnLineIn](#returnlinein)[]


<a id="returnlinein"></a>

### ReturnLineIn

- `po_line_id*`: uuid
- `qty*`: number | string
- `lot_id`: uuid | null


<a id="rolein"></a>

### RoleIn

- `code*`: string
- `name*`: string
- `permissions`: string[]


<a id="roleout"></a>

### RoleOut

- `code*`: string
- `name*`: string
- `permissions`: string[]
- `id*`: uuid


<a id="rulechange"></a>

### RuleChange

- `pct*`: number | string
- `base`: 'amount' | 'margin' | null
- `valid_from*`: date


<a id="rulein"></a>

### RuleIn

- `role*`: 'doctor' | 'master' | 'seller'
- `category_id`: uuid | null
- `branch_id`: uuid | null
- `pct*`: number | string
- `base`: 'amount' | 'margin'
- `valid_from`: date
- `valid_to`: date | null
- `note`: string | null


<a id="ruleout"></a>

### RuleOut

- `role*`: 'doctor' | 'master' | 'seller'
- `category_id`: uuid | null
- `branch_id`: uuid | null
- `pct*`: string
- `base`: 'amount' | 'margin'
- `valid_from`: date
- `valid_to`: date | null
- `note`: string | null
- `id*`: uuid
- `category_name`: string | null


<a id="runin"></a>

### RunIn

- `date_to`: date
- `dry_run`: boolean. Ko'rib chiqish: hech narsa yozilmaydi


<a id="runline"></a>

### RunLine

- `role*`: 'doctor' | 'master' | 'seller'
- `beneficiary_type*`: string
- `beneficiary_id*`: uuid
- `name*`: string
- `branch_id*`: uuid
- `amount*`: string
- `lines*`: integer


<a id="runlistout"></a>

### RunListOut

- `id*`: uuid
- `number*`: string
- `date_to*`: date
- `lines*`: integer
- `total_doctor*`: string
- `total_master*`: string
- `total_seller*`: string
- `trigger*`: string
- `created_at*`: date-time


<a id="runout"></a>

### RunOut

- `id*`: uuid | null
- `number*`: string | null
- `date_to*`: date
- `dry_run*`: boolean
- `lines*`: integer
- `total_doctor*`: string
- `total_master*`: string
- `total_seller*`: string
- `by_beneficiary*`: [RunLine](#runline)[]


<a id="scrapin"></a>

### ScrapIn

- `location_id*`: uuid
- `note`: string | null
- `lines*`: [ScrapLine](#scrapline)[]


<a id="scrapline"></a>

### ScrapLine

- `variant_id*`: uuid
- `qty*`: number | string
- `lot_id`: uuid | null


<a id="settingin"></a>

### SettingIn

- `key*`: string
- `branch_id`: uuid | null
- `value*`: object | any[] | string | integer | number | boolean | null


<a id="settingout"></a>

### SettingOut

- `key*`: string
- `branch_id`: uuid | null
- `value*`: object | any[] | string | integer | number | boolean | null
- `id*`: uuid


<a id="supplierbalance"></a>

### SupplierBalance

- `supplier_id*`: uuid
- `name*`: string
- `balance*`: string


<a id="supplierin"></a>

### SupplierIn

- `name*`: string
- `inn`: string | null
- `phone`: string | null
- `address`: string | null
- `currency`: string
- `payment_term_days`: integer
- `note`: string | null
- `is_active`: boolean


<a id="supplierout"></a>

### SupplierOut

- `name*`: string
- `inn`: string | null
- `phone`: string | null
- `address`: string | null
- `currency`: string
- `payment_term_days`: integer
- `note`: string | null
- `is_active`: boolean
- `id*`: uuid


<a id="trialrow"></a>

### TrialRow

- `code*`: string
- `name*`: string
- `type*`: 'asset' | 'liability' | 'equity' | 'income' | 'expense'
- `opening*`: string
- `debit*`: string
- `credit*`: string
- `closing*`: string


<a id="txin"></a>

### TxIn

- `type*`: 'income' | 'expense'
- `fin_account_id*`: uuid
- `date`: date
- `partner_type`: string | null
- `partner_id`: uuid | null
- `rate`: number | string | null. Valyuta hisobida: bo'sh = CBU kursi
- `note`: string | null
- `confirm`: boolean. Darhol tasdiqlash (ruxsat bo'lsa)
- `lines*`: [TxLineIn](#txlinein)[]


<a id="txlinein"></a>

### TxLineIn

- `category_id*`: uuid
- `amount*`: number | string
- `branch_id`: uuid | null
- `note`: string | null


<a id="txlineout"></a>

### TxLineOut

- `category_id*`: uuid
- `amount*`: string
- `branch_id`: uuid | null
- `note`: string | null
- `id*`: uuid


<a id="txout"></a>

### TxOut

- `id*`: uuid
- `number*`: string
- `type*`: 'income' | 'expense'
- `status*`: 'draft' | 'confirmed' | 'cancelled'
- `date*`: date
- `fin_account_id*`: uuid
- `branch_id*`: uuid | null
- `partner_type*`: string | null
- `partner_id*`: uuid | null
- `currency*`: string
- `rate*`: string
- `amount_total*`: string
- `note*`: string | null
- `created_by*`: uuid | null
- `confirmed_by*`: uuid | null
- `confirmed_at*`: date-time | null
- `lines*`: [TxLineOut](#txlineout)[]


<a id="uomin"></a>

### UomIn

- `name*`: string
- `uz_unit_code`: string | null


<a id="uomout"></a>

### UomOut

- `name*`: string
- `uz_unit_code`: string | null
- `id*`: uuid


<a id="userin"></a>

### UserIn

- `login*`: string
- `password*`: string
- `full_name*`: string
- `phone`: string | null
- `is_superuser`: boolean
- `default_branch_id`: uuid | null
- `role_ids`: uuid[]
- `branch_ids`: uuid[]


<a id="userout"></a>

### UserOut

- `id*`: uuid
- `login*`: string
- `full_name*`: string
- `phone*`: string | null
- `is_superuser*`: boolean
- `is_active*`: boolean
- `default_branch_id*`: uuid | null
- `last_login*`: date-time | null
- `roles`: [RoleOut](#roleout)[]
- `branches`: [BranchOut](#branchout)[]


<a id="userupdate"></a>

### UserUpdate

- `full_name`: string | null
- `phone`: string | null
- `password`: string | null
- `is_active`: boolean | null
- `is_superuser`: boolean | null
- `default_branch_id`: uuid | null
- `role_ids`: uuid[] | null
- `branch_ids`: uuid[] | null


<a id="variantbrief"></a>

### VariantBrief

- `id*`: uuid
- `sku*`: string | null
- `barcode*`: string | null
- `combination*`: string
- `price_extra*`: string
- `avg_cost`: string | null
- `is_active*`: boolean


<a id="variantout"></a>

### VariantOut

- `id*`: uuid
- `product_id*`: uuid
- `name*`: string
- `sku*`: string | null
- `barcode*`: string | null
- `combination*`: string
- `category_id*`: uuid
- `type*`: 'stock' | 'service' | 'consumable'
- `track_lot*`: boolean
- `uom`: string | null
- `price*`: string
- `avg_cost`: string | null
- `is_active*`: boolean


<a id="variantupdate"></a>

### VariantUpdate

- `sku`: string | null
- `barcode`: string | null
- `price_extra`: number | string | null
- `is_active`: boolean | null


<a id="warehouseout"></a>

### WarehouseOut

- `id*`: uuid
- `code*`: string
- `name*`: string
- `stock_location_id*`: uuid | null


<a id="app__core__pagination__page_transferout___2"></a>

### Page<TransferOut>

TS nomi: `app__core__pagination__Page_TransferOut___2`

- `items*`: [TransferOut (treasury)](#app__modules__treasury__schemas__transferout)[]
- `total*`: integer
- `limit*`: integer
- `offset*`: integer


<a id="app__modules__accounting__schemas__linein"></a>

### LineIn (accounting)

TS nomi: `app__modules__accounting__schemas__LineIn`

- `account*`: string
- `debit`: number | string
- `credit`: number | string
- `branch_id`: uuid | null
- `partner_type`: string | null
- `partner_id`: uuid | null
- `label`: string | null


<a id="app__modules__catalog__schemas__categoryin"></a>

### CategoryIn (catalog)

TS nomi: `app__modules__catalog__schemas__CategoryIn`

- `parent_id`: uuid | null
- `name*`: string
- `kind`: 'frame' | 'spectacle_lens' | 'contact_lens' | 'solution' | 'service' | 'lab' | 'accessory' | 'sunglasses' | 'other'
- `sort`: integer
- `show_in_pos`: boolean
- `is_active`: boolean


<a id="app__modules__catalog__schemas__categoryout"></a>

### CategoryOut (catalog)

TS nomi: `app__modules__catalog__schemas__CategoryOut`

- `parent_id`: uuid | null
- `name*`: string
- `kind`: 'frame' | 'spectacle_lens' | 'contact_lens' | 'solution' | 'service' | 'lab' | 'accessory' | 'sunglasses' | 'other'
- `sort`: integer
- `show_in_pos`: boolean
- `is_active`: boolean
- `id*`: uuid
- `full_name*`: string


<a id="app__modules__purchase__schemas__receivein"></a>

### ReceiveIn (purchase)

TS nomi: `app__modules__purchase__schemas__ReceiveIn`

- `date`: date | null
- `rate`: number | string | null. Qabul kunidagi kurs (bo'sh = buyurtma kursi)
- `note`: string | null
- `lines`: [ReceiveLineIn](#receivelinein)[]. Bo'sh = qolgan hammasi


<a id="app__modules__treasury__schemas__categoryin"></a>

### CategoryIn (treasury)

TS nomi: `app__modules__treasury__schemas__CategoryIn`

- `name*`: string
- `icon`: string | null
- `type*`: 'income' | 'expense'
- `gl_account*`: string
- `partner_type`: string | null
- `parent_id`: uuid | null
- `is_active`: boolean
- `user_ids`: uuid[]


<a id="app__modules__treasury__schemas__categoryout"></a>

### CategoryOut (treasury)

TS nomi: `app__modules__treasury__schemas__CategoryOut`

- `id*`: uuid
- `name*`: string
- `icon*`: string | null
- `type*`: 'income' | 'expense'
- `gl_account*`: string
- `partner_type*`: string | null
- `parent_id*`: uuid | null
- `is_active*`: boolean
- `user_ids`: uuid[]


<a id="app__modules__treasury__schemas__transferin"></a>

### TransferIn (treasury)

TS nomi: `app__modules__treasury__schemas__TransferIn`

- `from_account_id*`: uuid
- `to_account_id*`: uuid
- `amount*`: number | string. Manba hisob valyutasida
- `amount_to`: number | string | null. Valyuta ayirboshlashda: olingan summa
- `fee`: number | string
- `date`: date
- `settle`: boolean. Filiallararo qarzni yopish
- `note`: string | null
- `confirm`: boolean


<a id="app__modules__treasury__schemas__transferout"></a>

### TransferOut (treasury)

TS nomi: `app__modules__treasury__schemas__TransferOut`

- `id*`: uuid
- `number*`: string
- `status*`: 'draft' | 'confirmed' | 'cancelled'
- `date*`: date
- `from_account_id*`: uuid
- `to_account_id*`: uuid
- `amount*`: string
- `amount_to*`: string
- `fee*`: string
- `rate_from*`: string
- `rate_to*`: string
- `exchange_diff*`: string
- `settle*`: boolean
- `note*`: string | null
- `allocations*`: [AllocationOut](#allocationout)[]
