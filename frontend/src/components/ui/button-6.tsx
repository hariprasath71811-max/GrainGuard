import React from "react";
import { cn } from "@/lib/utils";

interface AnimatedButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: "primary" | "secondary";
}

export const AnimatedButton = ({
  children,
  className,
  variant = "primary",
  ...props
}: AnimatedButtonProps) => {
  const isPrimary = variant === "primary";

  return (
    <button
      {...props}
      className={cn(
        "group relative inline-flex h-11 items-center justify-center overflow-hidden rounded-lg border font-medium transition-all duration-300 active:scale-95 disabled:opacity-50",
        isPrimary
          ? "border-[#628141] bg-[#222921] text-[#8BAE66]"
          : "border-[#2F392D] bg-[#161B15] text-gray-200",
        className
      )}
    >
      <div className="inline-flex h-full w-full translate-y-0 items-center justify-center gap-2 px-5 transition duration-500 group-hover:-translate-y-[150%]">
        {children}
      </div>
      <div
        className={cn(
          "absolute inline-flex h-full w-full translate-y-[100%] items-center justify-center gap-2 px-5 transition duration-500 group-hover:translate-y-0",
          isPrimary ? "font-semibold text-[#1B211A]" : "font-semibold text-[#EBD5AB]"
        )}
      >
        <span
          className={cn(
            "absolute h-full w-full translate-y-full skew-y-12 scale-y-0 transition duration-500 group-hover:translate-y-0 group-hover:scale-150",
            isPrimary ? "bg-[#8BAE66]" : "bg-[#2F392D]"
          )}
        />
        <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      </div>
    </button>
  );
};
