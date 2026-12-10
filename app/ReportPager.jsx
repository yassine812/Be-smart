"use client";
import { useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
export function Pager({ index, total, set, en, label }) {
  return (
    <nav className="plan-pager" aria-label={label}>
      <button
        type="button"
        aria-label={en ? "Previous" : "Précédent"}
        disabled={index === 0}
        onClick={() => set(index - 1)}
      >
        <ArrowLeft size={18} />
      </button>
      <span aria-live="polite">
        {label} · {index + 1} / {total}
      </span>
      <button
        type="button"
        aria-label={en ? "Next" : "Suivant"}
        disabled={index + 1 >= total}
        onClick={() => set(index + 1)}
      >
        <ArrowRight size={18} />
      </button>
    </nav>
  );
}
export function useSwipe(index, total, set) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => {
      start.current = e.target.closest("input,textarea,button,select,a,label")
        ? null
        : [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current[0],
        dy = e.changedTouches[0].clientY - start.current[1];
      start.current = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.4 * Math.abs(dy))
        set(Math.max(0, Math.min(total - 1, index + (dx < 0 ? 1 : -1))));
    },
  };
}
