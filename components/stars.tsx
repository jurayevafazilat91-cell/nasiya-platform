// The four-pointed star of the logo, 24 by 24. Used on the server (top-bar.tsx) and in the browser.
export const STAR = "M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z";

// The assistant's sign: the logo's star with two small ones.
export function Stars({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d={STAR} transform="translate(1 4) scale(.66)" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d={STAR} transform="translate(14.5 .5) scale(.39)" />
      <path d={STAR} transform="translate(14.5 14) scale(.39)" />
    </svg>
  );
}
