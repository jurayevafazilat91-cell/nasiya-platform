import { Ikat } from "../Ikat";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
      <div className="card grid overflow-hidden md:grid-cols-2">
        <div className="relative hidden min-h-[520px] bg-cobalt md:block dark:bg-[#1a2a8f]">
          <Ikat className="absolute inset-0 opacity-80" />
          <div className="absolute inset-x-6 bottom-6 rounded-3xl bg-surface/90 p-6 backdrop-blur">
            <p className="font-display text-xl font-semibold leading-snug">Bir hisob — buyurtmalar, sevimlilar va sharhlar bir joyda.</p>
            <p className="mt-2 text-sm text-muted">Buyurtma holatini kuzating va sotib olgan mahsulotlarga baho bering.</p>
          </div>
        </div>
        <div className="p-8 sm:p-12">
          <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-8 mt-2 text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
