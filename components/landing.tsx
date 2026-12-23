import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpRight,
  Banknote,
  BellDot,
  ChartNoAxesColumn,
  ChevronDown,
  Ellipsis,
  EllipsisVertical,
  Eye,
  FileText,
  Laptop,
  LayoutGrid,
  Nfc,
  Percent,
  Plus,
  ScanLine,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Store,
  Upload,
  Users,
  Wallet,
  Watch,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Bars } from "@/components/charts";
import { Star } from "@/components/top-bar";
import { Badge } from "@/components/ui";

// Pictures of the landing page, built from the product's own pieces with sample figures. All of
// them are decorative: the page marks them aria-hidden and says the same in text.

const uzs = (value: string) => (
  <>
    {value} <span className="text-[0.55em] text-dim">UZS</span>
  </>
);

// Dotted land masses on both sides of the hero, fading outwards.
export function DottedMap() {
  return (
    <>
      {/* Phone: one land mass in the top right corner. */}
      <span
        aria-hidden
        className="absolute top-0 -right-5 h-40 w-[150px] bg-[radial-gradient(circle,rgb(255_255_255/0.16)_1.5px,transparent_1.9px)] bg-size-[6.4px_6.4px] [clip-path:polygon(22%_0,30%_14%,16%_24%,0_52%,8%_66%,34%_70%,52%_86%,62%_100%,100%_96%,100%_0)] [mask-image:radial-gradient(75%_75%_at_60%_40%,#000_40%,transparent)] lg:hidden"
      />
      <svg aria-hidden viewBox="0 0 1440 520" className="absolute top-0 left-1/2 hidden h-[520px] w-[1440px] -translate-x-1/2 lg:block">
      <defs>
        <pattern id="dots" width="5.6" height="5.6" patternUnits="userSpaceOnUse">
          <circle cx="2.8" cy="2.8" r="1.35" fill="#fff" />
        </pattern>
        <radialGradient id="map-left" cx="318" cy="222" r="112" gradientUnits="userSpaceOnUse">
          <stop offset=".35" stopColor="#fff" stopOpacity=".13" />
          <stop offset="1" stopColor="#fff" stopOpacity=".02" />
        </radialGradient>
        <radialGradient id="map-right" cx="1268" cy="350" r="92" gradientUnits="userSpaceOnUse">
          <stop offset=".2" stopColor="#fff" stopOpacity=".16" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="mask-left">
          <rect width="1440" height="520" fill="url(#map-left)" />
        </mask>
        <mask id="mask-right">
          <rect x="1200" width="240" height="520" fill="url(#map-right)" />
          <rect x="1120" y="380" width="80" height="100" fill="#fff" opacity=".1" />
        </mask>
      </defs>
      <g fill="url(#dots)">
        <path
          mask="url(#mask-left)"
          d="M250 176l22-22 26-14 32-6 34 6 14 20 24 8 14 26-6 20 6 22-10 26 4 26-20 24-8 22-26 8-20-2-14-16-12-22-14-20-26-2-22 4-16-16-2-26 6-24 14-22zm52-18l10 14 16 4 8 14 14-2 2-16-12-10-16-8z"
        />
        <path mask="url(#mask-right)" d="M1284 288h22v22h-12zM1250 338l18-14 16-18 26-6 24 12 10 32-4 38-14 30-22-22-26-8-16 6-14-20z" />
        <path mask="url(#mask-right)" d="M1138 394l20 6 14 18 20 8 14 14-6 18-20-8-14-18-18-12z" />
      </g>
    </svg>
    </>
  );
}

// Uzbekistan in the same dots (outline: Natural Earth, public domain), behind the closing call.
export function UzbekistanMap({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 1287 838" className={className}>
      <defs>
        <pattern id="uz-dots" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="6.5" cy="6.5" r="3.1" fill="#fff" />
        </pattern>
      </defs>
      <path
        fill="url(#uz-dots)"
        d="M1123 331l21 8l-28 13l-49 52l20 10l17-3l7 18l46 14l1-22l13 1l6-21l16 35l21 2l2 15l71 21l-40 29l-15-5l-3 17l-17-3l-33 28l-29-13l-49 8l-21-21l28-32l-26-30l-8 14l-44 24l-26-11l-12 20l6 37l-49 3l26 7l-13 4l5 15l-17 7l-13 30l-56-9l-13 7l-14 34l22 8l3 14l31 3l-2 49l20 26l-36 64l-8 40l-70-20l-23 3l4-67l-45-23l-27 1l-98-74l-11 2l-30-21l-96-81l-8-36l-43-83l-23-11l-19 9l-59-4l-27-17l-1-37l9-4l-19-17l3-24l-47-11l-58-45l-8 11l-25 4l24 33l-33-19l-16 30l-39 6l-25 27l12 50l-8 9l-78-6l0-367l113-34l81-22l184 116l73 90l92-13l92 7l35-16l44 40l23 44l23-12l-7 99l36 1l16 82l92-2l14 17l-6 22l28 19l12-1l1-25l43-55l70-40l24-25l13 4l27-21z"
      />
    </svg>
  );
}

// The white light that flares from under the button down to the frame's top edge.
export function Flare({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 700 110" className={`pointer-events-none absolute left-1/2 h-[110px] w-[700px] -translate-x-1/2 ${className}`}>
      <defs>
        <filter id="flare-violet" x="-50%" y="-100%" width="200%" height="300%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <filter id="flare-white" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <radialGradient id="flare-spill">
          <stop offset=".3" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="flare-above">
          <rect width="700" height="66" />
        </clipPath>
      </defs>
      <g clipPath="url(#flare-above)">
        <ellipse cx="350" cy="58" rx="96" ry="28" fill="#4c2a9e" filter="url(#flare-violet)" />
      </g>
      <g filter="url(#flare-white)">
        <path fill="#fff" d="M345 2C342 26 328 45 298 56 268 64 200 66 60 67H640C500 66 432 64 402 56 372 45 358 26 355 2Z" />
        <ellipse cx="350" cy="67" rx="280" ry="15" fill="url(#flare-spill)" />
      </g>
    </svg>
  );
}

function Trend({ up, children }: { up: boolean; children: ReactNode }) {
  const Icon = up ? ArrowUpRight : ArrowDownLeft;
  return (
    <span className={`flex items-center gap-2.5 text-[15px] ${up ? "text-[#2aa57b]" : "text-[#e5383c]"}`}>
      <span className={`grid size-6 place-items-center rounded-full ${up ? "bg-[#10301f]" : "bg-[#38190f]"}`}>
        <Icon className="size-3.5" />
      </span>
      {children}
    </span>
  );
}

// "Available balance": the debt of all customers.
async function DebtCard({ className = "" }: { className?: string }) {
  const t = await getTranslations("home.mock");
  return (
    <div className={`card relative flex flex-col justify-between overflow-hidden px-6 pt-4 pb-5 ${className}`}>
      <span className="glow -right-30 -bottom-17 size-72" />
      <div className="relative flex items-center justify-between">
        <span className="flex items-center gap-3 text-[15px] font-light text-dim">
          {t("debt")}
          <Eye className="size-4" />
        </span>
        <span className="flex items-center gap-2 text-xs">
          <span className="size-[17px] rounded-full bg-[linear-gradient(#1eb5e5_33%,#fff_33%_66%,#1eb53a_66%)]" />
          {t("currency")}
          <ChevronDown className="size-3.5" />
        </span>
      </div>
      <p className="relative text-[29px] leading-none font-light">{uzs("385 430 000")}</p>
      <div className="relative flex gap-2">
        <span className="btn h-9 min-w-27 text-xs">
          <Upload className="size-3.5" />
          {t("pay")}
        </span>
        <span className="btn h-9 min-w-27 text-xs">
          <Upload className="size-3.5" />
          {t("history")}
        </span>
        <span className="btn h-9 px-2.5">
          <EllipsisVertical className="size-3.5" />
        </span>
      </div>
    </div>
  );
}

// Four months of an agreement's schedule: 12 × 350 000, seen on 18.12.2026.
export async function ScheduleCard({ className = "" }: { className?: string }) {
  const [t, a] = await Promise.all([getTranslations("home.mock"), getTranslations("agreements")]);
  const rows = [
    { seq: 4, due: "12.11.2026", tone: "green", status: a("itemStatus.paid") },
    { seq: 5, due: "12.12.2026", tone: "pink", status: t("daysLate", { count: 6 }) },
    { seq: 6, due: "12.01.2027", tone: "gray", status: a("itemStatus.upcoming") },
    { seq: 7, due: "12.02.2027", tone: "gray", status: a("itemStatus.upcoming") },
  ] as const;
  return (
    <div className={`card px-4 pt-4 sm:px-5 ${className}`}>
      <p className="flex items-baseline justify-between text-[13px] font-light text-dim">
        {t("rest")}
        <span className="text-[21px] leading-none text-white">{uzs("2 800 000")}</span>
      </p>
      <ul className="mt-3 grid grid-cols-[1fr_auto_auto] gap-x-3 text-[13px] tabular-nums sm:grid-cols-[auto_1fr_auto_auto]">
        {rows.map((r) => (
          <li key={r.seq} className="col-span-full grid grid-cols-subgrid items-center border-t border-line py-2">
            <span className="hidden text-dim sm:block">{r.seq}</span>
            <span className="font-light text-soft">{r.due}</span>
            <span className="whitespace-nowrap">350 000</span>
            <span className="justify-self-end">
              <Badge tone={r.tone}>{r.status}</Badge>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// "My card": one customer's agreement.
export async function AgreementCard({ className = "" }: { className?: string }) {
  const t = await getTranslations("home.mock");
  return (
    <div className={`card-inner relative flex flex-col justify-between overflow-hidden p-5 ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" fill="none" stroke="#fff" strokeOpacity=".12">
        <path vectorEffect="non-scaling-stroke" d="M47 0C58 22 72 47 100 54" />
      </svg>
      <div className="relative flex items-center gap-4">
        <Nfc className="size-4" />
        <span className="btn rounded-full px-3 py-1.5 text-[11px] font-normal">{t("active")}</span>
        <span className="ml-auto flex">
          <span className="size-[18px] rounded-full bg-[#5a5a5e]" />
          <span className="-ml-2.5 size-[18px] rounded-full bg-[#b9b9bb]" />
        </span>
      </div>
      <div className="relative">
        <p className="text-[11px] text-[#77757d]">{t("rest")}</p>
        <div className="mt-2.5 flex items-center justify-between">
          <p className="text-[21px] leading-none font-light">{uzs("17 463 000")}</p>
          <span className="flex items-center gap-2 text-[10px]">
            {t("remind")}
            <span className="flex h-2.5 w-5 items-center rounded-full bg-black ring-1 ring-white/10">
              <span className="size-1.5 rounded-full bg-white" />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

// "All activity": the shortcuts.
export async function TilesCard({ className = "" }: { className?: string }) {
  const t = await getTranslations("home.mock");
  const tiles = [
    { key: "sale", Icon: ShoppingCart },
    { key: "scan", Icon: ScanLine },
    { key: "pay", Icon: Banknote },
    { key: "customer", Icon: Users },
    { key: "discount", Icon: Percent },
    { key: "cash", Icon: Wallet },
    { key: "report", Icon: ChartNoAxesColumn },
    { key: "more", Icon: Ellipsis },
  ] as const;
  return (
    <div className={className}>
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-light text-dim">{t("actions")}</span>
        <span className="btn px-4 py-1.5 text-[11px]">{t("all")}</span>
      </div>
      <div className="mt-3.5 grid grid-cols-4 gap-y-3">
        {tiles.map(({ key, Icon }) => (
          <span key={key} className="flex flex-col items-center gap-2 text-[11px] text-dim">
            <span className="btn size-[39px] p-0">
              <Icon className="size-3.5" />
            </span>
            {t(`tiles.${key}`)}
          </span>
        ))}
      </div>
    </div>
  );
}

export async function WeekChart({ className, tag, bare }: { className?: string; tag?: boolean; bare?: boolean }) {
  const t = await getTranslations("home.mock");
  const tip = (
    <>
      <span className="block text-dim">13.12.2026</span>
      <span className="mt-2 flex justify-between gap-2 sm:gap-8">
        {t("sale")} <span>38 318 000</span>
      </span>
      <span className="mt-1.5 flex justify-between gap-2 sm:gap-8">
        {t("income")} <span>17 254 000</span>
      </span>
    </>
  );
  const bars = [30, 25, 41, 19, 28, 23].map((n, i) => ({ label: `${11 + i}.12`, value: n * 1e6, tip: i === 2 ? tip : undefined }));
  return <Bars bars={bars} summary="" tag={tag ? t("best") : undefined} bare={bare} className={className} />;
}

// The dashboard inside the glowing frame.
export async function DashboardMock() {
  const [t, nav] = await Promise.all([getTranslations("home.mock"), getTranslations("storeNav")]);
  const groups = [
    [nav("groups.sales"), [ShoppingCart, nav("pos")], [ArrowRightLeft, nav("sales")], [Users, nav("customers")]],
    [nav("groups.money"), [FileText, nav("agreements")], [Banknote, nav("payments")], [Wallet, nav("cash")]],
    [nav("groups.store"), [Smartphone, nav("products")], [ChartNoAxesColumn, nav("reports")], [Settings, nav("settings")]],
  ] as const;
  const figures = [
    { label: t("sales"), value: "18 650 000", up: true, change: "2.8%" },
    { label: t("overdue"), value: "2 065 000", up: false, change: "3.8%" },
    { label: t("collected"), value: "8 240 000", up: true, change: "2.8%" },
  ];
  const recent = [
    { Icon: Smartphone, title: t("phone"), at: "18.12.2026", amount: "4 890 000" },
    { Icon: Laptop, title: t("laptop"), at: "18.12.2026", amount: "9 350 000" },
    { Icon: Watch, title: t("watch"), at: "17.12.2026", amount: "1 240 000" },
    { Icon: Smartphone, title: t("phone"), at: "16.12.2026", amount: "3 150 000" },
  ];
  return (
    <div className="grid h-[830px] w-full grid-cols-[204px_minmax(0,1fr)] bg-panel text-left">
      <div className="flex flex-col border-r border-[#2a272e] px-[19px] pt-7">
        <div className="flex items-center gap-4 pl-4">
          <Star className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[14px]">{t("store")}</span>
            <span className="mt-0.5 block text-[10px] text-[#8a878c]">{t("plan")}</span>
          </span>
          <span className="btn size-6 rounded-md p-0">
            <Store className="size-3" />
          </span>
        </div>
        <p className="mt-11 text-[10px] text-[#adaaaf] uppercase">{nav("groups.main")}</p>
        <p className="card-inner mt-5 flex h-[39px] items-center gap-3.5 rounded-[9px]! px-4 text-[13px]">
          <LayoutGrid className="size-4" />
          {nav("overview")}
        </p>
        {groups.map(([label, ...links]) => (
          <div key={label} className="mt-6">
            <p className="text-[10px] text-[#58555a] uppercase">{label}</p>
            {links.map(([Icon, name]) => (
              <p key={name} className="mt-[11px] flex items-center gap-2 text-[13px] leading-4 font-light text-[#8a878c]">
                <Icon className="size-3.5" strokeWidth={1.5} />
                {name}
              </p>
            ))}
          </div>
        ))}
        <div className="card-inner mt-auto mb-5 flex items-center gap-2 p-2 text-[11px]">
          <span className="size-6 rounded-full bg-[linear-gradient(135deg,#846ecc,#322653)]" />
          {nav("seller")}
          <ChevronDown className="ml-auto size-3" />
        </div>
      </div>

      <div className="px-5 pt-[17px]">
        <div className="flex items-center gap-2">
          <span className="mr-auto text-[17px] font-medium">{nav("overview")}</span>
          <span className="btn h-8 w-[218px] justify-start text-[10px] font-normal text-[#8e8d94]">
            <Search className="size-3.5 text-white" />
            {t("search")}
          </span>
          <span className="btn size-8 p-0">
            <BellDot className="size-4 text-[#fbd3bf]" />
          </span>
          <span className="btn h-8 text-[11px]">
            <ArrowDownToLine className="size-3" />
            {nav("export")} .csv
            <ChevronDown className="size-3 text-dim" />
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {figures.map((f) => (
            <div key={f.label} className="card relative h-[125px] px-5 pt-5">
              <EllipsisVertical className="absolute top-4 right-4 size-3.5 text-dim" />
              <p className="text-[17px] font-light text-dim">{f.label}</p>
              <div className="mt-5 flex items-center justify-between gap-2 pr-3">
                <span className="text-[25px] leading-none font-light">{uzs(f.value)}</span>
                <Trend up={f.up}>{f.change}</Trend>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-[375fr_570fr] gap-3">
          <DebtCard className="h-[215px]" />
          <div className="card grid h-[215px] grid-cols-[274fr_270fr] gap-3 p-2 pb-1.5">
            <div className="flex flex-col">
              <p className="flex items-center justify-between px-3.5 pt-2.5 pb-3.5 text-[13px] text-dim">
                {t("contract")}
                <Plus className="size-4 text-white" />
              </p>
              <AgreementCard className="flex-1" />
            </div>
            <TilesCard className="px-4 pt-2" />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-[570fr_375fr] gap-3">
          <div className="card relative h-[330px] overflow-hidden px-5 pt-6">
            <span className="absolute inset-0 bg-[radial-gradient(45%_60%_at_40%_0,#2a2340,transparent)]" />
            <div className="relative mb-5 flex items-start justify-between">
              <span>
                <span className="block text-[15px] font-light text-[#cecdd2]">{t("week")}</span>
                <span className="mt-2.5 block text-[26px] leading-none font-light text-[#cecdd2]">{uzs("35 843 000")}</span>
              </span>
              <span className="flex items-center gap-4 pr-3 text-[13px] text-[#616065]">
                <span className="btn px-5 text-[13px]">{t("weekTab")}</span>
                {t("monthTab")}
              </span>
            </div>
            <div className="relative">
              <WeekChart tag className="h-[215px]" />
            </div>
          </div>
          <div className="card h-[330px] px-4 pt-4">
            <div className="flex items-center justify-between text-[14px] font-light text-dim">
              {t("recent")}
              <span className="btn text-[11px]">
                {t("thisWeek")}
                <ChevronDown className="size-3" />
              </span>
            </div>
            {recent.map((r, i) => (
              <div key={i} className="mt-5 flex items-center gap-3 text-[13px]">
                <span className="card-inner grid size-9 place-items-center rounded-full!">
                  <r.Icon className="size-3.5" />
                </span>
                <span className="w-24 leading-tight">
                  {r.title}
                  <span className="mt-1 block text-[10px] text-[#77757d]">*****{870932 + i}</span>
                </span>
                <span className="flex-1 text-center text-[10px] text-dim">{r.at}</span>
                <span className="font-light">{r.amount}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// A round icon on the lit grey-violet disc used in both card grids.
export function Disc({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`grid place-items-center rounded-full border border-white/10 bg-[linear-gradient(#363441,#22202a)] text-[#c9c7d1] ${className}`}>{children}</span>
  );
}
