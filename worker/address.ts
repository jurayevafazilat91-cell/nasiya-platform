// The site has one address. Cloudflare also answers on plain http, where a password must not travel, and on the
// name with a dot at the end, where sign-in is refused as a foreign origin. Returns where to go instead, or null.
// A local site has only http and any port, so it stays as it is.
export function rightAddress(requested: string, site: string) {
  const url = new URL(requested);
  const home = new URL(site);
  if (home.protocol !== "https:" || url.origin === home.origin) return null;
  return home.origin + url.pathname + url.search;
}
