# Bozor — online do'kon (SPEC)

## Maqsad
O'zbek tilidagi to'liq funksiyali onlayn do'kon: katalog, mahsulot sahifasi, savat, sevimlilar, ro'yxatdan o'tish, checkout (simulyatsiya to'lov), shaxsiy kabinet va admin panel. Narxlar so'mda.

## Stack
Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind 4 · Motion · Prisma 7 + SQLite (libsql adapter) · Zod · Zustand · jose (JWT cookie) · bcryptjs · Vitest · Playwright.

## Funksiyalar
- **Katalog:** kategoriya, narx oralig'i, reyting, mavjudlik filtrlari; saralash (yangi, arzon, qimmat, mashhur, reyting); qidiruv; sahifalash. Holat URL da.
- **Mahsulot:** galereya, rang/o'lcham tanlash, zaxira holati, xususiyatlar, sharhlar va o'rtacha reyting, o'xshash mahsulotlar.
- **Savat:** localStorage da; drawer va sahifa; miqdor; kupon; 500 000 so'mdan bepul yetkazish.
- **Sevimlilar:** localStorage da.
- **Auth:** email + parol, httpOnly cookie sessiya (7 kun), rollar USER/ADMIN.
- **Checkout:** faqat kirgan foydalanuvchi; manzil → yetkazish (standart/tezkor) → to'lov (karta simulyatsiya / naqd). Server narx, kupon va zaxirani qayta tekshiradi, tranzaksiyada zaxirani kamaytiradi.
- **Kabinet:** profil, buyurtmalar tarixi va holat, sotib olingan mahsulotga sharh.
- **Admin:** KPI va 14 kunlik sotuv grafigi, mahsulot CRUD, buyurtma holatini o'zgartirish, kuponlar, foydalanuvchilar.
- **UI:** light/dark tema, mobil, Ctrl+K qidiruv, skeletonlar, animatsiyalar (`prefers-reduced-motion` hurmat qilinadi).

## Qilinmaydi
Haqiqiy to'lov, email, ko'p tillilik, fayl yuklash (rasm URL orqali), deploy.

## Qabul mezonlari
`npm test`, `npm run build`, `npx playwright test` o'tadi; demo admin bilan admin panel ishlaydi; mehmon katalogdan savatga qo'shib, kirib, buyurtma bera oladi.
