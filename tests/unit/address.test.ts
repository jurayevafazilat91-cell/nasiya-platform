import { expect, it } from "vitest";
import { rightAddress } from "@/worker/address";

const site = "https://shop.example.dev";

it("sends plain http and the name with a dot to the one address of the site", () => {
  expect(rightAddress("http://shop.example.dev/sign-in?next=http://x", site)).toBe("https://shop.example.dev/sign-in?next=http://x");
  expect(rightAddress("https://shop.example.dev./sign-up", site)).toBe("https://shop.example.dev/sign-up");
  expect(rightAddress("https://shop.example.dev.//evil.example/", site)).toBe("https://shop.example.dev//evil.example/");
});

it("leaves the right address and a local site alone", () => {
  expect(rightAddress("https://shop.example.dev/app?a=1", site)).toBeNull();
  expect(rightAddress("http://127.0.0.1:8787/sign-in", "http://localhost:3000")).toBeNull();
});
