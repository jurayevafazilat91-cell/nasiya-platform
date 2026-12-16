import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

const db = new PrismaClient({
  adapter: new PrismaLibSql({ url: process.env.DATABASE_URL ?? "file:./dev.db" }),
});

const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=1200&q=80&auto=format&fit=crop`;

const categories = [
  { slug: "elektronika", name: "Elektronika", image: img("1496181133206-80ce9b88a853") },
  { slug: "kiyim", name: "Kiyim", image: img("1434389677669-e08b4cac3105") },
  { slug: "poyabzal", name: "Poyabzal", image: img("1650320079970-b4ee8f0dae33") },
  { slug: "aksessuarlar", name: "Aksessuarlar", image: img("1523275335684-37898b6baf30") },
  { slug: "uy", name: "Uy va interyer", image: img("1555041469-a586c61ea9bc") },
  { slug: "gozallik", name: "Go'zallik", image: img("1596462502278-27bfdc403348") },
  { slug: "sport", name: "Sport", image: img("1544367567-0f2fcb009e0b") },
];

type P = {
  cat: string; name: string; brand: string; price: number; old?: number; stock: number;
  images: string[]; desc: string; colors?: string[]; sizes?: string[]; specs?: Record<string, string>; featured?: boolean;
};

const CLOTH = ["XS", "S", "M", "L", "XL"];
const SHOE = ["39", "40", "41", "42", "43", "44"];

const products: P[] = [
  { cat: "elektronika", name: "Sonix Air Pro quloqchinlari", brand: "Sonix", price: 1_890_000, old: 2_290_000, stock: 24, images: ["1505740420928-5e560c06d30e", "1484704849700-f032a568e944"], desc: "Faol shovqin bostirish, 40 soatgacha ishlash va yumshoq quloq yostiqchalari. Metroda ham, ofisda ham faqat musiqani eshitasiz.", colors: ["Sariq", "Qora"], specs: { "Ulanish": "Bluetooth 5.3", "Batareya": "40 soat", "Shovqin bostirish": "Faol (ANC)", "Og'irligi": "250 g" }, featured: true },
  { cat: "elektronika", name: "Sonix Studio Max", brand: "Sonix", price: 3_450_000, stock: 9, images: ["1583394838336-acd977736f90"], desc: "Studiya darajasidagi ovoz, alyumin korpus va 30 soatlik avtonom ishlash.", colors: ["Kumush", "Qora"], specs: { "Ulanish": "Bluetooth 5.3, USB-C", "Batareya": "30 soat", "Drayver": "40 mm" } },
  { cat: "elektronika", name: "Boom Mini kolonka", brand: "Boom", price: 690_000, old: 850_000, stock: 40, images: ["1547052178-7f2c5a20c332"], desc: "Kaftga sig'adigan, suvga chidamli portativ kolonka. Piknik va sayohat uchun.", colors: ["Qora", "Ko'k"], specs: { "Quvvat": "10 Vt", "Himoya": "IP67", "Batareya": "12 soat" } },
  { cat: "elektronika", name: "Nova X12 smartfon", brand: "Nova", price: 7_990_000, old: 8_900_000, stock: 15, images: ["1592899677977-9c10ca588bbd"], desc: "6.1 dyuymli OLED ekran, uch kamerali tizim va kun bo'yi yetadigan batareya.", colors: ["Qora", "Oq"], specs: { "Ekran": "6.1\" OLED, 120 Hz", "Xotira": "256 GB", "Kamera": "48 + 12 + 12 MP", "Batareya": "4 200 mAh" }, featured: true },
  { cat: "elektronika", name: "Orbit S24 smartfon", brand: "Orbit", price: 6_490_000, stock: 18, images: ["1674741741317-f49236423d55"], desc: "Yupqa korpus, yorqin AMOLED ekran va tez quvvatlash.", colors: ["Binafsha", "Qora"], specs: { "Ekran": "6.2\" AMOLED", "Xotira": "128 GB", "Quvvatlash": "45 Vt" } },
  { cat: "elektronika", name: "Lumen Book 14 noutbuk", brand: "Lumen", price: 11_900_000, stock: 7, images: ["1496181133206-80ce9b88a853", "1531297484001-80022131f5a1"], desc: "Yengil va jim ishlaydigan noutbuk: o'qish, ish va kino uchun.", colors: ["Kumush"], specs: { "Protsessor": "8 yadroli", "RAM": "16 GB", "SSD": "512 GB", "Og'irligi": "1.3 kg" }, featured: true },
  { cat: "elektronika", name: "Lumen Book Pro 16", brand: "Lumen", price: 24_500_000, old: 26_900_000, stock: 4, images: ["1593642634315-48f5414c3ad9"], desc: "Dizayner va dasturchilar uchun katta ekranli kuchli noutbuk.", colors: ["Kulrang"], specs: { "Protsessor": "12 yadroli", "RAM": "32 GB", "SSD": "1 TB", "Ekran": "16\" 3K" } },
  { cat: "elektronika", name: "Vertex 15 noutbuk", brand: "Vertex", price: 8_750_000, stock: 0, images: ["1593642632823-8f785ba67e45"], desc: "Ish va o'qish uchun ishonchli 15 dyuymli noutbuk.", specs: { "RAM": "8 GB", "SSD": "512 GB", "Ekran": "15.6\" FHD" } },
  { cat: "elektronika", name: "Slate 11 planshet", brand: "Slate", price: 5_200_000, stock: 12, images: ["1544244015-0df4b3ffc6b0"], desc: "Chizish, o'qish va video uchun 11 dyuymli planshet.", colors: ["Kumush", "Kulrang"], specs: { "Ekran": "11\" 120 Hz", "Xotira": "128 GB" } },
  { cat: "elektronika", name: "Pulse 3 aqlli soat", brand: "Pulse", price: 2_150_000, old: 2_490_000, stock: 30, images: ["1546868871-7041f2a55e12"], desc: "Puls, uyqu va mashg'ulotlarni kuzatadi. Bir quvvatlashda 7 kun.", colors: ["Qora", "Pushti"], specs: { "Batareya": "7 kun", "Himoya": "5 ATM" } },
  { cat: "elektronika", name: "Snap Instant kamera", brand: "Snap", price: 1_150_000, stock: 14, images: ["1528594498426-ea65fdafcbf4"], desc: "Suratni bir zumda chop etadigan retro kamera.", colors: ["Oq", "Qora"], specs: { "Format": "Instant", "Chaqnoq": "Avtomatik" } },
  { cat: "elektronika", name: "Flow simsiz sichqoncha va klaviatura", brand: "Flow", price: 780_000, stock: 35, images: ["1768839719877-c280c9a3633f"], desc: "Ish stolingiz uchun jim va ixcham to'plam.", colors: ["Oq"], specs: { "Ulanish": "2.4 GHz + Bluetooth" } },
  { cat: "elektronika", name: "Klik mexanik klaviatura", brand: "Klik", price: 1_090_000, stock: 20, images: ["1587829741301-dc798b83add3"], desc: "Yorug'likli mexanik klaviatura, tez va aniq bosish.", specs: { "Switch": "Brown", "Yorug'lik": "RGB" } },
  { cat: "elektronika", name: "Arcade gamepad", brand: "Arcade", price: 640_000, old: 720_000, stock: 26, images: ["1552820728-8b83bb6b773f"], desc: "Kompyuter va konsol uchun qulay simsiz gamepad.", colors: ["Oq", "Qora"], specs: { "Ulanish": "Bluetooth", "Batareya": "20 soat" } },

  { cat: "kiyim", name: "Paxta futbolka", brand: "Ipak Yo'li", price: 149_000, stock: 80, images: ["1521572163474-6864f9cf17ab"], desc: "100% o'zbek paxtasidan tikilgan yumshoq futbolka.", colors: ["Oq", "Qora", "Ko'k"], sizes: CLOTH, specs: { "Material": "100% paxta" }, featured: true },
  { cat: "kiyim", name: "Oversize futbolka", brand: "Ipak Yo'li", price: 179_000, old: 219_000, stock: 50, images: ["1666358084687-14347fbf364c"], desc: "Erkin bichimdagi qalin futbolka.", colors: ["Oq", "Bej"], sizes: CLOTH, specs: { "Material": "Paxta, 220 g/m²" } },
  { cat: "kiyim", name: "Issiq xudi", brand: "Tog'", price: 389_000, stock: 33, images: ["1556821840-3a63f95609a7"], desc: "Ichi yumshoq, kapyushonli xudi.", colors: ["Kulrang", "Qora"], sizes: CLOTH, specs: { "Material": "Paxta + poliester" } },
  { cat: "kiyim", name: "Charm kurtka", brand: "Tog'", price: 1_290_000, old: 1_590_000, stock: 8, images: ["1551028719-00167b16eac5"], desc: "Klassik bichimdagi charm kurtka.", colors: ["Qora"], sizes: ["S", "M", "L", "XL"], specs: { "Material": "Tabiiy charm" }, featured: true },
  { cat: "kiyim", name: "Klassik jinsi", brand: "Denim Co", price: 329_000, stock: 45, images: ["1637069585336-827b298fe84a"], desc: "To'g'ri bichimdagi chidamli jinsi shim.", colors: ["Ko'k"], sizes: ["28", "30", "32", "34", "36"], specs: { "Material": "98% paxta" } },
  { cat: "kiyim", name: "Yozgi ko'ylak", brand: "Bahor", price: 459_000, stock: 19, images: ["1594633312681-425c7b97ccd1"], desc: "Yengil matodan tikilgan yozgi ko'ylak.", colors: ["Oq", "Moviy"], sizes: CLOTH, specs: { "Material": "Viskoza" } },

  { cat: "poyabzal", name: "Run Flame krossovka", brand: "Stride", price: 899_000, old: 1_090_000, stock: 22, images: ["1650320079970-b4ee8f0dae33"], desc: "Yugurish uchun yengil va amortizatsiyali krossovka.", colors: ["Qizil"], sizes: SHOE, specs: { "Taglik": "Ko'pikli EVA" }, featured: true },
  { cat: "poyabzal", name: "Street krossovka", brand: "Stride", price: 749_000, stock: 30, images: ["1560343090-f0409e92791a"], desc: "Har kunlik shahar krossovkasi.", colors: ["Oq", "Kulrang"], sizes: SHOE },
  { cat: "poyabzal", name: "Retro krossovka", brand: "Kedr", price: 679_000, stock: 17, images: ["1780824947013-dc7e01284025"], desc: "80-yillar uslubidagi retro krossovka.", colors: ["Oq"], sizes: SHOE },
  { cat: "poyabzal", name: "Urban krossovka", brand: "Kedr", price: 820_000, stock: 11, images: ["1632497775901-50ba4637399f"], desc: "Yumshoq taglikli zamonaviy krossovka.", colors: ["Qora", "Oq"], sizes: SHOE },
  { cat: "poyabzal", name: "Air Step krossovka", brand: "Stride", price: 1_150_000, stock: 6, images: ["1608384177866-0bca0d225435"], desc: "Havo yostiqchali premium krossovka.", colors: ["Oq"], sizes: SHOE },
  { cat: "poyabzal", name: "Klassik kedi", brand: "Kedr", price: 399_000, old: 459_000, stock: 40, images: ["1606846859455-1af0b84947f3"], desc: "Har qanday kiyimga mos keladigan klassik kedi.", colors: ["Oq", "Qora"], sizes: SHOE },

  { cat: "aksessuarlar", name: "Minimal qo'l soati", brand: "Vaqt", price: 1_390_000, stock: 13, images: ["1523275335684-37898b6baf30"], desc: "Oddiy siferblat va charm tasma — har kunga mos soat.", colors: ["Oq", "Qora"], specs: { "Mexanizm": "Kvars", "Suvga chidamlilik": "3 ATM" }, featured: true },
  { cat: "aksessuarlar", name: "Quyosh ko'zoynagi", brand: "Nur", price: 289_000, stock: 37, images: ["1610136649349-0f646f318053"], desc: "UV400 himoyali yengil ko'zoynak.", colors: ["Qora", "Jigarrang"], specs: { "Himoya": "UV400" } },
  { cat: "aksessuarlar", name: "Shahar ryukzagi", brand: "Karvon", price: 549_000, stock: 28, images: ["1553062407-98eeb64c6a62"], desc: "Noutbuk uchun bo'limli suvga chidamli ryukzak.", colors: ["Qora", "Kulrang"], specs: { "Hajmi": "22 L", "Noutbuk": "15.6\" gacha" } },
  { cat: "aksessuarlar", name: "Teri sumka", brand: "Karvon", price: 990_000, old: 1_190_000, stock: 9, images: ["1603219527847-24c87f552a77"], desc: "Qo'lda tikilgan tabiiy teri sumka.", colors: ["Jigarrang"] },
  { cat: "aksessuarlar", name: "Ayollar sumkasi", brand: "Bahor", price: 720_000, stock: 15, images: ["1711548244653-72219aa9ac27"], desc: "Nafis va sig'imli kundalik sumka.", colors: ["Bej", "Qora"] },
  { cat: "aksessuarlar", name: "Kichik yelka sumkasi", brand: "Bahor", price: 460_000, stock: 21, images: ["1615206928955-ce0ffbb7ca5a"], desc: "Telefon va hamyon uchun ixcham sumka.", colors: ["Oq", "Qora"] },

  { cat: "uy", name: "Oasis divani", brand: "Xona", price: 9_900_000, old: 11_500_000, stock: 3, images: ["1555041469-a586c61ea9bc", "1493663284031-b7e3aefcae8e"], desc: "Uch o'rinli yumshoq divan, oson tozalanadigan mato.", colors: ["Yashil", "Kulrang"], specs: { "O'lcham": "220 × 90 × 85 sm" }, featured: true },
  { cat: "uy", name: "Nord kreslosi", brand: "Xona", price: 2_400_000, stock: 6, images: ["1567538096630-e0c55bd6374c", "1524758631624-e2822e304c36"], desc: "Skandinav uslubidagi qulay kreslo.", colors: ["Sariq", "Kulrang"], specs: { "Ramka": "Eman" } },
  { cat: "uy", name: "Stol chirog'i", brand: "Nur", price: 420_000, stock: 25, images: ["1507473885765-e6ed057f782c"], desc: "Iliq yorug'likli minimalist stol chirog'i.", colors: ["Oq", "Qora"], specs: { "Lampa": "E27, LED" } },
  { cat: "uy", name: "Sopol krujkalar to'plami", brand: "Rishton", price: 260_000, stock: 42, images: ["1514228742587-6b1558fcca3d"], desc: "Qo'lda yasalgan 4 ta sopol krujka.", specs: { "Soni": "4 dona", "Hajmi": "350 ml" } },
  { cat: "uy", name: "Xushbo'y sham", brand: "Sham", price: 119_000, stock: 60, images: ["1602874801007-bd458bb1b8b6"], desc: "Soya mumidan, 40 soat yonadigan sham.", specs: { "Yonish vaqti": "40 soat" } },

  { cat: "gozallik", name: "Noir atiri", brand: "Atir", price: 1_250_000, stock: 16, images: ["1622618991746-fe6004db3a47"], desc: "Yog'och va amber notalari bilan kechki atir.", specs: { "Hajmi": "50 ml" }, featured: true },
  { cat: "gozallik", name: "Bloom atiri", brand: "Atir", price: 980_000, old: 1_150_000, stock: 20, images: ["1543422655-ac1c6ca993ed"], desc: "Gul va sitrus notalari bilan yengil kunduzgi atir.", specs: { "Hajmi": "50 ml" } },
  { cat: "gozallik", name: "Namlovchi krem", brand: "Toza", price: 189_000, stock: 55, images: ["1763503836825-97f5450d155a"], desc: "Barcha teri turlari uchun kunlik namlovchi krem.", specs: { "Hajmi": "50 ml" } },
  { cat: "gozallik", name: "Yuz zardobi", brand: "Toza", price: 245_000, stock: 34, images: ["1713768704571-6aeb0d0e5105"], desc: "Gialuron kislotali namlovchi zardob.", specs: { "Hajmi": "30 ml" } },
  { cat: "gozallik", name: "Makiyaj to'plami", brand: "Lola", price: 540_000, stock: 12, images: ["1596704017254-9b121068fb31"], desc: "Kundalik makiyaj uchun kerakli hamma narsa.", specs: { "Tarkibi": "8 ta mahsulot" } },

  { cat: "sport", name: "Gantel to'plami", brand: "Kuch", price: 690_000, stock: 18, images: ["1576678927484-cc907957088c"], desc: "Uyda mashq qilish uchun 2 × 5 kg gantellar.", specs: { "Og'irligi": "2 × 5 kg" } },
  { cat: "sport", name: "Yoga gilamchasi", brand: "Kuch", price: 239_000, old: 289_000, stock: 47, images: ["1601925260368-ae2f83cf8b7f", "1544367567-0f2fcb009e0b"], desc: "Sirpanmaydigan 6 mm qalinlikdagi gilamcha.", colors: ["Binafsha", "Yashil"], specs: { "Qalinligi": "6 mm" }, featured: true },
  { cat: "sport", name: "Fitness to'plami", brand: "Kuch", price: 450_000, stock: 0, images: ["1571019613454-1cb2f99b2d8b"], desc: "Rezina lentalar, skakalka va qo'lqoplar.", specs: { "Tarkibi": "5 ta buyum" } },
];

const slugify = (s: string) =>
  s.toLowerCase().replace(/['ʻ’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const reviewTexts = [
  "Sifati zo'r, kutganimdan ham yaxshi chiqdi.",
  "Tez yetkazib berishdi, qadoqlash ham chiroyli.",
  "Narxiga arziydi. Tavsiya qilaman.",
  "Yaxshi, lekin rangi suratdagidan biroz farq qiladi.",
  "Ikkinchi marta buyurtma qilyapman, hammasi a'lo.",
];

async function main() {
  // Demo accounts have public passwords (shown on /login and in README).
  if (process.env.NODE_ENV === "production") throw new Error("Demo seed is for local development only");
  // WAL (stored in the file): a running dev server reading dev.db no longer blocks the seed's writes
  await db.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.review.deleteMany();
  await db.address.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  await db.coupon.deleteMany();
  await db.user.deleteMany();

  // Demo credentials are documented in README.md.
  const admin = await db.user.create({
    data: { email: "admin@bozor.uz", name: "Admin", role: "ADMIN", passwordHash: await bcrypt.hash("admin12345", 10) },
  });
  const demo = await db.user.create({
    data: { email: "demo@bozor.uz", name: "Dilnoza Karimova", phone: "+998 90 123 45 67", passwordHash: await bcrypt.hash("demo12345", 10) },
  });
  const reviewers = await Promise.all(
    ["Aziz", "Malika", "Javohir", "Nodira", "Sardor"].map((name, i) =>
      db.user.create({ data: { email: `user${i}@bozor.uz`, name, passwordHash: "!" } }),
    ),
  );
  await db.address.create({
    data: { userId: demo.id, fullName: demo.name, phone: demo.phone!, city: "Toshkent", address: "Chilonzor tumani, Bunyodkor ko'chasi 12, 45-xonadon" },
  });

  const catIds: Record<string, string> = {};
  for (const c of categories) catIds[c.slug] = (await db.category.create({ data: c })).id;

  const created = [];
  for (const [i, p] of products.entries()) {
    const product = await db.product.create({
      data: {
        slug: slugify(p.name),
        name: p.name,
        brand: p.brand,
        description: p.desc,
        price: p.price,
        oldPrice: p.old ?? null,
        stock: p.stock,
        images: JSON.stringify(p.images.map(img)),
        colors: JSON.stringify(p.colors ?? []),
        sizes: JSON.stringify(p.sizes ?? []),
        specs: JSON.stringify(p.specs ?? {}),
        featured: p.featured ?? false,
        sold: (i * 37) % 120,
        categoryId: catIds[p.cat],
        createdAt: new Date(Date.now() - i * 36 * 3600_000),
      },
    });
    const n = i % 4;
    const ratings: number[] = [];
    for (let r = 0; r < n; r++) {
      const rating = 5 - ((i + r) % 3 === 0 ? 1 : 0) - (r === 3 ? 1 : 0);
      ratings.push(rating);
      await db.review.create({
        data: { productId: product.id, userId: reviewers[r].id, rating, comment: reviewTexts[(i + r) % reviewTexts.length] },
      });
    }
    if (n) {
      await db.product.update({
        where: { id: product.id },
        data: { reviewCount: n, rating: ratings.reduce((a, b) => a + b, 0) / n },
      });
    }
    created.push(product);
  }

  await db.coupon.createMany({
    data: [
      { code: "BOZOR10", type: "PERCENT", value: 10 },
      { code: "YANGI50", type: "FIXED", value: 50_000, minSubtotal: 300_000 },
      { code: "FERUZA20", type: "PERCENT", value: 20, minSubtotal: 1_000_000, usageLimit: 100 },
    ],
  });

  // Order history for the demo user and the admin sales chart.
  const statuses = ["DELIVERED", "DELIVERED", "SHIPPED", "PAID", "DELIVERED", "CANCELLED"];
  for (let i = 0; i < 24; i++) {
    const a = created[(i * 7) % created.length];
    const b = created[(i * 11 + 3) % created.length];
    const items = [
      { p: a, q: 1 + (i % 2) },
      ...(i % 3 === 0 ? [{ p: b, q: 1 }] : []),
    ];
    const subtotal = items.reduce((s, it) => s + it.p.price * it.q, 0);
    const shipping = subtotal >= 500_000 ? 0 : 25_000;
    await db.order.create({
      data: {
        number: 100001 + i,
        status: statuses[i % statuses.length],
        subtotal, shipping, total: subtotal + shipping,
        fullName: demo.name, phone: demo.phone!, city: "Toshkent", address: "Chilonzor tumani, Bunyodkor ko'chasi 12",
        delivery: "standard", payment: i % 4 === 0 ? "cash" : "card",
        userId: demo.id,
        createdAt: new Date(Date.now() - (i % 14) * 86400_000 - i * 3600_000),
        items: {
          create: items.map((it) => ({
            productId: it.p.id, name: it.p.name, image: JSON.parse(it.p.images)[0], price: it.p.price, quantity: it.q,
          })),
        },
      },
    });
  }

  console.log(`Seeded: ${categories.length} categories, ${created.length} products, admin ${admin.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
