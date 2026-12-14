/** Animates a copy of `img` into the header cart icon, then bumps the icon. Composite-only (transform/opacity). */
export function flyToCart(img: HTMLElement | null) {
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!target) return;
  const bump = () => {
    target.classList.remove("bump");
    void target.offsetWidth; // restart the CSS animation
    target.classList.add("bump");
  };
  if (!img || matchMedia("(prefers-reduced-motion: reduce)").matches) return bump();

  const from = img.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const ghost = img.cloneNode(true) as HTMLElement;
  Object.assign(ghost.style, {
    position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    margin: "0", zIndex: "100", pointerEvents: "none", borderRadius: "24px", overflow: "hidden", objectFit: "cover",
  });
  document.body.appendChild(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const s = 24 / Math.max(from.width, 1);
  ghost
    .animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${dy - 80}px) scale(${Math.max(s, 0.35)})`, opacity: 0.9, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.2 },
      ],
      { duration: 700, easing: "cubic-bezier(0.5, 0, 0.2, 1)" },
    )
    .finished.finally(() => {
      ghost.remove();
      bump();
    });
}
