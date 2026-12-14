import { Lost } from "@/components/Lost";

export const metadata = { title: "Sahifa topilmadi" };

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center">
      <Lost code="404" title="Bu sahifa topilmadi" text="Havola noto'g'ri yoki sahifa o'chirilgan." />
    </main>
  );
}
