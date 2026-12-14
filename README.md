# Bozor — onlayn do'kon

Next.js 16 (App Router) + Prisma 7 (SQLite) + Tailwind 4 + Motion asosidagi to'liq funksiyali e-commerce demo. Interfeys o'zbekcha, narxlar so'mda, to'lov **simulyatsiya** (haqiqiy pul yechilmaydi).

## Ishga tushirish

```powershell
npm install
Copy-Item .env.example .env   # keyin AUTH_SECRET ga kamida 32 belgili tasodifiy qiymat yozing
npx prisma migrate dev
npm run db:seed
npm run dev
```

Brauzerda: http://localhost:3000

Bazani boshidan to'ldirish: `npm run db:reset` (hamma ma'lumot o'chadi va seed qayta ishlaydi).

## Demo hisoblar

| Rol | Email | Parol |
|-----|-------|-------|
| Xaridor | demo@bozor.uz | demo12345 |
| Admin | admin@bozor.uz | admin12345 |

## Test kartalar (simulyatsiya)

| Karta | Natija |
|-------|--------|
| 4242 4242 4242 4242 | Muvaffaqiyatli to'lov |
| 4000 0000 0000 0002 | Rad etiladi |

Istalgan kelajakdagi muddat (masalan `12/29`) va istalgan 3 xonali CVC. "Qabul qilganda" (naqd) usuli ham bor.

## Promokodlar

`BOZOR10` (−10%), `YANGI50` (−50 000 so'm, 300 000 dan), `FERUZA20` (−20%, 1 000 000 dan).

## Imkoniyatlar

- Katalog: kategoriya, narx, reyting, mavjudlik filtrlari, saralash, qidiruv, sahifalash (URL orqali)
- **Ctrl/⌘ + K** — tezkor qidiruv palitrasi
- Mahsulot sahifasi: galereya, rang/o'lcham, sharhlar (faqat sotib olganlar yozadi), o'xshash mahsulotlar
- Savat (drawer + sahifa), "uchib tushish" animatsiyasi, promokod, bepul yetkazish chegarasi (500 000 so'm)
- Sevimlilar, light/dark tema
- Ro'yxatdan o'tish / kirish (bcrypt + imzolangan httpOnly cookie), kirish urinishlari cheklovi
- 3 qadamli checkout: narx, chegirma va qoldiq serverda qayta hisoblanadi (tranzaksiyada)
- Kabinet: profil, manzillar, buyurtmalar tarixi va holat timeline
- Admin (`/admin`): dashboard va sotuv grafigi, mahsulot CRUD, buyurtma holatlari, promokodlar, mijozlar

## Testlar

```powershell
npm test            # Vitest: narx, kupon, savat, katalog, validatsiya, sessiya, checkout, admin
npm run test:e2e    # Playwright: katalog → savat → kirish → checkout (o'rnatilgan Google Chrome kerak)
```

E2E test lokal bazada haqiqiy buyurtma yaratadi (demo xaridor, naqd to'lov).

## Eslatmalar

- Mahsulot rasmlari — `images.unsplash.com` havolalari (fayl yuklash yo'q).
- Kirish cheklovi xotirada saqlanadi: bitta server jarayoni uchun yetarli, bir nechta instansiyada Redis kabi umumiy omborga o'tkazish kerak.
