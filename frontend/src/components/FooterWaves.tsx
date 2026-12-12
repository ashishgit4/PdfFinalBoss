import { useEffect, useRef } from "react";
import type { gsap as GSAP } from "gsap";

export function FooterWaves({ theme }: { theme: "day" | "night" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const region = canvas?.parentElement;
    const context = canvas?.getContext("2d");
    if (!canvas || !region || !context) return;

    const motion = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const cursor = { x: 0, y: 0, strength: 0 };
    let width = 0;
    let height = 0;
    let visible = false;
    let hovering = false;
    let disposed = false;
    let frame = 0;
    let engine: typeof GSAP | undefined;
    let destination = { x: 0, y: 0 };

    function draw() {
      if (!context || !visible || document.hidden || !width || !height) return;
      context.clearRect(0, 0, width, height);
      const columns = Math.ceil(width / 22);
      const rows = Math.ceil(height / 26);
      const stepX = width / columns;
      const stepY = height / rows;
      context.beginPath();

      function point(column: number, row: number, start: boolean) {
        const x = column * stepX;
        const y = row * stepY;
        const wave = Math.sin(x / 128 + row * 0.24) * 13 + Math.sin(x / 305 - row * 0.16) * 18;
        const distance = cursor.strength ? Math.hypot(x - cursor.x, y + wave - cursor.y) : 0;
        const falloff = Math.max(0, 1 - distance / 175);
        const ripple = Math.cos(distance / 27) * falloff ** 2 * cursor.strength * 43;
        if (start) context?.moveTo(x, y + wave + ripple);
        else context?.lineTo(x, y + wave + ripple);
      }

      for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) point(column, row, column === 0);
      }
      for (let column = 0; column <= columns; column += 2) {
        for (let row = 0; row <= rows; row++) point(column, row, row === 0);
      }
      context.strokeStyle = theme === "day" ? "rgba(0,0,0,.16)" : "rgba(255,255,255,.17)";
      context.lineWidth = 0.7;
      context.stroke();
    }

    function scheduleDraw() {
      if (frame || !visible || document.hidden) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
    }

    function move() {
      if (!engine || !hovering || !visible || document.hidden || !motion.matches) return;
      engine.to(cursor, { ...destination, strength: 1, duration: 0.32, ease: "power2.out", overwrite: true, onUpdate: scheduleDraw });
    }

    let loadEngine: Promise<void> | undefined;
    function onPointerMove(event: PointerEvent) {
      if (!visible || !motion.matches || event.pointerType !== "mouse" || region!.closest(".site-grid")?.querySelector("[data-pdf-processing]")) return;
      const bounds = region!.getBoundingClientRect();
      destination = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      if (!hovering && !cursor.strength) Object.assign(cursor, destination);
      hovering = true;
      if (engine) move();
      else loadEngine ??= import("gsap").then(({ gsap }) => {
        if (disposed) return;
        engine = gsap;
        move();
      }).catch(() => { loadEngine = undefined; });
    }

    function onPointerLeave() {
      hovering = false;
      if (!engine || !cursor.strength) {
        engine?.killTweensOf(cursor);
        return;
      }
      engine.killTweensOf(cursor);
      engine.to(cursor, {
        strength: 0,
        duration: 0.85,
        ease: "power3.out",
        onUpdate: scheduleDraw,
        onComplete: () => {
          cursor.strength = 0;
          scheduleDraw();
        },
      });
    }

    function reset() {
      hovering = false;
      engine?.killTweensOf(cursor);
      cursor.strength = 0;
      cancelAnimationFrame(frame);
      frame = 0;
    }

    const resize = new ResizeObserver(([entry]) => {
      const { width: nextWidth, height: nextHeight } = entry.contentRect;
      if (!nextWidth || !nextHeight) return;
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, 4096 / width, 4096 / height);
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      scheduleDraw();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) scheduleDraw();
      else reset();
    });
    const onVisibility = () => {
      if (document.hidden) reset();
      else scheduleDraw();
    };
    const onMotionChange = () => { reset(); scheduleDraw(); };

    resize.observe(canvas);
    intersection.observe(region);
    region.addEventListener("pointermove", onPointerMove, { passive: true });
    region.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    motion.addEventListener("change", onMotionChange);
    return () => {
      disposed = true;
      reset();
      resize.disconnect();
      intersection.disconnect();
      region.removeEventListener("pointermove", onPointerMove);
      region.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      motion.removeEventListener("change", onMotionChange);
    };
  }, [theme]);

  return <canvas ref={canvasRef} className="footer-wave-mesh" aria-hidden="true" />;
}
