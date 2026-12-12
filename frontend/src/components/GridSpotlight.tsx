import { useEffect, useRef } from "react";

const spacing = 24;
const radius = 132;

export function GridSpotlight() {
  const spotlight = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = spotlight.current;
    const surface = layer?.parentElement;
    if (!layer || !surface) return;

    const motion = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let x = 0;
    let y = 0;
    let frame = 0;

    const hide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      layer.removeAttribute("data-active");
    };
    const move = (event: PointerEvent) => {
      if (!motion.matches || document.hidden || event.pointerType !== "mouse" || surface.querySelector("[data-pdf-processing]")) return;
      x = event.clientX - radius;
      y = event.clientY - radius;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        layer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        layer.style.backgroundPosition = `${-x % spacing}px ${-y % spacing}px`;
        layer.setAttribute("data-active", "");
      });
    };

    surface.addEventListener("pointermove", move, { passive: true });
    surface.addEventListener("pointerleave", hide);
    document.addEventListener("visibilitychange", hide);
    motion.addEventListener("change", hide);
    return () => {
      hide();
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerleave", hide);
      document.removeEventListener("visibilitychange", hide);
      motion.removeEventListener("change", hide);
    };
  }, []);

  return <div ref={spotlight} className="grid-spotlight" aria-hidden="true" />;
}
