import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface OriginButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  active?: boolean;
}

export const OriginButton = ({
  children,
  className,
  active = false,
  onMouseEnter,
  onMouseLeave,
  ...props
}: OriginButtonProps) => {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0, radius: 0 });

  function updateOrigin(e: React.MouseEvent<HTMLButtonElement>) {
    const el = buttonRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = Math.max(x, rect.width - x);
    const dy = Math.max(y, rect.height - y);
    const radius = Math.hypot(dx, dy) + 8;
    setOrigin({ x, y, radius });
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onMouseEnter={(e) => {
        updateOrigin(e);
        setHovered(true);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        updateOrigin(e);
        setHovered(false);
        onMouseLeave?.(e);
      }}
      className={cn(
        "group relative overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8BAE66]/60",
        active
          ? "border-[#8BAE66] bg-[#628141]/30 text-white ring-1 ring-[#8BAE66]/55 shadow-[0_0_16px_rgba(139,174,102,0.26)]"
          : "border-[#2F392D] bg-[#161B15] text-gray-300 hover:border-[#8BAE66]/80 hover:text-white",
        className
      )}
      {...props}
    >
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          scale: hovered ? 1 : 0,
          opacity: hovered ? 1 : 0,
        }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        style={{
          left: origin.x - origin.radius,
          top: origin.y - origin.radius,
          width: origin.radius * 2,
          height: origin.radius * 2,
        }}
        className={cn(
          "pointer-events-none absolute rounded-full",
          active ? "bg-[#628141]/25" : "bg-[#4a5d34]"
        )}
      />
      <span className="relative z-10 flex w-full items-center justify-between gap-2">
        {children}
      </span>
    </button>
  );
};
