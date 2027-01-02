import type uz from "@/messages/uz.json";

declare module "use-intl" {
  interface AppConfig {
    Messages: typeof uz;
    Locale: "uz" | "ru";
  }
}
