import type { Product, Category } from "@/generated/prisma/client";

export type ProductDTO = Omit<Product, "images" | "colors" | "sizes" | "specs"> & {
  images: string[];
  colors: string[];
  sizes: string[];
  specs: Record<string, string>;
  category?: Pick<Category, "slug" | "name">;
};

export function toDTO(p: Product & { category?: Pick<Category, "slug" | "name"> }): ProductDTO {
  return {
    ...p,
    images: JSON.parse(p.images),
    colors: JSON.parse(p.colors),
    sizes: JSON.parse(p.sizes),
    specs: JSON.parse(p.specs),
  };
}
